/**
 * M4 Violin — Metallic 1px Border Spotlight Controller
 * Tracks pointer coordinates (--mx, --my) on .spotlight-card elements
 * via requestAnimationFrame, strictly on fine-pointer desktop devices.
 */

const PROXIMITY_MARGIN_PX = 140;

/**
 * Initializes spotlight pointer tracking if device supports hover + fine pointer.
 * @returns {() => void} Cleanup callback
 */
export function initSpotlight() {
  const finePointerQuery = window.matchMedia('(hover: hover) and (pointer: fine)');
  if (!finePointerQuery.matches) {
    return () => {};
  }

  let pointerX = -9999;
  let pointerY = -9999;
  let rafId = 0;

  function updateCards() {
    rafId = 0;
    const cards = document.querySelectorAll('.spotlight-card');

    cards.forEach((card) => {
      const rect = card.getBoundingClientRect();
      const withinBounds =
        pointerX >= rect.left - PROXIMITY_MARGIN_PX &&
        pointerX <= rect.right + PROXIMITY_MARGIN_PX &&
        pointerY >= rect.top - PROXIMITY_MARGIN_PX &&
        pointerY <= rect.bottom + PROXIMITY_MARGIN_PX;

      if (withinBounds) {
        const x = pointerX - rect.left;
        const y = pointerY - rect.top;
        card.style.setProperty('--mx', `${x.toFixed(1)}px`);
        card.style.setProperty('--my', `${y.toFixed(1)}px`);
        card.style.setProperty('--spotlight-opacity', '1');
      } else {
        card.style.setProperty('--spotlight-opacity', '0');
      }
    });
  }

  function handlePointerMove(event) {
    pointerX = event.clientX;
    pointerY = event.clientY;
    if (!rafId) {
      rafId = window.requestAnimationFrame(updateCards);
    }
  }

  function handlePointerLeave() {
    pointerX = -9999;
    pointerY = -9999;
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    document.querySelectorAll('.spotlight-card').forEach((card) => {
      card.style.setProperty('--spotlight-opacity', '0');
    });
  }

  window.addEventListener('pointermove', handlePointerMove, { passive: true });
  document.addEventListener('pointerleave', handlePointerLeave, { passive: true });
  window.addEventListener('blur', handlePointerLeave);

  return () => {
    window.removeEventListener('pointermove', handlePointerMove);
    document.removeEventListener('pointerleave', handlePointerLeave);
    window.removeEventListener('blur', handlePointerLeave);
    if (rafId) {
      window.cancelAnimationFrame(rafId);
    }
  };
}
