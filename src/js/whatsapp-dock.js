/**
 * M4Violin — Floating WhatsApp Dock + "Tu Programa Musical" Drawer
 * - Bottom-right .liquid-glass capsule respecting env(safe-area-inset-bottom)
 * - Empty state (0 songs): "Cotizar evento"
 * - Active state (>=1 songs): "Tu programa" + animated vertical odometer + golden guiding pulse
 * - Accessible modal drawer (side panel on desktop / bottom-sheet on mobile)
 *   pausing Lenis & locking background scroll cleanly
 * - Builds structured Spanish WhatsApp quote message with ?p=... shareable link
 */

import {
  getSelectedSongs,
  removeSong,
  clearPlaylist,
  getShareableProgramUrl,
} from './playlist-store.js';
import { lockBodyScroll, unlockBodyScroll } from './scroll-lock.js';

const META_STORAGE_KEY = 'm4-event-draft';
const MAX_DETAILED_WA_SONGS = 25;

/**
 * Computes today's local date in YYYY-MM-DD format for native <input type="date" min="...">
 * (avoids UTC timezone off-by-one drift late at night).
 * @returns {string}
 */
function getTodayIsoDate() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Formats a YYYY-MM-DD ISO string into readable Spanish (e.g. "Sábado 14 de noviembre, 2026").
 * @param {string} isoValue
 * @returns {string}
 */
function formatSpanishEventDate(isoValue) {
  if (typeof isoValue !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(isoValue.trim())) {
    return '';
  }
  const [year, month, day] = isoValue.trim().split('-').map(Number);
  const date = new Date(year, month - 1, day);
  if (Number.isNaN(date.getTime())) return '';

  const weekday = new Intl.DateTimeFormat('es-MX', { weekday: 'long' }).format(date);
  const monthName = new Intl.DateTimeFormat('es-MX', { month: 'long' }).format(date);
  const capitalizedWeekday = weekday.charAt(0).toUpperCase() + weekday.slice(1);
  return `${capitalizedWeekday} ${day} de ${monthName}, ${year}`;
}

/**
 * Escapes HTML special characters safely.
 * @param {string} str
 * @returns {string}
 */
function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Copies text to clipboard with execCommand fallback.
 * @param {string} text
 * @returns {Promise<boolean>}
 */
async function copyTextToClipboard(text) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to textarea fallback
    }
  }

  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    ta.style.pointerEvents = 'none';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

/**
 * Initializes the floating WhatsApp Dock and "Tu Programa Musical" drawer.
 * @param {Record<string, any> | null} siteConfig
 */
