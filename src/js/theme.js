/**
 * M4Violin — Dual Theme Engine (Día · Champagne ⇄ Noche · Borgoña)
 * - Auto-detection by OS preference (prefers-color-scheme: dark -> night, light -> day)
 * - Live OS sync when the visitor has not saved a manual override in localStorage ('m4-theme')
 * - Circular View Transitions API reveal from exact click coordinates (clientX, clientY)
 * - Respects prefers-reduced-motion and degrades gracefully
 */

export const THEME_STORAGE_KEY = 'm4-theme';
const VALID_THEMES = new Set(['day', 'night']);
const TRANSITION_DURATION_MS = 650;
const RUBATO_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';

let fallbackTimer = null;

/**
 * Detects theme automatically from the visitor's OS/device color scheme preference.
 * @returns {'day' | 'night'}
 */
export function getSystemPreferredTheme() {
  try {
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches
    ) {
      return 'night';
    }
  } catch {
    // Fallback to day if matchMedia is unavailable
  }
  return 'day';
}

/**
 * Computes theme automatically from the visitor's local clock (legacy helper).
 * @returns {'day' | 'night'}
 */
export function getAutoThemeByHour(date = new Date()) {
  const hour = date.getHours();
  return hour >= 6 && hour < 19 ? 'day' : 'night';
}

/**
 * Safely reads persisted theme from localStorage.
 * @returns {'day' | 'night' | null}
 */
export function getStoredTheme() {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    return VALID_THEMES.has(saved) ? saved : null;
  } catch {
    return null;
  }
}

/**
 * Returns the currently active theme on <html>.
 * @returns {'day' | 'night'}
 */
export function getCurrentTheme() {
  const attr = document.documentElement.getAttribute('data-theme');
  if (VALID_THEMES.has(attr)) {
    return attr;
  }
  return getStoredTheme() ?? getSystemPreferredTheme();
}

/**
 * Synchronizes browser chrome <meta name="theme-color"> with active palette canvas.
 * @param {'day' | 'night'} theme
 */
function syncThemeColorMeta(theme) {
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', theme === 'night' ? '#0D0A0B' : '#F7F3EC');
  }
}

/**
 * Applies theme attributes to <html> immediately.
 * @param {'day' | 'night'} theme
 */
function applyThemeToDOM(theme) {
  const root = document.documentElement;
  root.setAttribute('data-theme', theme);
  root.style.colorScheme = theme === 'night' ? 'dark' : 'light';
  syncThemeColorMeta(theme);
}

/**
 * Dispatches reactive m4:themechange custom event.
 * @param {'day' | 'night'} theme
 * @param {'init' | 'manual'} source
 */
function emitThemeChange(theme, source = 'manual') {
  window.dispatchEvent(
    new CustomEvent('m4:themechange', {
      detail: { theme, source },
    })
  );
}

/**
 * Resolves circular animation origin (x, y) from pointer click or element center (keyboard).
 * @param {MouseEvent | PointerEvent | { x: number, y: number } | HTMLElement | null} origin
 * @returns {{ x: number, y: number }}
 */
function resolveOriginCoordinates(origin) {
  if (origin && typeof origin === 'object') {
    // Direct coordinates object
    if (typeof origin.x === 'number' && typeof origin.y === 'number' && !('clientX' in origin)) {
      return { x: origin.x, y: origin.y };
    }

    // Mouse/Pointer event (clientX/Y are 0 on keyboard Enter/Space activation)
    if ('clientX' in origin && 'clientY' in origin) {
      if (origin.clientX > 0 || origin.clientY > 0) {
        return { x: origin.clientX, y: origin.clientY };
      }
      const targetEl = origin.currentTarget instanceof HTMLElement ? origin.currentTarget : null;
      if (targetEl) {
        const rect = targetEl.getBoundingClientRect();
        return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      }
    }

    // HTMLElement fallback
    if (origin instanceof HTMLElement) {
      const rect = origin.getBoundingClientRect();
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    }
  }

  return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
}

/**
 * Switches theme with circular View Transition expansion from origin coordinates.
 * @param {'day' | 'night'} nextTheme
 * @param {MouseEvent | PointerEvent | HTMLElement | { x: number, y: number } | null} [origin]
 */
