/**
 * M4 Violin — Temporary Typography Lab (LCO Session 1)
 * Collapsible floating liquid-glass studio panel to preview and select the
 * definitive font pairing from site.config.json -> fontPairings.
 */

export const FONT_STORAGE_KEY = 'm4-font-pair';

const loadedFontUrls = new Set();

/**
 * Dynamically injects a Google Fonts stylesheet once (no duplicate downloads).
 * @param {string} url
 */
function ensureGoogleFontLoaded(url) {
  if (!url || loadedFontUrls.has(url)) return;

  const existing = document.querySelector(`link[data-m4-font-url="${CSS.escape(url)}"]`);
  if (existing) {
    loadedFontUrls.add(url);
    return;
  }

  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = url;
  link.dataset.m4FontUrl = url;
  document.head.appendChild(link);
  loadedFontUrls.add(url);
}

/**
 * Applies CSS custom properties for display & body fonts on :root.
 * @param {{ id: string, name: string, mood: string, display: string, body: string, googleFontsUrl: string }} pair
 */
function applyFontPair(pair) {
  ensureGoogleFontLoaded(pair.googleFontsUrl);

  const rootStyle = document.documentElement.style;
  rootStyle.setProperty('--font-display', `"${pair.display}", Georgia, "Times New Roman", serif`);
  rootStyle.setProperty(
    '--font-body',
    `"${pair.body}", system-ui, -apple-system, BlinkMacSystemFont, sans-serif`
  );

  try {
    window.localStorage.setItem(FONT_STORAGE_KEY, pair.id);
  } catch {
    // Ignore storage restrictions
  }
}

/**
 * Copies text to clipboard with fallback for restricted/non-HTTPS contexts.
 * @param {string} text
 * @returns {Promise<boolean>}
 */
async function copyToClipboard(text) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback
    }
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

/**
 * Mounts and initializes the temporary Typography Lab panel.
 * @param {Array<{ id: string, name: string, mood: string, display: string, body: string, googleFontsUrl: string }>} pairings
 */