export function initWhatsappDock(siteConfig) {
  const rawPhone = siteConfig?.contact?.whatsappNumber || '529380000000';
  const whatsappDigits = String(rawPhone).replace(/\D/g, '') || '529380000000';
  const brandName = siteConfig?.brand?.name || 'M4Violin';
  const configPackages = Array.isArray(siteConfig?.packages) ? siteConfig.packages : [];

  const packageOptionDescriptors =
    configPackages.length > 0
      ? configPackages.map((pkg) => {
          if (pkg.id === 'preludio') {
            return {
              id: pkg.id,
              optionText: `Preludio — ${pkg.priceDisplay || 'Desde $850 MXN'} · Presentación continua`,
              waLabel: `Preludio (${pkg.priceDisplay || 'Desde $850 MXN'} · presentación continua sin división en bloques)`,
              hint: '30 minutos o 1 hora continua sin división en bloques. Para dividir en bloques, elige Gala.',
            };
          }
          if (pkg.id === 'gala') {
            return {
              id: pkg.id,
              optionText: `Gala — ${pkg.priceDisplay || 'Desde $1,700 MXN'} · Divisible en bloques`,
              waLabel: `Gala (${pkg.priceDisplay || 'Desde $1,700 MXN'} · divisible en bloques)`,
              hint: 'Permite dividir el tiempo en bloques a lo largo del evento.',
            };
          }
          return {
            id: pkg.id,
            optionText: `${pkg.name} — ${pkg.priceDisplay || 'Bajo cotización'}`,
            waLabel: pkg.priceDisplay ? `${pkg.name} (${pkg.priceDisplay})` : pkg.name,
            hint: pkg.splitNote || '',
          };
        })
      : [
          {
            id: 'preludio',
            optionText: 'Preludio — Desde $850 MXN · Presentación continua',
            waLabel: 'Preludio (Desde $850 MXN · presentación continua sin división en bloques)',
            hint: '30 minutos o 1 hora continua sin división en bloques. Para dividir en bloques, elige Gala.',
          },
          {
            id: 'gala',
            optionText: 'Gala — Desde $1,700 MXN · Divisible en bloques',
            waLabel: 'Gala (Desde $1,700 MXN · divisible en bloques)',
            hint: 'Permite dividir el tiempo en bloques a lo largo del evento.',
          },
          {
            id: 'magistral',
            optionText: 'Magistral — Desde $5,000 MXN · Producción total',
            waLabel: 'Magistral (Desde $5,000 MXN)',
            hint: 'Formato dual en vivo coordinado con producción.',
          },
        ];

  const packageDescriptorById = new Map(packageOptionDescriptors.map((p) => [p.id, p]));
  const packageOptionsHtml = packageOptionDescriptors
    .map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.optionText)}</option>`)
    .join('');

  // Mount Dock + Drawer UI into body
  const root = document.createElement('div');
  root.id = 'm4-program-dock-root';

  root.innerHTML = `
    <!-- Floating Bottom-Right Capsule (.liquid-glass) -->
    <div class="m4-wa-dock-wrap">
      <button
        type="button"
        data-wa-dock-btn
        data-liquid-glass
        aria-haspopup="dialog"
        aria-expanded="false"
        aria-controls="m4-program-drawer"
        class="m4-wa-dock-btn liquid-glass"
      >
        <span class="m4-wa-dock-glow" aria-hidden="true"></span>
        <i class="ph-thin ph-whatsapp-logo text-xl text-[var(--accent-primary)] shrink-0" aria-hidden="true"></i>
        <span data-wa-dock-label class="m4-wa-dock-label">Cotizar evento</span>
        <span data-wa-odometer-badge class="m4-wa-odometer-badge hidden" aria-hidden="true">
          <span data-wa-odometer-track class="m4-wa-odometer-track tabular-nums">0</span>
        </span>
      </button>
    </div>

    <!-- Drawer Backdrop -->
    <div
      data-drawer-backdrop
      class="m4-drawer-backdrop"
      aria-hidden="true"
    ></div>

    <!-- Slide-over Drawer / Mobile Bottom-Sheet (.liquid-glass) -->
    <aside
      id="m4-program-drawer"
      data-program-drawer
      data-lenis-prevent
      role="dialog"
      aria-modal="true"
      aria-hidden="true"
      aria-labelledby="m4-program-drawer-title"
      class="m4-program-drawer liquid-glass"
    >
      <!-- Drawer Header -->
      <header class="px-6 py-4 sm:py-5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-4 shrink-0">
        <div class="min-w-0">
          <h2 id="m4-program-drawer-title" class="font-editorial text-2xl leading-tight text-[var(--text-primary)]">
            Tu Programa Musical
          </h2>
          <p data-drawer-subtitle class="text-xs text-[var(--text-secondary)] mt-0.5">
            Consulta directa de disponibilidad
          </p>
        </div>

        <div class="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            data-drawer-clear
            class="hidden inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-full text-xs text-[var(--text-secondary)] hover:text-[var(--accent-secondary)] hover:bg-[var(--spotlight-fill)] transition cursor-pointer"
            aria-label="Vaciar todas las piezas seleccionadas"
          >
            <i class="ph-thin ph-trash text-base" aria-hidden="true"></i>
            <span>Vaciar</span>
          </button>

          <button
            type="button"
            data-drawer-close
            aria-label="Cerrar panel de programa musical"
            class="inline-flex items-center justify-center w-11 h-11 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] hover:border-[var(--accent-primary)] active:scale-[0.97] transition cursor-pointer"
          >
            <i class="ph-thin ph-x text-lg" aria-hidden="true"></i>
          </button>
        </div>
      </header>

      <!-- Scrollable Selected Works Body -->
      <div data-lenis-prevent class="m4-drawer-body flex-1 overflow-y-auto px-6 py-5 space-y-6">
        <!-- Empty Selection Prompt -->
        <div data-drawer-empty class="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/70 p-5 space-y-3.5">
          <div class="flex items-center gap-3">
            <span class="inline-flex items-center justify-center w-9 h-9 rounded-full border border-[var(--border-strong)] text-[var(--accent-primary)]">
              <i class="ph-thin ph-music-notes text-lg" aria-hidden="true"></i>
            </span>
            <p class="font-editorial text-lg text-[var(--text-primary)]">
              Aún no has elegido piezas
            </p>
          </div>
          <p class="text-xs leading-relaxed text-[var(--text-secondary)]">
            Puedes seleccionar tus obras favoritas del catálogo de 113 piezas para armar tu programa, o enviar ahora mismo una consulta rápida de fecha y cotización.
          </p>
          <button
            type="button"
            data-drawer-go-repertoire
            class="inline-flex items-center gap-2 min-h-[40px] px-4 rounded-full border border-[var(--border-strong)] text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-primary)] transition cursor-pointer"
          >
            <span>Explorar repertorio</span>
            <i class="ph-thin ph-arrow-up-right text-sm text-[var(--accent-primary)]" aria-hidden="true"></i>
          </button>
        </div>

        <!-- Selected Songs List -->
        <ul data-drawer-list class="hidden divide-y divide-[var(--border-subtle)] border-t border-b border-[var(--border-subtle)]" role="list"></ul>

        <!-- Lightweight Optional Event Details (Label strictly above input) -->
        <div class="space-y-4 pt-1">
          <p class="type-micro text-[var(--text-muted)]">Datos opcionales de tu evento</p>

          <div class="space-y-3.5">
            <div class="flex flex-col gap-1.5">
              <label for="m4-event-package" class="text-xs font-medium text-[var(--text-primary)]">
                Paquete de interés
              </label>
              <div class="relative">
                <select id="m4-event-package" data-drawer-package class="m4-drawer-input appearance-none pr-9 cursor-pointer">
                  <option value="">Seleccionar (opcional)</option>
                  ${packageOptionsHtml}
                </select>
                <i class="ph-thin ph-caret-down pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-[var(--text-secondary)]" aria-hidden="true"></i>
              </div>
              <p data-drawer-package-hint class="hidden text-[11px] leading-snug text-[var(--text-secondary)] pl-0.5"></p>
            </div>

            <div class="flex flex-col gap-1.5">
              <label for="m4-event-type" class="text-xs font-medium text-[var(--text-primary)]">
                Tipo de evento
              </label>
              <div class="relative">
                <select id="m4-event-type" data-drawer-event-type class="m4-drawer-input appearance-none pr-9 cursor-pointer">
                  <option value="">Seleccionar (opcional)</option>
                  <option value="Boda">Boda</option>
                  <option value="Cena / Gala">Cena / Gala</option>
                  <option value="Corporativo">Corporativo</option>
                  <option value="Pedida de mano">Pedida de mano</option>
                  <option value="Otro">Otro</option>
                </select>
                <i class="ph-thin ph-caret-down pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-[var(--text-secondary)]" aria-hidden="true"></i>
              </div>
            </div>

            <div class="flex flex-col gap-1.5">
              <label for="m4-event-date" class="text-xs font-medium text-[var(--text-primary)]">
                Fecha del evento
              </label>

              <div data-drawer-date-wrap class="m4-date-field relative">
                <input
                  id="m4-event-date"
                  type="date"
                  min="${getTodayIsoDate()}"
                  data-drawer-event-date
                  class="m4-drawer-input m4-drawer-date-input cursor-pointer"
                />
                <svg
                  class="m4-date-field-icon"
                  viewBox="0 0 24 24"
                  width="17"
                  height="17"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.45"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <rect x="3.5" y="4.5" width="17" height="16" rx="2.5" />
                  <line x1="8" y1="2.5" x2="8" y2="6.5" />
                  <line x1="16" y1="2.5" x2="16" y2="6.5" />
                  <line x1="3.5" y1="9.5" x2="20.5" y2="9.5" />
                </svg>
              </div>

              <p data-drawer-date-preview aria-live="polite" class="m4-date-preview hidden"></p>

              <label for="m4-event-date-tbd" class="m4-date-tbd-toggle mt-1">
                <input
                  id="m4-event-date-tbd"
                  type="checkbox"
                  data-drawer-date-tbd
                  class="m4-tbd-checkbox sr-only"
                />
                <span class="m4-tbd-switch" aria-hidden="true">
                  <span class="m4-tbd-knob"></span>
                </span>
                <span class="text-xs text-[var(--text-secondary)] select-none">
                  Fecha aún por definir
                </span>
              </label>
            </div>
          </div>
        </div>
      </div>

      <!-- Sticky Drawer Footer CTAs -->
      <footer class="px-6 pt-4 pb-6 border-t border-[var(--border-subtle)] space-y-2.5 shrink-0 m4-drawer-footer-safe">
        <button
          type="button"
          data-drawer-copy-link
          class="hidden w-full btn-base btn-glass text-xs min-h-[44px]"
        >
          <i data-copy-link-icon class="ph-thin ph-link text-base text-[var(--accent-primary)]" aria-hidden="true"></i>
          <span data-copy-link-label>Copiar enlace de mi programa</span>
        </button>

        <a
          href="#"
          target="_blank"
          rel="noopener noreferrer"
          data-drawer-wa-cta
          class="w-full btn-base btn-primary min-h-[48px]"
        >
          <i class="ph-thin ph-whatsapp-logo text-lg" aria-hidden="true"></i>
          <span data-drawer-wa-label>Cotizar por WhatsApp</span>
        </a>

        <p data-drawer-live role="status" aria-live="polite" class="sr-only"></p>
      </footer>
    </aside>
  `;

  document.body.appendChild(root);

  const dockBtn = root.querySelector('[data-wa-dock-btn]');
  const dockLabel = root.querySelector('[data-wa-dock-label]');
  const odometerBadge = root.querySelector('[data-wa-odometer-badge]');
  const odometerTrack = root.querySelector('[data-wa-odometer-track]');
  const backdrop = root.querySelector('[data-drawer-backdrop]');
  const drawer = root.querySelector('[data-program-drawer]');
  const closeBtn = root.querySelector('[data-drawer-close]');
  const clearBtn = root.querySelector('[data-drawer-clear]');
  const subtitleEl = root.querySelector('[data-drawer-subtitle]');
  const emptyBox = root.querySelector('[data-drawer-empty]');
  const goRepertoireBtn = root.querySelector('[data-drawer-go-repertoire]');
  const listEl = root.querySelector('[data-drawer-list]');
  const packageSelect = root.querySelector('[data-drawer-package]');
  const packageHintEl = root.querySelector('[data-drawer-package-hint]');
  const eventTypeSelect = root.querySelector('[data-drawer-event-type]');
  const eventDateWrap = root.querySelector('[data-drawer-date-wrap]');
  const eventDateInput = root.querySelector('[data-drawer-event-date]');
  const eventDatePreview = root.querySelector('[data-drawer-date-preview]');
  const eventDateTbd = root.querySelector('[data-drawer-date-tbd]');
  const copyLinkBtn = root.querySelector('[data-drawer-copy-link]');
  const copyLinkIcon = root.querySelector('[data-copy-link-icon]');
  const copyLinkLabel = root.querySelector('[data-copy-link-label]');
  const waCtaLink = root.querySelector('[data-drawer-wa-cta]');
  const waCtaLabel = root.querySelector('[data-drawer-wa-label]');
  const liveAnnouncer = root.querySelector('[data-drawer-live]');

  let isOpen = false;
  let previousCount = 0;
  let lastFocusedTrigger = null;
  let copyTimer = null;
  let pulseTimer = null;

  const todayIso = getTodayIsoDate();
  if (eventDateInput instanceof HTMLInputElement) {
    eventDateInput.min = todayIso;
  }

  /**
   * Synchronizes the readable Spanish date display and disabled state of the calendar input.
   */
  function syncDateFieldUI() {
    const isTbd = eventDateTbd instanceof HTMLInputElement ? eventDateTbd.checked : false;

    if (eventDateInput instanceof HTMLInputElement) {
      eventDateInput.min = getTodayIsoDate();
      eventDateInput.disabled = isTbd;
    }

    if (eventDateWrap) {
      eventDateWrap.classList.toggle('is-disabled', isTbd);
    }

    if (eventDatePreview) {
      if (isTbd) {
        eventDatePreview.textContent = 'Fecha: Por definir';
        eventDatePreview.classList.remove('hidden');
        eventDatePreview.classList.add('is-tbd');
      } else if (eventDateInput instanceof HTMLInputElement && eventDateInput.value) {
        const readable = formatSpanishEventDate(eventDateInput.value);
        if (readable) {
          eventDatePreview.textContent = readable;
          eventDatePreview.classList.remove('hidden', 'is-tbd');
        } else {
          eventDatePreview.textContent = '';
          eventDatePreview.classList.add('hidden');
        }
      } else {
        eventDatePreview.textContent = '';
        eventDatePreview.classList.add('hidden');
      }
    }
  }

  function syncPackageHintUI() {
    if (!packageHintEl || !(packageSelect instanceof HTMLSelectElement)) return;
    const desc = packageDescriptorById.get(packageSelect.value);
    if (desc?.hint) {
      packageHintEl.textContent = desc.hint;
      packageHintEl.classList.remove('hidden');
    } else {
      packageHintEl.textContent = '';
      packageHintEl.classList.add('hidden');
    }
  }

  // Restore lightweight event draft from sessionStorage
  try {
    const savedDraft = JSON.parse(window.sessionStorage.getItem(META_STORAGE_KEY) || 'null');
    if (savedDraft && typeof savedDraft === 'object') {
      if (packageSelect instanceof HTMLSelectElement && savedDraft.packageId && packageDescriptorById.has(savedDraft.packageId)) {
        packageSelect.value = savedDraft.packageId;
      }
      if (eventTypeSelect instanceof HTMLSelectElement && savedDraft.eventType) {
        eventTypeSelect.value = savedDraft.eventType;
      }
      if (eventDateInput instanceof HTMLInputElement && typeof savedDraft.eventDate === 'string') {
        const rawDate = savedDraft.eventDate.trim();
        if (/^\d{4}-\d{2}-\d{2}$/.test(rawDate) && rawDate >= todayIso) {
          eventDateInput.value = rawDate;
        }
      }
      if (eventDateTbd instanceof HTMLInputElement && savedDraft.dateTbd === true) {
        eventDateTbd.checked = true;
      }
    }
  } catch {
    // Ignore storage errors
  }

  syncPackageHintUI();
  syncDateFieldUI();

  function saveDraftMeta() {
    syncPackageHintUI();
    syncDateFieldUI();

    const isTbd = eventDateTbd instanceof HTMLInputElement ? eventDateTbd.checked : false;
    const rawIso = eventDateInput instanceof HTMLInputElement ? eventDateInput.value.trim() : '';
    const formattedDate = isTbd ? 'Por definir' : formatSpanishEventDate(rawIso);

    try {
      window.sessionStorage.setItem(
        META_STORAGE_KEY,
        JSON.stringify({
          packageId: packageSelect instanceof HTMLSelectElement ? packageSelect.value : '',
          eventType: eventTypeSelect instanceof HTMLSelectElement ? eventTypeSelect.value : '',
          eventDate: rawIso,
          dateTbd: isTbd,
          formattedDate,
        })
      );
    } catch {
      // Ignore
    }
    updateWhatsappHref();
  }

  packageSelect?.addEventListener('change', saveDraftMeta);
  eventTypeSelect?.addEventListener('change', saveDraftMeta);
  eventDateInput?.addEventListener('input', saveDraftMeta);
  eventDateInput?.addEventListener('change', saveDraftMeta);
  eventDateTbd?.addEventListener('change', saveDraftMeta);

  // Clicking the calendar field wrapper opens native picker smoothly on supported desktop browsers
  eventDateWrap?.addEventListener('click', () => {
    if (eventDateInput instanceof HTMLInputElement && !eventDateInput.disabled) {
      if (typeof eventDateInput.showPicker === 'function') {
        try {
          eventDateInput.showPicker();
        } catch {
          eventDateInput.focus();
        }
      }
    }
  });

  /**
   * Animates the vertical rolling odometer counter smoothly when count changes.
   * @param {number} nextCount
   */
  function updateOdometer(nextCount) {
    if (!odometerTrack || !odometerBadge) return;

    if (nextCount <= 0) {
      odometerBadge.classList.add('hidden');
      odometerTrack.textContent = '0';
      previousCount = 0;
      return;
    }

    odometerBadge.classList.remove('hidden');

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion || nextCount === previousCount) {
      odometerTrack.textContent = String(nextCount);
      previousCount = nextCount;
      return;
    }

    const goingUp = nextCount > previousCount;
    const outgoingVal = previousCount;
    previousCount = nextCount;

    odometerTrack.innerHTML = `
      <span class="m4-odo-digit ${goingUp ? 'is-exit-up' : 'is-exit-down'}">${outgoingVal}</span>
      <span class="m4-odo-digit ${goingUp ? 'is-enter-up' : 'is-enter-down'}">${nextCount}</span>
    `;
  }

  /**
   * Triggers golden specular pulse ("latido guía") on the dock button when a song is added.
   */
  function triggerGuidingPulse() {
    if (!dockBtn) return;
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    dockBtn.classList.remove('is-guiding-pulse');
    // Force reflow so rapid consecutive additions re-trigger the pulse cleanly
    void dockBtn.offsetWidth;
    dockBtn.classList.add('is-guiding-pulse');

    window.clearTimeout(pulseTimer);
    pulseTimer = window.setTimeout(() => {
      dockBtn.classList.remove('is-guiding-pulse');
    }, 820);
  }

  /**
   * Builds structured Spanish WhatsApp URL with optional metadata, numbered songs, and direct ?p=... link.
   */
  function updateWhatsappHref() {
    if (!(waCtaLink instanceof HTMLAnchorElement)) return;

    const songs = getSelectedSongs();
    const selectedPkg =
      packageSelect instanceof HTMLSelectElement
        ? packageDescriptorById.get(packageSelect.value) || null
        : null;
    const eventType =
      eventTypeSelect instanceof HTMLSelectElement ? eventTypeSelect.value.trim() : '';
    const isDateTbd = eventDateTbd instanceof HTMLInputElement ? eventDateTbd.checked : false;
    const rawEventDate =
      eventDateInput instanceof HTMLInputElement ? eventDateInput.value.trim() : '';
    const formattedEventDate = isDateTbd
      ? 'Por definir'
      : formatSpanishEventDate(rawEventDate);

    const lines = selectedPkg
      ? [`Hola Miguel, me gustaría cotizar el paquete *${selectedPkg.waLabel}* de ${brandName} para mi evento.`]
      : [`Hola Miguel, me gustaría cotizar a ${brandName} para mi evento.`];

    if (eventType || formattedEventDate) {
      lines.push('');
      if (eventType) lines.push(`• Tipo de evento: ${eventType}`);
      if (formattedEventDate) lines.push(`• Fecha: ${formattedEventDate}`);
    }

    if (songs.length > 0) {
      lines.push('');
      lines.push(
        `Mi programa musical seleccionado (${songs.length} ${
          songs.length === 1 ? 'pieza' : 'piezas'
        }):`
      );

      const detailed = songs.slice(0, MAX_DETAILED_WA_SONGS);
      detailed.forEach((song, index) => {
        lines.push(`${index + 1}. ${song.titulo} — ${song.artista} [${song.id}]`);
      });

      if (songs.length > MAX_DETAILED_WA_SONGS) {
        lines.push(
          `...y ${songs.length - MAX_DETAILED_WA_SONGS} piezas adicionales incluidas en el enlace.`
        );
      }

      lines.push('');
      lines.push(`Enlace directo a mi programa completo:`);
      lines.push(getShareableProgramUrl());
    } else {
      lines.push('');
      lines.push('Me gustaría conocer disponibilidad y paquetes recomendados.');
    }

    const encoded = encodeURIComponent(lines.join('\n'));
    waCtaLink.href = `https://wa.me/${whatsappDigits}?text=${encoded}`;
  }

  /**
   * Re-renders dock capsule state and drawer song list from centralized playlist store.
   * @param {{ action?: string }} [meta]
   */
  function syncProgramUI({ action = 'init' } = {}) {
    const songs = getSelectedSongs();
    const count = songs.length;

    // 1. Floating Dock Capsule
    if (dockLabel && dockBtn) {
      if (count === 0) {
        dockLabel.textContent = 'Cotizar evento';
        dockBtn.setAttribute('aria-label', 'Cotizar evento y abrir tu programa musical');
        dockBtn.classList.remove('has-selection');
      } else {
        dockLabel.textContent = 'Tu programa';
        dockBtn.setAttribute(
          'aria-label',
          `Abrir tu programa musical (${count} ${count === 1 ? 'pieza seleccionada' : 'piezas seleccionadas'})`
        );
        dockBtn.classList.add('has-selection');
      }
    }

    updateOdometer(count);

    if (action === 'add') {
      triggerGuidingPulse();
    }

    // 2. Drawer Header & Controls
    if (subtitleEl) {
      subtitleEl.textContent =
        count === 0
          ? 'Consulta directa de disponibilidad'
          : `${count} ${count === 1 ? 'pieza seleccionada' : 'piezas seleccionadas'} en tu repertorio`;
    }

    clearBtn?.classList.toggle('hidden', count === 0);
    copyLinkBtn?.classList.toggle('hidden', count === 0);
    emptyBox?.classList.toggle('hidden', count > 0);
    listEl?.classList.toggle('hidden', count === 0);

    if (waCtaLabel) {
      waCtaLabel.textContent =
        count > 0 ? 'Enviar programa por WhatsApp' : 'Cotizar disponibilidad por WhatsApp';
    }

    // 3. Drawer Song Rows
    if (listEl) {
      listEl.innerHTML = songs
        .map(
          (song, idx) => `
          <li class="py-3 flex items-center justify-between gap-3">
            <div class="flex items-baseline gap-3 min-w-0">
              <span class="font-mono text-[11px] text-[var(--accent-primary)] tabular-nums shrink-0">
                ${String(idx + 1).padStart(2, '0')}
              </span>
              <div class="min-w-0">
                <p class="font-editorial text-base text-[var(--text-primary)] truncate">
                  ${escapeHtml(song.titulo)}
                </p>
                <p class="text-xs text-[var(--text-secondary)] truncate">
                  ${escapeHtml(song.artista)}
                  <span class="font-mono text-[10px] text-[var(--text-muted)] ml-1">[${escapeHtml(song.id)}]</span>
                </p>
              </div>
            </div>

            <button
              type="button"
              data-drawer-remove="${escapeHtml(song.id)}"
              aria-label="Quitar ${escapeHtml(song.titulo)} de tu programa"
              title="Quitar pieza"
              class="inline-flex items-center justify-center w-11 h-11 rounded-full text-[var(--text-secondary)] hover:text-[var(--accent-secondary)] hover:bg-[var(--spotlight-fill)] active:scale-[0.96] transition shrink-0 cursor-pointer"
            >
              <i class="ph-thin ph-trash text-base" aria-hidden="true"></i>
            </button>
          </li>
        `
        )
        .join('');
    }

    updateWhatsappHref();
  }

  /**
   * Opens or closes the "Tu Programa Musical" modal drawer, managing Lenis & scroll lock.
   * @param {boolean} open
   */
  function setDrawerOpen(open) {
    if (!drawer || !backdrop || !dockBtn || isOpen === open) return;
    isOpen = open;

    dockBtn.setAttribute('aria-expanded', String(open));
    drawer.setAttribute('aria-hidden', String(!open));
    drawer.classList.toggle('is-open', open);
    backdrop.classList.toggle('is-open', open);

    if (open) {
      lastFocusedTrigger = document.activeElement instanceof HTMLElement ? document.activeElement : dockBtn;
      document.body.classList.add('is-drawer-open');
      lockBodyScroll('program-drawer');
      window.setTimeout(() => {
        closeBtn?.focus();
      }, 40);
    } else {
      document.body.classList.remove('is-drawer-open');
      unlockBodyScroll('program-drawer');
      if (lastFocusedTrigger && typeof lastFocusedTrigger.focus === 'function') {
        lastFocusedTrigger.focus();
      }
    }
  }

  // Event listeners
  dockBtn?.addEventListener('click', () => {
    setDrawerOpen(!isOpen);
  });

  closeBtn?.addEventListener('click', () => {
    setDrawerOpen(false);
  });

  backdrop?.addEventListener('click', () => {
    setDrawerOpen(false);
  });

  backdrop?.addEventListener(
    'touchmove',
    (event) => {
      event.preventDefault();
    },
    { passive: false }
  );

  clearBtn?.addEventListener('click', () => {
    clearPlaylist();
    if (liveAnnouncer) {
      liveAnnouncer.textContent = 'Se vació tu programa musical.';
    }
  });

  goRepertoireBtn?.addEventListener('click', () => {
    setDrawerOpen(false);
    window.setTimeout(() => {
      window.dispatchEvent(new CustomEvent('m4:open-repertoire-modal'));
    }, 80);
  });

  listEl?.addEventListener('click', (event) => {
    const btn = event.target instanceof Element ? event.target.closest('[data-drawer-remove]') : null;
    if (!btn) return;
    const songId = btn.getAttribute('data-drawer-remove');
    if (songId) {
      removeSong(songId);
    }
  });

  copyLinkBtn?.addEventListener('click', async () => {
    const url = getShareableProgramUrl();
    const ok = await copyTextToClipboard(url);

    window.clearTimeout(copyTimer);
    if (ok) {
      copyLinkIcon?.classList.remove('ph-link');
      copyLinkIcon?.classList.add('ph-check');
      if (copyLinkLabel) copyLinkLabel.textContent = 'Enlace copiado';
      if (liveAnnouncer) liveAnnouncer.textContent = 'Enlace de tu programa copiado al portapapeles.';
    } else if (copyLinkLabel) {
      copyLinkLabel.textContent = 'Copia la dirección del navegador';
    }

    copyTimer = window.setTimeout(() => {
      copyLinkIcon?.classList.remove('ph-check');
      copyLinkIcon?.classList.add('ph-link');
      if (copyLinkLabel) copyLinkLabel.textContent = 'Copiar enlace de mi programa';
    }, 2200);
  });

  // Keyboard Escape + Focus Trap inside modal drawer
  window.addEventListener('keydown', (event) => {
    if (!isOpen || !drawer) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      setDrawerOpen(false);
      return;
    }

    if (event.key === 'Tab') {
      const focusables = Array.from(
        drawer.querySelectorAll(
          'button:not(:disabled):not(.hidden), a[href]:not(.hidden), select:not(:disabled), input:not(:disabled)'
        )
      ).filter((el) => el instanceof HTMLElement && el.offsetParent !== null);

      if (focusables.length === 0) return;

      const first = focusables[0];
      const last = focusables[focusables.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  });

  // Subscribe to playlist state changes and external "open drawer" triggers
  window.addEventListener('m4:playlistchange', (event) => {
    syncProgramUI({ action: event.detail?.action || 'init' });
  });

  window.addEventListener('m4:open-program-drawer', () => {
    setDrawerOpen(true);
  });

  // Prevent stuck scroll-lock across mobile bfcache transitions
  window.addEventListener('pagehide', () => {
    if (isOpen) {
      setDrawerOpen(false);
    }
  });

  // Initial sync
  syncProgramUI({ action: 'init' });
}
