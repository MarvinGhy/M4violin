/**
 * M4 Violin — Centralized Playlist Store ("Tu Programa Musical")
 * - Single source of truth for selected repertoire works
 * - Syncs compact shareable URL parameter (?p=P01,L01,C01) via history.replaceState
 * - Persists backup in localStorage ('m4-playlist'); URL ?p=... takes priority on entry
 * - Dispatches 'm4:playlistchange' custom event on every state transition
 */

export const PLAYLIST_STORAGE_KEY = 'm4-playlist';
export const PLAYLIST_QUERY_PARAM = 'p';

/** @type {Map<string, Record<string, any>>} */
const catalogById = new Map();

/** @type {Map<string, string>} Uppercase ID -> canonical ID map */
const canonicalIdLookup = new Map();

/** @type {string[]} Ordered list of selected canonical song IDs */
let selectedIds = [];

let loadedFromSharedUrl = false;

/**
 * Normalizes and validates a raw list of candidate IDs against the loaded catalog.
 * Preserves order and removes duplicates.
 * @param {string[]} rawIds
 * @returns {string[]}
 */
function sanitizeIds(rawIds) {
  const seen = new Set();
  const clean = [];

  for (const raw of rawIds) {
    if (typeof raw !== 'string') continue;
    const key = raw.trim().toUpperCase();
    if (!key) continue;

    const canonical = canonicalIdLookup.get(key);
    if (canonical && !seen.has(canonical)) {
      seen.add(canonical);
      clean.push(canonical);
    }
  }

  return clean;
}

/**
 * Syncs current selection into URL (?p=ID1,ID2) without creating browser history spam,
 * and writes backup to localStorage.
 */
function persistState() {
  // 1. Persist to localStorage
  try {
    window.localStorage.setItem(PLAYLIST_STORAGE_KEY, JSON.stringify(selectedIds));
  } catch {
    // Ignore storage quota or private-browsing restrictions
  }

  // 2. Sync compact ?p=... parameter in address bar
  try {
    const url = new URL(window.location.href);
    if (selectedIds.length > 0) {
      // Build clean URL keeping unencoded commas for readable, compact WhatsApp links
      url.searchParams.delete(PLAYLIST_QUERY_PARAM);
      const otherParams = url.searchParams.toString();
      const pSegment = `${PLAYLIST_QUERY_PARAM}=${selectedIds.join(',')}`;
      const nextSearch = otherParams ? `?${otherParams}&${pSegment}` : `?${pSegment}`;
      const nextHref = `${url.pathname}${nextSearch}${url.hash}`;
      window.history.replaceState(window.history.state, '', nextHref);
    } else if (url.searchParams.has(PLAYLIST_QUERY_PARAM)) {
      url.searchParams.delete(PLAYLIST_QUERY_PARAM);
      const rest = url.searchParams.toString();
      const nextHref = `${url.pathname}${rest ? `?${rest}` : ''}${url.hash}`;
      window.history.replaceState(window.history.state, '', nextHref);
    }
  } catch {
    // Ignore history API restrictions in embedded/sandboxed contexts
  }
}

/**
 * Dispatches reactive m4:playlistchange event to all UI subscribers.
 * @param {'init' | 'add' | 'remove' | 'clear'} action
 * @param {string | null} [changedId]
 */
function emitChange(action, changedId = null) {
  const songs = getSelectedSongs();
  window.dispatchEvent(
    new CustomEvent('m4:playlistchange', {
      detail: {
        ids: [...selectedIds],
        songs,
        count: selectedIds.length,
        action,
        changedId,
        loadedFromSharedUrl,
      },
    })
  );
}

/**
 * Hydrates the store with the validated songs catalog from repertorio.json.
 * Shared URL (?p=...) takes priority over localStorage.
 * @param {Array<Record<string, any>>} validSongs
 * @returns {{ ids: string[], loadedFromSharedUrl: boolean }}
 */
export function hydratePlaylistStore(validSongs) {
  catalogById.clear();
  canonicalIdLookup.clear();

  for (const song of validSongs) {
    if (!song || typeof song.id !== 'string') continue;
    catalogById.set(song.id, song);
    canonicalIdLookup.set(song.id.toUpperCase(), song.id);
  }

  loadedFromSharedUrl = false;
  let initialCandidates = [];

  const params = new URLSearchParams(window.location.search);
  const rawUrlParam = params.get(PLAYLIST_QUERY_PARAM);

  if (rawUrlParam !== null && rawUrlParam.trim().length > 0) {
    const parsedFromUrl = sanitizeIds(rawUrlParam.split(','));
    if (parsedFromUrl.length > 0) {
      initialCandidates = parsedFromUrl;
      loadedFromSharedUrl = true;
    }
  }

  if (!loadedFromSharedUrl) {
    try {
      const stored = window.localStorage.getItem(PLAYLIST_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          initialCandidates = sanitizeIds(parsed);
        }
      }
    } catch {
      initialCandidates = [];
    }
  }

  selectedIds = initialCandidates;
  persistState();
  emitChange('init', null);

  return {
    ids: [...selectedIds],
    loadedFromSharedUrl,
  };
}

/**
 * @returns {string[]}
 */
export function getSelectedIds() {
  return [...selectedIds];
}

/**
 * @returns {Array<Record<string, any>>}
 */
export function getSelectedSongs() {
  return selectedIds.map((id) => catalogById.get(id)).filter(Boolean);
}

/**
 * @param {string} id
 * @returns {boolean}
 */
export function hasSong(id) {
  const canonical = canonicalIdLookup.get(String(id || '').toUpperCase());
  return canonical ? selectedIds.includes(canonical) : false;
}

/**
 * Toggles a song in the program selection.
 * @param {string} id
 * @returns {{ added: boolean, count: number }}
 */
export function toggleSong(id) {
  const canonical = canonicalIdLookup.get(String(id || '').toUpperCase());
  if (!canonical) {
    return { added: false, count: selectedIds.length };
  }

  const existingIdx = selectedIds.indexOf(canonical);
  if (existingIdx !== -1) {
    selectedIds.splice(existingIdx, 1);
    persistState();
    emitChange('remove', canonical);
    return { added: false, count: selectedIds.length };
  }

  selectedIds.push(canonical);
  persistState();
  emitChange('add', canonical);
  return { added: true, count: selectedIds.length };
}

/**
 * Removes a single song by ID.
 * @param {string} id
 * @returns {boolean}
 */
export function removeSong(id) {
  const canonical = canonicalIdLookup.get(String(id || '').toUpperCase());
  if (!canonical) return false;

  const idx = selectedIds.indexOf(canonical);
  if (idx === -1) return false;

  selectedIds.splice(idx, 1);
  persistState();
  emitChange('remove', canonical);
  return true;
}

/**
 * Empties the entire program selection.
 */
export function clearPlaylist() {
  if (selectedIds.length === 0) return;
  selectedIds = [];
  persistState();
  emitChange('clear', null);
}

/**
 * Builds a clean, shareable absolute URL containing ?p=ID1,ID2#repertorio
 * (or the base URL if no songs are selected).
 * @returns {string}
 */
export function getShareableProgramUrl() {
  try {
    const base = `${window.location.origin}${window.location.pathname}`;
    if (selectedIds.length === 0) {
      return base;
    }
    return `${base}?${PLAYLIST_QUERY_PARAM}=${selectedIds.join(',')}#repertorio`;
  } catch {
    return window.location.href;
  }
}
