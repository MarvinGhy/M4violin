/**
 * M4Violin — Optical Liquid Glass Engine (iOS 26 Convex Bezel Refraction)
 * - Detects elements marked with [data-liquid-glass]
 * - On Chromium browsers (without prefers-reduced-motion):
 *   1. Paints a physical rounded-bezel convex displacement normal map on an offscreen <canvas>
 *      matching the exact border-box dimensions (width × height) of each element:
 *      neutral center rgb(128, 128, 0) for crisp legibility + smooth C¹ Snell-like convex
 *      gradient along the curved perimeter (R channel = X shift, G channel = Y shift).
 *   2. Injects a hidden <svg aria-hidden="true" class="sr-only"> containing an sRGB <filter>:
 *      feGaussianBlur(stdDeviation=10) -> feImage(canvasDataURL) -> feDisplacementMap(scale=28)
 *      -> feColorMatrix(saturate=1.65).
 *   3. Applies backdrop-filter: url(#lg-filter-{id}) and observes ResizeObserver (150ms debounce)
 *      so dynamic pill width changes (e.g., WhatsApp odometer badge) regenerate seamlessly.
 * - On Safari, Firefox, iOS WebKit, or prefers-reduced-motion:
 *   Applies .liquid-glass-fallback (blur(28px) saturate(210%) + calibrated denser tint + specular rim).
 */

const SVG_NS = 'http://www.w3.org/2000/svg';
const XLINK_NS = 'http://www.w3.org/1999/xlink';
const RESIZE_DEBOUNCE_MS = 150;

let svgHost = null;
let svgDefs = null;
let instanceSeq = 0;
let motionListenerBound = false;
let fontsRefreshBound = false;
const trackedElements = new Map();

/**
 * Detects whether the current engine reliably renders SVG <filter> chains
 * (feGaussianBlur + feImage + feDisplacementMap) inside CSS backdrop-filter.
 * Chromium (Chrome, Brave, Edge, Opera on Desktop/Android) supports this natively;
 * WebKit (Safari / iOS) and Gecko (Firefox) receive the calibrated optical fallback.
 * @returns {boolean}
 */
export function supportsOpticalBackdropFilter() {
  if (
    typeof window === 'undefined' ||
    typeof document === 'undefined' ||
    typeof CSS === 'undefined' ||
    typeof CSS.supports !== 'function'
  ) {
    return false;
  }

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return false;
  }

  if (!CSS.supports('backdrop-filter', 'url(#lg-probe)')) {
    return false;
  }

  const ua = navigator.userAgent || '';

  // All browsers on iOS/iPadOS use WebKit, which ignores SVG url(#...) in backdrop-filter
  const isIOS =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (isIOS) {
    return false;
  }

  // Exclude Gecko / Firefox
  if (/Firefox\/|FxiOS\//i.test(ua)) {
    return false;
  }

  const hasBrandChromium = Boolean(
    navigator.userAgentData?.brands?.some((b) =>
      /Chrom(e|ium)|Microsoft Edge|Brave|Opera/i.test(b.brand)
    )
  );

  const isChromium =
    hasBrandChromium ||
    Boolean(window.chrome) ||
    /Chrome\/|Chromium\/|Edg\/|OPR\//i.test(ua);

  return isChromium;
}

/**
 * Ensures the hidden SVG filter container exists in <body>.
 * Avoids display:none so SVG filter references stay active in the render tree.
 * @returns {SVGDefsElement}
 */
function ensureSvgDefs() {
  if (svgDefs && svgHost && document.body.contains(svgHost)) {
    return svgDefs;
  }

  svgHost = document.createElementNS(SVG_NS, 'svg');
  svgHost.setAttribute('aria-hidden', 'true');
  svgHost.setAttribute('focusable', 'false');
  svgHost.setAttribute('class', 'sr-only');
  svgHost.setAttribute('width', '0');
  svgHost.setAttribute('height', '0');
  svgHost.style.cssText =
    'position:fixed;top:0;left:0;width:0;height:0;overflow:hidden;pointer-events:none;opacity:0;';

  svgDefs = document.createElementNS(SVG_NS, 'defs');
  svgHost.appendChild(svgDefs);
  document.body.appendChild(svgHost);

  return svgDefs;
}

/**
 * Reads the effective corner radius of an element, clamped to half of its shortest side.
 * @param {HTMLElement} el
 * @param {number} width
 * @param {number} height
 * @returns {number}
 */
function resolveCornerRadius(el, width, height) {
  const maxR = Math.min(width, height) * 0.5;
  const computed = window.getComputedStyle(el).borderTopLeftRadius;
  const parsed = parseFloat(computed);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return maxR;
  }
  return Math.min(parsed, maxR);
}

/**
 * Generates a convex rounded-bezel displacement map Data URL on an offscreen <canvas>.
 * - Center plateau: exact neutral rgb(128, 128, 0) -> zero distortion of central backdrop
 * - Rounded bevel rim: C¹ smooth convex lens profile displacing R (X) and G (Y) inward
 *   along the exact analytical Rounded-Box Signed Distance Field normal.
 *
 * @param {number} width
 * @param {number} height
 * @param {number} radius
 * @param {HTMLCanvasElement} canvas
 * @returns {string} PNG Data URL
 */
