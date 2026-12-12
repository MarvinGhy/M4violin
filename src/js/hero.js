/**
 * M4 Violin — Editorial Hero Reveal (GSAP SplitText) & Dual PNG Portrait Stage
 * - Masked line reveal with GSAP SplitText (waits for Fraunces/Instrument Sans font load)
 * - Dual stacked transparent PNG portraits (/media/img/hero-day.png & /media/img/hero-night.png)
 *   pre-decoded in memory for zero-flicker View Transitions API circular wave attire swap
 * - Restrained human-portrait ScrollTrigger scrub choreography: subtle vertical parallax & 1 -> 1.03 scale
 */

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';

gsap.registerPlugin(ScrollTrigger, SplitText);

let activeSubtitleSplit = null;

/**
 * Reverts any active SplitText wrapper on the hero subtitle before reactive theme copy swaps.
 */
export function revertHeroSubtitleSplit() {
  if (activeSubtitleSplit) {
    activeSubtitleSplit.revert();
    activeSubtitleSplit = null;
  }
}

/**
 * Pre-decodes both Day and Night portrait bitmaps and keeps ARIA visibility synchronized
 * so the circular View Transition swaps outfits instantaneously without decode flash.
 */
function setupHeroPortraits() {
  const dayImg = document.querySelector('[data-hero-portrait="day"]');
  const nightImg = document.querySelector('[data-hero-portrait="night"]');

  const syncAriaForTheme = (theme) => {
    const isNight = theme === 'night';
    if (dayImg instanceof HTMLImageElement) {
      if (isNight) {
        dayImg.setAttribute('aria-hidden', 'true');
      } else {
        dayImg.removeAttribute('aria-hidden');
      }
    }
    if (nightImg instanceof HTMLImageElement) {
      if (isNight) {
        nightImg.removeAttribute('aria-hidden');
      } else {
        nightImg.setAttribute('aria-hidden', 'true');
      }
    }
  };

  const warmDecode = (img) => {
    if (img instanceof HTMLImageElement && typeof img.decode === 'function') {
      img.decode().catch(() => {});
    }
  };

  warmDecode(dayImg);
  warmDecode(nightImg);

  const initialTheme = document.documentElement.getAttribute('data-theme') === 'night' ? 'night' : 'day';
  syncAriaForTheme(initialTheme);

  window.addEventListener('m4:themechange', (event) => {
    const nextTheme =
      event.detail?.theme ||
      (document.documentElement.getAttribute('data-theme') === 'night' ? 'night' : 'day');
    syncAriaForTheme(nextTheme);
  });
}

/**
 * Runs masked line reveal via GSAP SplitText once web fonts settle (with timeout guard).
 */
async function initHeroTypographyReveal() {
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const titleEl = document.querySelector('[data-hero-split-title]');
  const subtitleEl = document.querySelector('[data-hero-split-subtitle]');
  const metaEls = Array.from(document.querySelectorAll('[data-hero-fade]'));

  if (prefersReducedMotion) {
    const staticTargets = [titleEl, subtitleEl, ...metaEls].filter(Boolean);
    if (staticTargets.length > 0) {
      gsap.set(staticTargets, {
        opacity: 1,
        y: 0,
        clearProps: 'transform,opacity',
      });
    }
    return;
  }

  // Wait briefly for Fraunces + Instrument Sans so SplitText measures accurate line breaks
  try {
    await Promise.race([
      document.fonts.ready,
      new Promise((resolve) => window.setTimeout(resolve, 650)),
    ]);
  } catch {
    // Proceed cleanly even if FontFaceSet API is unavailable
  }

  const tl = gsap.timeline({
    defaults: { ease: 'power4.out' },
  });

  if (titleEl) {
    const titleSplit = SplitText.create(titleEl, {
      type: 'lines',
      mask: 'lines',
    });

    tl.from(
      titleSplit.lines,
      {
        yPercent: 108,
        opacity: 0,
        duration: 0.98,
        stagger: 0.1,
      },
      0.08
    );
  }

  if (subtitleEl) {
    activeSubtitleSplit = SplitText.create(subtitleEl, {
      type: 'lines',
      mask: 'lines',
    });

    tl.from(
      activeSubtitleSplit.lines,
      {
        yPercent: 112,
        opacity: 0,
        duration: 0.88,
        stagger: 0.08,
        onComplete: () => {
          // Revert subtitle split after entrance so reactive Día/Noche copy swaps cleanly
          revertHeroSubtitleSplit();
        },
      },
      0.26
    );
  }

  if (metaEls.length > 0) {
    tl.from(
      metaEls,
      {
        y: 12,
        opacity: 0,
        duration: 0.72,
        clearProps: 'transform',
      },
      0.38
    );
  }

  const stageWrap = document.querySelector('[data-hero-stage-entry]');
  if (stageWrap) {
    tl.from(
      stageWrap,
      {
        y: 20,
        opacity: 0,
        scale: 0.985,
        duration: 1.02,
        ease: 'power4.out',
      },
      0.16
    );
  }
}

/**
 * Sets up restrained ScrollTrigger scrub choreography tailored for a human portrait
 * (subtle vertical parallax + gentle 1 -> 1.03 scale, zero rotation).
 */
function initPortraitChoreography() {
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const heroSection = document.getElementById('inicio');
  const portraitLayer = document.querySelector('[data-hero-portrait-layer]');

  if (prefersReducedMotion || !heroSection || !portraitLayer) return;

  gsap.to(portraitLayer, {
    y: -20,
    scale: 1.03,
    transformOrigin: '50% 65%',
    ease: 'none',
    scrollTrigger: {
      trigger: heroSection,
      start: 'top top',
      end: 'bottom top',
      scrub: 1,
    },
  });
}

/**
 * Bootstraps Hero dual portraits, SplitText typography reveal, and portrait scroll parallax.
 */
export function initHero() {
  setupHeroPortraits();
  initHeroTypographyReveal();
  initPortraitChoreography();
}
