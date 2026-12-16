/**
 * M4Violin — Persistent Apple Liquid Glass Floating Pill Audio Player
 * - Single shared on-demand HTMLAudioElement (preload="none", 0 KB initial load)
 * - Automatic path convention: song.preview -> song.demo -> /media/audio/previews/${code}.mp3
 * - FLIP / morph spring animation originating from the tapped Repertoire Play button
 *   when opening from closed; smooth in-place track updates when already open
 * - Left-to-right controls:
 *   1. Play / Pause button (clean SVG triangle ▶ / bars ❚❚) synced with <audio> & Repertoire row
 *   2. 1-line truncated song title + interactive touch/mouse draggable champagne-gold scrubber + 0:12 / 0:45
 *   3. Smart sound control: hover/focus volume slider + mute click on desktop fine-pointer;
 *      direct honest mute/unmute toggle on touch / iOS devices
 *   4. Close × button: pauses, resets currentTime = 0, clears Repertoire row, smoothly dismisses pill
 * - Collision-free coordination with floating "Cotizar evento" button via body.has-audio-player
 * - Native navigator.mediaSession integration (title, "M4VIOLIN · Miguel Valdes", play/pause handlers)
 * - Global audio exclusivity with live video reels via CustomEvent('m4:media-play')
 */

const TOAST_DURATION_MS = 2500;
const RUBATO_SPRING = 'cubic-bezier(0.22, 1, 0.36, 1)';

/** @type {HTMLAudioElement | null} */
let sharedAudio = null;

/** @type {string | null} */
let activeSongId = null;

/** @type {Record<string, any> | null} */
let activeSong = null;

/** @type {HTMLButtonElement | null} */
let activeRowButton = null;

let playSessionToken = 0;
let progressRafId = 0;
let globalListenersBound = false;
let isPillOpen = false;
let isScrubbing = false;
let lastKnownVolume = 0.9;
let closePillTimer = 0;

// Toast DOM refs
let toastEl = null;
let toastTextEl = null;
let toastTimer = 0;

// Floating Pill Player DOM refs
let dockEl = null;
let pillEl = null;
let playToggleBtn = null;
let playIconSvg = null;
let pauseIconSvg = null;
let titleEl = null;
let timeEl = null;
let scrubberEl = null;
let scrubberFillEl = null;
let scrubberThumbEl = null;
let soundWrapEl = null;
let soundBtn = null;
let soundIconEl = null;
let volumePopoverEl = null;
let volumeSliderEl = null;
let closeBtn = null;

/**
 * Detects touch / iOS devices where programmatic audio.volume is ignored by WebKit.
 * @returns {boolean}
 */
function isTouchOrIOSDevice() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return true;
  const ua = navigator.userAgent || '';
  const isIOS =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (isIOS) return true;

  const isFineHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  return !isFineHover;
}

/**
 * Formats seconds into compact M:SS display (e.g., "0:12").
 * @param {number} seconds
 * @returns {string}
 */
function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

/**
 * Checks whether an individual song has an explicit, valid, non-empty audio URL
 * (relative path starting with "/" or valid http/https URL).
 * @param {Record<string, any>} song
 * @returns {boolean}
 */
export function hasValidSongAudioUrl(song) {
  const candidates = [song?.preview, song?.demo, song?.audioUrl, song?.audio];
  for (const candidate of candidates) {
    if (typeof candidate !== 'string') continue;
    const trimmed = candidate.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith('/')) return true;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return true;
      }
    } catch {
      // Ignore malformed URL candidate and inspect remaining fields
    }
  }
  return false;
}

/**
 * Resolves the scalable preview MP3 path for a song without touching existing R2 / config URLs.
 * @param {Record<string, any>} song
 * @returns {string}
 */
export function resolveSongPreviewUrl(song) {
  const candidates = [song?.preview, song?.demo, song?.audioUrl, song?.audio];
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim()) {
      return candidate.trim();
    }
  }
  const code = String(song?.code || song?.id || '').trim();
  return code ? `/media/audio/previews/${code}.mp3` : '';
}

/**
 * Returns whether the given song ID is currently loaded in the player.
 * @param {string} songId
 * @returns {boolean}
 */
export function isSongPreviewActive(songId) {
  return Boolean(activeSongId && activeSongId === songId);
}

/**
 * Returns the active track's playback snapshot so newly rendered row buttons sync immediately.
 * @returns {{ songId: string | null, state: 'idle' | 'loading' | 'playing' | 'paused', progress: number }}
 */
