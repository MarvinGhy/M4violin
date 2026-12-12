/**
 * M4Violin — Smart Floating Liquid-Glass Navigation Bar
 * - Capsule bar fixed at top with reliable directional auto-hide (>96px down, >8px delta)
 *   and instant reveal on upward scroll (>8px delta or <80px near top)
 * - Works identically across 60Hz–240Hz Lenis desktop wheel and iOS/Android native touch scroll
 * - Scroll Spy powered by GSAP ScrollTrigger
 * - Accessible mobile liquid-glass menu drawer (aria-expanded, Escape close, outside click close)
 * - Connects theme button(s) directly to validated toggleTheme (preserving View Transitions API)
 */

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { toggleTheme } from './theme.js';
import { scrollToTarget } from './scroll.js';

gsap.registerPlugin(ScrollTrigger);

const HIDE_AFTER_Y = 96;
const TOP_SAFE_ZONE_Y = 80;
const DIRECTION_DELTA_PX = 8;
const SECTION_IDS = ['inicio', 'repertorio', 'escenarios', 'paquetes'];

/**
 * Initializes smart floating navbar, scroll spy, smooth anchors, theme toggle binding, and mobile drawer.
 */
export function initNavbar() {
  const navShell = document.querySelector('[data-nav-shell]');
  const mobileToggleBtn = document.querySelector('[data-mobile-menu-toggle]');
  const mobileMenu = document.querySelector('[data-mobile-menu]');
  const mobileBackdrop = document.querySelector('[data-mobile-backdrop]');
  const mobileIcon = document.querySelector('[data-mobile-menu-icon]');
  const navLinks = Array.from(document.querySelectorAll('[data-nav-link]'));
  const scrollLinks = Array.from(document.querySelectorAll('[data-scroll-link]'));
  const navThemeButtons = Array.from(document.querySelectorAll('[data-nav-theme-toggle]'));

  let isMenuOpen = false;

  // Bind theme switcher button(s) cleanly to the validated toggleTheme function
  navThemeButtons.forEach((btn) => {
    btn.addEventListener('click', (event) => {
      toggleTheme(event);
      if (event.detail > 0 && btn instanceof HTMLElement) {
        btn.blur();
      }
    });
  });

  // Mobile Drawer state manager
  function setMobileMenuOpen(open, { returnFocus = false } = {}) {
    if (!mobileMenu || !mobileToggleBtn) return;
    isMenuOpen = open;

    mobileToggleBtn.setAttribute('aria-expanded', String(open));
    mobileToggleBtn.setAttribute(
      'aria-label',
      open ? 'Cerrar menú de navegación' : 'Abrir menú de navegación'
    );

    mobileMenu.classList.toggle('is-open', open);
    mobileMenu.setAttribute('aria-hidden', String(!open));

    if (mobileBackdrop) {
      mobileBackdrop.classList.toggle('is-open', open);
    }

    if (mobileIcon) {
      mobileIcon.classList.toggle('ph-list', !open);
      mobileIcon.classList.toggle('ph-x', open);
    }

    // Never hide navbar while drawer is open
    if (open && navShell) {
      navShell.classList.remove('is-nav-hidden');
    }

    if (!open && returnFocus) {
      mobileToggleBtn.focus();
    }
  }

  if (mobileToggleBtn) {
    mobileToggleBtn.addEventListener('click', () => {
      setMobileMenuOpen(!isMenuOpen);
    });
  }

  if (mobileBackdrop) {
    mobileBackdrop.addEventListener('click', () => {
      setMobileMenuOpen(false);
    });
  }

  // Close mobile drawer on Escape
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && isMenuOpen) {
      setMobileMenuOpen(false, { returnFocus: true });
    }
  });

  // Auto-close mobile drawer when transitioning to desktop breakpoint or leaving page
  const desktopQuery = window.matchMedia('(min-width: 768px)');
  desktopQuery.addEventListener('change', (e) => {
    if (e.matches && isMenuOpen) {
      setMobileMenuOpen(false);
    }
  });

  window.addEventListener('pagehide', () => {
    if (isMenuOpen) {
      setMobileMenuOpen(false);
    }
  });

  // Smooth anchor scrolling across desktop (Lenis) and mobile (native)
  scrollLinks.forEach((link) => {
    link.addEventListener('click', (event) => {
      const href = link.getAttribute('href') || link.getAttribute('data-scroll-target');
      if (!href || !href.startsWith('#')) return;

      const targetEl = document.querySelector(href);
      if (!targetEl) return;

      event.preventDefault();
      if (isMenuOpen) {
        setMobileMenuOpen(false);
      }

      // Release residual pointer focus so auto-hide is not blocked after mouse/tap click
      if (event.detail > 0 && link instanceof HTMLElement) {
        link.blur();
      }

      const offset = href === '#inicio' ? 0 : -16;
      scrollToTarget(targetEl, { offset });
    });
  });

  // Active link helper (Scroll Spy)
  function setActiveSection(sectionId) {
    navLinks.forEach((link) => {
      const targetId = link.getAttribute('data-nav-link');
      const isActive = targetId === sectionId;
      link.classList.toggle('is-active', isActive);
      if (isActive) {
        link.setAttribute('aria-current', 'location');
      } else {
        link.removeAttribute('aria-current');
      }
    });
  }

  // Register ScrollTrigger Scroll Spy per section
  SECTION_IDS.forEach((id) => {
    const section = document.getElementById(id);
    if (!section) return;

    ScrollTrigger.create({
      trigger: section,
      start: 'top 46%',
      end: 'bottom 46%',
      onEnter: () => setActiveSection(id),
      onEnterBack: () => setActiveSection(id),
    });
  });

  // Reliable directional auto-hide using accumulated window.scrollY travel + hysteresis
  if (navShell) {
    let lastY = Math.max(0, window.scrollY);
    let anchorY = lastY;
    let direction = 0; // 1 = down, -1 = up
    let ticking = false;

    const hasProtectedFocus = () => {
      // Never hide if an element inside nav has active keyboard focus (:focus-visible)
      // or an input/select inside nav is actively focused
      if (navShell.querySelector(':focus-visible')) return true;
      const active = document.activeElement;
      if (active && navShell.contains(active) && /^(INPUT|SELECT|TEXTAREA)$/.test(active.tagName)) {
        return true;
      }
      return false;
    };

    const evaluateNavbarVisibility = () => {
      ticking = false;

      const maxScroll = Math.max(
        0,
        document.documentElement.scrollHeight - window.innerHeight
      );
      // Clamp rubber-band overscroll on iOS/Android at top and bottom bounds
      const currentY = Math.min(Math.max(0, window.scrollY), maxScroll > 0 ? maxScroll : Infinity);
      const stepDelta = currentY - lastY;

      navShell.classList.toggle('is-scrolled', currentY > 28);

      // Update directional anchor whenever scroll direction reverses
      if (stepDelta > 0.5) {
        if (direction !== 1) {
          direction = 1;
          anchorY = lastY;
        }
      } else if (stepDelta < -0.5) {
        if (direction !== -1) {
          direction = -1;
          anchorY = lastY;
        }
      }

      lastY = currentY;
      const travel = currentY - anchorY;

      if (isMenuOpen || currentY < TOP_SAFE_ZONE_Y || hasProtectedFocus()) {
        navShell.classList.remove('is-nav-hidden');
        anchorY = currentY;
        return;
      }

      if (currentY > HIDE_AFTER_Y && travel > DIRECTION_DELTA_PX) {
        navShell.classList.add('is-nav-hidden');
        anchorY = currentY;
      } else if (travel < -DIRECTION_DELTA_PX) {
        navShell.classList.remove('is-nav-hidden');
        anchorY = currentY;
      }
    };

    window.addEventListener(
      'scroll',
      () => {
        if (!ticking) {
          ticking = true;
          window.requestAnimationFrame(evaluateNavbarVisibility);
        }
      },
      { passive: true }
    );

    // Ensure keyboard Tab into a hidden navbar immediately reveals it
    navShell.addEventListener('focusin', () => {
      if (hasProtectedFocus()) {
        navShell.classList.remove('is-nav-hidden');
      }
    });
  }

  setActiveSection('inicio');
}
