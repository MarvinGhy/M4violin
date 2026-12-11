/**
 * M4 Violin — Editorial Hero Reveal (GSAP SplitText) & Apple-Style 3D Violin Stage
 * - Masked line reveal with GSAP SplitText (waits for Fraunces/Instrument Sans font load)
 * - Automatic luxury fine-line SVG fallback if /media/img/violin-1910.png is missing
 * - ScrollTrigger scrub choreography: violin rotates (-6deg), rises with parallax & scales 1 -> 1.04
 *   while bow glides gently in counter-motion
 * - Subtle 3D desktop cursor tilt (max ±3deg, pointer: fine only)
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
 * Wires graceful image loading & automatic luxury SVG fallback for violin-1910.png and arco.png.
 */
function setupViolinAssets() {
  const violinImg = document.querySelector('[data-violin-img]');
  const bowImg = document.querySelector('[data-bow-img]');
  const fallbackEl = document.querySelector('[data-violin-fallback]');
  const realStageEl = document.querySelector('[data-violin-real-stage]');

  const activateFallback = () => {
    if (realStageEl) realStageEl.classList.add('hidden');
    if (fallbackEl) fallbackEl.classList.remove('hidden');
  };

  const activateRealStage = () => {
    if (realStageEl) realStageEl.classList.remove('hidden');
    if (fallbackEl) fallbackEl.classList.add('hidden');
  };

  if (violinImg instanceof HTMLImageElement) {
    violinImg.addEventListener('error', activateFallback);
    violinImg.addEventListener('load', () => {
      if (violinImg.naturalWidth > 0) {
        activateRealStage();
      } else {
        activateFallback();
      }
    });

    // Handle cached image state immediately
    if (violinImg.complete) {
      if (violinImg.naturalWidth > 0) {
        activateRealStage();
      } else {
        activateFallback();
      }
    }
  } else {
    activateFallback();
  }

  if (bowImg instanceof HTMLImageElement) {
    const hideBow = () => {
      const bowLayer = bowImg.closest('[data-bow-scroll-layer]');
      if (bowLayer) bowLayer.classList.add('hidden');
    };

    bowImg.addEventListener('error', hideBow);
    if (bowImg.complete && bowImg.naturalWidth === 0) {
      hideBow();
    }
  }
}

/**
 * Runs masked line reveal via GSAP SplitText once web fonts settle (with timeout guard).
 */
async function initHeroTypographyReveal() {
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const titleEl = document.querySelector('[data-hero-split-title]');
  const subtitleEl = document.querySelector('[data-hero-split-subtitle]');
  const staggeredMeta = document.querySelectorAll('[data-hero-fade]');

  if (prefersReducedMotion) {
    gsap.set([titleEl, subtitleEl, ...staggeredMeta].filter(Boolean), {
      opacity: 1,
      y: 0,
      clearProps: 'transform,opacity',
    });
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

  const microEl = document.querySelector('[data-hero-micro]');
  if (microEl) {
    tl.from(microEl, { y: 12, opacity: 0, duration: 0.65 }, 0.04);
  }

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
      0.1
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
      0.28
    );
  }

  if (staggeredMeta.length > 0) {
    tl.from(
      staggeredMeta,
      {
        y: 16,
        opacity: 0,
        duration: 0.8,
        stagger: 0.09,
        clearProps: 'transform',
      },
      0.42
    );
  }

  const stageWrap = document.querySelector('[data-violin-stage-entry]');
  if (stageWrap) {
    tl.from(
      stageWrap,
      {
        y: 26,
        opacity: 0,
        scale: 0.97,
        duration: 1.1,
        ease: 'power4.out',
      },
      0.2
    );
  }
}

/**
 * Sets up ScrollTrigger scrub choreography and subtle 3D desktop cursor tilt for the violin stage.
 */
function initViolinChoreography() {
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const heroSection = document.getElementById('inicio');
  const violinLayer = document.querySelector('[data-violin-scroll-layer]');
  const bowLayer = document.querySelector('[data-bow-scroll-layer]');
  const tiltTarget = document.querySelector('[data-violin-tilt]');

  if (prefersReducedMotion || !heroSection) return;

  // Scroll choreography (scrub: 1) as visitor exits Hero downward
  const scrollTl = gsap.timeline({
    scrollTrigger: {
      trigger: heroSection,
      start: 'top top',
      end: 'bottom top',
      scrub: 1,
    },
  });

  if (violinLayer) {
    scrollTl.to(
      violinLayer,
      {
        rotation: -6,
        y: -46,
        scale: 1.04,
        ease: 'none',
      },
      0
    );
  }

  if (bowLayer && !bowLayer.classList.contains('hidden')) {
    gsap.set(bowLayer, { z: 34 });
    scrollTl.to(
      bowLayer,
      {
        x: 34,
        y: 26,
        rotation: 8,
        ease: 'none',
      },
      0
    );
  }

  // Subtle 3D tilt following cursor on desktop fine-pointer devices (max ±3deg)
  const supportsFineHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (!supportsFineHover || !tiltTarget) return;

  const setRotateX = gsap.quickTo(tiltTarget, 'rotationX', {
    duration: 0.65,
    ease: 'power3.out',
  });
  const setRotateY = gsap.quickTo(tiltTarget, 'rotationY', {
    duration: 0.65,
    ease: 'power3.out',
  });

  heroSection.addEventListener(
    'pointermove',
    (event) => {
      const rect = heroSection.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const normX = (event.clientX - rect.left) / rect.width - 0.5;
      const normY = (event.clientY - rect.top) / rect.height - 0.5;

      // Clamped strictly to ±3deg for restrained luxury spatial feel
      setRotateY(gsap.utils.clamp(-3, 3, normX * 6));
      setRotateX(gsap.utils.clamp(-3, 3, -normY * 6));
    },
    { passive: true }
  );

  heroSection.addEventListener('pointerleave', () => {
    setRotateX(0);
    setRotateY(0);
  });
}

/**
 * Bootstraps Hero assets, SplitText typography reveal, and 3D violin choreography.
 */
export function initHero() {
  setupViolinAssets();
  initHeroTypographyReveal();
  initViolinChoreography();
}
