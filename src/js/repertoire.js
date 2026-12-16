/**
 * M4Violin — Clean Featured Repertoire Showcase + Large Apple Liquid Glass Full-Catalog Modal
 * - Main page (#repertorio): Displays ONLY the 6 curated most famous/featured works with
 *   Play (floating pill player) + Add/Remove controls, followed by the protagonist
 *   Liquid Glass button "Ver repertorio completo · +113 piezas"
 * - Full-Catalog Apple Modal (#m4-repertoire-modal):
 *   - Fixed/sticky header with always-visible × close button, accent-insensitive real-time search,
 *     Apple scrollable Genre pills, and Event Moment pills — all 3 combinable simultaneously
 *   - Strict iOS-safe background scroll lock (scroll-lock.js) + internal list scrolling only
 *   - Full compatibility with the global floating pill audio player (pill z-index > modal z-index)
 *   - Synchronized selection & audio preview state between main showcase and full modal
 */

import {
  hydratePlaylistStore,
  hasSong,
  toggleSong,
  getSelectedIds,
} from './playlist-store.js';
import {
  initAudioPreviewExclusivity,
  toggleSongAudioPreview,
  getActiveAudioState,
  syncPreviewButtonUI,
  hasValidSongAudioUrl,
} from './audio-preview.js';
import { lockBodyScroll, unlockBodyScroll } from './scroll-lock.js';

const REPERTOIRE_URL = '/data/repertorio.json';
const LOCK_ID = 'repertoire-modal';

/**
 * Curated 6 most iconic cross-genre works featured directly on the main page
 * (Classical, Romantic Bolero, Luis Miguel, Modern Pop, Cinema, Spanish Classic).
 */
const CURATED_FEATURED_IDS = ['C01', 'B01', 'L01', 'P01', 'S01', 'R02'];

let cachedRepertoire = null;

/**
 * Strips diacritics and lowercases text for instant accent-free search ("canon" == "Cánon").
 * @param {string} value
 * @returns {string}
 */
function normalizeText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Escapes text for safe HTML attribute/content injection.
 * @param {string} str
 * @returns {string}
 */
function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Loads /data/repertorio.json with memory caching.
 * @returns {Promise<Record<string, any>>}
 */
