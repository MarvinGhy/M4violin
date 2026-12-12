/**
 * M4Violin — Direct Vertical Video Reels Carousel (#escenarios Block 2)
 * - Hydrates vertical 9:16 video cards dynamically from site.config.json -> videoReels
 * - Native CSS scroll-snap-type: x mandatory (~1.2 cards on mobile, 3–3.5 cards on desktop)
 * - Editorial minimalist overlay controls:
 *   - Translucent glass central Play/Pause button
 *   - Discreet Sound/Mute button (ph-speaker-simple-high / ph-speaker-simple-slash)
 *   - Title, venue & instrument tag ("Violín Acústico" / "Violín Eléctrico")
 * - Single-video orchestrator:
 *   - Playing one reel automatically pauses any other active reel
 *   - IntersectionObserver pauses any video scrolling out of viewport
 *   - Pauses immediately if Gallery Lightbox opens (m4:gallery-open) or tab backgrounds
 * - Clean editorial cover fallback + discreet "Video en vivo próximamente" notice
 *   with zero ugly native controls and zero console errors when .mp4/.webp files are pending
 */

/** @type {Map<string, Promise<boolean>>} */
const mediaProbeCache = new Map();

/**
 * Escapes HTML special characters safely.
 * @param {string} value
 * @returns {string}
 */
function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Formats 1-based counter into 2-digit tabular text (e.g. "01 / 04").
 * @param {number} current
 * @param {number} total
 * @returns {string}
 */
function formatCounter(current, total) {
  const pad = Math.max(2, String(total).length);
  return `${String(current).padStart(pad, '0')} / ${String(total).padStart(pad, '0')}`;
}

/**
 * Probes whether a static video or poster file actually exists on disk without triggering
 * browser media decode console errors or SPA HTML fallback false-positives.
 * @param {string} url
 * @param {'video/' | 'image/'} expectedPrefix
 * @returns {Promise<boolean>}
 */
function probeMediaExists(url, expectedPrefix) {
  if (!url) return Promise.resolve(false);
  const cacheKey = `${expectedPrefix}:${url}`;
  if (mediaProbeCache.has(cacheKey)) {
    return mediaProbeCache.get(cacheKey);
  }

  const task = (async () => {
    try {
      const res = await fetch(url, { method: 'HEAD' });
      if (res.status === 405 || res.status === 501) {
        return true;
      }
      if (!res.ok) {
        return false;
      }
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (ct.includes('text/html')) {
        return false;
      }
      if (!ct || ct.startsWith(expectedPrefix) || ct.includes('octet-stream')) {
        return true;
      }
      return false;
    } catch {
      return false;
    }
  })();

  mediaProbeCache.set(cacheKey, task);
  return task;
}

/**
 * Selects a warm editorial tone & delicate 1px golden SVG artwork tailored to each reel's tag.
 * @param {string} tag
 * @param {number} idx
 * @returns {{ tone: string, svg: string }}
 */