export function getActiveAudioState() {
  if (!activeSongId || !sharedAudio) {
    return { songId: null, state: 'idle', progress: 0 };
  }
  const dur = sharedAudio.duration;
  const cur = sharedAudio.currentTime;
  const progress = Number.isFinite(dur) && dur > 0 ? Math.min(1, Math.max(0, cur / dur)) : 0;
  const state = sharedAudio.paused ? 'paused' : 'playing';
  return { songId: activeSongId, state, progress };
}

/**
 * Finds ALL live Repertoire row preview buttons matching a song ID
 * (syncs main featured list and full-catalog modal simultaneously).
 * @param {string | null} songId
 * @returns {HTMLButtonElement[]}
 */
function resolveLiveRowButtons(songId) {
  const buttons = new Set();
  if (
    activeRowButton &&
    activeRowButton.isConnected &&
    activeRowButton.getAttribute('data-rep-preview-btn') === songId
  ) {
    buttons.add(activeRowButton);
  }
  if (songId) {
    document
      .querySelectorAll(`[data-rep-preview-btn="${CSS.escape(songId)}"]`)
      .forEach((el) => {
        if (el instanceof HTMLButtonElement) {
          buttons.add(el);
        }
      });
  }
  return Array.from(buttons);
}

/**
 * Updates a repertoire row preview button's visual classes, icon, SVG progress ring, and ARIA state.
 * @param {HTMLButtonElement | null} btn
 * @param {Record<string, any> | null} song
 * @param {'idle' | 'loading' | 'playing' | 'paused'} state
 * @param {number} [progress=0]
 */
export function syncPreviewButtonUI(btn, song, state = 'idle', progress = 0) {
  if (!(btn instanceof HTMLButtonElement)) return;

  const title = song?.titulo || song?.title || 'esta pieza';
  const isLoading = state === 'loading';
  const isPlaying = state === 'playing';
  const isPaused = state === 'paused';
  const clamped = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));

  btn.classList.toggle('is-loading', isLoading);
  btn.classList.toggle('is-playing', isPlaying);
  btn.classList.toggle('is-paused', isPaused);
  btn.style.setProperty('--audio-progress', clamped.toFixed(4));

  btn.setAttribute('aria-pressed', String(isPlaying || isLoading));
  btn.setAttribute(
    'aria-label',
    isPlaying
      ? `Pausar fragmento de ${title}`
      : `Escuchar fragmento de ${title}`
  );
  btn.setAttribute('title', isPlaying ? 'Pausar fragmento' : 'Escuchar fragmento');

  const icon = btn.querySelector('[data-preview-icon]');
  if (icon) {
    icon.classList.toggle('ph-play', !isPlaying);
    icon.classList.toggle('ph-pause', isPlaying);
  }
}

/**
 * Updates navigator.mediaSession metadata and playback state cleanly.
 * @param {Record<string, any> | null} song
 * @param {'playing' | 'paused' | 'none'} playbackState
 */
function syncMediaSession(song, playbackState) {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;

  try {
    if (song && typeof MediaMetadata === 'function') {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: song.titulo || song.title || String(song.id || 'M4VIOLIN'),
        artist: 'M4VIOLIN · Miguel Valdes',
        album: 'Repertorio M4VIOLIN',
      });
    } else if (playbackState === 'none') {
      navigator.mediaSession.metadata = null;
    }

    navigator.mediaSession.playbackState = playbackState;

    if (playbackState === 'none') {
      navigator.mediaSession.setActionHandler('play', null);
      navigator.mediaSession.setActionHandler('pause', null);
    } else {
      navigator.mediaSession.setActionHandler('play', () => {
        resumeActiveTrack();
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        pauseActiveTrack();
      });
    }
  } catch {
    // Ignore unsupported MediaSession API implementations
  }
}

/**
 * Updates the floating pill's Play/Pause icon, progress bar, time readout, and ARIA state.
 * @param {'idle' | 'loading' | 'playing' | 'paused'} state
 * @param {number} [currentTime]
 * @param {number} [duration]
 */