export async function loadRepertoireData() {
  if (cachedRepertoire) return cachedRepertoire;

  const response = await fetch(REPERTOIRE_URL, {
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) {
    throw new Error(`Error al cargar repertorio.json (${response.status})`);
  }

  const data = await response.json();
  cachedRepertoire = data;
  return data;
}

/**
 * Creates a clean editorial <li> row element for a song (used in both featured showcase and full modal).
 * @param {Record<string, any>} song
 * @param {{ isModalRow?: boolean, enableAudioPreviews?: boolean }} [opts]
 * @returns {HTMLLIElement}
 */
function buildSongRowElement(song, { isModalRow = false, enableAudioPreviews = false } = {}) {
  const canPlayPreview = enableAudioPreviews && hasValidSongAudioUrl(song);

  const li = document.createElement('li');
  const baseClass = isModalRow
    ? 'repertoire-row repertoire-row--modal'
    : 'repertoire-row spotlight-card';
  li.className = canPlayPreview ? baseClass : `${baseClass} repertoire-row--no-preview`;
  li.dataset.songId = song.id;

  const safeId = escapeHtml(song.id);
  const safeTitle = escapeHtml(song.titulo);
  const safeArtist = escapeHtml(song.artista);

  const previewButtonHtml = canPlayPreview
    ? `
        <button
          type="button"
          data-rep-preview-btn="${safeId}"
          aria-pressed="false"
          aria-label="Escuchar fragmento de ${safeTitle}"
          title="Escuchar fragmento"
          class="repertoire-preview-btn"
        >
          <svg class="repertoire-preview-ring" viewBox="0 0 44 44" aria-hidden="true">
            <circle
              class="repertoire-preview-ring-progress"
              cx="22"
              cy="22"
              r="20.5"
              fill="none"
              stroke-width="1.5"
            />
          </svg>
          <i data-preview-icon class="ph-thin ph-play text-base" aria-hidden="true"></i>
        </button>
      `
    : '';

  li.innerHTML = `
    <div class="repertoire-row-inner">
      <div class="repertoire-code-col">
        <span class="repertoire-code tabular-nums">${safeId}</span>
      </div>

      <div class="repertoire-main-col">
        <h3 class="repertoire-title" title="${safeTitle}">${safeTitle}</h3>
        <p class="repertoire-artist" title="${safeArtist}">${safeArtist}</p>
      </div>

      <div class="repertoire-action-col">
        ${previewButtonHtml}

        <button
          type="button"
          data-rep-toggle-btn="${safeId}"
          data-toggle-song="${safeId}"
          aria-pressed="false"
          class="repertoire-toggle-btn"
        >
          <i data-toggle-icon class="ph-thin ph-plus text-lg" aria-hidden="true"></i>
        </button>
      </div>
    </div>
  `;

  if (canPlayPreview) {
    const previewBtn = li.querySelector('[data-rep-preview-btn]');
    if (previewBtn instanceof HTMLButtonElement) {
      previewBtn.addEventListener('click', (event) => {
        event.stopPropagation();
        toggleSongAudioPreview(song, previewBtn);
      });

      // Hydrate current active playback state if this song is already loaded in the floating pill
      const activeAudio = getActiveAudioState();
      if (activeAudio.songId === song.id) {
        syncPreviewButtonUI(previewBtn, song, activeAudio.state, activeAudio.progress);
      }
    }
  }

  return li;
}

/**
 * Updates visual & ARIA selection state on a single song row.
 * @param {HTMLLIElement} li
 * @param {Record<string, any>} song
 * @param {boolean} selected
 */
function syncRowSelectionState(li, song, selected) {
  li.classList.toggle('is-selected', selected);

  const btn = li.querySelector('[data-rep-toggle-btn]');
  const icon = li.querySelector('[data-toggle-icon]');

  if (btn) {
    btn.setAttribute('aria-pressed', String(selected));
    btn.setAttribute(
      'aria-label',
      selected
        ? `Quitar ${song.titulo} de ${song.artista} de tu programa`
        : `Agregar ${song.titulo} de ${song.artista} a tu programa`
    );
    btn.setAttribute(
      'title',
      selected ? 'Quitar de tu programa' : 'Agregar a tu programa'
    );
  }

  if (icon) {
    icon.classList.toggle('ph-plus', !selected);
    icon.classList.toggle('ph-check', selected);
  }
}

/**
 * Attaches clean delegated playlist-toggle click handling onto a song <ul> list.
 * @param {HTMLElement} listEl
 */
function bindSongListSelectionClicks(listEl) {
  listEl.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;

    // Never toggle playlist selection when tapping the Audio Preview button
    if (target.closest('[data-rep-preview-btn]')) {
      return;
    }

    const row = target.closest('.repertoire-row');
    if (!row) return;

    const tappedToggleBtn = Boolean(target.closest('[data-rep-toggle-btn]'));
    if (!tappedToggleBtn) {
      const selection = window.getSelection?.();
      if (
        selection &&
        selection.toString().trim().length > 0 &&
        selection.anchorNode &&
        row.contains(selection.anchorNode)
      ) {
        return;
      }
    }

    const songId = row.getAttribute('data-song-id');
    if (!songId) return;

    toggleSong(songId);
  });
}

/**
 * Initializes the #repertorio featured showcase and mounts the Apple Liquid Glass full-catalog modal.
 * @param {Record<string, any> | null} [siteConfig]
 */
