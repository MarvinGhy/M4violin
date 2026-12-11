/**
 * M4 Violin — Brand Signature: "Las 4 Cuerdas Vivas" (Sol · Re · La · Mi)
 * - 4 full-width 1px SVG strings drawn left-to-right on scroll via GSAP DrawSVGPlugin
 * - Organic pizzicato quadratic Bézier pluck on cursor crossing (desktop) and swipe (mobile)
 *   releasing with elastic.out(1.1, 0.35)
 */

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { DrawSVGPlugin } from 'gsap/DrawSVGPlugin';

gsap.registerPlugin(ScrollTrigger, DrawSVGPlugin);

const VIEWBOX_WIDTH = 1000;
const REST_Y = 28;
const MAX_PULL_Y = 18;

/**
 * Initializes DrawSVG reveal and interactive pizzicato physics on Las 4 Cuerdas Vivas.
 */
export function initLivingStrings() {
  const section = document.querySelector('[data-living-strings]');
  if (!section) return;

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const rows = Array.from(section.querySelectorAll('[data-string-row]'));
  const paths = rows.map((row) => row.querySelector('[data-string-path]')).filter(Boolean);
  const notes = rows.map((row) => row.querySelector('[data-string-note]')).filter(Boolean);

  if (paths.length === 0) return;

  // 1. Scroll-triggered DrawSVG left-to-right cascade
  if (!prefersReducedMotion) {
    gsap.set(paths, { drawSVG: '0%' });
    gsap.set(notes, { opacity: 0, x: -8 });

    const drawTl = gsap.timeline({
      scrollTrigger: {
        trigger: section,
        start: 'top 84%',
        once: true,
      },
    });

    drawTl
      .to(
        paths,
        {
          drawSVG: '100%',
          duration: 1.05,
          stagger: 0.12,
          ease: 'power4.out',
        },
        0
      )
      .to(
        notes,
        {
          opacity: 1,
          x: 0,
          duration: 0.65,
          stagger: 0.12,
          ease: 'power4.out',
        },
        0.04
      );
  }

  // Skip elastic oscillation if user prefers reduced motion
  if (prefersReducedMotion) return;

  // 2. Per-string pizzicato state & elastic release
  const stringControllers = rows
    .map((row) => {
      const hitArea = row.querySelector('[data-string-hit]');
      const path = row.querySelector('[data-string-path]');
      const note = row.querySelector('[data-string-note]');
      if (!hitArea || !path) return null;

      const state = { cx: VIEWBOX_WIDTH / 2, cy: REST_Y };
      let lastLocalY = null;
      let isPlucking = false;
      let lastTouchPluckAt = 0;

      const renderPath = () => {
        path.setAttribute(
          'd',
          `M 0 ${REST_Y} Q ${state.cx.toFixed(1)} ${state.cy.toFixed(1)} ${VIEWBOX_WIDTH} ${REST_Y}`
        );
      };

      const pulseNote = () => {
        if (!note) return;
        gsap.fromTo(
          note,
          { opacity: 1, scale: 1.08 },
          { opacity: 0.85, scale: 1, duration: 0.55, ease: 'power3.out', overwrite: 'auto' }
        );
      };

      const releaseString = () => {
        if (!isPlucking) return;
        isPlucking = false;
        gsap.killTweensOf(state);
        gsap.to(state, {
          cx: state.cx,
          cy: REST_Y,
          duration: 1.25,
          ease: 'elastic.out(1.1, 0.35)',
          onUpdate: renderPath,
        });
      };

      const triggerImpulse = (clientX, direction = 1) => {
        const rect = hitArea.getBoundingClientRect();
        if (rect.width <= 0) return;

        const normX = gsap.utils.clamp(0.06, 0.94, (clientX - rect.left) / rect.width);
        state.cx = normX * VIEWBOX_WIDTH;
        state.cy = REST_Y + direction * (MAX_PULL_Y * 0.88);
        renderPath();
        pulseNote();

        gsap.killTweensOf(state);
        gsap.to(state, {
          cy: REST_Y,
          duration: 1.25,
          ease: 'elastic.out(1.1, 0.35)',
          onUpdate: renderPath,
        });
      };

      // Desktop cursor crossing & gentle bow pull
      hitArea.addEventListener(
        'pointermove',
        (event) => {
          if (event.pointerType === 'touch') return;

          const rect = hitArea.getBoundingClientRect();
          if (rect.width <= 0 || rect.height <= 0) return;

          const localX = gsap.utils.clamp(0.04, 0.96, (event.clientX - rect.left) / rect.width);
          const localY = event.clientY - rect.top - rect.height / 2;

          // Detect direct cross over the horizontal center line for instant pizzicato snap
          if (lastLocalY !== null && Math.sign(lastLocalY) !== Math.sign(localY) && Math.abs(localY - lastLocalY) > 2) {
            const dir = localY >= 0 ? 1 : -1;
            isPlucking = false;
            triggerImpulse(event.clientX, dir);
            lastLocalY = localY;
            return;
          }

          if (Math.abs(localY) <= rect.height * 0.42) {
            gsap.killTweensOf(state);
            isPlucking = true;
            state.cx = localX * VIEWBOX_WIDTH;
            state.cy = REST_Y + gsap.utils.clamp(-MAX_PULL_Y, MAX_PULL_Y, localY * 0.9);
            renderPath();
          } else {
            releaseString();
          }

          lastLocalY = localY;
        },
        { passive: true }
      );

      hitArea.addEventListener('pointerleave', () => {
        lastLocalY = null;
        releaseString();
      });

      // Click / tap pluck fallback for accessible direct interaction
      hitArea.addEventListener('pointerdown', (event) => {
        if (event.pointerType === 'touch') return;
        triggerImpulse(event.clientX, 1);
      });

      return {
        hitArea,
        pluckFromTouch(clientX, clientY, velocityY) {
          const now = performance.now();
          if (now - lastTouchPluckAt < 180) return;
          const rect = hitArea.getBoundingClientRect();
          if (clientY >= rect.top && clientY <= rect.bottom) {
            lastTouchPluckAt = now;
            triggerImpulse(clientX, velocityY >= 0 ? 1 : -1);
          }
        },
      };
    })
    .filter(Boolean);

  // Mobile passive touch strum (preserves 100% native OS vertical scrolling)
  let prevTouchY = null;

  section.addEventListener(
    'touchstart',
    (event) => {
      const touch = event.touches[0];
      if (!touch) return;
      prevTouchY = touch.clientY;
      stringControllers.forEach((ctrl) => ctrl.pluckFromTouch(touch.clientX, touch.clientY, 1));
    },
    { passive: true }
  );

  section.addEventListener(
    'touchmove',
    (event) => {
      const touch = event.touches[0];
      if (!touch) return;
      const dy = prevTouchY === null ? 1 : touch.clientY - prevTouchY;
      prevTouchY = touch.clientY;
      stringControllers.forEach((ctrl) => ctrl.pluckFromTouch(touch.clientX, touch.clientY, dy));
    },
    { passive: true }
  );

  section.addEventListener(
    'touchend',
    () => {
      prevTouchY = null;
    },
    { passive: true }
  );
}