function syncPillUI(state, currentTime, duration) {
  const isPlaying = state === 'playing';
  const isLoading = state === 'loading';

  const cur = Number.isFinite(currentTime)
    ? currentTime
    : sharedAudio && Number.isFinite(sharedAudio.currentTime)
      ? sharedAudio.currentTime
      : 0;
  const dur = Number.isFinite(duration)
    ? duration
    : sharedAudio && Number.isFinite(sharedAudio.duration)
      ? sharedAudio.duration
      : 0;
  const ratio = dur > 0 ? Math.min(1, Math.max(0, cur / dur)) : 0;

  if (pillEl) {
    pillEl.classList.toggle('is-playing', isPlaying);
    pillEl.classList.toggle('is-loading', isLoading);
  }

  if (playToggleBtn) {
    const songTitle = activeSong?.titulo || activeSong?.title || 'pista actual';
    playToggleBtn.setAttribute('aria-pressed', String(isPlaying));
    playToggleBtn.setAttribute(
      'aria-label',
      isPlaying ? `Pausar ${songTitle}` : `Reproducir ${songTitle}`
    );
  }

  if (playIconSvg && pauseIconSvg) {
    playIconSvg.classList.toggle('hidden', isPlaying);
    pauseIconSvg.classList.toggle('hidden', !isPlaying);
  }

  if (scrubberFillEl) {
    scrubberFillEl.style.transform = `scaleX(${ratio.toFixed(4)})`;
  }

  if (scrubberThumbEl) {
    scrubberThumbEl.style.left = `${(ratio * 100).toFixed(2)}%`;
  }

  if (scrubberEl) {
    scrubberEl.setAttribute('aria-valuenow', String(Math.round(ratio * 100)));
    scrubberEl.setAttribute('aria-valuetext', `${formatTime(cur)} de ${formatTime(dur)}`);
  }

  if (timeEl) {
    timeEl.textContent = dur > 0 ? `${formatTime(cur)} / ${formatTime(dur)}` : `${formatTime(cur)} / --:--`;
  }

  // Keep ALL live repertoire row buttons (featured section + full modal) synchronized
  if (activeSongId && activeSong) {
    resolveLiveRowButtons(activeSongId).forEach((rowBtn) => {
      syncPreviewButtonUI(rowBtn, activeSong, state, ratio);
    });
  }
}

/**
 * Syncs sound button icon, muted state, and desktop volume slider UI.
 */
function syncSoundUI() {
  if (!soundBtn || !soundIconEl) return;

  const isMuted = sharedAudio ? sharedAudio.muted || sharedAudio.volume === 0 : false;
  const vol = sharedAudio ? (sharedAudio.muted ? 0 : sharedAudio.volume) : lastKnownVolume;

  soundBtn.classList.toggle('is-muted', isMuted);
  soundBtn.setAttribute('aria-pressed', String(isMuted));
  soundBtn.setAttribute('aria-label', isMuted ? 'Activar sonido' : 'Silenciar audio');
  soundBtn.setAttribute('title', isMuted ? 'Activar sonido' : 'Silenciar');

  soundIconEl.classList.toggle('ph-speaker-simple-slash', isMuted);
  soundIconEl.classList.toggle('ph-speaker-simple-low', !isMuted && vol > 0 && vol < 0.5);
  soundIconEl.classList.toggle('ph-speaker-simple-high', !isMuted && vol >= 0.5);

  if (volumeSliderEl instanceof HTMLInputElement) {
    volumeSliderEl.value = String(vol);
    volumeSliderEl.style.setProperty('--vol-fill', `${Math.round(vol * 100)}%`);
  }
}

/**
 * Cancels the active requestAnimationFrame progress loop.
 */
function stopProgressLoop() {
  if (progressRafId) {
    window.cancelAnimationFrame(progressRafId);
    progressRafId = 0;
  }
}

/**
 * Runs 60fps real-time progress synchronization across pill scrubber, time readout, and row ring.
 */
function startProgressLoop() {
  stopProgressLoop();

  const tick = () => {
    if (!sharedAudio || sharedAudio.paused || sharedAudio.ended || !activeSongId) {
      progressRafId = 0;
      return;
    }

    if (!isScrubbing) {
      syncPillUI('playing', sharedAudio.currentTime, sharedAudio.duration);
    }

    progressRafId = window.requestAnimationFrame(tick);
  };

  progressRafId = window.requestAnimationFrame(tick);
}

/**
 * Notifies body / WhatsApp dock about pill player visibility so "Cotizar evento" shifts cleanly.
 * @param {boolean} visible
 */
function setPlayerBodyPresence(visible) {
  document.body.classList.toggle('has-audio-player', visible);
  window.dispatchEvent(
    new CustomEvent('m4:audio-player-visibility', {
      detail: { visible },
    })
  );
}

