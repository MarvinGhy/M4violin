/**
 * M4 Violin — Interactive Repertoire Engine (113 Works + GSAP Flip)
 * - Loads /data/repertorio.json (momentos, generos, canciones)
 * - Accent-insensitive instant search (.normalize('NFD')) across title, artist, ID, and genre
 * - Dynamic horizontal moment pills + genre selector
 * - Editorial concert-program rows with >=44x44px add/remove controls and desktop spotlight hover
 * - Mobile-friendly 60fps initial slice (18 works) + full-catalog expansion + GSAP Flip transitions
 * - Shared URL (?p=...) banner notification with one-tap program review
 */

import gsap from 'gsap';
import { Flip } from 'gsap/Flip';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  hydratePlaylistStore,
  hasSong,
  toggleSong,
  getSelectedIds,
} from './playlist-store.js';

gsap.registerPlugin(Flip, ScrollTrigger);

const REPERTOIRE_URL = '/data/repertorio.json';
const INITIAL_VISIBLE_COUNT = 7;
const MAX_FLIP_ANIMATED_NODES = 42;

/**
 * Curated cross-genre opening selection (Classical, Romantic/Bolero, Luis Miguel,
 * Modern Pop, Cinema, and Spanish Favorites) for high-impact initial preview.
 */
const CURATED_OPENING_IDS = ['C01', 'B01', 'L01', 'P01', 'S01', 'R02', 'P04'];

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
 * Initializes the #repertorio interactive concert program section.
 */
