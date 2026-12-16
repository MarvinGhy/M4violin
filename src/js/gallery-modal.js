/**
 * M4Violin — Central 5-Card Album Fan Collage & Scalable Fullscreen Lightbox
 * - Hydrates #escenarios Block 1 dynamically from site.config.json -> gallery
 * - Renders an interactive 5-card vertical fan (1 protagonist center z-30, 2 intermediate z-20,
 *   2 subtle outer z-10) backed by a warm diffused sunlight / amber-burgundy aura
 * - Seamless artistic editorial fallbacks (champagne, gold, amber, burgundy, warm) with 1px
 *   golden engraving lines and zero broken image icons or console 404 noise
 * - Scalable fullscreen Lightbox (50+ photos ready):
 *   - Album filter pills (Todos + Ceremonias, Recepciones, Galas, Retratos & Violines)
 *   - Touch swipe left/right on mobile, ArrowLeft/ArrowRight/Escape on PC
 *   - Auto-centering horizontal thumbnail strip + true lazy loading (current + prev + next)
 *   - Pauses Lenis, locks background scroll, and notifies video carousel to pause active reels
 */

import { lockBodyScroll, unlockBodyScroll } from './scroll-lock.js';

/** @type {Map<string, Promise<string | null>>} */
const imageAssetCache = new Map();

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
 * Formats 1-based index and total into 2-digit tabular strings (e.g. "03 / 11").
 * @param {number} current
 * @param {number} total
 * @returns {string}
 */
function formatCounter(current, total) {
  const padLen = Math.max(2, String(total).length);
  return `${String(current).padStart(padLen, '0')} / ${String(total).padStart(padLen, '0')}`;
}

/**
 * Probes and preloads an image URL cleanly without triggering broken-image icons
 * or SPA HTML decode errors when media files have not been uploaded yet.
 * @param {string} src
 * @returns {Promise<string | null>}
 */