/**
 * Lazily creates and mounts the persistent Apple Liquid Glass pill player DOM into document.body.
 */
function ensurePlayerMounted() {
  if (dockEl && pillEl) return;

  const touchMode = isTouchOrIOSDevice();

  dockEl = document.createElement('div');
  dockEl.id = 'm4-audio-player-dock';
  dockEl.className = 'm4-player-dock';
  dockEl.setAttribute('aria-hidden', 'true');

  dockEl.innerHTML = `
    <div
      data-player-pill
      role="region"
      aria-label="Reproductor de fragmentos de M4Violin"
      class="m4-player-pill"
    >
      <!-- 1. Left: Clean Play / Pause Triangle & Bars -->
      <button
        type="button"
        data-player-toggle
        aria-pressed="false"
        aria-label="Reproducir pista"
        class="m4-player-play-btn"
      >
        <svg data-player-icon-play viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true" class="m4-player-tri">
          <path d="M7.5 5.25a.75.75 0 0 1 1.13-.65l10.5 6.75a.75.75 0 0 1 0 1.3l-10.5 6.75a.75.75 0 0 1-1.13-.65V5.25Z" />
        </svg>
        <svg data-player-icon-pause viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true" class="hidden">
          <rect x="6.5" y="5" width="3.75" height="14" rx="1.25" />
          <rect x="13.75" y="5" width="3.75" height="14" rx="1.25" />
        </svg>
      </button>

      <!-- 2. Center: 1-Line Song Title + Interactive Champagne-Gold Scrubber & Time Counter -->
      <div class="m4-player-center">
        <p data-player-title class="m4-player-title"></p>
        <div class="m4-player-timeline-row">
          <div
            data-player-scrubber
            role="slider"
            tabindex="0"
            aria-label="Progreso de la pista"
            aria-valuemin="0"
            aria-valuemax="100"
            aria-valuenow="0"
            aria-valuetext="0:00 de 0:00"
            class="m4-player-scrubber"
          >
            <div class="m4-player-track">
              <div data-player-fill class="m4-player-fill"></div>
            </div>
            <span data-player-thumb class="m4-player-thumb" aria-hidden="true"></span>
          </div>
          <span data-player-time class="m4-player-time tabular-nums">0:00 / --:--</span>
        </div>
      </div>

      <!-- 3. Right: Smart Sound Control (Desktop Volume Popover + Mute; Touch/iOS Direct Mute) -->
      <div data-player-sound-wrap class="m4-player-sound-wrap ${touchMode ? 'is-touch-sound' : ''}">
        ${
          touchMode
            ? ''
            : `
          <div data-player-volume-popover class="m4-player-volume-popover" aria-label="Control de volumen">
            <input
              type="range"
              data-player-volume-slider
              min="0"
              max="1"
              step="0.02"
              value="0.9"
              aria-label="Volumen"
              class="m4-player-volume-slider"
            />
          </div>
        `
        }
        <button
          type="button"
          data-player-sound-btn
          aria-pressed="false"
          aria-label="Silenciar audio"
          title="Silenciar"
          class="m4-player-icon-btn"
        >
          <i data-player-sound-icon class="ph-thin ph-speaker-simple-high text-[1.125rem]" aria-hidden="true"></i>
        </button>
      </div>

      <!-- 4. Far Right: Close × Button -->
      <button
        type="button"
        data-player-close
        aria-label="Cerrar reproductor"
        title="Cerrar reproductor"
        class="m4-player-icon-btn m4-player-close-btn"
      >
        <i class="ph-thin ph-x text-[1.0625rem]" aria-hidden="true"></i>
      </button>
    </div>
  `;

  document.body.appendChild(dockEl);

  pillEl = dockEl.querySelector('[data-player-pill]');
  playToggleBtn = dockEl.querySelector('[data-player-toggle]');
  playIconSvg = dockEl.querySelector('[data-player-icon-play]');
  pauseIconSvg = dockEl.querySelector('[data-player-icon-pause]');
  titleEl = dockEl.querySelector('[data-player-title]');
  timeEl = dockEl.querySelector('[data-player-time]');
  scrubberEl = dockEl.querySelector('[data-player-scrubber]');
  scrubberFillEl = dockEl.querySelector('[data-player-fill]');
  scrubberThumbEl = dockEl.querySelector('[data-player-thumb]');
  soundWrapEl = dockEl.querySelector('[data-player-sound-wrap]');
  soundBtn = dockEl.querySelector('[data-player-sound-btn]');
  soundIconEl = dockEl.querySelector('[data-player-sound-icon]');
  volumePopoverEl = dockEl.querySelector('[data-player-volume-popover]');
  volumeSliderEl = dockEl.querySelector('[data-player-volume-slider]');
  closeBtn = dockEl.querySelector('[data-player-close]');

  // Play / Pause control inside pill
  playToggleBtn?.addEventListener('click', () => {
    if (!sharedAudio || !activeSongId) return;
    if (sharedAudio.paused || sharedAudio.ended) {
      resumeActiveTrack();
    } else {
      pauseActiveTrack();
    }
  });

  // Close × control inside pill
  closeBtn?.addEventListener('click', () => {
    closeAudioPlayer();
  });

  // Smart Sound button (Desktop: click toggles mute, hover/focus shows slider; Touch/iOS: direct mute toggle)
  soundBtn?.addEventListener('click', () => {
    const audio = ensureSharedAudio();
    if (audio.muted || audio.volume === 0) {
      audio.muted = false;
      if (audio.volume === 0) {
        audio.volume = lastKnownVolume > 0.05 ? lastKnownVolume : 0.85;
      }
    } else {
      if (audio.volume > 0) lastKnownVolume = audio.volume;
      audio.muted = true;
    }
    syncSoundUI();
  });

  if (volumeSliderEl instanceof HTMLInputElement) {
    volumeSliderEl.addEventListener('input', () => {
      const audio = ensureSharedAudio();
      const val = Math.max(0, Math.min(1, parseFloat(volumeSliderEl.value)));
      audio.volume = val;
      if (val > 0) {
        lastKnownVolume = val;
        audio.muted = false;
      } else {
        audio.muted = true;
      }
      syncSoundUI();
    });
  }

  // Interactive Touch & Mouse Scrubber (Pointer Events + Keyboard)
  if (scrubberEl instanceof HTMLElement) {
    const seekFromClientX = (clientX, commitToAudio = true) => {
      if (!sharedAudio || !Number.isFinite(sharedAudio.duration) || sharedAudio.duration <= 0) {
        return;
      }
      const rect = scrubberEl.getBoundingClientRect();
      if (rect.width <= 0) return;
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const nextTime = ratio * sharedAudio.duration;

      if (commitToAudio) {
        try {
          sharedAudio.currentTime = nextTime;
        } catch {
          // Ignore seek errors before metadata loads
        }
      }

      const visualState = sharedAudio.paused ? 'paused' : 'playing';
      syncPillUI(visualState, nextTime, sharedAudio.duration);
    };

    scrubberEl.addEventListener('pointerdown', (event) => {
      if (!sharedAudio || !Number.isFinite(sharedAudio.duration) || sharedAudio.duration <= 0) {
        return;
      }
      event.preventDefault();
      isScrubbing = true;
      scrubberEl.classList.add('is-scrubbing');
      try {
        scrubberEl.setPointerCapture(event.pointerId);
      } catch {
        // Ignore if pointer capture unavailable
      }
      seekFromClientX(event.clientX, true);
    });

    scrubberEl.addEventListener('pointermove', (event) => {
      if (!isScrubbing) return;
      seekFromClientX(event.clientX, true);
    });

    const endScrub = (event) => {
      if (!isScrubbing) return;
      isScrubbing = false;
      scrubberEl.classList.remove('is-scrubbing');
      try {
        if (scrubberEl.hasPointerCapture(event.pointerId)) {
          scrubberEl.releasePointerCapture(event.pointerId);
        }
      } catch {
        // Ignore
      }
      if (sharedAudio) {
        syncPillUI(sharedAudio.paused ? 'paused' : 'playing', sharedAudio.currentTime, sharedAudio.duration);
      }
    };

    scrubberEl.addEventListener('pointerup', endScrub);
    scrubberEl.addEventListener('pointercancel', endScrub);

    scrubberEl.addEventListener('keydown', (event) => {
      if (!sharedAudio || !Number.isFinite(sharedAudio.duration) || sharedAudio.duration <= 0) {
        return;
      }
      const step = Math.max(2, sharedAudio.duration * 0.08);
      if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
        event.preventDefault();
        sharedAudio.currentTime = Math.min(sharedAudio.duration, sharedAudio.currentTime + step);
        syncPillUI(sharedAudio.paused ? 'paused' : 'playing');
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
        event.preventDefault();
        sharedAudio.currentTime = Math.max(0, sharedAudio.currentTime - step);
        syncPillUI(sharedAudio.paused ? 'paused' : 'playing');
      }
    });
  }

  syncSoundUI();
}

