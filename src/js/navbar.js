/**
 * M4 Violin — Smart Floating Liquid-Glass Navigation Bar
 * - Capsule bar fixed at top with hide-on-scroll-down (>120px) and instant reveal on scroll-up
 * - Scroll Spy powered by GSAP ScrollTrigger
 * - Accessible mobile liquid-glass menu drawer (aria-expanded, Escape close, outside click close)
 * - Connects theme button(s) directly to existing toggleTheme (preserving View Transitions API)
 */

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { toggleTheme } from './theme.js';
import { scrollToTarget } from './scroll.js';

gsap.registerPlugin(ScrollTrigger);

const HIDE_THRESHOLD_PX = 120;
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
  let lastScrollY = window.scrollY;

  // Bind theme switcher button(s) cleanly to the validated toggleTheme function
  navThemeButtons.forEach((btn) => {
    btn.addEventListener('click', (event) => {
      toggleTheme(event);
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

  // Auto-close mobile drawer when transitioning to desktop breakpoint
  const desktopQuery = window.matchMedia('(min-width: 768px)');
  desktopQuery.addEventListener('change', (e) => {
    if (e.matches && isMenuOpen) {
      setMobileMenuOpen(false);
    }
  });

  // Smooth anchor scrolling across desktop (Lenis) and mobile (native)
  scrollLinks.forEach((link) => {
    link.addEventListener('click', (event) => {
      const href = link.getAttribute('href');
      if (!href || !href.startsWith('#')) return;

      const targetEl = document.querySelector(href);
      if (!targetEl) return;

      event.preventDefault();
      if (isMenuOpen) {
        setMobileMenuOpen(false);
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

  // Smart hide-on-down / instant reveal-on-up scroll behavior
  if (navShell) {
    ScrollTrigger.create({
      start: 0,
      end: 'max',
      onUpdate: (self) => {
        const currentY = self.scroll();
        const delta = currentY - lastScrollY;

        navShell.classList.toggle('is-scrolled', currentY > 28);

        if (isMenuOpen || currentY <= HIDE_THRESHOLD_PX || navShell.matches(':focus-within')) {
          navShell.classList.remove('is-nav-hidden');
        } else if (delta > 4) {
          navShell.classList.add('is-nav-hidden');
        } else if (delta < -3) {
          navShell.classList.remove('is-nav-hidden');
        }

        lastScrollY = currentY;
      },
    });
  }

  setActiveSection('inicio');
}