export function initFontLab(pairings) {
  if (!Array.isArray(pairings) || pairings.length === 0) return;

  let savedId = null;
  try {
    savedId = window.localStorage.getItem(FONT_STORAGE_KEY);
  } catch {
    savedId = null;
  }

  let currentIndex = Math.max(
    0,
    pairings.findIndex((item) => item.id === savedId)
  );

  // Expanded by default on desktop so validation is immediate; collapsed on mobile to protect viewport
  let isExpanded = window.matchMedia('(min-width: 768px)').matches;
  let copyResetTimer = null;

  const container = document.createElement('aside');
  container.id = 'm4-font-lab';
  container.setAttribute('aria-label', 'Laboratorio tipográfico temporal');
  container.className = 'fixed bottom-4 left-4 sm:bottom-6 sm:left-6 z-40';

  container.innerHTML = `
    <div class="font-lab-panel liquid-glass rounded-2xl overflow-hidden text-[var(--text-primary)]">
      <button
        type="button"
        data-lab-toggle
        aria-expanded="${String(isExpanded)}"
        aria-controls="m4-font-lab-body"
        class="w-full flex items-center justify-between gap-3 px-4 py-3 text-left cursor-pointer hover:bg-[var(--spotlight-fill)] transition-colors"
      >
        <span class="flex items-center gap-2.5 min-w-0">
          <i class="ph-thin ph-text-aa text-lg text-[var(--accent-primary)] shrink-0" aria-hidden="true"></i>
          <span class="min-w-0">
            <span class="block text-[10px] font-medium uppercase tracking-[0.18em] text-[var(--accent-primary)] truncate">
              Laboratorio Tipográfico · Temporal
            </span>
            <span data-lab-collapsed-label class="block text-xs text-[var(--text-secondary)] truncate mt-0.5"></span>
          </span>
        </span>
        <i
          data-lab-chevron
          class="ph-thin ${isExpanded ? 'ph-caret-down' : 'ph-caret-up'} text-base text-[var(--text-secondary)] shrink-0"
          aria-hidden="true"
        ></i>
      </button>

      <div
        id="m4-font-lab-body"
        data-lab-body
        class="${isExpanded ? 'block' : 'hidden'} border-t border-[var(--border-subtle)] px-4 pt-3.5 pb-4 space-y-3.5"
      >
        <div class="space-y-1.5">
          <label for="m4-font-select" class="block text-[11px] uppercase tracking-[0.14em] text-[var(--text-secondary)]">
            Par tipográfico (<span data-lab-counter class="tabular-nums"></span>)
          </label>
          <div class="relative">
            <select id="m4-font-select" data-lab-select class="font-lab-select"></select>
            <i
              class="ph-thin ph-caret-down pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-[var(--text-secondary)]"
              aria-hidden="true"
            ></i>
          </div>
        </div>

        <div class="space-y-1 text-xs">
          <p data-lab-families class="font-medium text-[var(--text-primary)]"></p>
          <p data-lab-mood class="text-[var(--text-secondary)] leading-relaxed"></p>
        </div>

        <div class="flex items-center gap-2 pt-0.5">
          <button
            type="button"
            data-lab-prev
            aria-label="Par tipográfico anterior"
            class="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-primary)] active:scale-[0.98] transition cursor-pointer"
          >
            <i class="ph-thin ph-caret-left text-sm" aria-hidden="true"></i>
            <span>Anterior</span>
          </button>
          <button
            type="button"
            data-lab-next
            aria-label="Siguiente par tipográfico"
            class="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-primary)] active:scale-[0.98] transition cursor-pointer"
          >
            <span>Siguiente</span>
            <i class="ph-thin ph-caret-right text-sm" aria-hidden="true"></i>
          </button>
        </div>

        <button
          type="button"
          data-lab-copy
          class="w-full inline-flex items-center justify-center gap-2 min-h-[40px] px-3.5 rounded-lg border border-[var(--border-strong)] bg-[var(--spotlight-fill)] text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-primary)] active:scale-[0.98] transition cursor-pointer"
        >
          <i data-lab-copy-icon class="ph-thin ph-copy text-base text-[var(--accent-primary)]" aria-hidden="true"></i>
          <span data-lab-copy-label>Copiar ID elegido</span>
        </button>

        <p data-lab-live role="status" aria-live="polite" class="sr-only"></p>
      </div>
    </div>
  `;

  document.body.appendChild(container);

  const toggleBtn = container.querySelector('[data-lab-toggle]');
  const bodyEl = container.querySelector('[data-lab-body]');
  const chevronEl = container.querySelector('[data-lab-chevron]');
  const collapsedLabelEl = container.querySelector('[data-lab-collapsed-label]');
  const counterEl = container.querySelector('[data-lab-counter]');
  const selectEl = container.querySelector('[data-lab-select]');
  const familiesEl = container.querySelector('[data-lab-families]');
  const moodEl = container.querySelector('[data-lab-mood]');
  const prevBtn = container.querySelector('[data-lab-prev]');
  const nextBtn = container.querySelector('[data-lab-next]');
  const copyBtn = container.querySelector('[data-lab-copy]');
  const copyIconEl = container.querySelector('[data-lab-copy-icon]');
  const copyLabelEl = container.querySelector('[data-lab-copy-label]');
  const liveStatusEl = container.querySelector('[data-lab-live]');

  // Populate select options
  pairings.forEach((pair, idx) => {
    const opt = document.createElement('option');
    opt.value = String(idx);
    opt.textContent = pair.name;
    selectEl.appendChild(opt);
  });

  function selectByIndex(index, announce = false) {
    const total = pairings.length;
    currentIndex = ((index % total) + total) % total;
    const pair = pairings[currentIndex];

    applyFontPair(pair);

    selectEl.value = String(currentIndex);
    counterEl.textContent = `${String(currentIndex + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;
    collapsedLabelEl.textContent = `${pair.name} · ${pair.display}`;
    familiesEl.textContent = `${pair.display} + ${pair.body}`;
    moodEl.textContent = pair.mood;

    if (announce) {
      liveStatusEl.textContent = `Tipografía aplicada: ${pair.name}, ${pair.display} y ${pair.body}.`;
    }

    window.dispatchEvent(
      new CustomEvent('m4:fontchange', {
        detail: { pair, index: currentIndex, total },
      })
    );
  }

  toggleBtn.addEventListener('click', () => {
    isExpanded = !isExpanded;
    toggleBtn.setAttribute('aria-expanded', String(isExpanded));
    bodyEl.classList.toggle('hidden', !isExpanded);
    bodyEl.classList.toggle('block', isExpanded);
    chevronEl.classList.toggle('ph-caret-down', isExpanded);
    chevronEl.classList.toggle('ph-caret-up', !isExpanded);
  });

  selectEl.addEventListener('change', () => {
    selectByIndex(Number(selectEl.value), true);
  });

  prevBtn.addEventListener('click', () => {
    selectByIndex(currentIndex - 1, true);
  });

  nextBtn.addEventListener('click', () => {
    selectByIndex(currentIndex + 1, true);
  });

  copyBtn.addEventListener('click', async () => {
    const activePair = pairings[currentIndex];
    const copied = await copyToClipboard(activePair.id);

    window.clearTimeout(copyResetTimer);
    if (copied) {
      copyIconEl.classList.remove('ph-copy');
      copyIconEl.classList.add('ph-check');
      copyLabelEl.textContent = `Copiado: ${activePair.id}`;
      liveStatusEl.textContent = `ID tipográfico copiado: ${activePair.id}`;
    } else {
      copyLabelEl.textContent = `ID: ${activePair.id}`;
      liveStatusEl.textContent = `ID tipográfico activo: ${activePair.id}`;
    }

    copyResetTimer = window.setTimeout(() => {
      copyIconEl.classList.remove('ph-check');
      copyIconEl.classList.add('ph-copy');
      copyLabelEl.textContent = 'Copiar ID elegido';
    }, 2200);
  });

  // Apply initial pairing immediately
  selectByIndex(currentIndex, false);
}