/**
 * Opens the floating Liquid Glass pill player using a smooth FLIP morph from the origin Play button.
 * If already open, updates track metadata smoothly in place without repeating the flight.
 * @param {Record<string, any>} song
 * @param {HTMLButtonElement | null} originBtn
 */
function openOrUpdatePlayerPill(song, originBtn) {
  ensurePlayerMounted();
  if (!dockEl || !pillEl) return;

  window.clearTimeout(closePillTimer);

  const trackTitle = song?.titulo || song?.title || String(song?.id || 'Fragmento');

  if (titleEl) {
    if (isPillOpen) {
      titleEl.classList.remove('is-track-swap');
      void titleEl.offsetWidth;
      titleEl.textContent = trackTitle;
      titleEl.setAttribute('title', trackTitle);
      titleEl.classList.add('is-track-swap');
    } else {
      titleEl.textContent = trackTitle;
      titleEl.setAttribute('title', trackTitle);
    }
  }

  // Already open: keep pill docked and smoothly update track info without re-running FLIP flight
  if (isPillOpen) {
    setPlayerBodyPresence(true);
    return;
  }

  isPillOpen = true;
  dockEl.setAttribute('aria-hidden', 'false');
  dockEl.classList.add('is-open');
  pillEl.classList.remove('is-closing');
  setPlayerBodyPresence(true);

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const originRect = originBtn instanceof HTMLElement ? originBtn.getBoundingClientRect() : null;

  if (prefersReducedMotion || !originRect || originRect.width === 0) {
    pillEl.style.transition = '';
    pillEl.style.transform = '';
    pillEl.style.opacity = '';
    pillEl.classList.add('is-settled');
    return;
  }

  // FLIP: Measure final docked pill rect at resting transform
  pillEl.style.transition = 'none';
  pillEl.style.transform = 'translate3d(0, 0, 0) scale(1, 1)';
  pillEl.style.opacity = '1';
  const targetRect = pillEl.getBoundingClientRect();

  const originCx = originRect.left + originRect.width * 0.5;
  const originCy = originRect.top + originRect.height * 0.5;
  const targetCx = targetRect.left + targetRect.width * 0.5;
  const targetCy = targetRect.top + targetRect.height * 0.5;

  const dx = originCx - targetCx;
  const dy = originCy - targetCy;
  const sx = Math.max(0.22, Math.min(0.65, originRect.width / Math.max(1, targetRect.width)));
  const sy = Math.max(0.55, Math.min(0.92, originRect.height / Math.max(1, targetRect.height)));

  // Invert: position pill at the exact tapped Play button coordinates
  pillEl.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
  pillEl.style.opacity = '0.25';

  // Force layout flush before starting spring transition
  void pillEl.offsetWidth;

  // Play: spring morph smoothly into bottom-center resting dock
  window.requestAnimationFrame(() => {
    if (!pillEl || !isPillOpen) return;
    pillEl.style.transition = `transform 520ms ${RUBATO_SPRING}, opacity 300ms ${RUBATO_SPRING}`;
    pillEl.style.transform = 'translate3d(0, 0, 0) scale(1, 1)';
    pillEl.style.opacity = '1';
    pillEl.classList.add('is-settled');

    const cleanup = () => {
      if (!pillEl || !isPillOpen) return;
      pillEl.style.transition = '';
      pillEl.style.transform = '';
      pillEl.style.opacity = '';
    };

    pillEl.addEventListener('transitionend', cleanup, { once: true });
    window.setTimeout(cleanup, 580);
  });
}