export async function initRepertoire() {
  const section = document.getElementById('repertorio');
  if (!section) return;

  const listEl = section.querySelector('[data-rep-list]');
  const searchInput = section.querySelector('[data-rep-search]');
  const clearSearchBtn = section.querySelector('[data-rep-search-clear]');
  const momentsContainer = section.querySelector('[data-rep-moments]');
  const genreSelect = section.querySelector('[data-rep-genre]');
  const counterEl = section.querySelector('[data-rep-counter]');
  const resetFiltersBtn = section.querySelector('[data-rep-reset]');
  const expandWrap = section.querySelector('[data-rep-expand-wrap]');
  const expandBtn = section.querySelector('[data-rep-expand-btn]');
  const expandLabel = section.querySelector('[data-rep-expand-label]');
  const emptyStateEl = section.querySelector('[data-rep-empty]');
  const emptyResetBtn = section.querySelector('[data-rep-empty-reset]');
  const sharedBanner = section.querySelector('[data-rep-shared-banner]');
  const sharedText = section.querySelector('[data-rep-shared-text]');
  const sharedOpenBtn = section.querySelector('[data-rep-shared-open]');
  const sharedDismissBtn = section.querySelector('[data-rep-shared-dismiss]');
  const totalBadgeEls = section.querySelectorAll('[data-rep-total-count]');
  const errorEl = section.querySelector('[data-rep-error]');

  if (!listEl) return;

  let data;
  try {
    data = await loadRepertoireData();
  } catch (error) {
    console.error('[M4 Repertorio] No se pudo cargar el catálogo:', error);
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

  // Build a high-impact cross-genre opening order so the initial 7-work preview mixes
  // recognizable classics, romantic standards, Luis Miguel, modern pop, and cinema
  const rawVisibleSongs = (Array.isArray(data.canciones) ? data.canciones : []).filter(
    (song) => song && song.visible !== false
  );

  const rawById = new Map(rawVisibleSongs.map((s) => [s.id, s]));
  const orderedSongs = [];
  const usedIds = new Set();

  // 1. Explicit curated cross-genre signature openers
  for (const id of CURATED_OPENING_IDS) {
    const match = rawById.get(id);
    if (match && !usedIds.has(match.id)) {
      orderedSongs.push(match);
      usedIds.add(match.id);
    }
  }

  // 2. Interleave remaining featured ("destacada") works round-robin across genres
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

  // 3. Append the remaining catalog in original JSON order
  for (const song of rawVisibleSongs) {
    if (!usedIds.has(song.id)) {
      orderedSongs.push(song);
      usedIds.add(song.id);
    }
  }

  const allSongs = orderedSongs.map((song) => {
    const momentLabels = Array.isArray(song.momentos)
      ? song.momentos.map((mId) => momentLabelById.get(mId) || mId)
      : [];

    return {
      ...song,
      _momentLabels: momentLabels,
      _searchIndex: normalizeText(
        `${song.id} ${song.titulo} ${song.artista} ${song.genero} ${momentLabels.join(' ')}`
      ),
    };
  });

  const totalCount = allSongs.length;
  totalBadgeEls.forEach((el) => {
    el.textContent = String(totalCount);
  });

  // Hydrate centralized playlist store (URL ?p=... takes priority over localStorage)
  const { ids: initialSelectedIds, loadedFromSharedUrl } = hydratePlaylistStore(rawVisibleSongs);

  // Show discreet editorial banner if visitor arrived via a shared ?p=... link
  if (loadedFromSharedUrl && initialSelectedIds.length > 0 && sharedBanner && sharedText) {
    const count = initialSelectedIds.length;
    sharedText.textContent = `Programa compartido cargado · ${count} ${
      count === 1 ? 'pieza seleccionada' : 'piezas seleccionadas'
    }`;
    sharedBanner.classList.remove('hidden');
  }

  if (sharedOpenBtn) {
    sharedOpenBtn.addEventListener('click', () => {
      window.dispatchEvent(new CustomEvent('m4:open-program-drawer'));
    });
  }

  if (sharedDismissBtn && sharedBanner) {
    sharedDismissBtn.addEventListener('click', () => {
      sharedBanner.classList.add('hidden');
    });
  }

  // Filter & pagination state
  let activeMoment = 'all';
  let activeGenre = 'all';
  let searchQuery = '';
  let isCatalogExpanded = false;
  let refreshTimer = null;

  /** @type {Map<string, HTMLLIElement>} Cached row elements by song.id for 60fps Flip & zero GC thrash */
  const rowCache = new Map();

  // 1. Render Dynamic Moment Pills from repertorio.json -> momentos
  if (momentsContainer) {
    const pills = [{ id: 'all', label: 'Todos los momentos' }, ...momentosList];
    momentsContainer.innerHTML = pills
      .map(
        (m) => `
        <button
          type="button"
          data-moment-pill="${escapeHtml(m.id)}"
          aria-pressed="${m.id === 'all' ? 'true' : 'false'}"
          class="rep-moment-pill ${m.id === 'all' ? 'is-active' : ''}"
        >
          ${escapeHtml(m.label)}
        </button>
      `
      )
      .join('');

    momentsContainer.addEventListener('click', (event) => {
      const btn = event.target instanceof Element ? event.target.closest('[data-moment-pill]') : null;
      if (!btn) return;
      const nextMoment = btn.getAttribute('data-moment-pill') || 'all';
      if (nextMoment === activeMoment) return;

      activeMoment = nextMoment;
      momentsContainer.querySelectorAll('[data-moment-pill]').forEach((pill) => {
        const active = pill.getAttribute('data-moment-pill') === activeMoment;
        pill.classList.toggle('is-active', active);
        pill.setAttribute('aria-pressed', String(active));
      });

      renderList({ animateFlip: true });
    });
  }

  // 2. Render Dynamic Genre Options from repertorio.json -> generos
  if (genreSelect instanceof HTMLSelectElement) {
    genreSelect.innerHTML = [
      '<option value="all">Todos los géneros</option>',
      ...generosList.map(
        (genero) => `<option value="${escapeHtml(genero)}">${escapeHtml(genero)}</option>`
      ),
    ].join('');

    genreSelect.addEventListener('change', () => {
      activeGenre = genreSelect.value || 'all';
      renderList({ animateFlip: true });
    });
  }

  // 3. Build or retrieve cached editorial <li> row for a song
  function getOrCreateRow(song) {
    let li = rowCache.get(song.id);
    if (li) return li;

    li = document.createElement('li');
    li.className = 'repertoire-row spotlight-card';
    li.dataset.songId = song.id;
    li.dataset.flipId = song.id;

    const primaryMoment = song._momentLabels[0] || '';
    const extraMomentsCount = Math.max(0, song._momentLabels.length - 1);
    const momentSummary =
      extraMomentsCount > 0 ? `${primaryMoment} +${extraMomentsCount}` : primaryMoment;

    li.innerHTML = `
      <div class="repertoire-row-inner">
        <div class="repertoire-code-col">
          <span class="repertoire-code tabular-nums">${escapeHtml(song.id)}</span>
        </div>

        <div class="repertoire-main-col min-w-0">
          <h3 class="repertoire-title truncate">${escapeHtml(song.titulo)}</h3>
          <p class="repertoire-artist truncate">${escapeHtml(song.artista)}</p>
          <div class="repertoire-meta-mobile sm:hidden">
            <span>${escapeHtml(song.genero)}</span>
            ${momentSummary ? `<span aria-hidden="true">·</span><span>${escapeHtml(momentSummary)}</span>` : ''}
          </div>
        </div>

        <div class="repertoire-tags-col">
          <span class="repertoire-tag-genre">${escapeHtml(song.genero)}</span>
          ${
            momentSummary
              ? `<span class="repertoire-tag-moment">${escapeHtml(momentSummary)}</span>`
              : ''
          }
        </div>

        <div class="repertoire-action-col">
          <button
            type="button"
            data-toggle-song="${escapeHtml(song.id)}"
            aria-pressed="false"
            class="repertoire-toggle-btn"
          >
            <i data-toggle-icon class="ph-thin ph-plus text-lg" aria-hidden="true"></i>
          </button>
        </div>
      </div>
    `;

    rowCache.set(song.id, li);
    syncRowSelectionState(li, song, hasSong(song.id));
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

    const btn = li.querySelector('[data-toggle-song]');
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
   * Computes filtered list and updates DOM cleanly with GSAP Flip (respecting reduced-motion & mobile 60fps).
   * @param {{ animateFlip?: boolean }} [options]
   */
  function renderList({ animateFlip = false } = {}) {
    const normalizedQuery = normalizeText(searchQuery);
    const hasActiveFilter =
      normalizedQuery.length > 0 || activeMoment !== 'all' || activeGenre !== 'all';

    const matched = allSongs.filter((song) => {
      if (activeMoment !== 'all') {
        if (!Array.isArray(song.momentos) || !song.momentos.includes(activeMoment)) {
          return false;
        }
      }

      if (activeGenre !== 'all' && song.genero !== activeGenre) {
        return false;
      }

      if (normalizedQuery.length > 0 && !song._searchIndex.includes(normalizedQuery)) {
        return false;
      }

      return true;
    });

    // When no filter/search is active and catalog is collapsed, show curated initial sample (7 works)
    const shouldSlice =
      !hasActiveFilter && !isCatalogExpanded && matched.length > INITIAL_VISIBLE_COUNT;
    const visibleSongs = shouldSlice ? matched.slice(0, INITIAL_VISIBLE_COUNT) : matched;
    const remainingCount = matched.length - visibleSongs.length;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const currentRows = Array.from(listEl.querySelectorAll('.repertoire-row'));
    const canRunFlip =
      animateFlip &&
      !prefersReducedMotion &&
      currentRows.length > 0 &&
      currentRows.length <= MAX_FLIP_ANIMATED_NODES &&
      visibleSongs.length <= MAX_FLIP_ANIMATED_NODES;

    const flipState = canRunFlip ? Flip.getState(currentRows) : null;

    // Update DOM list using cached row elements
    const fragment = document.createDocumentFragment();
    for (const song of visibleSongs) {
      const row = getOrCreateRow(song);
      syncRowSelectionState(row, song, hasSong(song.id));
      fragment.appendChild(row);
    }

    listEl.replaceChildren(fragment);

    // Animate transition
    if (flipState) {
      Flip.from(flipState, {
        duration: 0.42,
        ease: 'power3.out',
        stagger: 0.012,
        prune: true,
        onEnter: (elements) =>
          gsap.fromTo(
            elements,
            { opacity: 0, y: 10 },
            { opacity: 1, y: 0, duration: 0.32, stagger: 0.012, ease: 'power3.out' }
          ),
      });
    } else if (animateFlip && !prefersReducedMotion && visibleSongs.length > 0) {
      // Lightweight GPU entrance for large expansions (>42 items) to keep 60fps on mobile phones
      const newlyShown = Array.from(listEl.children).slice(0, 24);
      gsap.fromTo(
        newlyShown,
        { opacity: 0, y: 8 },
        { opacity: 1, y: 0, duration: 0.32, stagger: 0.01, ease: 'power3.out', clearProps: 'transform,opacity' }
      );
    }

    // Update dynamic counter & controls visibility
    if (counterEl) {
      if (hasActiveFilter) {
        counterEl.textContent = `Mostrando ${matched.length} de ${totalCount} obras`;
      } else {
        counterEl.textContent = `Mostrando ${visibleSongs.length} de ${totalCount} obras`;
      }
    }

    if (clearSearchBtn) {
      clearSearchBtn.classList.toggle('hidden', searchQuery.length === 0);
    }

    if (resetFiltersBtn) {
      resetFiltersBtn.classList.toggle('hidden', !hasActiveFilter);
    }

    if (emptyStateEl) {
      emptyStateEl.classList.toggle('hidden', matched.length > 0);
    }

    listEl.classList.toggle('hidden', matched.length === 0);

    if (expandWrap && expandLabel) {
      if (shouldSlice && remainingCount > 0) {
        expandLabel.textContent = `Explorar el catálogo completo (+${remainingCount} piezas)`;
        expandWrap.classList.remove('hidden');
      } else if (!hasActiveFilter && isCatalogExpanded && matched.length > INITIAL_VISIBLE_COUNT) {
        expandLabel.textContent = `Contraer vista inicial (mostrar ${INITIAL_VISIBLE_COUNT} destacadas)`;
        expandWrap.classList.remove('hidden');
      } else {
        expandWrap.classList.add('hidden');
      }
    }

    // Debounced ScrollTrigger refresh so downstream section positions (#escenarios, #paquetes) stay exact
    window.clearTimeout(refreshTimer);
    refreshTimer = window.setTimeout(() => {
      ScrollTrigger.refresh();
    }, 180);
  }

  // 4. Delegated click interaction on song list (button or convenient row click)
  const songMap = new Map(allSongs.map((s) => [s.id, s]));

  listEl.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;

    // Avoid toggling when the user is highlighting text to copy
    const selection = window.getSelection?.();
    if (selection && selection.toString().trim().length > 0) return;

    const row = target.closest('.repertoire-row');
    if (!row) return;

    const songId = row.getAttribute('data-song-id');
    if (!songId) return;

    toggleSong(songId);
  });

  // 5. Search input & clear controls
  if (searchInput instanceof HTMLInputElement) {
    searchInput.addEventListener('input', () => {
      searchQuery = searchInput.value;
      renderList({ animateFlip: true });
    });
  }

  if (clearSearchBtn && searchInput instanceof HTMLInputElement) {
    clearSearchBtn.addEventListener('click', () => {
      searchInput.value = '';
      searchQuery = '';
      searchInput.focus();
      renderList({ animateFlip: true });
    });
  }

  function resetAllFilters() {
    searchQuery = '';
    activeMoment = 'all';
    activeGenre = 'all';

    if (searchInput instanceof HTMLInputElement) {
      searchInput.value = '';
    }
    if (genreSelect instanceof HTMLSelectElement) {
      genreSelect.value = 'all';
    }
    if (momentsContainer) {
      momentsContainer.querySelectorAll('[data-moment-pill]').forEach((pill) => {
        const active = pill.getAttribute('data-moment-pill') === 'all';
        pill.classList.toggle('is-active', active);
        pill.setAttribute('aria-pressed', String(active));
      });
    }

    renderList({ animateFlip: true });
  }

  if (resetFiltersBtn) {
    resetFiltersBtn.addEventListener('click', resetAllFilters);
  }

  if (emptyResetBtn) {
    emptyResetBtn.addEventListener('click', resetAllFilters);
  }

  if (expandBtn) {
    expandBtn.addEventListener('click', () => {
      const wasExpanded = isCatalogExpanded;
      isCatalogExpanded = !isCatalogExpanded;
      renderList({ animateFlip: true });

      // If collapsing back to 18 items while scrolled deep down, keep #repertorio comfortably in view
      if (wasExpanded && !isCatalogExpanded) {
        const rect = section.getBoundingClientRect();
        if (rect.top < -120) {
          section.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }
    });
  }

  // 6. Reactive sync whenever playlist changes from anywhere (row click, drawer remove, or clear)
  window.addEventListener('m4:playlistchange', () => {
    const selectedSet = new Set(getSelectedIds());
    rowCache.forEach((li, id) => {
      const song = songMap.get(id);
      if (song) {
        syncRowSelectionState(li, song, selectedSet.has(id));
      }
    });
  });

  // Initial render
  renderList({ animateFlip: false });
}