export function setTheme(nextTheme, origin = null) {
  if (!VALID_THEMES.has(nextTheme)) return;

  const current = getCurrentTheme();
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const supportsViewTransition = typeof document.startViewTransition === 'function';

  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
  } catch {
    // Ignore storage quota or private-mode restrictions
  }

  if (current === nextTheme) {
    applyThemeToDOM(nextTheme);
    emitThemeChange(nextTheme, 'manual');
    return;
  }

  if (prefersReducedMotion) {
    applyThemeToDOM(nextTheme);
    emitThemeChange(nextTheme, 'manual');
    return;
  }

  if (!supportsViewTransition) {
    const root = document.documentElement;
    root.classList.add('theme-transitioning');
    applyThemeToDOM(nextTheme);
    emitThemeChange(nextTheme, 'manual');

    window.clearTimeout(fallbackTimer);
    fallbackTimer = window.setTimeout(() => {
      root.classList.remove('theme-transitioning');
    }, TRANSITION_DURATION_MS + 60);
    return;
  }

  const { x, y } = resolveOriginCoordinates(origin);
  const endRadius =
    Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    ) * 1.28;

  html.classList.add('is-theme-transitioning');

  const transition = document.startViewTransition(() => {
    apply();
  });

  transition.ready.then(() => {
    html.animate(
      {
        clipPath: [
          `circle(0px at ${x}px ${y}px)`,
          `circle(${endRadius}px at ${x}px ${y}px)`,
        ],
      },
      {
        duration: 650, // Más ágil y fluido
        easing: 'cubic-bezier(0.4, 0, 0.2, 1)', // Velocidad constante sin quedarse "atorado" al final
        fill: 'forwards', // Evita parpadeos al terminar la transición
        pseudoElement: '::view-transition-new(root)',
      }
    );
  });
}

/**
 * Toggles between 'day' and 'night'.
 * @param {MouseEvent | PointerEvent | HTMLElement | null} [origin]
 * @returns {'day' | 'night'}
 */
export function toggleTheme(event) {
  const html = document.documentElement;
  const current = html.getAttribute('data-theme') || 'day';
  const next = current === 'day' ? 'night' : 'day';

  const apply = () => {
    html.setAttribute('data-theme', next);
    html.style.colorScheme = next === 'night' ? 'dark' : 'light';
    syncThemeColorMeta(next);
    localStorage.setItem('m4-theme', next);
    window.dispatchEvent(new CustomEvent('m4:themechange', { detail: { theme: next } }));
  };

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!document.startViewTransition || reducedMotion) {
    apply();
    return;
  }

  const rect = event?.currentTarget?.getBoundingClientRect?.();
  const x = Math.round(event?.clientX || (rect ? rect.left + rect.width / 2 : window.innerWidth - 48));
  const y = Math.round(event?.clientY || (rect ? rect.top + rect.height / 2 : 48));

  // Radio generoso para cubrir cualquier esquina incluso con barras del navegador en móvil
  const vw = Math.max(document.documentElement.clientWidth, window.innerWidth || 0);
  const vh = Math.max(document.documentElement.clientHeight, window.innerHeight || 0);
  const endRadius = Math.ceil(
    Math.hypot(Math.max(x, vw - x), Math.max(y, vh - y)) * 1.15
  );

  html.classList.add('is-theme-transitioning');

  let transition;
  try {
    transition = document.startViewTransition(() => {
      apply();
    });
  } catch {
    html.classList.remove('is-theme-transitioning');
    apply();
    return;
  }

  transition.ready
    .then(() => {
      const anim = html.animate(
        {
          clipPath: [
            `circle(0px at ${x}px ${y}px)`,
            `circle(${endRadius}px at ${x}px ${y}px)`,
          ],
        },
        {
          duration: 500,
          easing: 'ease-out',
          pseudoElement: '::view-transition-new(root)',
        }
      );

      anim.onfinish = () => {
        html.classList.remove('is-theme-transitioning');
      };
    })
    .catch(() => {
      html.classList.remove('is-theme-transitioning');
    });

  transition.finished.finally(() => {
    html.classList.remove('is-theme-transitioning');
  });
}

let systemSchemeListenerBound = false;

/**
 * Initializes theme state, binds all [data-theme-toggle] controls,
 * listens to OS prefers-color-scheme changes when no manual override exists,
 * and emits initial event.
 * @returns {'day' | 'night'}
 */
export function initTheme() {
  const initialTheme = getStoredTheme() ?? getSystemPreferredTheme();
  applyThemeToDOM(initialTheme);

  const toggleButtons = document.querySelectorAll('[data-theme-toggle]');
  toggleButtons.forEach((btn) => {
    btn.addEventListener('click', (event) => {
      toggleTheme(event);
    });
  });

  // Sync automatically with OS dark/light changes only when user has NOT set a manual choice
  if (!systemSchemeListenerBound && typeof window.matchMedia === 'function') {
    systemSchemeListenerBound = true;
    const darkSchemeQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleSystemSchemeChange = (event) => {
      if (getStoredTheme() !== null) return;
      const nextTheme = event.matches ? 'night' : 'day';
      applyThemeToDOM(nextTheme);
      emitThemeChange(nextTheme, 'system');
    };

    if (typeof darkSchemeQuery.addEventListener === 'function') {
      darkSchemeQuery.addEventListener('change', handleSystemSchemeChange);
    } else if (typeof darkSchemeQuery.addListener === 'function') {
      darkSchemeQuery.addListener(handleSystemSchemeChange);
    }
  }

  emitThemeChange(initialTheme, 'init');
  return initialTheme;
}
