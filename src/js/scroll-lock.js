/**
 * M4Violin — Reusable iOS Safari / Android / Desktop Body Scroll Lock Utility
 * - Reference-counted by lock ID so multiple modals/sheets never conflict
 * - Saves exact window.scrollY, pins body with position:fixed + top:-scrollY + width:100%,
 *   and compensates desktop scrollbar width to prevent horizontal layout shift
 * - Restores exact scroll position with behavior:'instant' (zero jump-to-top) and resumes Lenis
 * - Exposes isBodyScrollLocked() so navbar auto-hide ignores synthetic scroll resets while locked
 */

import { getLenis } from './scroll.js';

/** @type {Set<string>} */
const activeLocks = new Set();

let savedScrollY = 0;
let isLocked = false;

/**
 * Returns whether at least one modal/sheet currently holds a body scroll lock.
 * @returns {boolean}
 */
export function isBodyScrollLocked() {
  return isLocked;
}

/**
 * Locks background page scrolling safely across iOS Safari, Android Chrome, and desktop browsers.
 * @param {string} lockId Unique identifier for the requesting overlay (e.g. 'gallery-lightbox')
 */
export function lockBodyScroll(lockId = 'default') {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  activeLocks.add(lockId);
  if (isLocked) return;

  isLocked = true;
  savedScrollY =
    window.scrollY ||
    window.pageYOffset ||
    document.documentElement.scrollTop ||
    0;

  const scrollbarWidth = Math.max(
    0,
    window.innerWidth - document.documentElement.clientWidth
  );

  // Pause Lenis before freezing body geometry
  getLenis()?.stop();

  const html = document.documentElement;
  const body = document.body;

  html.classList.add('is-scroll-locked');
  html.style.overflow = 'hidden';
  html.style.overscrollBehavior = 'none';

  body.classList.add('is-scroll-locked');
  body.style.overflow = 'hidden';
  body.style.position = 'fixed';
  body.style.top = `-${savedScrollY}px`;
  body.style.left = '0';
  body.style.right = '0';
  body.style.width = '100%';

  if (scrollbarWidth > 0) {
    body.style.paddingRight = `${scrollbarWidth}px`;
    html.style.setProperty('--m4-scrollbar-comp', `${scrollbarWidth}px`);
  }
}

/**
 * Releases a specific overlay's scroll lock. When the final lock is released,
 * restores body styles and jumps back instantaneously to the exact saved scrollY.
 * @param {string} lockId
 */
export function unlockBodyScroll(lockId = 'default') {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  activeLocks.delete(lockId);
  if (!isLocked || activeLocks.size > 0) return;

  const targetY = savedScrollY;
  const html = document.documentElement;
  const body = document.body;

  html.classList.remove('is-scroll-locked');
  html.style.removeProperty('overflow');
  html.style.removeProperty('overscroll-behavior');
  html.style.removeProperty('--m4-scrollbar-comp');

  body.classList.remove('is-scroll-locked');
  body.style.removeProperty('overflow');
  body.style.removeProperty('position');
  body.style.removeProperty('top');
  body.style.removeProperty('left');
  body.style.removeProperty('right');
  body.style.removeProperty('width');
  body.style.removeProperty('padding-right');

  // Restore exact vertical position instantaneously without smooth-scroll animation
  const prevScrollBehavior = html.style.scrollBehavior;
  html.style.scrollBehavior = 'auto';
  try {
    window.scrollTo({ top: targetY, left: 0, behavior: 'instant' });
  } catch {
    window.scrollTo(0, targetY);
  }
  html.style.scrollBehavior = prevScrollBehavior;

  isLocked = false;

  // Notify navbar scroll spy/auto-hide to re-anchor at targetY without triggering a false delta
  window.dispatchEvent(
    new CustomEvent('m4:scroll-unlock', {
      detail: { scrollY: targetY },
    })
  );

  // Resume Lenis on desktop fine-pointer devices
  getLenis()?.start();
}

/**
 * Emergency cleanup helper (e.g. pagehide) to release every active lock safely.
 */
export function releaseAllBodyScrollLocks() {
  if (activeLocks.size === 0 && !isLocked) return;
  activeLocks.clear();
  unlockBodyScroll('__force__');
}