export async function initRepertoire(siteConfig = null) {
  const section = document.getElementById('repertorio');
  if (!section) return;

  const enableAudioPreviews = siteConfig?.enableAudioPreviews === true;
  if (enableAudioPreviews) {
    initAudioPreviewExclusivity();
  }

  const featuredListEl = section.querySelector('[data-rep-featured-list]');
  const openModalBtn = section.querySelector('[data-rep-open-modal]');
  const totalBadgeEl = section.querySelector('[data-rep-total-badge]');
  const sharedBanner = section.querySelector('[data-rep-shared-banner]');
  const sharedText = section.querySelector('[data-rep-shared-text]');
  const sharedOpenBtn = section.querySelector('[data-rep-shared-open]');
  const sharedDismissBtn = section.querySelector('[data-rep-shared-dismiss]');
  const errorEl = section.querySelector('[data-rep-error]');

  if (!featuredListEl) return;

  let data;
  try {
    data = await loadRepertoireData();
  } catch (error) {
    console.error('[M4Violin Repertorio] No se pudo cargar el catálogo:', error);
    if (errorEl) {
      errorEl.textContent =
        'No fue posible cargar el catálogo interactivo en este momento. Puedes cotizar directamente desde el botón de WhatsApp.';
      errorEl.classList.remove('hidden');
    }
    return;
  }

  const momentosList = Array.isArray(data.momentos) ? data.momentos : [];
  const generosList = Array.isArray(data.generos) ? data.generos : [];
  const momentLabelById = new Map(momentosList.map((m) => [m.id, m.label]));

  const rawVisibleSongs = (Array.isArray(data.canciones) ? data.canciones : []).filter(
    (song) => song && song.visible !== false
  );

  // Order catalog cleanly: 6 curated iconic openers -> remaining featured round-robin -> full catalog
  const rawById = new Map(rawVisibleSongs.map((s) => [s.id, s]));
  const orderedSongs = [];
  const usedIds = new Set();

  for (const id of CURATED_FEATURED_IDS) {
    const match = rawById.get(id);
    if (match && !usedIds.has(match.id)) {
      orderedSongs.push(match);
      usedIds.add(match.id);
    }
  }

  const remainingFeatured = rawVisibleSongs.filter(
    (s) => s.destacada === true && !usedIds.has(s.id)
  );
  const featuredByGenre = new Map();
  for (const song of remainingFeatured) {
    const g = song.genero || 'Otros';
    if (!featuredByGenre.has(g)) featuredByGenre.set(g, []);
    featuredByGenre.get(g).push(song);
  }
  let addedInPass = true;
  while (addedInPass) {
    addedInPass = false;
    for (const queue of featuredByGenre.values()) {
      if (queue.length > 0) {
        const nextSong = queue.shift();
        orderedSongs.push(nextSong);
        usedIds.add(nextSong.id);
        addedInPass = true;
      }
    }
  }

  for (const song of rawVisibleSongs) {
    if (!usedIds.has(song.id)) {
      orderedSongs.push(song);
      usedIds.add(song.id);
    }
  }

  // Ensure every song has coherent moments fallback if any future entry omits them
  const allSongs = orderedSongs.map((song) => {
    const momentos =
      Array.isArray(song.momentos) && song.momentos.length > 0
        ? song.momentos
        : ['coctel'];
    const momentLabels = momentos.map((mId) => momentLabelById.get(mId) || mId);

    return {
      ...song,
      momentos,
      _momentLabels: momentLabels,
      _searchIndex: normalizeText(
        `${song.id} ${song.titulo} ${song.artista} ${song.genero} ${momentLabels.join(' ')}`
      ),
    };
  });

  const songMap = new Map(allSongs.map((s) => [s.id, s]));
  const totalCount = allSongs.length;

  if (totalBadgeEl) {
    totalBadgeEl.textContent = `+${totalCount} piezas`;
  }

  // Hydrate centralized playlist store (?p=... takes priority over localStorage)
  const { ids: initialSelectedIds, loadedFromSharedUrl } = hydratePlaylistStore(rawVisibleSongs);

  if (loadedFromSharedUrl && initialSelectedIds.length > 0 && sharedBanner && sharedText) {
    const count = initialSelectedIds.length;
    sharedText.textContent = `Programa compartido cargado · ${count} ${
      count === 1 ? 'pieza seleccionada' : 'piezas seleccionadas'
    }`;
    sharedBanner.classList.remove('hidden');
  }

  sharedOpenBtn?.addEventListener('click', () => {
    window.dispatchEvent(new CustomEvent('m4:open-program-drawer'));
  });

  sharedDismissBtn?.addEventListener('click', () => {
    sharedBanner?.classList.add('hidden');
  });

  // =========================================================================
  // 1. MAIN PAGE SHOWCASE: Render ONLY the 6 most iconic / featured songs
  // =========================================================================
  const featuredSongs = allSongs.slice(0, CURATED_FEATURED_IDS.length);
  /** @type {Map<string, HTMLLIElement>} */
  const featuredRowMap = new Map();

  const featuredFrag = document.createDocumentFragment();
  for (const song of featuredSongs) {
    const row = buildSongRowElement(song, { isModalRow: false, enableAudioPreviews });
    syncRowSelectionState(row, song, hasSong(song.id));
    featuredRowMap.set(song.id, row);
    featuredFrag.appendChild(row);
  }
  featuredListEl.replaceChildren(featuredFrag);
  bindSongListSelectionClicks(featuredListEl);

  // =========================================================================
  // 2. LARGE APPLE LIQUID GLASS MODAL FOR "Ver repertorio completo"
  // =========================================================================
  const modalRoot = document.createElement('div');
  modalRoot.id = 'm4-repertoire-modal';
  modalRoot.className = 'm4-rep-modal';
  modalRoot.setAttribute('role', 'dialog');
  modalRoot.setAttribute('aria-modal', 'true');
  modalRoot.setAttribute('aria-hidden', 'true');
  modalRoot.setAttribute('aria-labelledby', 'm4-rep-modal-title');
  modalRoot.setAttribute('data-lenis-prevent', '');

  const genreChipsHtml = ['all', ...generosList]
    .map((g) => {
      const label = g === 'all' ? 'Todos' : g;
      const active = g === 'all';
      return `
        <button
          type="button"
          data-rep-modal-genre="${escapeHtml(g)}"
          aria-pressed="${active ? 'true' : 'false'}"
          class="m4-rep-chip ${active ? 'is-active' : ''}"
        >
          ${escapeHtml(label)}
        </button>
      `;
    })
    .join('');

  const momentChipsHtml = [{ id: 'all', label: 'Todos los momentos' }, ...momentosList]
    .map((m) => {
      const active = m.id === 'all';
      return `
        <button
          type="button"
          data-rep-modal-moment="${escapeHtml(m.id)}"
          aria-pressed="${active ? 'true' : 'false'}"
          class="m4-rep-chip m4-rep-chip--moment ${active ? 'is-active' : ''}"
        >
          ${escapeHtml(m.label)}
        </button>
      `;
    })
    .join('');

  modalRoot.innerHTML = `
    <div data-rep-modal-backdrop class="m4-rep-modal-backdrop"></div>

    <div class="m4-rep-modal-card">
      <!-- Fixed Sticky Modal Header: Title, Always-Visible ×, Search + Genre + Moment -->
      <header class="m4-rep-modal-header">
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <h2 id="m4-rep-modal-title" class="font-editorial font-normal text-2xl sm:text-[1.75rem] leading-tight tracking-[-0.02em] text-[var(--text-primary)]">
              Repertorio completo
            </h2>
            <div class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-secondary)]">
              <p data-rep-modal-counter aria-live="polite" class="tabular-nums">
                Mostrando ${totalCount} de ${totalCount} obras
              </p>
              <button
                type="button"
                data-rep-modal-reset
                class="hidden inline-flex items-center gap-1 font-medium text-[var(--accent-primary)] hover:underline cursor-pointer"
              >
                <i class="ph-thin ph-x text-xs" aria-hidden="true"></i>
                <span>Limpiar filtros</span>
              </button>
            </div>
          </div>

          <button
            type="button"
            data-rep-modal-close
            aria-label="Cerrar repertorio completo"
            title="Cerrar"
            class="m4-rep-modal-close-btn"
          >
            <i class="ph-thin ph-x text-lg" aria-hidden="true"></i>
          </button>
        </div>

        <!-- 1. Liquid Glass Real-Time Search -->
        <form data-rep-modal-search-form role="search" class="relative mt-3.5 min-w-0">
          <label for="m4-rep-modal-search" class="sr-only">
            Buscar obra por título, artista o código
          </label>
          <i class="ph-thin ph-magnifying-glass pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-base text-[var(--text-muted)]" aria-hidden="true"></i>
          <input
            id="m4-rep-modal-search"
            type="search"
            enterkeyhint="search"
            data-rep-modal-search
            autocomplete="off"
            spellcheck="false"
            placeholder="Buscar título, artista o código (ej. Canon, Luis Miguel)…"
            class="rep-control-input m4-rep-modal-search-input pl-10 pr-10"
          />
          <button
            type="button"
            data-rep-modal-search-clear
            aria-label="Limpiar búsqueda"
            class="hidden absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex items-center justify-center w-8 h-8 rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition cursor-pointer"
          >
            <i class="ph-thin ph-x text-sm" aria-hidden="true"></i>
          </button>
        </form>

        <!-- 2. Genre Horizontal Scrollable Apple Chips -->
        <div class="mt-3 space-y-1.5 min-w-0">
          <p class="m4-rep-filter-label">Género</p>
          <div
            data-rep-modal-genres
            data-lenis-prevent
            role="group"
            aria-label="Filtrar por género musical"
            class="m4-rep-chips-scroll"
          >
            ${genreChipsHtml}
          </div>
        </div>

        <!-- 3. Event Moments Horizontal Scrollable Apple Chips -->
        <div class="mt-2.5 space-y-1.5 min-w-0">
          <p class="m4-rep-filter-label">Momento del evento</p>
          <div
            data-rep-modal-moments
            data-lenis-prevent
            role="group"
            aria-label="Filtrar por momento del evento"
            class="m4-rep-chips-scroll"
          >
            ${momentChipsHtml}
          </div>
        </div>
      </header>

      <!-- Internal Scrollable Catalog List (overscroll-behavior: contain) -->
      <div data-rep-modal-body data-lenis-prevent class="m4-rep-modal-body">
        <ul
          data-rep-modal-list
          aria-label="Lista completa de obras musicales"
          class="w-full space-y-0"
        ></ul>

        <!-- Friendly Empty Filter State -->
        <div
          data-rep-modal-empty
          class="hidden py-12 px-5 text-center space-y-3.5"
        >
          <span class="inline-flex items-center justify-center w-11 h-11 rounded-full border border-[var(--border-strong)] text-[var(--accent-primary)] mx-auto">
            <i class="ph-thin ph-music-note text-xl" aria-hidden="true"></i>
          </span>
          <div class="space-y-1 max-w-sm mx-auto">
            <p class="font-editorial text-lg text-[var(--text-primary)]">
              Sin coincidencias para estos filtros
            </p>
            <p class="text-xs leading-relaxed text-[var(--text-secondary)]">
              Prueba otra combinación o limpia los filtros. También podemos montar una canción especial fuera de catálogo en el paquete Gala.
            </p>
          </div>
          <div class="pt-1">
            <button type="button" data-rep-modal-empty-reset class="btn-base btn-glass text-xs min-h-[40px] px-4">
              <span>Limpiar filtros</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  `;

  const modalBackdrop = modalRoot.querySelector('[data-rep-modal-backdrop]');
  const modalCard = modalRoot.querySelector('.m4-rep-modal-card');
  const modalCloseBtn = modalRoot.querySelector('[data-rep-modal-close]');
  const modalCounterEl = modalRoot.querySelector('[data-rep-modal-counter]');
  const modalResetBtn = modalRoot.querySelector('[data-rep-modal-reset]');
  const modalSearchForm = modalRoot.querySelector('[data-rep-modal-search-form]');
  const modalSearchInput = modalRoot.querySelector('[data-rep-modal-search]');
  const modalSearchClear = modalRoot.querySelector('[data-rep-modal-search-clear]');
  const modalGenresEl = modalRoot.querySelector('[data-rep-modal-genres]');
  const modalMomentsEl = modalRoot.querySelector('[data-rep-modal-moments]');
  const modalBodyEl = modalRoot.querySelector('[data-rep-modal-body]');
  const modalListEl = modalRoot.querySelector('[data-rep-modal-list]');
  const modalEmptyEl = modalRoot.querySelector('[data-rep-modal-empty]');
  const modalEmptyResetBtn = modalRoot.querySelector('[data-rep-modal-empty-reset]');

  let isModalOpen = false;
  let lastFocusedTrigger = null;
  let activeGenre = 'all';
  let activeMoment = 'all';
  let searchQuery = '';
  let modalTransitionToken = 0;
  let modalOpenRaf1 = 0;
  let modalOpenRaf2 = 0;
  let modalCloseTimer = 0;

  function cancelPendingModalTransitions() {
    if (modalOpenRaf1) {
      window.cancelAnimationFrame(modalOpenRaf1);
      modalOpenRaf1 = 0;
    }
    if (modalOpenRaf2) {
      window.cancelAnimationFrame(modalOpenRaf2);
      modalOpenRaf2 = 0;
    }
    if (modalCloseTimer) {
      window.clearTimeout(modalCloseTimer);
      modalCloseTimer = 0;
    }
  }

  /** @type {Map<string, HTMLLIElement>} Cached modal rows by song ID */
  const modalRowCache = new Map();

  function getOrCreateModalRow(song) {
    let li = modalRowCache.get(song.id);
    if (li) return li;
    li = buildSongRowElement(song, { isModalRow: true, enableAudioPreviews });
    syncRowSelectionState(li, song, hasSong(song.id));
    modalRowCache.set(song.id, li);
    return li;
  }

  /**
   * Filters and renders the full catalog inside the modal combining Search + Genre + Moment in real time.
   */
  function renderModalList() {
    if (!modalListEl) return;

    const normalizedQuery = normalizeText(searchQuery);
    const hasActiveFilter =
      normalizedQuery.length > 0 || activeGenre !== 'all' || activeMoment !== 'all';

    const matched = allSongs.filter((song) => {
      if (activeGenre !== 'all' && song.genero !== activeGenre) {
        return false;
      }
      if (activeMoment !== 'all' && !song.momentos.includes(activeMoment)) {
        return false;
      }
      if (normalizedQuery.length > 0 && !song._searchIndex.includes(normalizedQuery)) {
        return false;
      }
      return true;
    });

    const frag = document.createDocumentFragment();
    const activeAudio = getActiveAudioState();

    for (const song of matched) {
      const row = getOrCreateModalRow(song);
      syncRowSelectionState(row, song, hasSong(song.id));
      if (enableAudioPreviews) {
        const previewBtn = row.querySelector('[data-rep-preview-btn]');
        if (previewBtn instanceof HTMLButtonElement) {
          if (activeAudio.songId === song.id) {
            syncPreviewButtonUI(previewBtn, song, activeAudio.state, activeAudio.progress);
          } else {
            syncPreviewButtonUI(previewBtn, song, 'idle', 0);
          }
        }
      }
      frag.appendChild(row);
    }

    modalListEl.replaceChildren(frag);
    modalListEl.classList.toggle('hidden', matched.length === 0);
    modalEmptyEl?.classList.toggle('hidden', matched.length > 0);
    modalResetBtn?.classList.toggle('hidden', !hasActiveFilter);
    modalSearchClear?.classList.toggle('hidden', searchQuery.length === 0);

    if (modalCounterEl) {
      modalCounterEl.textContent = `Mostrando ${matched.length} de ${totalCount} obras`;
    }

    if (modalBodyEl) {
      modalBodyEl.scrollTop = 0;
    }
  }

  function resetModalFilters() {
    searchQuery = '';
    activeGenre = 'all';
    activeMoment = 'all';

    if (modalSearchInput instanceof HTMLInputElement) {
      modalSearchInput.value = '';
    }

    modalGenresEl?.querySelectorAll('[data-rep-modal-genre]').forEach((chip) => {
      const active = chip.getAttribute('data-rep-modal-genre') === 'all';
      chip.classList.toggle('is-active', active);
      chip.setAttribute('aria-pressed', String(active));
    });

    modalMomentsEl?.querySelectorAll('[data-rep-modal-moment]').forEach((chip) => {
      const active = chip.getAttribute('data-rep-modal-moment') === 'all';
      chip.classList.toggle('is-active', active);
      chip.setAttribute('aria-pressed', String(active));
    });

    renderModalList();
  }

  /**
   * Opens or closes the large Apple Liquid Glass Full Repertoire modal with synchronized
   * backdrop blur + card spring fade (double-rAF on mount, transitionend before unmount)
   * and strict iOS-safe body scroll lock.
   * @param {boolean} open
   * @param {{ immediate?: boolean }} [options]
   */
  function setModalOpen(open, { immediate = false } = {}) {
    if (isModalOpen === open && !(immediate && !open && modalRoot.isConnected)) return;
    isModalOpen = open;
    modalTransitionToken += 1;
    const token = modalTransitionToken;
    cancelPendingModalTransitions();

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (open) {
      lastFocusedTrigger =
        document.activeElement instanceof HTMLElement ? document.activeElement : openModalBtn;

      // Prepare filtered catalog DOM before attaching so mount frame stays at 60fps
      renderModalList();
      lockBodyScroll(LOCK_ID);

      modalRoot.classList.remove('is-open');
      modalRoot.setAttribute('aria-hidden', 'false');

      // Mount backdrop + card together in the exact same DOM operation at opacity: 0
      if (!modalRoot.isConnected) {
        document.body.appendChild(modalRoot);
      }

      if (immediate || prefersReducedMotion) {
        modalRoot.classList.add('is-open');
        try {
          modalCloseBtn?.focus({ preventScroll: true });
        } catch {
          modalCloseBtn?.focus();
        }
        return;
      }

      // Double requestAnimationFrame guarantees Chromium/WebKit commits opacity: 0 + blur(16px)
      // on frame 1 and interpolates backdrop + card together smoothly on frame 2
      modalOpenRaf1 = window.requestAnimationFrame(() => {
        modalOpenRaf1 = 0;
        if (token !== modalTransitionToken || !isModalOpen) return;
        modalOpenRaf2 = window.requestAnimationFrame(() => {
          modalOpenRaf2 = 0;
          if (token !== modalTransitionToken || !isModalOpen) return;
          modalRoot.classList.add('is-open');
          try {
            modalCloseBtn?.focus({ preventScroll: true });
          } catch {
            modalCloseBtn?.focus();
          }
        });
      });
    } else {
      modalRoot.setAttribute('aria-hidden', 'true');
      modalRoot.classList.remove('is-open');

      let finalized = false;
      const finalizeClose = () => {
        if (finalized || token !== modalTransitionToken) return;
        finalized = true;
        cancelPendingModalTransitions();
        if (modalRoot.isConnected) {
          modalRoot.remove();
        }
        unlockBodyScroll(LOCK_ID);
        if (lastFocusedTrigger && typeof lastFocusedTrigger.focus === 'function') {
          try {
            lastFocusedTrigger.focus({ preventScroll: true });
          } catch {
            lastFocusedTrigger.focus();
          }
        }
      };

      if (immediate || prefersReducedMotion || !modalRoot.isConnected) {
        finalizeClose();
        return;
      }

      const targetEl = modalCard || modalBackdrop || modalRoot;
      const onTransitionEnd = (event) => {
        if (event.target !== targetEl || event.propertyName !== 'opacity') return;
        targetEl.removeEventListener('transitionend', onTransitionEnd);
        finalizeClose();
      };
      targetEl.addEventListener('transitionend', onTransitionEnd);

      modalCloseTimer = window.setTimeout(() => {
        targetEl.removeEventListener('transitionend', onTransitionEnd);
        finalizeClose();
      }, 340);
    }
  }

  if (modalListEl) {
    bindSongListSelectionClicks(modalListEl);
  }

  // Modal open & close triggers
  openModalBtn?.addEventListener('click', () => setModalOpen(true));
  modalCloseBtn?.addEventListener('click', () => setModalOpen(false));
  modalBackdrop?.addEventListener('click', () => setModalOpen(false));

  // Prevent background rubber-band touch drag on backdrop in iOS Safari
  modalBackdrop?.addEventListener(
    'touchmove',
    (event) => {
      event.preventDefault();
    },
    { passive: false }
  );

  // Search form + input + clear
  const dismissModalKeyboard = (event) => {
    if (event) event.preventDefault();
    if (modalSearchInput instanceof HTMLInputElement) {
      modalSearchInput.blur();
    }
  };

  modalSearchForm?.addEventListener('submit', dismissModalKeyboard);

  if (modalSearchInput instanceof HTMLInputElement) {
    modalSearchInput.addEventListener('input', () => {
      searchQuery = modalSearchInput.value;
      renderModalList();
    });

    modalSearchInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.keyCode === 13) {
        dismissModalKeyboard(event);
      }
    });
  }

  modalSearchClear?.addEventListener('click', () => {
    if (modalSearchInput instanceof HTMLInputElement) {
      modalSearchInput.value = '';
      modalSearchInput.focus();
    }
    searchQuery = '';
    renderModalList();
  });

  // Genre chips
  modalGenresEl?.addEventListener('click', (event) => {
    const chip =
      event.target instanceof Element ? event.target.closest('[data-rep-modal-genre]') : null;
    if (!chip) return;
    const nextGenre = chip.getAttribute('data-rep-modal-genre') || 'all';
    if (nextGenre === activeGenre) return;

    activeGenre = nextGenre;
    modalGenresEl.querySelectorAll('[data-rep-modal-genre]').forEach((el) => {
      const active = el.getAttribute('data-rep-modal-genre') === activeGenre;
      el.classList.toggle('is-active', active);
      el.setAttribute('aria-pressed', String(active));
    });

    renderModalList();
  });

  // Moment chips
  modalMomentsEl?.addEventListener('click', (event) => {
    const chip =
      event.target instanceof Element ? event.target.closest('[data-rep-modal-moment]') : null;
    if (!chip) return;
    const nextMoment = chip.getAttribute('data-rep-modal-moment') || 'all';
    if (nextMoment === activeMoment) return;

    activeMoment = nextMoment;
    modalMomentsEl.querySelectorAll('[data-rep-modal-moment]').forEach((el) => {
      const active = el.getAttribute('data-rep-modal-moment') === activeMoment;
      el.classList.toggle('is-active', active);
      el.setAttribute('aria-pressed', String(active));
    });

    renderModalList();
  });

  modalResetBtn?.addEventListener('click', resetModalFilters);
  modalEmptyResetBtn?.addEventListener('click', resetModalFilters);

  // Keyboard Escape + Focus Trap inside Repertoire modal
  window.addEventListener('keydown', (event) => {
    if (!isModalOpen) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      setModalOpen(false);
      return;
    }

    if (event.key === 'Tab') {
      const focusables = Array.from(
        modalRoot.querySelectorAll(
          'button:not(:disabled):not(.hidden), input:not(:disabled)'
        )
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

  // External open trigger (e.g., from Quote drawer "Explorar repertorio")
  window.addEventListener('m4:open-repertoire-modal', () => {
    setModalOpen(true);
  });

  // Sync playlist selection across BOTH featured list and modal rows
  window.addEventListener('m4:playlistchange', () => {
    const selectedSet = new Set(getSelectedIds());

    featuredRowMap.forEach((li, id) => {
      const song = songMap.get(id);
      if (song) syncRowSelectionState(li, song, selectedSet.has(id));
    });

    modalRowCache.forEach((li, id) => {
      const song = songMap.get(id);
      if (song) syncRowSelectionState(li, song, selectedSet.has(id));
    });
  });

  // Safe cleanup on pagehide (bfcache)
  window.addEventListener('pagehide', () => {
    if (isModalOpen || modalRoot.isConnected) {
      setModalOpen(false, { immediate: true });
    }
  });
}