function resolveReelCoverArt(tag = '', idx = 0) {
  const normalized = tag.toLowerCase();

  if (normalized.includes('eléctrico') || normalized.includes('electrico')) {
    return {
      tone: 'burgundy',
      svg: `
        <svg viewBox="0 0 180 300" fill="none" class="m4-reel-cover-svg" aria-hidden="true">
          <path d="M 90 36 L 122 146 L 96 176 L 116 254 L 90 232 L 64 254 L 84 176 L 58 146 Z" stroke="currentColor" stroke-width="0.85" stroke-opacity="0.58" />
          <line x1="86" y1="42" x2="85" y2="236" stroke="currentColor" stroke-width="0.65" stroke-opacity="0.65" />
          <line x1="90" y1="38" x2="90" y2="238" stroke="currentColor" stroke-width="0.65" stroke-opacity="0.75" />
          <line x1="94" y1="42" x2="95" y2="236" stroke="currentColor" stroke-width="0.65" stroke-opacity="0.65" />
          <circle cx="90" cy="150" r="36" stroke="currentColor" stroke-width="0.75" stroke-opacity="0.38" />
        </svg>
      `,
    };
  }

  if (normalized.includes('acústico') || normalized.includes('acustico')) {
    return {
      tone: 'champagne',
      svg: `
        <svg viewBox="0 0 180 300" fill="none" class="m4-reel-cover-svg" aria-hidden="true">
          <path d="M 84 96 C 64 98 50 118 53 142 C 55 158 67 166 71 174 C 74 182 68 194 58 202 C 45 212 40 236 46 258 C 52 280 70 292 90 292 C 110 292 128 280 134 258 C 140 236 135 212 122 202 C 112 194 106 182 109 174 C 113 166 125 158 127 142 C 130 118 116 98 96 96" stroke="currentColor" stroke-width="0.9" stroke-opacity="0.62" stroke-linecap="round" />
          <line x1="85" y1="34" x2="84" y2="246" stroke="currentColor" stroke-width="0.6" stroke-opacity="0.62" />
          <line x1="89" y1="34" x2="88" y2="246" stroke="currentColor" stroke-width="0.6" stroke-opacity="0.72" />
          <line x1="92" y1="34" x2="92" y2="246" stroke="currentColor" stroke-width="0.6" stroke-opacity="0.72" />
          <line x1="95" y1="34" x2="96" y2="246" stroke="currentColor" stroke-width="0.6" stroke-opacity="0.62" />
          <line x1="76" y1="204" x2="104" y2="204" stroke="currentColor" stroke-width="0.85" stroke-opacity="0.72" />
        </svg>
      `,
    };
  }

  const fallbackTones = ['amber', 'gold', 'warm'];
  const tone = fallbackTones[idx % fallbackTones.length];
  return {
    tone,
    svg: `
      <svg viewBox="0 0 180 300" fill="none" class="m4-reel-cover-svg" aria-hidden="true">
        <circle cx="90" cy="148" r="46" stroke="currentColor" stroke-width="0.8" stroke-opacity="0.48" />
        <circle cx="90" cy="148" r="26" stroke="currentColor" stroke-width="0.75" stroke-opacity="0.64" />
        <path d="M 38 148 Q 64 122 90 148 T 142 148" stroke="currentColor" stroke-width="0.85" stroke-opacity="0.68" />
        <line x1="90" y1="56" x2="90" y2="240" stroke="currentColor" stroke-width="0.6" stroke-opacity="0.4" />
      </svg>
    `,
  };
}

/**
 * Initializes the direct vertical video reels carousel and single-active-video controller.
 * @param {Record<string, any> | null} siteConfig
 */