function resolveRealImage(src) {
  if (!src) return Promise.resolve(null);
  if (imageAssetCache.has(src)) {
    return imageAssetCache.get(src);
  }

  const task = (async () => {
    try {
      const headRes = await fetch(src, { method: 'HEAD' });
      if (!headRes.ok && headRes.status !== 405 && headRes.status !== 501) {
        return null;
      }

      const contentType = (headRes.headers.get('content-type') || '').toLowerCase();
      // Vite dev/preview returns 200 text/html for non-existent paths via SPA fallback
      if (contentType.includes('text/html')) {
        return null;
      }
    } catch {
      return null;
    }

    return new Promise((resolve) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => resolve(img.naturalWidth > 0 ? src : null);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  })();

  imageAssetCache.set(src, task);
  return task;
}

/**
 * Returns a delicate 1px golden line-art SVG motif matched to each card tone / album mood.
 * @param {string} tone
 * @returns {string}
 */
function renderEditorialMotifSvg(tone) {
  switch (tone) {
    case 'champagne':
      // Concert arch + 4 fine violin strings
      return `
        <svg viewBox="0 0 160 220" fill="none" class="m4-art-motif" aria-hidden="true">
          <path d="M 34 188 L 34 92 C 34 56 54 34 80 34 C 106 34 126 56 126 92 L 126 188" stroke="currentColor" stroke-width="0.85" stroke-opacity="0.62" />
          <line x1="71" y1="48" x2="69" y2="182" stroke="currentColor" stroke-width="0.65" stroke-opacity="0.55" />
          <line x1="77" y1="44" x2="76" y2="182" stroke="currentColor" stroke-width="0.65" stroke-opacity="0.68" />
          <line x1="83" y1="44" x2="84" y2="182" stroke="currentColor" stroke-width="0.65" stroke-opacity="0.68" />
          <line x1="89" y1="48" x2="91" y2="182" stroke="currentColor" stroke-width="0.65" stroke-opacity="0.55" />
          <line x1="60" y1="138" x2="100" y2="138" stroke="currentColor" stroke-width="0.85" stroke-opacity="0.75" />
        </svg>
      `;
    case 'amber':
      // Sunset coastal horizon + acoustic resonance arcs
      return `
        <svg viewBox="0 0 160 220" fill="none" class="m4-art-motif" aria-hidden="true">
          <circle cx="80" cy="96" r="28" stroke="currentColor" stroke-width="0.85" stroke-opacity="0.62" />
          <path d="M 34 126 Q 80 118 126 126" stroke="currentColor" stroke-width="0.85" stroke-opacity="0.6" />
          <path d="M 44 144 Q 80 138 116 144" stroke="currentColor" stroke-width="0.7" stroke-opacity="0.45" />
          <path d="M 56 162 Q 80 158 104 162" stroke="currentColor" stroke-width="0.65" stroke-opacity="0.35" />
        </svg>
      `;
    case 'burgundy':
      // Nocturnal gala stage beam + harmonic diamond
      return `
        <svg viewBox="0 0 160 220" fill="none" class="m4-art-motif" aria-hidden="true">
          <path d="M 80 30 L 128 184 L 32 184 Z" stroke="currentColor" stroke-width="0.8" stroke-opacity="0.48" />
          <circle cx="80" cy="118" r="24" stroke="currentColor" stroke-width="0.85" stroke-opacity="0.68" />
          <line x1="80" y1="30" x2="80" y2="188" stroke="currentColor" stroke-width="0.65" stroke-opacity="0.52" />
        </svg>
      `;
    case 'gold':
      // Classic acoustic violin f-hole curve
      return `
        <svg viewBox="0 0 160 220" fill="none" class="m4-art-motif" aria-hidden="true">
          <path d="M 96 54 C 84 48 74 60 76 76 L 84 144 C 86 160 76 172 64 166" stroke="currentColor" stroke-width="1" stroke-opacity="0.7" stroke-linecap="round" />
          <circle cx="95" cy="57" r="3.2" stroke="currentColor" stroke-width="0.8" stroke-opacity="0.65" />
          <circle cx="65" cy="163" r="3.2" stroke="currentColor" stroke-width="0.8" stroke-opacity="0.65" />
          <line x1="72" y1="110" x2="88" y2="110" stroke="currentColor" stroke-width="0.85" stroke-opacity="0.65" />
        </svg>
      `;
    default:
      // Warm ivory luthier scroll & golden-ratio arcs
      return `
        <svg viewBox="0 0 160 220" fill="none" class="m4-art-motif" aria-hidden="true">
          <ellipse cx="80" cy="110" rx="38" ry="58" stroke="currentColor" stroke-width="0.8" stroke-opacity="0.52" />
          <ellipse cx="80" cy="110" rx="20" ry="34" stroke="currentColor" stroke-width="0.75" stroke-opacity="0.65" />
          <line x1="42" y1="110" x2="118" y2="110" stroke="currentColor" stroke-width="0.65" stroke-opacity="0.45" />
        </svg>
      `;
  }
}

/**
 * Maps an album ID to one of the 5 warm editorial tones for consistent visual identity.
 * @param {string} albumId
 * @param {number} index
 * @returns {'champagne' | 'amber' | 'burgundy' | 'gold' | 'warm'}
 */
function resolveAlbumTone(albumId, index = 0) {
  if (albumId === 'ceremonias') return index % 2 === 0 ? 'champagne' : 'gold';
  if (albumId === 'recepciones') return index % 2 === 0 ? 'amber' : 'warm';
  if (albumId === 'galas') return 'burgundy';
  if (albumId === 'instrumentos') return index % 2 === 0 ? 'gold' : 'warm';
  const tones = ['champagne', 'gold', 'amber', 'burgundy', 'warm'];
  return tones[index % tones.length];
}

/**
 * Normalizes featuredStack into exact 5-card fan order:
 * [0: back-left, 1: mid-left, 2: center protagonist, 3: mid-right, 4: back-right]
 * @param {Array<Record<string, any>>} rawStack
 * @returns {Array<Record<string, any>>}
 */
function normalizeFanCards(rawStack) {
  const defaults = [
    { src: '/media/img/galeria/stack-1.webp', alt: 'Violín clásico en ceremonia', tone: 'gold' },
    { src: '/media/img/galeria/stack-2.webp', alt: 'Recepción al atardecer', tone: 'amber' },
    {
      src: '/media/img/galeria/stack-hero.webp',
      alt: 'M4Violin en escenario',
      tone: 'champagne',
      isCenter: true,
    },
    {
      src: '/media/img/galeria/stack-4.webp',
      alt: 'Gala nocturna con violín eléctrico',
      tone: 'burgundy',
    },
    { src: '/media/img/galeria/stack-5.webp', alt: 'Violín clásico acústico', tone: 'warm' },
  ];

  if (!Array.isArray(rawStack) || rawStack.length === 0) {
    return defaults;
  }

  const items = rawStack.slice(0, 5);
  while (items.length < 5) {
    items.push(defaults[items.length]);
  }

  // Ensure any item explicitly marked isCenter sits at slot index 2
  const centerIdx = items.findIndex((item) => item?.isCenter === true);
  if (centerIdx !== -1 && centerIdx !== 2) {
    const [centerItem] = items.splice(centerIdx, 1);
    items.splice(2, 0, centerItem);
  }

  return items;
}

/**
 * Initializes the Central 5-Card Album Fan Collage and mounts the Scalable Fullscreen Lightbox.
 * @param {Record<string, any> | null} siteConfig
 */
export function initGalleryModal(siteConfig) {
  const galleryConfig = siteConfig?.gallery ?? {};
  const albums = Array.isArray(galleryConfig.albums) ? galleryConfig.albums : [];

  // Flatten all album photos with metadata for "Todos" and individual album filtering
  const allPhotos = [];
  albums.forEach((album) => {
    const photos = Array.isArray(album?.photos) ? album.photos : [];
    photos.forEach((photo, idx) => {
      if (!photo?.src) return;
      allPhotos.push({
        id: `${album.id}-${idx}`,
        src: photo.src,
        title: photo.title || album.name || 'M4Violin en vivo',
        albumId: album.id,
        albumName: album.name,
        tone: resolveAlbumTone(album.id, idx),
      });
    });
  });

  // Hydrate header copy and dynamic stats in #escenarios
  const eyebrowEl = document.querySelector('[data-gallery-eyebrow]');
  const titleEl = document.querySelector('[data-gallery-title]');
  const subtitleEl = document.querySelector('[data-gallery-subtitle]');
  const ctaLabelEl = document.querySelector('[data-gallery-cta-label]');
  const metaCountEl = document.querySelector('[data-gallery-meta-count]');
  const fanStageEl = document.querySelector('[data-gallery-fan]');
  const openTriggers = Array.from(document.querySelectorAll('[data-gallery-open]'));

  if (eyebrowEl && galleryConfig.eyebrow) eyebrowEl.textContent = galleryConfig.eyebrow;
  if (titleEl && galleryConfig.title) titleEl.textContent = galleryConfig.title;
  if (subtitleEl && galleryConfig.subtitle) subtitleEl.textContent = galleryConfig.subtitle;
  if (ctaLabelEl && galleryConfig.ctaLabel) ctaLabelEl.textContent = galleryConfig.ctaLabel;

  if (metaCountEl) {
    const photoTotal = allPhotos.length;
    const albumTotal = albums.length;
    metaCountEl.textContent = `${photoTotal} ${
      photoTotal === 1 ? 'fotografía' : 'fotografías'
    } · ${albumTotal} ${albumTotal === 1 ? 'álbum' : 'álbumes'}`;
  }

  // 1. Render 5-Card Vertical Fan Collage
  const fanCards = normalizeFanCards(galleryConfig.featuredStack);
  const slotNames = ['outer-left', 'mid-left', 'center', 'mid-right', 'outer-right'];

  if (fanStageEl) {
    fanStageEl.innerHTML = fanCards
      .map((card, idx) => {
        const slot = slotNames[idx];
        const tone = card.tone || 'champagne';
        const isCenter = idx === 2;

        return `
          <div
            data-fan-card="${idx}"
            data-fan-slot="${slot}"
            data-tone="${escapeHtml(tone)}"
            class="m4-fan-card"
          >
            <div class="m4-fan-card-fallback" aria-hidden="true">
              <span class="m4-fan-card-hairline"></span>
              ${renderEditorialMotifSvg(tone)}
              ${
                isCenter
                  ? `
                <div class="m4-fan-center-caption">
                  <span class="m4-fan-center-kicker">M4Violin</span>
                  <span class="m4-fan-center-title">${escapeHtml(card.alt || 'Escenario en vivo')}</span>
                </div>
              `
                  : ''
              }
            </div>
            <img
              data-fan-img
              alt="${escapeHtml(card.alt || 'Fotografía de M4Violin en vivo')}"
              decoding="async"
              class="m4-fan-card-img is-loading"
            />
          </div>
        `;
      })
      .join('');

    // Probe & hydrate real fan stack images when available in /public/media/img/galeria/
    const fanImgEls = Array.from(fanStageEl.querySelectorAll('[data-fan-img]'));
    fanCards.forEach((card, idx) => {
      const imgEl = fanImgEls[idx];
      if (!(imgEl instanceof HTMLImageElement) || !card?.src) return;

      resolveRealImage(card.src).then((validSrc) => {
        if (!validSrc) return;
        imgEl.src = validSrc;
        imgEl.classList.remove('is-loading');
        imgEl.classList.add('is-loaded');
        imgEl.closest('.m4-fan-card')?.classList.add('has-real-photo');
      });
    });

    // Subtle specular flare response on pointer move across fan container (desktop fine pointer)
    const fanWrap = fanStageEl.closest('[data-gallery-fan-wrap]');
    if (fanWrap instanceof HTMLElement && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      fanWrap.addEventListener(
        'pointermove',
        (e) => {
          const rect = fanWrap.getBoundingClientRect();
          const relX = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
          const relY = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
          fanWrap.style.setProperty('--aura-shift-x', `${(relX * 18).toFixed(1)}px`);
          fanWrap.style.setProperty('--aura-shift-y', `${(relY * 12).toFixed(1)}px`);
        },
        { passive: true }
      );

      fanWrap.addEventListener(
        'pointerleave',
        () => {
          fanWrap.style.setProperty('--aura-shift-x', '0px');
          fanWrap.style.setProperty('--aura-shift-y', '0px');
        },
        { passive: true }
      );
    }
  }

  if (allPhotos.length === 0) return;

  // 2. Mount Fullscreen Scalable Lightbox Modal
  const modalRoot = document.createElement('div');
  modalRoot.id = 'm4-gallery-lightbox';
  modalRoot.setAttribute('role', 'dialog');
  modalRoot.setAttribute('aria-modal', 'true');
  modalRoot.setAttribute('aria-hidden', 'true');
  modalRoot.setAttribute('aria-labelledby', 'm4-gallery-lightbox-title');
  modalRoot.setAttribute('data-lenis-prevent', '');
  modalRoot.className = 'm4-lightbox';

  const filterPillsHtml = [
    { id: 'all', name: 'Todos', count: allPhotos.length },
    ...albums.map((a) => ({
      id: a.id,
      name: a.name,
      count: Array.isArray(a.photos) ? a.photos.length : 0,
    })),
  ]
    .map(
      (pill) => `
      <button
        type="button"
        data-lb-album="${escapeHtml(pill.id)}"
        aria-pressed="${pill.id === 'all' ? 'true' : 'false'}"
        class="m4-lb-pill ${pill.id === 'all' ? 'is-active' : ''}"
      >
        <span>${escapeHtml(pill.name)}</span>
        <span class="m4-lb-pill-count tabular-nums">${pill.count}</span>
      </button>
    `
    )
    .join('');

  modalRoot.innerHTML = `
    <div data-lb-backdrop class="m4-lightbox-backdrop"></div>

    <div class="m4-lightbox-shell">
      <!-- Top Bar: Horizontal Scrollable Album Pills + Close Button -->
      <header class="m4-lightbox-topbar">
        <h2 id="m4-gallery-lightbox-title" class="sr-only">
          Galería fotográfica de álbumes en vivo — M4Violin
        </h2>

        <div
          data-lb-albums
          data-lenis-prevent
          role="group"
          aria-label="Filtrar fotografías por álbum"
          class="m4-lb-pills-scroll"
        >
          ${filterPillsHtml}
        </div>

        <button
          type="button"
          data-lb-close
          aria-label="Cerrar galería fotográfica"
          class="m4-lb-close-btn"
        >
          <i class="ph-thin ph-x text-xl" aria-hidden="true"></i>
        </button>
      </header>

      <!-- Main Stage: Prev Arrow + Swipeable High-Res Frame + Next Arrow -->
      <div data-lb-stage-area class="m4-lightbox-stage">
        <button
          type="button"
          data-lb-prev
          aria-label="Fotografía anterior"
          class="m4-lb-nav-btn m4-lb-nav-prev"
        >
          <i class="ph-thin ph-caret-left text-2xl" aria-hidden="true"></i>
        </button>

        <figure data-lb-viewport class="m4-lb-figure">
          <div data-lb-frame data-tone="champagne" class="m4-lb-media-frame">
            <!-- Artistic Editorial Plate Fallback (always crisp if .webp is not yet uploaded) -->
            <div data-lb-fallback class="m4-lb-fallback" aria-hidden="true">
              <span class="m4-lb-fallback-hairline"></span>
              <div data-lb-fallback-motif class="m4-lb-fallback-motif-wrap"></div>
              <div class="m4-lb-fallback-meta">
                <span data-lb-fallback-album class="type-micro text-[var(--plate-ink)]"></span>
                <p data-lb-fallback-title class="font-editorial text-lg sm:text-xl text-[var(--plate-title)] mt-1.5 px-4 text-center text-balance"></p>
                <span class="m4-lb-fallback-badge">Archivo visual · Próximamente</span>
              </div>
            </div>

            <!-- Lazy High-Res Photo -->
            <img
              data-lb-main-img
              alt=""
              decoding="async"
              class="m4-lb-main-img is-hidden"
            />
          </div>

          <!-- Concise Caption: Brief Title + Album Tag + Tabular Counter -->
          <figcaption class="m4-lb-caption">
            <div class="min-w-0 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3">
              <p data-lb-title class="font-editorial text-base sm:text-lg text-[var(--text-primary)] truncate"></p>
              <span class="hidden sm:inline text-[var(--accent-primary)]/45" aria-hidden="true">·</span>
              <span data-lb-album-tag class="text-xs tracking-[0.06em] uppercase text-[var(--accent-primary)]"></span>
            </div>
            <span data-lb-counter aria-live="polite" class="m4-lb-counter tabular-nums">01 / 11</span>
          </figcaption>
        </figure>

        <button
          type="button"
          data-lb-next
          aria-label="Fotografía siguiente"
          class="m4-lb-nav-btn m4-lb-nav-next"
        >
          <i class="ph-thin ph-caret-right text-2xl" aria-hidden="true"></i>
        </button>
      </div>

      <!-- Bottom Compact Auto-Centering Thumbnail Strip (Scalable to 50+ Photos) -->
      <footer class="m4-lightbox-thumbs-bar">
        <div
          data-lb-thumbs
          data-lenis-prevent
          role="listbox"
          aria-label="Miniaturas del álbum activo"
          class="m4-lb-thumbs-scroll"
        ></div>
      </footer>
    </div>
  `;

  document.body.appendChild(modalRoot);

  // DOM References inside Lightbox
  const backdropEl = modalRoot.querySelector('[data-lb-backdrop]');
  const closeBtn = modalRoot.querySelector('[data-lb-close]');
  const albumsBar = modalRoot.querySelector('[data-lb-albums]');
  const stageArea = modalRoot.querySelector('[data-lb-stage-area]');
  const viewportEl = modalRoot.querySelector('[data-lb-viewport]');
  const frameEl = modalRoot.querySelector('[data-lb-frame]');
  const mainImgEl = modalRoot.querySelector('[data-lb-main-img]');
  const fallbackMotifEl = modalRoot.querySelector('[data-lb-fallback-motif]');
  const fallbackAlbumEl = modalRoot.querySelector('[data-lb-fallback-album]');
  const fallbackTitleEl = modalRoot.querySelector('[data-lb-fallback-title]');
  const captionTitleEl = modalRoot.querySelector('[data-lb-title]');
  const captionAlbumEl = modalRoot.querySelector('[data-lb-album-tag]');
  const counterEl = modalRoot.querySelector('[data-lb-counter]');
  const prevBtn = modalRoot.querySelector('[data-lb-prev]');
  const nextBtn = modalRoot.querySelector('[data-lb-next]');
  const thumbsContainer = modalRoot.querySelector('[data-lb-thumbs]');

  let isOpen = false;
  let activeAlbumId = 'all';
  let filteredPhotos = allPhotos.slice();
  let activeIndex = 0;
  let renderToken = 0;
  let lastFocusedEl = null;
  let thumbObserver = null;

  /**
   * Lazily observes visible thumbnails in the strip so even 50+ photos load smoothly on scroll.
   */
  function setupThumbnailObserver() {
    if (thumbObserver) {
      thumbObserver.disconnect();
    }

    if (typeof IntersectionObserver !== 'function' || !thumbsContainer) return;

    thumbObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const btn = entry.target;
          thumbObserver?.unobserve(btn);

          const src = btn.getAttribute('data-thumb-src');
          const img = btn.querySelector('img');
          if (!src || !(img instanceof HTMLImageElement)) return;

          resolveRealImage(src).then((validSrc) => {
            if (!validSrc) return;
            img.src = validSrc;
            img.classList.remove('is-hidden');
          });
        });
      },
      {
        root: thumbsContainer,
        rootMargin: '80px',
        threshold: 0.05,
      }
    );
  }

  /**
   * Renders the compact horizontal thumbnail strip for the currently filtered album.
   */
  function renderThumbnails() {
    if (!thumbsContainer) return;

    setupThumbnailObserver();

    thumbsContainer.innerHTML = filteredPhotos
      .map(
        (photo, idx) => `
        <button
          type="button"
          role="option"
          aria-selected="${idx === activeIndex ? 'true' : 'false'}"
          aria-label="Ver fotografía ${idx + 1}: ${escapeHtml(photo.title)}"
          data-lb-thumb="${idx}"
          data-thumb-src="${escapeHtml(photo.src)}"
          data-tone="${escapeHtml(photo.tone)}"
          class="m4-lb-thumb ${idx === activeIndex ? 'is-active' : ''}"
        >
          <span class="m4-lb-thumb-num tabular-nums" aria-hidden="true">${String(idx + 1).padStart(2, '0')}</span>
          <img alt="" decoding="async" class="m4-lb-thumb-img is-hidden" />
        </button>
      `
      )
      .join('');

    thumbsContainer.querySelectorAll('[data-lb-thumb]').forEach((btn) => {
      if (thumbObserver) {
        thumbObserver.observe(btn);
      } else {
        const src = btn.getAttribute('data-thumb-src');
        const img = btn.querySelector('img');
        if (src && img instanceof HTMLImageElement) {
          resolveRealImage(src).then((validSrc) => {
            if (validSrc) {
              img.src = validSrc;
              img.classList.remove('is-hidden');
            }
          });
        }
      }
    });
  }

  /**
   * Smoothly scrolls the horizontal thumbnail strip to keep the active photo centered.
   * @param {boolean} [instant=false]
   */
  function centerActiveThumbnail(instant = false) {
    if (!thumbsContainer) return;
    const activeThumb = thumbsContainer.querySelector(`[data-lb-thumb="${activeIndex}"]`);
    if (!(activeThumb instanceof HTMLElement)) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const containerWidth = thumbsContainer.clientWidth;
    const targetLeft =
      activeThumb.offsetLeft - containerWidth * 0.5 + activeThumb.offsetWidth * 0.5;

    thumbsContainer.scrollTo({
      left: Math.max(0, targetLeft),
      behavior: instant || prefersReducedMotion ? 'auto' : 'smooth',
    });
  }

  /**
   * Preloads the active photo plus its immediate neighbors (next & previous) for instant swipe.
   * @param {number} centerIdx
   */
  function preloadNeighbors(centerIdx) {
    const total = filteredPhotos.length;
    if (total === 0) return;

    const indices = new Set([
      centerIdx,
      (centerIdx + 1) % total,
      (centerIdx - 1 + total) % total,
    ]);

    indices.forEach((idx) => {
      const item = filteredPhotos[idx];
      if (item?.src) {
        resolveRealImage(item.src);
      }
    });
  }

  /**
   * Updates the main viewer photo, editorial fallback plate, caption, counter, and active thumbnail.
   * @param {number} nextIndex
   * @param {{ direction?: -1 | 0 | 1, instantThumb?: boolean }} [opts]
   */
  function showSlide(nextIndex, { direction = 0, instantThumb = false } = {}) {
    const total = filteredPhotos.length;
    if (total === 0) return;

    activeIndex = ((nextIndex % total) + total) % total;
    const photo = filteredPhotos[activeIndex];
    renderToken += 1;
    const currentToken = renderToken;

    // Update subtle directional transition on frame
    if (frameEl instanceof HTMLElement) {
      frameEl.setAttribute('data-tone', photo.tone);
      const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!prefersReduced && direction !== 0) {
        frameEl.classList.remove('is-slide-next', 'is-slide-prev');
        void frameEl.offsetWidth;
        frameEl.classList.add(direction > 0 ? 'is-slide-next' : 'is-slide-prev');
      }
    }

    // Update fallback editorial plate immediately (zero flicker)
    if (fallbackMotifEl) fallbackMotifEl.innerHTML = renderEditorialMotifSvg(photo.tone);
    if (fallbackAlbumEl) fallbackAlbumEl.textContent = photo.albumName;
    if (fallbackTitleEl) fallbackTitleEl.textContent = photo.title;

    // Update caption & counter
    if (captionTitleEl) captionTitleEl.textContent = photo.title;
    if (captionAlbumEl) captionAlbumEl.textContent = photo.albumName;
    if (counterEl) counterEl.textContent = formatCounter(activeIndex + 1, total);

    // Toggle Prev/Next visibility when album has 1 photo
    const hasMultiple = total > 1;
    if (prevBtn instanceof HTMLButtonElement) prevBtn.disabled = !hasMultiple;
    if (nextBtn instanceof HTMLButtonElement) nextBtn.disabled = !hasMultiple;

    // Sync active thumbnail highlight
    if (thumbsContainer) {
      thumbsContainer.querySelectorAll('[data-lb-thumb]').forEach((btn, idx) => {
        const selected = idx === activeIndex;
        btn.classList.toggle('is-active', selected);
        btn.setAttribute('aria-selected', String(selected));
      });
      centerActiveThumbnail(instantThumb);
    }

    // Lazy load active high-res photo + neighbors
    if (mainImgEl instanceof HTMLImageElement) {
      mainImgEl.classList.add('is-hidden');
      mainImgEl.alt = `${photo.title} — ${photo.albumName}`;

      resolveRealImage(photo.src).then((validSrc) => {
        if (currentToken !== renderToken) return;
        if (validSrc) {
          mainImgEl.src = validSrc;
          mainImgEl.classList.remove('is-hidden');
          frameEl?.classList.add('has-real-photo');
        } else {
          mainImgEl.removeAttribute('src');
          frameEl?.classList.remove('has-real-photo');
        }
      });
    }

    preloadNeighbors(activeIndex);
  }

  /**
   * Switches active album filter ('all' or specific album ID).
   * @param {string} albumId
   */
  function selectAlbum(albumId) {
    activeAlbumId = albumId;
    filteredPhotos =
      albumId === 'all'
        ? allPhotos.slice()
        : allPhotos.filter((item) => item.albumId === albumId);

    if (filteredPhotos.length === 0) {
      filteredPhotos = allPhotos.slice();
      activeAlbumId = 'all';
    }

    // Sync top pill states and center active pill horizontally
    if (albumsBar) {
      albumsBar.querySelectorAll('[data-lb-album]').forEach((pill) => {
        const isCurrent = pill.getAttribute('data-lb-album') === activeAlbumId;
        pill.classList.toggle('is-active', isCurrent);
        pill.setAttribute('aria-pressed', String(isCurrent));
        if (isCurrent && pill instanceof HTMLElement) {
          const targetLeft =
            pill.offsetLeft - albumsBar.clientWidth * 0.5 + pill.offsetWidth * 0.5;
          albumsBar.scrollTo({
            left: Math.max(0, targetLeft),
            behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
              ? 'auto'
              : 'smooth',
          });
        }
      });
    }

    activeIndex = 0;
    renderThumbnails();
    showSlide(0, { direction: 0, instantThumb: true });
  }

  /**
   * Opens or closes the fullscreen gallery modal cleanly.
   * @param {boolean} open
   * @param {{ initialIndex?: number, albumId?: string }} [options]
   */
  function setModalOpen(open, { initialIndex = 0, albumId } = {}) {
    if (isOpen === open) return;
    isOpen = open;

    modalRoot.setAttribute('aria-hidden', String(!open));
    modalRoot.classList.toggle('is-open', open);

    if (open) {
      lastFocusedEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;

      // Notify video carousel to pause any active video reel immediately
      window.dispatchEvent(new CustomEvent('m4:gallery-open'));

      document.body.classList.add('is-modal-open');
      lockBodyScroll('gallery-lightbox');

      if (albumId && albumId !== activeAlbumId) {
        selectAlbum(albumId);
      } else if (!thumbsContainer?.children.length) {
        // True lazy mount: thumbnails & images are initialized only on first open
        renderThumbnails();
        showSlide(initialIndex, { direction: 0, instantThumb: true });
      } else {
        showSlide(initialIndex, { direction: 0, instantThumb: true });
      }

      window.setTimeout(() => {
        closeBtn?.focus();
      }, 40);
    } else {
      document.body.classList.remove('is-modal-open');
      unlockBodyScroll('gallery-lightbox');
      if (lastFocusedEl && typeof lastFocusedEl.focus === 'function') {
        lastFocusedEl.focus();
      }
    }
  }

  // Bind triggers: clicking or pressing Enter/Space on the 5-card fan OR "Explorar álbumes" opens lightbox
  openTriggers.forEach((trigger) => {
    trigger.addEventListener('click', (event) => {
      // If user clicked a specific fan card, map subtly to a matching starting slide
      const cardEl =
        event.target instanceof Element ? event.target.closest('[data-fan-card]') : null;
      let startIdx = 0;
      if (cardEl && activeAlbumId === 'all') {
        const slotIdx = Number(cardEl.getAttribute('data-fan-card') || '2');
        // Center card (2) opens at photo 01; side cards open corresponding album moods
        const mappedIndices = [0, 3, 0, 6, 9];
        startIdx = Math.min(mappedIndices[slotIdx] ?? 0, Math.max(0, allPhotos.length - 1));
      }
      setModalOpen(true, { initialIndex: startIdx });
    });

    if (trigger.tagName !== 'BUTTON') {
      trigger.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          setModalOpen(true, { initialIndex: 0 });
        }
      });
    }
  });

  // Lightbox button interactions
  closeBtn?.addEventListener('click', () => setModalOpen(false));
  backdropEl?.addEventListener('click', () => setModalOpen(false));

  // Clicking empty margin around the photo frame also closes cleanly
  stageArea?.addEventListener('click', (event) => {
    if (event.target === stageArea) {
      setModalOpen(false);
    }
  });

  prevBtn?.addEventListener('click', () => {
    showSlide(activeIndex - 1, { direction: -1 });
  });

  nextBtn?.addEventListener('click', () => {
    showSlide(activeIndex + 1, { direction: 1 });
  });

  albumsBar?.addEventListener('click', (event) => {
    const pill = event.target instanceof Element ? event.target.closest('[data-lb-album]') : null;
    if (!pill) return;
    const nextAlbumId = pill.getAttribute('data-lb-album');
    if (nextAlbumId && nextAlbumId !== activeAlbumId) {
      selectAlbum(nextAlbumId);
    }
  });

  thumbsContainer?.addEventListener('click', (event) => {
    const thumb = event.target instanceof Element ? event.target.closest('[data-lb-thumb]') : null;
    if (!thumb) return;
    const idx = Number(thumb.getAttribute('data-lb-thumb'));
    if (Number.isFinite(idx) && idx !== activeIndex) {
      showSlide(idx, { direction: idx > activeIndex ? 1 : -1 });
    }
  });

  // Prevent iOS Safari background rubber-band drag behind the open album lightbox
  // while preserving horizontal scroll on album filter pills & thumbnail strip
  modalRoot.addEventListener(
    'touchmove',
    (event) => {
      if (!isOpen) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target && target.closest('.m4-lb-pills-scroll, .m4-lb-thumbs-scroll')) {
        return;
      }
      event.preventDefault();
    },
    { passive: false }
  );

  // Mobile Touch Swipe Left / Right inside photo viewport
  if (viewportEl instanceof HTMLElement) {
    let touchStartX = 0;
    let touchStartY = 0;
    let swiping = false;

    viewportEl.addEventListener(
      'touchstart',
      (e) => {
        if (e.touches.length !== 1) return;
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
        swiping = true;
      },
      { passive: true }
    );

    viewportEl.addEventListener(
      'touchend',
      (e) => {
        if (!swiping || e.changedTouches.length === 0) return;
        swiping = false;

        const dx = e.changedTouches[0].clientX - touchStartX;
        const dy = e.changedTouches[0].clientY - touchStartY;

        if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.2) {
          if (dx < 0) {
            showSlide(activeIndex + 1, { direction: 1 });
          } else {
            showSlide(activeIndex - 1, { direction: -1 });
          }
        }
      },
      { passive: true }
    );
  }

  // Keyboard navigation: Escape, ArrowLeft, ArrowRight, Home, End + Tab Focus Trap
  window.addEventListener('keydown', (event) => {
    if (!isOpen) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      setModalOpen(false);
      return;
    }

    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      showSlide(activeIndex - 1, { direction: -1 });
      return;
    }

    if (event.key === 'ArrowRight') {
      event.preventDefault();
      showSlide(activeIndex + 1, { direction: 1 });
      return;
    }

    if (event.key === 'Home') {
      event.preventDefault();
      showSlide(0, { direction: -1 });
      return;
    }

    if (event.key === 'End') {
      event.preventDefault();
      showSlide(filteredPhotos.length - 1, { direction: 1 });
      return;
    }

    if (event.key === 'Tab') {
      const focusables = Array.from(
        modalRoot.querySelectorAll('button:not(:disabled)')
      ).filter((el) => el instanceof HTMLElement && el.offsetParent !== null);

      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  });

  // Prevent stuck scroll-lock across mobile bfcache transitions
  window.addEventListener('pagehide', () => {
    if (isOpen) {
      setModalOpen(false);
    }
  });
}