/**
 * Dismisses the floating pill smoothly downward/scale and restores "Cotizar evento" position.
 */
function dismissPlayerPill() {
  if (!isPillOpen || !dockEl || !pillEl) {
    setPlayerBodyPresence(false);
    return;
  }

  isPillOpen = false;
  setPlayerBodyPresence(false);
  pillEl.style.transition = '';
  pillEl.style.transform = '';
  pillEl.style.opacity = '';
  pillEl.classList.remove('is-settled');
  pillEl.classList.add('is-closing');
  dockEl.setAttribute('aria-hidden', 'true');

  window.clearTimeout(closePillTimer);
  closePillTimer = window.setTimeout(() => {
    if (!isPillOpen && dockEl && pillEl) {
      dockEl.classList.remove('is-open');
      pillEl.classList.remove('is-closing');
    }
  }, 300);
}

/**
 * Mounts and displays the discreet 2.5s Liquid-Glass toast when an audio preview file is not uploaded yet.
 * @param {string} songTitle
 */
function showPreviewSoonToast(songTitle) {
  if (!toastEl) {
    toastEl = document.createElement('div');
    toastEl.setAttribute('role', 'status');
    toastEl.setAttribute('aria-live', 'polite');
    toastEl.setAttribute('aria-hidden', 'true');
    toastEl.className = 'm4-audio-toast liquid-glass';
    toastEl.innerHTML = `
      <i class="ph-thin ph-music-note text-base text-[var(--accent-primary)] shrink-0" aria-hidden="true"></i>
      <span data-audio-toast-text class="truncate"></span>
    `;
    document.body.appendChild(toastEl);
    toastTextEl = toastEl.querySelector('[data-audio-toast-text]');
  }

  if (toastTextEl) {
    toastTextEl.textContent = `Fragmento de «${songTitle}» próximamente`;
  }

  window.clearTimeout(toastTimer);
  toastEl.setAttribute('aria-hidden', 'false');
  toastEl.classList.add('is-visible');

  toastTimer = window.setTimeout(() => {
    if (toastEl) {
      toastEl.classList.remove('is-visible');
      toastEl.setAttribute('aria-hidden', 'true');
    }
  }, TOAST_DURATION_MS);
}

