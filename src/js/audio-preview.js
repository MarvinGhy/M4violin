/**
 * M4Violin — Lightweight On-Demand Repertoire Audio Preview Engine
 * - Zero initial network payload (preload="none"; single shared HTMLAudioElement created on first tap)
 * - Automatic convention: uses song.preview (or song.demo), falling back to /media/audio/previews/${code}.mp3
 * - Real-time 60fps 1.5px circular SVG progress ring driven by currentTime / duration
 * - Global audio exclusivity via CustomEvent('m4:media-play', { detail: { source: 'repertoire' } })
 * - Discreet 2.5s Liquid-Glass toast fallback ("Fragmento de «{title}» próximamente") when .mp3 is not yet uploaded
 */

const TOAST_DURATION_MS = 2500;

/** @type {HTMLAudioElement | null} */
let sharedAudio = null;

/** @type {string | null} */
let activeSongId = null;

/** @type {Record<string, any> | null} */
let activeSong = null;

/** @type {HTMLButtonElement | null} */
let activeButton = null;

let playSessionToken = 0;
let progressRafId = 0;
let toastEl = null;
let toastTextEl = null;
let toastTimer = 0;
let globalListenersBound = false;

/**
 * Resolves the scalable preview MP3 path for a song without requiring extra code when uploading files.
 * @param {Record<string, any>} song
 * @returns {string}
 */
export function resolveSongPreviewUrl(song) {
  if (typeof song?.preview === 'string' && song.preview.trim()) {
    return song.preview.trim();
  }
  if (typeof song?.demo === 'string' && song.demo.trim()) {
    return song.demo.trim();
  }
  const code = String(song?.code || song?.id || '').trim();
  return code ? `/media/audio/previews/${code}.mp3` : '';
}

/**
 * Returns whether the given song ID is currently playing or loading.
 * @param {string} songId
 * @returns {boolean}
 */
export function isSongPreviewActive(songId) {
  return Boolean(activeSongId && activeSongId === songId);
}

/**
 * Updates a preview button's visual classes, icon, SVG progress variable, and ARIA attributes.
 * @param {HTMLButtonElement | null} btn
 * @param {Record<string, any> | null} song
 * @param {'idle' | 'loading' | 'playing'} state
 * @param {number} [progress=0]
 */
export function syncPreviewButtonUI(btn, song, state = 'idle', progress = 0) {
  if (!(btn instanceof HTMLButtonElement)) return;

  const title = song?.titulo || song?.title || 'esta pieza';
  const isLoading = state === 'loading';
  const isPlaying = state === 'playing';
  const clamped = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));

  btn.classList.toggle('is-loading', isLoading);
  btn.classList.toggle('is-playing', isPlaying);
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
 * Cancels the active requestAnimationFrame progress loop.
 */
function stopProgressLoop() {
  if (progressRafId) {
    window.cancelAnimationFrame(progressRafId);
    progressRafId = 0;
  }
}

/**
 * Continuously updates the 1.5px SVG progress ring while audio is actively playing.
 */
function startProgressLoop() {
  stopProgressLoop();

  const tick = () => {
    if (!sharedAudio || sharedAudio.paused || sharedAudio.ended || !activeButton) {
      progressRafId = 0;
      return;
    }

    const dur = sharedAudio.duration;
    const cur = sharedAudio.currentTime;
    const ratio = Number.isFinite(dur) && dur > 0 ? Math.min(1, Math.max(0, cur / dur)) : 0;

    syncPreviewButtonUI(activeButton, activeSong, 'playing', ratio);
    progressRafId = window.requestAnimationFrame(tick);
  };

  progressRafId = window.requestAnimationFrame(tick);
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
 * Stops any active repertoire preview immediately and resets its button UI to Play.
 */
export function stopAudioPreview() {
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

  if (activeButton) {
    syncPreviewButtonUI(activeButton, activeSong, 'idle', 0);
  }

  activeSongId = null;
  activeSong = null;
  activeButton = null;
}

/**
 * Lazily creates the single shared HTMLAudioElement (preload="none") and binds lifecycle listeners.
 * @returns {HTMLAudioElement}
 */
function ensureSharedAudio() {
  if (sharedAudio) return sharedAudio;

  const audio = new Audio();
  audio.preload = 'none';

  audio.addEventListener('playing', () => {
    if (!activeButton || !activeSongId) return;
    syncPreviewButtonUI(activeButton, activeSong, 'playing', 0);
    startProgressLoop();
  });

  audio.addEventListener('timeupdate', () => {
    if (!activeButton || !activeSongId || audio.paused) return;
    const dur = audio.duration;
    if (Number.isFinite(dur) && dur > 0) {
      const ratio = Math.min(1, Math.max(0, audio.currentTime / dur));
      activeButton.style.setProperty('--audio-progress', ratio.toFixed(4));
    }
  });

  audio.addEventListener('ended', () => {
    stopAudioPreview();
  });

  sharedAudio = audio;
  return audio;
}

/**
 * Binds one-time global media exclusivity listeners so video reels, gallery lightbox,
 * or tab backgrounding cleanly pause active repertoire audio.
 */
export function initAudioPreviewExclusivity() {
  if (globalListenersBound) return;
  globalListenersBound = true;

  window.addEventListener('m4:media-play', (event) => {
    if (event.detail?.source !== 'repertoire') {
      stopAudioPreview();
    }
  });

  window.addEventListener('m4:gallery-open', () => {
    stopAudioPreview();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stopAudioPreview();
    }
  });

  window.addEventListener('pagehide', () => {
    stopAudioPreview();
  });
}

/**
 * Toggles Play / Pause for a given repertoire song preview button.
 * Executes audio.play() synchronously inside user gesture for iOS Safari & Android Chrome compatibility.
 * @param {Record<string, any>} song
 * @param {HTMLButtonElement} btnEl
 */
export function toggleSongAudioPreview(song, btnEl) {
  if (!song || !(btnEl instanceof HTMLButtonElement)) return;
  initAudioPreviewExclusivity();

  const songId = String(song.id || song.code || '');
  if (!songId) return;

  // Toggle off if this exact song is already active (playing or loading)
  if (activeSongId === songId) {
    stopAudioPreview();
    return;
  }

  // Stop any previous repertoire preview first
  if (activeSongId) {
    stopAudioPreview();
  }

  const previewUrl = resolveSongPreviewUrl(song);
  const title = song.titulo || song.title || songId;

  if (!previewUrl) {
    syncPreviewButtonUI(btnEl, song, 'idle', 0);
    showPreviewSoonToast(title);
    return;
  }

  // Notify video-carousel.js (and any other media surface) to pause active playback immediately
  window.dispatchEvent(
    new CustomEvent('m4:media-play', {
      detail: { source: 'repertoire', songId },
    })
  );

  const audio = ensureSharedAudio();
  playSessionToken += 1;
  const sessionToken = playSessionToken;

  activeSongId = songId;
  activeSong = song;
  activeButton = btnEl;

  syncPreviewButtonUI(btnEl, song, 'loading', 0);

  const handleUnavailable = () => {
    if (sessionToken !== playSessionToken) return;
    stopAudioPreview();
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