function generateConvexBezelMap(width, height, radius, canvas) {
  const w = Math.max(2, Math.round(width));
  const h = Math.max(2, Math.round(height));

  canvas.width = w;
  canvas.height = h;

  const ctx = canvas.getContext('2d', { willReadFrequently: false });
  if (!ctx) return '';

  const imgData = ctx.createImageData(w, h);
  const data = imgData.data;

  const hx = w * 0.5;
  const hy = h * 0.5;
  const r = Math.max(2, Math.min(radius, hx, hy));

  // Physical curved glass bevel thickness along the pill perimeter (8px–20px),
  // preserving an undistorted neutral center plateau behind navigation & CTA labels
  const bezel = Math.max(8, Math.min(r * 0.72, 20));
  const invBezel = 1 / bezel;

  // Inner flat spine half-extents of the rounded rectangle
  const coreX = hx - r;
  const coreY = hy - r;

  let ptr = 0;

  for (let py = 0; py < h; py++) {
    const dy = py + 0.5 - hy;
    const absDy = dy < 0 ? -dy : dy;
    const signY = dy < 0 ? -1 : 1;
    const uy = absDy - coreY;

    for (let px = 0; px < w; px++) {
      const dx = px + 0.5 - hx;
      const absDx = dx < 0 ? -dx : dx;
      const signX = dx < 0 ? -1 : 1;
      const ux = absDx - coreX;

      let rCh = 128;
      let gCh = 128;

      // Evaluate Rounded-Box SDF & analytical outward unit normal near the perimeter
      if (ux > 0 || uy > 0) {
        const cx = ux > 0 ? ux : 0;
        const cy = uy > 0 ? uy : 0;
        const distFromSpine = Math.hypot(cx, cy);
        // depth = inward distance from the pill's outer boundary (0 at rim, >0 inside)
        const depth = r - distFromSpine;

        if (depth < bezel) {
          let nx = 0;
          let ny = 0;

          if (distFromSpine > 0.0001) {
            nx = (signX * cx) / distFromSpine;
            ny = (signY * cy) / distFromSpine;
          } else if (ux > uy) {
            nx = signX;
          } else {
            ny = signY;
          }

          // Normalized bevel progress: 0 at inner bevel boundary -> 1 at outer curved glass rim
          const rawT = 1 - Math.max(0, depth) * invBezel;
          const t = rawT > 1 ? 1 : rawT < 0 ? 0 : rawT;

          // Smooth C¹ convex glass profile (zero slope at center plateau, strong optical bend at rim)
          const smooth = t * t * (3 - 2 * t);
          const strength = smooth * Math.pow(t, 0.65);

          // Convex lens inward refraction normal mapped to [1..255] with 128 neutral midpoint
          const dispX = Math.round(128 - nx * strength * 127);
          const dispY = Math.round(128 - ny * strength * 127);

          rCh = dispX < 0 ? 0 : dispX > 255 ? 255 : dispX;
          gCh = dispY < 0 ? 0 : dispY > 255 ? 255 : dispY;
        }
      }

      data[ptr] = rCh;
      data[ptr + 1] = gCh;
      data[ptr + 2] = 0;
      data[ptr + 3] = 255;
      ptr += 4;
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return canvas.toDataURL('image/png');
}

/**
 * Builds or updates the SVG <filter> node for a tracked [data-liquid-glass] element.
 * Increments revision ID so Chromium Blink immediately invalidates its cached BackdropFilter DAG.
 * @param {HTMLElement} el
 * @param {{ uid: number, rev: number, canvas: HTMLCanvasElement, filterEl: SVGFilterElement | null, lastKey: string }} state
 */
function updateElementOpticalFilter(el, state) {
  const rect = el.getBoundingClientRect();
  const w = Math.round(rect.width);
  const h = Math.round(rect.height);

  // Skip invisible or collapsed elements until ResizeObserver reports real dimensions
  if (w < 8 || h < 8) return;

  const radius = Math.round(resolveCornerRadius(el, w, h));
  const sizeKey = `${w}x${h}r${radius}`;
  if (sizeKey === state.lastKey && state.filterEl) {
    return;
  }

  const dataUrl = generateConvexBezelMap(w, h, radius, state.canvas);
  if (!dataUrl) return;

  state.lastKey = sizeKey;
  state.rev += 1;

  const defs = ensureSvgDefs();
  const filterId = `lg-filter-${state.uid}-${state.rev}`;

  const nextFilter = document.createElementNS(SVG_NS, 'filter');
  nextFilter.setAttribute('id', filterId);
  nextFilter.setAttribute('filterUnits', 'userSpaceOnUse');
  nextFilter.setAttribute('primitiveUnits', 'userSpaceOnUse');
  nextFilter.setAttribute('x', '0');
  nextFilter.setAttribute('y', '0');
  nextFilter.setAttribute('width', String(w));
  nextFilter.setAttribute('height', String(h));
  nextFilter.setAttribute('color-interpolation-filters', 'sRGB');

  // 1. Deep soft Gaussian blur (blocks background text legibility while preserving vibrant silhouettes)
  const feBlur = document.createElementNS(SVG_NS, 'feGaussianBlur');
  feBlur.setAttribute('in', 'SourceGraphic');
  feBlur.setAttribute('stdDeviation', '10');
  feBlur.setAttribute('edgeMode', 'duplicate');
  feBlur.setAttribute('result', 'blurred');

  // 2. Exact-size dynamic convex bezel displacement map
  const feImage = document.createElementNS(SVG_NS, 'feImage');
  feImage.setAttribute('href', dataUrl);
  feImage.setAttributeNS(XLINK_NS, 'xlink:href', dataUrl);
  feImage.setAttribute('x', '0');
  feImage.setAttribute('y', '0');
  feImage.setAttribute('width', String(w));
  feImage.setAttribute('height', String(h));
  feImage.setAttribute('preserveAspectRatio', 'none');
  feImage.setAttribute('result', 'dispMap');

  // 3. Optical refraction displacement along curved edges
  const feDisp = document.createElementNS(SVG_NS, 'feDisplacementMap');
  feDisp.setAttribute('in', 'blurred');
  feDisp.setAttribute('in2', 'dispMap');
  feDisp.setAttribute('scale', '28');
  feDisp.setAttribute('xChannelSelector', 'R');
  feDisp.setAttribute('yChannelSelector', 'G');
  feDisp.setAttribute('result', 'refracted');

  // 4. Chromatic richness boost for crystal caustics
  const feSat = document.createElementNS(SVG_NS, 'feColorMatrix');
  feSat.setAttribute('in', 'refracted');
  feSat.setAttribute('type', 'saturate');
  feSat.setAttribute('values', '1.65');

  nextFilter.appendChild(feBlur);
  nextFilter.appendChild(feImage);
  nextFilter.appendChild(feDisp);
  nextFilter.appendChild(feSat);

  defs.appendChild(nextFilter);

  if (state.filterEl && state.filterEl.parentNode === defs) {
    defs.removeChild(state.filterEl);
  }
  state.filterEl = nextFilter;

  const filterRef = `url(#${filterId})`;
  el.classList.remove('liquid-glass-fallback');
  el.classList.add('liquid-glass-optical');
  el.style.backdropFilter = filterRef;
  el.style.webkitBackdropFilter = filterRef;
}

/**
 * Applies the Safari / Firefox / Reduced-Motion optical fallback cleanly.
 * @param {HTMLElement} el
 */
function applyFallbackMode(el) {
  el.classList.remove('liquid-glass-optical');
  el.classList.add('liquid-glass-fallback');
  el.style.removeProperty('backdrop-filter');
  el.style.removeProperty('-webkit-backdrop-filter');
}

/**
 * Initializes Optical Liquid Glass across all [data-liquid-glass] elements
 * and keeps maps synchronized via debounced ResizeObserver.
 */
export function initLiquidGlass() {
  const elements = Array.from(document.querySelectorAll('[data-liquid-glass]')).filter(
    (node) => node instanceof HTMLElement
  );

  if (elements.length === 0) return;

  const opticalSupported = supportsOpticalBackdropFilter();

  if (!opticalSupported) {
    elements.forEach((el) => applyFallbackMode(el));
    return;
  }

  elements.forEach((el) => {
    if (trackedElements.has(el)) return;

    instanceSeq += 1;
    const state = {
      uid: instanceSeq,
      rev: 0,
      canvas: document.createElement('canvas'),
      filterEl: null,
      lastKey: '',
      debounceTimer: 0,
      observer: null,
    };

    // Initial synchronous paint so optical glass renders immediately
    updateElementOpticalFilter(el, state);

    if (typeof ResizeObserver === 'function') {
      const observer = new ResizeObserver(() => {
        window.clearTimeout(state.debounceTimer);
        state.debounceTimer = window.setTimeout(() => {
          updateElementOpticalFilter(el, state);
        }, RESIZE_DEBOUNCE_MS);
      });
      try {
        observer.observe(el, { box: 'border-box' });
      } catch {
        observer.observe(el);
      }
      state.observer = observer;
    }

    trackedElements.set(el, state);
  });

  // Re-verify dimensions once web fonts finish loading in case pill metrics shift subtly
  if (!fontsRefreshBound && document.fonts && typeof document.fonts.ready?.then === 'function') {
    fontsRefreshBound = true;
    document.fonts.ready
      .then(() => {
        trackedElements.forEach((state, el) => {
          if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            updateElementOpticalFilter(el, state);
          }
        });
      })
      .catch(() => {});
  }

  // React dynamically if user toggles OS prefers-reduced-motion while page is open
  if (!motionListenerBound) {
    motionListenerBound = true;
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    motionQuery.addEventListener('change', (e) => {
      trackedElements.forEach((state, el) => {
        if (e.matches) {
          applyFallbackMode(el);
        } else {
          state.lastKey = '';
          updateElementOpticalFilter(el, state);
        }
      });
    });
  }
}