/**
 * Pauses the currently playing track while keeping the floating pill open and ready to resume.
 */
export function pauseActiveTrack() {
  stopProgressLoop();
  if (sharedAudio && !sharedAudio.paused) {
    try {
      sharedAudio.pause();
    } catch {
      // Ignore
    }
  }
  if (activeSongId) {
    syncPillUI('paused');
    syncMediaSession(activeSong, 'paused');
  }
}

/**
 * Resumes playback of the currently loaded track in the floating pill.
 */
export function resumeActiveTrack() {
  if (!sharedAudio || !activeSongId || !activeSong) return;

  window.dispatchEvent(
    new CustomEvent('m4:media-play', {
      detail: { source: 'repertoire', songId: activeSongId },
    })
  );

  try {
    const promise = sharedAudio.play();
    if (promise && typeof promise.then === 'function') {
      promise.catch(() => {
        syncPillUI('paused');
      });
    }
  } catch {
    syncPillUI('paused');
  }
}

/**
 * Completely stops playback, resets currentTime to 0, clears active Repertoire state, and closes the pill.
 */
export function closeAudioPlayer() {
  playSessionToken += 1;
  stopProgressLoop();

  if (sharedAudio) {
    sharedAudio.onerror = null;
    try {
      if (!sharedAudio.paused) {
        sharedAudio.pause();
      }
      sharedAudio.currentTime = 0;
    } catch {
      // Ignore media state errors on unloaded source
    }
  }

  if (activeSongId) {
    resolveLiveRowButtons(activeSongId).forEach((rowBtn) => {
      syncPreviewButtonUI(rowBtn, activeSong, 'idle', 0);
    });
  }

  activeSongId = null;
  activeSong = null;
  activeRowButton = null;

  syncMediaSession(null, 'none');
  dismissPlayerPill();
}

/**
 * Backwards-compatible alias for stopping & closing active audio preview.
 */
export function stopAudioPreview() {
  closeAudioPlayer();
}

/**
 * Lazily creates the single shared HTMLAudioElement (preload="none") and binds lifecycle listeners.
 * @returns {HTMLAudioElement}
 */
