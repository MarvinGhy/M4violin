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
import { getLenis, scrollToTarget } from './scroll.js';

const META_STORAGE_KEY = 'm4-event-draft';
const MAX_DETAILED_WA_SONGS = 25;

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
      <header class="px-6 pt-5 pb-4 border-b border-[var(--border-subtle)] flex items-start justify-between gap-4 shrink-0">
        <div class="min-w-0">
          <p class="type-micro text-[var(--accent-primary)]">M4Violin · Curaduría</p>
          <h2 id="m4-program-drawer-title" class="font-editorial text-2xl text-[var(--text-primary)] mt-1">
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
      <div data-lenis-prevent class="flex-1 overflow-y-auto px-6 py-5 space-y-6">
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

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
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
                Fecha tentativa
              </label>
              <input
                id="m4-event-date"
                type="text"
                data-drawer-event-date
                autocomplete="off"
                placeholder="Ej. 14 nov 2027 (opcional)"
                class="m4-drawer-input"
              />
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
  const eventTypeSelect = root.querySelector('[data-drawer-event-type]');
  const eventDateInput = root.querySelector('[data-drawer-event-date]');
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

  // Restore lightweight event draft from sessionStorage
  try {
    const savedDraft = JSON.parse(window.sessionStorage.getItem(META_STORAGE_KEY) || 'null');
    if (savedDraft && typeof savedDraft === 'object') {
      if (eventTypeSelect instanceof HTMLSelectElement && savedDraft.eventType) {
        eventTypeSelect.value = savedDraft.eventType;
      }
      if (eventDateInput instanceof HTMLInputElement && savedDraft.eventDate) {
        eventDateInput.value = savedDraft.eventDate;
      }
    }
  } catch {
    // Ignore storage errors
  }

  function saveDraftMeta() {
    try {
      window.sessionStorage.setItem(
        META_STORAGE_KEY,
        JSON.stringify({
          eventType: eventTypeSelect instanceof HTMLSelectElement ? eventTypeSelect.value : '',
          eventDate: eventDateInput instanceof HTMLInputElement ? eventDateInput.value.trim() : '',
        })
      );
    } catch {
      // Ignore
    }
    updateWhatsappHref();
  }

  eventTypeSelect?.addEventListener('change', saveDraftMeta);
  eventDateInput?.addEventListener('input', saveDraftMeta);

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
    const eventType =
      eventTypeSelect instanceof HTMLSelectElement ? eventTypeSelect.value.trim() : '';
    const eventDate =
      eventDateInput instanceof HTMLInputElement ? eventDateInput.value.trim() : '';

    const lines = [`Hola Miguel, me gustaría cotizar a ${brandName} para mi evento.`];

    if (eventType || eventDate) {
      lines.push('');
      if (eventType) lines.push(`• Tipo de evento: ${eventType}`);
      if (eventDate) lines.push(`• Fecha tentativa: ${eventDate}`);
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
      getLenis()?.stop();
      window.setTimeout(() => {
        closeBtn?.focus();
      }, 40);
    } else {
      document.body.classList.remove('is-drawer-open');
      getLenis()?.start();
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

  clearBtn?.addEventListener('click', () => {
    clearPlaylist();
    if (liveAnnouncer) {
      liveAnnouncer.textContent = 'Se vació tu programa musical.';
    }
  });

  goRepertoireBtn?.addEventListener('click', () => {
    setDrawerOpen(false);
    window.setTimeout(() => {
      const repSection = document.getElementById('repertorio');
      if (repSection) {
        scrollToTarget(repSection, { offset: -16 });
      }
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
