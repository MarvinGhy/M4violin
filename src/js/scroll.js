/**
 * M4Violin — Smooth Scroll Engine, Top Progress String & Ambient Color-Scrubbing
 * - Lenis active strictly on fine-pointer desktop devices without reduced-motion
 * - Native OS scroll preserved 100% on touch mobile/tablet devices
 * - Synced with gsap.ticker & ScrollTrigger.update
 */

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger);

let lenisInstance = null;
let tickerHandler = null;

/**
 * Returns the active Lenis instance (desktop fine-pointer only) or null.
 * @returns {Lenis | null}
 */
export function getLenis() {
  return lenisInstance;
}

/**
 * Smoothly scrolls to a CSS selector or HTMLElement using Lenis on desktop
 * or native scrollIntoView on touch / reduced-motion environments.
 * @param {string | HTMLElement} target
 * @param {{ offset?: number }} [options]
 */
export function scrollToTarget(target, { offset = 0 } = {}) {
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const el = typeof target === 'string' ? document.querySelector(target) : target;
  if (!el) return;

  if (lenisInstance && !prefersReducedMotion) {
    lenisInstance.scrollTo(el, {
      offset,
      duration: 1.15,
      easing: (t) => 1 - Math.pow(1 - t, 4),
    });
    return;
  }

  const top = el.getBoundingClientRect().top + window.scrollY + offset;
  window.scrollTo({
    top: Math.max(0, top),
    behavior: prefersReducedMotion ? 'auto' : 'smooth',
  });
}

/**
 * Initializes Lenis (desktop only), top 2px progress string, and ambient halo color-scrubbing.
 */
export function initScroll() {
  // Prevent dynamic mobile URL/address-bar show/hide on upward scroll reversal
  // from firing synchronous ScrollTrigger layout recalculations mid-gesture
  ScrollTrigger.config({
    ignoreMobileResize: true,
  });

  const isCoarsePointer = window.matchMedia('(pointer: coarse)').matches;
  const isFinePointer = window.matchMedia('(pointer: fine)').matches && !isCoarsePointer;
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // 1. Lenis Smooth Scroll — strictly desktop pointer: fine & no reduced motion
  if (isFinePointer && !prefersReducedMotion && !lenisInstance) {
    lenisInstance = new Lenis({
      duration: 1.15,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      syncTouch: false,
    });

    document.documentElement.classList.add('lenis-active');

    lenisInstance.on('scroll', ScrollTrigger.update);

    tickerHandler = (time) => {
      lenisInstance?.raf(time * 1000);
    };

    gsap.ticker.add(tickerHandler);
    gsap.ticker.lagSmoothing(0);
  }

  // 2. Cuerda de Progreso Superior (2px fixed top string, scaleX 0 -> 1)
  const progressString = document.querySelector('[data-scroll-progress]');
  if (progressString) {
    gsap.fromTo(
      progressString,
      { scaleX: 0 },
      {
        scaleX: 1,
        ease: 'none',
        scrollTrigger: {
          trigger: document.documentElement,
          start: 'top top',
          end: 'bottom bottom',
          scrub: true,
        },
      }
    );
  }

  // 3. Temperatura de Luz Ambiental (Color-Scrubbing via fixed GPU opacity/transform layers)
  const warmHalo = document.querySelector('[data-ambient-warm]');
  const burgundyHalo = document.querySelector('[data-ambient-burgundy]');

  if (warmHalo && burgundyHalo && !prefersReducedMotion) {
    const ambientTl = gsap.timeline({
      scrollTrigger: {
        trigger: document.documentElement,
        start: 'top top',
        end: 'bottom bottom',
        scrub: 1.2,
      },
    });

    ambientTl
      .to(
        warmHalo,
        {
          opacity: 0.32,
          xPercent: -12,
          yPercent: 14,
          ease: 'none',
        },
        0
      )
      .to(
        burgundyHalo,
        {
          opacity: 0.96,
          xPercent: 12,
          yPercent: -14,
          ease: 'none',
        },
        0
      );
  }
}