function ensureSharedAudio() {
  if (sharedAudio) return sharedAudio;

  const audio = new Audio();
  audio.preload = 'none';
  audio.volume = lastKnownVolume;

  audio.addEventListener('loadedmetadata', () => {
    if (!activeSongId) return;
    syncPillUI(audio.paused ? 'paused' : 'playing', audio.currentTime, audio.duration);
  });

  audio.addEventListener('playing', () => {
    if (!activeSongId) return;
    syncPillUI('playing', audio.currentTime, audio.duration);
    syncMediaSession(activeSong, 'playing');
    startProgressLoop();
  });

  audio.addEventListener('pause', () => {
    stopProgressLoop();
    if (!activeSongId) return;
    syncPillUI('paused', audio.currentTime, audio.duration);
    syncMediaSession(activeSong, 'paused');
  });

  audio.addEventListener('timeupdate', () => {
    if (!activeSongId || isScrubbing) return;
    syncPillUI(audio.paused ? 'paused' : 'playing', audio.currentTime, audio.duration);
  });

  audio.addEventListener('volumechange', () => {
    syncSoundUI();
  });

  audio.addEventListener('ended', () => {
    stopProgressLoop();
    if (!activeSongId) return;
    try {
      audio.currentTime = 0;
    } catch {
      // Ignore
    }
    syncPillUI('paused', 0, audio.duration);
    syncMediaSession(activeSong, 'paused');
  });

  sharedAudio = audio;
  return audio;
}

/**
 * Binds one-time global media exclusivity listeners so video reels or gallery lightbox
 * pause active repertoire playback cleanly.
 */
export function initAudioPreviewExclusivity() {
  if (globalListenersBound) return;
  globalListenersBound = true;

  window.addEventListener('m4:media-play', (event) => {
    if (event.detail?.source !== 'repertoire') {
      pauseActiveTrack();
    }
  });

  window.addEventListener('m4:gallery-open', () => {
    pauseActiveTrack();
  });

  window.addEventListener('pagehide', () => {
    closeAudioPlayer();
  });
}

/**
 * Toggles Play / Pause for a repertoire song preview button and orchestrates the floating Liquid Glass pill.
 * Executes audio.play() synchronously inside the user gesture for iOS Safari & Android Chrome compatibility.
 * @param {Record<string, any>} song
 * @param {HTMLButtonElement} btnEl
 */
export function toggleSongAudioPreview(song, btnEl) {
  if (!song || !(btnEl instanceof HTMLButtonElement)) return;
  initAudioPreviewExclusivity();

  const songId = String(song.id || song.code || '');
  if (!songId) return;

  // Clicking the currently loaded song toggles Play/Pause seamlessly while keeping the pill docked
  if (activeSongId === songId && sharedAudio) {
    activeRowButton = btnEl;
    if (sharedAudio.paused || sharedAudio.ended) {
      openOrUpdatePlayerPill(song, btnEl);
      resumeActiveTrack();
    } else {
      pauseActiveTrack();
    }
    return;
  }

  const previewUrl = resolveSongPreviewUrl(song);
  const title = song.titulo || song.title || songId;

  if (!previewUrl) {
    syncPreviewButtonUI(btnEl, song, 'idle', 0);
    showPreviewSoonToast(title);
    return;
  }

  // Remember previous state so if the new track's .mp3 is missing we can fail gracefully
  const prevSongId = activeSongId;
  const prevSong = activeSong;
  const wasPillAlreadyOpen = isPillOpen;

  if (prevSongId && prevSong) {
    resolveLiveRowButtons(prevSongId).forEach((prevBtn) => {
      syncPreviewButtonUI(prevBtn, prevSong, 'idle', 0);
    });
  }

  // Notify video-carousel.js to pause active playback immediately
  window.dispatchEvent(
    new CustomEvent('m4:media-play', {
      detail: { source: 'repertoire', songId },
    })
  );

  const audio = ensureSharedAudio();
  stopProgressLoop();
  playSessionToken += 1;
  const sessionToken = playSessionToken;

  activeSongId = songId;
  activeSong = song;
  activeRowButton = btnEl;

  // Launch floating pill (FLIP from btnEl if closed, or smooth update if already open)
  openOrUpdatePlayerPill(song, btnEl);
  syncPillUI('loading', 0, 0);
  syncMediaSession(song, 'playing');

  const handleUnavailable = () => {
    if (sessionToken !== playSessionToken) return;
    closeAudioPlayer();
    if (!wasPillAlreadyOpen) {
      // Ensure immediate reset on failed first load
      syncPreviewButtonUI(btnEl, song, 'idle', 0);
    }
    showPreviewSoonToast(title);
  };

  audio.onerror = () => {
    handleUnavailable();
  };

  try {
    audio.src = previewUrl;
    const playPromise = audio.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise.catch((err) => {
        if (sessionToken !== playSessionToken) return;
        // AbortError occurs naturally if user rapidly switches tracks; do not show missing-file toast
        if (err && err.name === 'AbortError') return;
        handleUnavailable();
      });
    }
  } catch {
    handleUnavailable();
  }
}