export function initVideoCarousel(siteConfig) {
  const trackEl = document.querySelector('[data-reels-track]');
  if (!(trackEl instanceof HTMLElement)) return;

  const prevBtn = document.querySelector('[data-reels-prev]');
  const nextBtn = document.querySelector('[data-reels-next]');
  const counterEl = document.querySelector('[data-reels-counter]');

  const reels = Array.isArray(siteConfig?.videoReels) && siteConfig.videoReels.length > 0
    ? siteConfig.videoReels
    : [
        {
          id: 'reel-1',
          title: 'Entrada Nupcial en Vivo',
          venue: 'Ceremonia · Ciudad del Carmen',
          tag: 'Violín Acústico',
          src: '/media/video/reel-1.mp4',
          poster: '/media/img/poster-reel-1.webp',
        },
        {
          id: 'reel-2',
          title: 'Atmósfera de Cóctel',
          venue: 'Recepción al Atardecer',
          tag: 'Pop & Cine',
          src: '/media/video/reel-2.mp4',
          poster: '/media/img/poster-reel-2.webp',
        },
        {
          id: 'reel-3',
          title: 'Momento de Gala Nocturna',
          venue: 'Salón de Eventos · Gala',
          tag: 'Violín Eléctrico',
          src: '/media/video/reel-3.mp4',
          poster: '/media/img/poster-reel-3.webp',
        },
        {
          id: 'reel-4',
          title: 'Velada Privada',
          venue: 'Celebración Exclusiva',
          tag: 'Repertorio a Medida',
          src: '/media/video/reel-4.mp4',
          poster: '/media/img/poster-reel-4.webp',
        },
      ];

  // Render vertical 9:16 cards
  trackEl.innerHTML = reels
    .map((reel, idx) => {
      const { tone, svg } = resolveReelCoverArt(reel.tag, idx);

      return `
        <article
          data-reel-card="${idx}"
          data-reel-id="${escapeHtml(reel.id || `reel-${idx + 1}`)}"
          data-reel-src="${escapeHtml(reel.src || '')}"
          data-reel-poster="${escapeHtml(reel.poster || '')}"
          data-tone="${escapeHtml(tone)}"
          class="m4-reel-card spotlight-card"
        >
          <!-- Artistic Vertical Cover Fallback (1px golden inner frame, zero broken poster) -->
          <div data-reel-cover class="m4-reel-cover" aria-hidden="true">
            <span class="m4-reel-cover-frame"></span>
            ${svg}
          </div>

          <!-- Optional Real Poster Layer (fades in smoothly when poster .webp exists) -->
          <img
            data-reel-poster-img
            alt=""
            aria-hidden="true"
            decoding="async"
            class="m4-reel-poster-img is-hidden"
          />

          <!-- Native HTML5 Video (strictly playsinline, preload="none", muted, loop, no ugly native controls) -->
          <video
            data-reel-video
            playsinline
            webkit-playsinline
            preload="none"
            muted
            loop
            class="m4-reel-video"
          ></video>

          <!-- Editorial Vignette Scrim for Guaranteed WCAG AA Text Contrast -->
          <div class="m4-reel-scrim" aria-hidden="true"></div>

          <!-- Top Row: Violin / Format Tag + Discreet Sound/Mute Toggle -->
          <div class="m4-reel-topbar">
            <span class="m4-reel-tag">
              ${escapeHtml(reel.tag || 'En vivo')}
            </span>

            <button
              type="button"
              data-reel-mute-btn
              aria-label="Activar sonido"
              aria-pressed="false"
              class="m4-reel-mute-btn"
            >
              <i data-reel-mute-icon class="ph-thin ph-speaker-simple-slash text-lg" aria-hidden="true"></i>
            </button>
          </div>

          <!-- Center Control: Translucent Glass Play / Pause + Discreet Pending Notice -->
          <div class="m4-reel-center-controls">
            <button
              type="button"
              data-reel-play-btn
              aria-label="Reproducir video: ${escapeHtml(reel.title)}"
              class="m4-reel-play-btn"
            >
              <i data-reel-play-icon class="ph-thin ph-play text-2xl" aria-hidden="true"></i>
            </button>

            <p
              data-reel-soon
              role="status"
              aria-live="polite"
              class="m4-reel-soon-notice"
            >
              Video en vivo próximamente
            </p>
          </div>

          <!-- Bottom Editorial Metadata: Title + Venue -->
          <div class="m4-reel-footer">
            <h4 class="m4-reel-title font-editorial">
              ${escapeHtml(reel.title)}
            </h4>
            <p class="m4-reel-venue">
              ${escapeHtml(reel.venue)}
            </p>
          </div>
        </article>
      `;
    })
    .join('');

  const cardEls = Array.from(trackEl.querySelectorAll('[data-reel-card]')).filter(
    (el) => el instanceof HTMLElement
  );

  /** @type {Array<{ card: HTMLElement, video: HTMLVideoElement, playBtn: HTMLButtonElement | null, playIcon: HTMLElement | null, muteBtn: HTMLButtonElement | null, muteIcon: HTMLElement | null, soonEl: HTMLElement | null, posterImg: HTMLImageElement | null, src: string, poster: string, title: string, srcAttached: boolean, unavailable: boolean, userMutedPref: boolean | null, soonTimer: number }>} */
  const controllers = cardEls.map((card, idx) => {
    const reel = reels[idx] || {};
    const video = card.querySelector('[data-reel-video]');
    const playBtn = card.querySelector('[data-reel-play-btn]');
    const playIcon = card.querySelector('[data-reel-play-icon]');
    const muteBtn = card.querySelector('[data-reel-mute-btn]');
    const muteIcon = card.querySelector('[data-reel-mute-icon]');
    const soonEl = card.querySelector('[data-reel-soon]');
    const posterImg = card.querySelector('[data-reel-poster-img]');

    const state = {
      card,
      video,
      playBtn,
      playIcon,
      muteBtn,
      muteIcon,
      soonEl,
      posterImg,
      src: reel.src || '',
      poster: reel.poster || '',
      title: reel.title || `Video ${idx + 1}`,
      srcAttached: false,
      unavailable: false,
      userMutedPref: null,
      soonTimer: 0,
    };

    // Probe poster image quietly so real posters appear automatically without 404/broken icons
    if (state.poster && posterImg instanceof HTMLImageElement) {
      probeMediaExists(state.poster, 'image/').then((exists) => {
        if (!exists) return;
        const loader = new Image();
        loader.decoding = 'async';
        loader.onload = () => {
          if (loader.naturalWidth > 0) {
            posterImg.src = state.poster;
            posterImg.classList.remove('is-hidden');
            if (video instanceof HTMLVideoElement) {
              video.poster = state.poster;
            }
          }
        };
        loader.src = state.poster;
      });
    }

    return state;
  });

  /**
   * Synchronizes Play/Pause and Mute/Unmute button icons & ARIA labels for a reel card.
   * @param {typeof controllers[number]} item
   */
  function syncCardControlsUI(item) {
    const isPlaying =
      item.video instanceof HTMLVideoElement && !item.video.paused && !item.video.ended;
    const isMuted = item.video instanceof HTMLVideoElement ? item.video.muted : true;

    item.card.classList.toggle('is-playing', isPlaying);

    if (item.playIcon) {
      item.playIcon.classList.toggle('ph-play', !isPlaying);
      item.playIcon.classList.toggle('ph-pause', isPlaying);
    }

    if (item.playBtn) {
      item.playBtn.setAttribute(
        'aria-label',
        `${isPlaying ? 'Pausar' : 'Reproducir'} video: ${item.title}`
      );
    }

    if (item.muteIcon) {
      item.muteIcon.classList.toggle('ph-speaker-simple-slash', isMuted);
      item.muteIcon.classList.toggle('ph-speaker-simple-high', !isMuted);
    }

    if (item.muteBtn) {
      item.muteBtn.classList.toggle('is-unmuted', !isMuted);
      item.muteBtn.setAttribute('aria-pressed', String(!isMuted));
      item.muteBtn.setAttribute('aria-label', isMuted ? 'Activar sonido' : 'Silenciar');
    }
  }

  /**
   * Displays the discreet "Video en vivo próximamente" glass notice cleanly.
   * @param {typeof controllers[number]} item
   */
  function showComingSoonNotice(item) {
    if (!item.soonEl) return;
    window.clearTimeout(item.soonTimer);
    item.card.classList.add('is-showing-soon');
    item.soonTimer = window.setTimeout(() => {
      item.card.classList.remove('is-showing-soon');
    }, 3200);
  }

  /**
   * Enforces strict audio exclusivity: silences all reels except the target reel
   * and synchronizes their mute button UI immediately.
   * @param {typeof controllers[number] | null} [exceptItem]
   */
  function muteAllReels(exceptItem = null) {
    controllers.forEach((other) => {
      if (other !== exceptItem && other.video instanceof HTMLVideoElement) {
        if (!other.video.muted) {
          other.video.muted = true;
        }
        syncCardControlsUI(other);
      }
    });
  }

  /**
   * Pauses a single reel cleanly.
   * @param {typeof controllers[number]} item
   */
  function pauseReel(item) {
    if (item.video instanceof HTMLVideoElement && !item.video.paused) {
      item.video.pause();
    }
    syncCardControlsUI(item);
  }

  /**
   * Pauses (and mutes) all other reels across the carousel so only one video plays or emits sound.
   * @param {typeof controllers[number] | null} [exceptItem]
   */
  function pauseAllReels(exceptItem = null) {
    controllers.forEach((item) => {
      if (item !== exceptItem) {
        if (item.video instanceof HTMLVideoElement && !item.video.muted) {
          item.video.muted = true;
        }
        pauseReel(item);
      }
    });
  }

  /**
   * Toggles Play / Pause on a specific reel with lazy source attachment and fallback check.
   * @param {typeof controllers[number]} item
   */
  async function toggleReelPlayback(item) {
    if (!(item.video instanceof HTMLVideoElement)) return;

    // If currently playing, pause immediately
    if (!item.video.paused && !item.video.ended) {
      pauseReel(item);
      return;
    }

    // Pause and silence any other active reel (and repertoire audio preview) before starting this one
    pauseAllReels(item);
    window.dispatchEvent(
      new CustomEvent('m4:media-play', {
        detail: { source: 'video', reelId: item.card.dataset.reelId || '' },
      })
    );

    if (item.unavailable || !item.src) {
      item.video.muted = true;
      syncCardControlsUI(item);
      showComingSoonNotice(item);
      return;
    }

    if (!item.srcAttached) {
      const exists = await probeMediaExists(item.src, 'video/');
      if (!exists) {
        item.unavailable = true;
        item.video.muted = true;
        syncCardControlsUI(item);
        showComingSoonNotice(item);
        return;
      }

      item.video.src = item.src;
      item.srcAttached = true;

      item.video.addEventListener(
        'error',
        () => {
          item.unavailable = true;
          item.video.muted = true;
          item.video.removeAttribute('src');
          item.video.load();
          syncCardControlsUI(item);
          showComingSoonNotice(item);
        },
        { once: true }
      );
    }

    // On direct user play gesture, unmute unless user explicitly muted this reel
    const targetMuted = item.userMutedPref === null ? false : item.userMutedPref;
    if (!targetMuted) {
      muteAllReels(item);
    }
    item.video.muted = targetMuted;

    try {
      await item.video.play();
      item.card.classList.remove('is-showing-soon');
      syncCardControlsUI(item);
    } catch {
      // Fallback to muted playback if browser autoplay policy requires it
      try {
        item.video.muted = true;
        await item.video.play();
        item.card.classList.remove('is-showing-soon');
        syncCardControlsUI(item);
      } catch {
        item.unavailable = true;
        item.video.muted = true;
        syncCardControlsUI(item);
        showComingSoonNotice(item);
      }
    }
  }

  // Bind Play/Pause, Sound/Mute, and Card Tap handlers
  controllers.forEach((item, idx) => {
    item.playBtn?.addEventListener('click', (event) => {
      event.stopPropagation();
      setActiveCarouselCounter(idx);
      toggleReelPlayback(item);
    });

    item.muteBtn?.addEventListener('click', (event) => {
      event.stopPropagation();
      if (!(item.video instanceof HTMLVideoElement)) return;

      if (item.unavailable) {
        item.video.muted = true;
        syncCardControlsUI(item);
        showComingSoonNotice(item);
        return;
      }

      const nextMuted = !item.video.muted;
      item.userMutedPref = nextMuted;

      if (!nextMuted) {
        // Exclusive audio: silence every other reel and active repertoire preview before unmuting
        muteAllReels(item);
        window.dispatchEvent(
          new CustomEvent('m4:media-play', {
            detail: { source: 'video', reelId: item.card.dataset.reelId || '' },
          })
        );
      }

      item.video.muted = nextMuted;
      syncCardControlsUI(item);

      // If user taps unmute on a paused card, start playing it seamlessly
      if (!nextMuted && item.video.paused) {
        setActiveCarouselCounter(idx);
        toggleReelPlayback(item);
      }
    });

    // Allow clicking directly on the video surface to toggle Play/Pause
    item.card.addEventListener('click', (event) => {
      if (
        event.target instanceof Element &&
        event.target.closest('button')
      ) {
        return;
      }
      setActiveCarouselCounter(idx);
      toggleReelPlayback(item);
    });

    item.video?.addEventListener('play', () => {
      pauseAllReels(item);
      if (!item.video.muted) {
        muteAllReels(item);
      }
      window.dispatchEvent(
        new CustomEvent('m4:media-play', {
          detail: { source: 'video', reelId: item.card.dataset.reelId || '' },
        })
      );
      syncCardControlsUI(item);
    });

    item.video?.addEventListener('pause', () => {
      syncCardControlsUI(item);
    });

    item.video?.addEventListener('volumechange', () => {
      if (!item.video.muted) {
        muteAllReels(item);
        window.dispatchEvent(
          new CustomEvent('m4:media-play', {
            detail: { source: 'video', reelId: item.card.dataset.reelId || '' },
          })
        );
      }
      syncCardControlsUI(item);
    });
  });

  // Pause any video that scrolls out of view (vertical page scroll or horizontal carousel pan)
  if (typeof IntersectionObserver === 'function') {
    const visibilityObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) {
            const found = controllers.find((c) => c.card === entry.target);
            if (found) {
              pauseReel(found);
            }
          }
        });
      },
      { threshold: 0.35 }
    );

    controllers.forEach((item) => visibilityObserver.observe(item.card));
  }

  // Pause active video immediately if user plays a repertoire audio preview, opens Gallery Lightbox, or switches tab
  window.addEventListener('m4:media-play', (event) => {
    if (event.detail?.source !== 'video') {
      pauseAllReels();
    }
  });
  window.addEventListener('m4:gallery-open', () => pauseAllReels());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      pauseAllReels();
    }
  });

  // Carousel Scroll Position, Desktop Prev/Next Arrows & Counter (01 / 04)
  let activeCounterIdx = 0;

  function setActiveCarouselCounter(idx) {
    const total = controllers.length;
    if (total === 0) return;
    activeCounterIdx = Math.max(0, Math.min(total - 1, idx));
    if (counterEl) {
      counterEl.textContent = formatCounter(activeCounterIdx + 1, total);
    }
  }

  function getCardStride() {
    if (cardEls.length < 2) {
      return cardEls[0]?.offsetWidth || 280;
    }
    return Math.max(160, cardEls[1].offsetLeft - cardEls[0].offsetLeft);
  }

  function syncCarouselNavState() {
    const total = controllers.length;
    if (total === 0) return;

    const maxScroll = Math.max(0, trackEl.scrollWidth - trackEl.clientWidth);
    const currentScroll = Math.max(0, trackEl.scrollLeft);

    if (prevBtn instanceof HTMLButtonElement) {
      prevBtn.disabled = currentScroll <= 6;
    }
    if (nextBtn instanceof HTMLButtonElement) {
      nextBtn.disabled = maxScroll <= 6 || currentScroll >= maxScroll - 6;
    }

    if (maxScroll > 12) {
      const ratio = Math.min(1, Math.max(0, currentScroll / maxScroll));
      const computedIdx = Math.round(ratio * (total - 1));
      setActiveCarouselCounter(computedIdx);
    }
  }

  let scrollRaf = 0;
  trackEl.addEventListener(
    'scroll',
    () => {
      if (!scrollRaf) {
        scrollRaf = window.requestAnimationFrame(() => {
          scrollRaf = 0;
          syncCarouselNavState();
        });
      }
    },
    { passive: true }
  );

  window.addEventListener('resize', syncCarouselNavState, { passive: true });

  prevBtn?.addEventListener('click', () => {
    const stride = getCardStride();
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    trackEl.scrollBy({
      left: -stride,
      behavior: prefersReduced ? 'auto' : 'smooth',
    });
  });

  nextBtn?.addEventListener('click', () => {
    const stride = getCardStride();
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    trackEl.scrollBy({
      left: stride,
      behavior: prefersReduced ? 'auto' : 'smooth',
    });
  });

  // Initial counter & button state
  setActiveCarouselCounter(0);
  window.requestAnimationFrame(syncCarouselNavState);
}
