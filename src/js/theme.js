/**
 * M4 Violin — Dual Theme Engine (Día · Champagne ⇄ Noche · Borgoña)
 * - Auto-detection by local hour (06:00–18:59 -> day, 19:00–05:59 -> night)
 * - Manual override persisted in localStorage ('m4-theme')
 * - Circular View Transitions API reveal from exact click coordinates (clientX, clientY)
 * - Respects prefers-reduced-motion and degrades gracefully
 */

export const THEME_STORAGE_KEY = 'm4-theme';
const VALID_THEMES = new Set(['day', 'night']);
const TRANSITION_DURATION_MS = 650;
const RUBATO_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';

let fallbackTimer = null;

/**
 * Computes theme automatically from the visitor's local clock.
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
  return getStoredTheme() ?? getAutoThemeByHour();
}

/**
 * Applies theme attributes to <html> immediately.
 * @param {'day' | 'night'} theme
 */
function applyThemeToDOM(theme) {
  const root = document.documentElement;
  root.setAttribute('data-theme', theme);
  root.style.colorScheme = theme === 'night' ? 'dark' : 'light';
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
  const endRadius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y)
  );

  const transition = document.startViewTransition(() => {
    applyThemeToDOM(nextTheme);
    emitThemeChange(nextTheme, 'manual');
  });

  transition.ready
    .then(() => {
      document.documentElement.animate(
        {
          clipPath: [
            `circle(0px at ${x}px ${y}px)`,
            `circle(${endRadius}px at ${x}px ${y}px)`,
          ],
        },
        {
          duration: TRANSITION_DURATION_MS,
          easing: RUBATO_EASING,
          pseudoElement: '::view-transition-new(root)',
        }
      );
    })
    .catch(() => {
      // If view transition was aborted by rapid consecutive clicks, DOM state is already updated.
    });
}

/**
 * Toggles between 'day' and 'night'.
 * @param {MouseEvent | PointerEvent | HTMLElement | null} [origin]
 * @returns {'day' | 'night'}
 */
export function toggleTheme(origin = null) {
  const next = getCurrentTheme() === 'day' ? 'night' : 'day';
  setTheme(next, origin);
  return next;
}

/**
 * Initializes theme state, binds all [data-theme-toggle] controls, and emits initial event.
 * @returns {'day' | 'night'}
 */
export function initTheme() {
  const initialTheme = getCurrentTheme();
  applyThemeToDOM(initialTheme);

  const toggleButtons = document.querySelectorAll('[data-theme-toggle]');
  toggleButtons.forEach((btn) => {
    btn.addEventListener('click', (event) => {
      toggleTheme(event);
    });
  });

  emitThemeChange(initialTheme, 'init');
  return initialTheme;
}
