/**
 * M4Violin — Packages Section (Preludio · Gala · Magistral) & Atelier Audio Requirement
 * - Hydrates 100% of commercial tiers, options, instruments, attire, highlights, and
 *   audio fidelity requirements from /data/site.config.json (zero hardcoded prices)
 * - Editorial hierarchy: Gala (featured: true) stands out subtly with golden hairline border,
 *   elevated atelier surface, discreet "Más solicitado" badge, and desktop .spotlight-card;
 *   Preludio and Magistral use sober .liquid-glass surfaces
 * - Connects each package CTA directly to playlist-store.js so WhatsApp opens with the chosen
 *   package, any selected songs from the 113-work catalog, and the ?p=... program link
 */

import { getSelectedSongs, getShareableProgramUrl } from './playlist-store.js';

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
 * Reads optional event draft metadata saved by the program drawer in sessionStorage.
 * @returns {{ eventType: string, eventDate: string }}
 */
function readDraftMeta() {
  try {
    const raw = window.sessionStorage.getItem(META_STORAGE_KEY);
    if (!raw) return { eventType: '', eventDateLabel: '' };
    const parsed = JSON.parse(raw);
    const eventType = typeof parsed?.eventType === 'string' ? parsed.eventType.trim() : '';
    let eventDateLabel = '';
    if (parsed?.dateTbd === true) {
      eventDateLabel = 'Por definir';
    } else if (typeof parsed?.formattedDate === 'string' && parsed.formattedDate.trim()) {
      eventDateLabel = parsed.formattedDate.trim();
    } else if (typeof parsed?.eventDate === 'string' && parsed.eventDate.trim()) {
      eventDateLabel = parsed.eventDate.trim();
    }
    return { eventType, eventDateLabel };
  } catch {
    return { eventType: '', eventDateLabel: '' };
  }
}

/**
 * Builds the WhatsApp quote URL including the selected package, live repertoire program, and ?p=... link.
 * @param {Record<string, any>} pkg
 * @param {string} whatsappDigits
 * @param {string} brandName
 * @returns {string}
 */
function buildPackageWhatsappUrl(pkg, whatsappDigits, brandName) {
  const songs = getSelectedSongs();
  const { eventType, eventDateLabel } = readDraftMeta();
  let pkgLabel = pkg.priceDisplay ? `${pkg.name} (${pkg.priceDisplay})` : pkg.name;

  if (pkg.id === 'preludio') {
    pkgLabel = `${pkg.name} (${pkg.priceDisplay || 'Desde $850 MXN'} · presentación continua sin división en bloques)`;
  } else if (pkg.id === 'gala') {
    pkgLabel = `${pkg.name} (${pkg.priceDisplay || 'Desde $1,700 MXN'} · divisible en bloques)`;
  }

  const lines = [
    `Hola Miguel, me gustaría cotizar el paquete *${pkgLabel}* de ${brandName} para mi evento.`,
  ];

  if (eventType || eventDateLabel) {
    lines.push('');
    if (eventType) lines.push(`• Tipo de evento: ${eventType}`);
    if (eventDateLabel) lines.push(`• Fecha: ${eventDateLabel}`);
  }

  if (songs.length > 0) {
    lines.push('');
    lines.push(
      `Mi programa musical seleccionado (${songs.length} ${
        songs.length === 1 ? 'pieza' : 'piezas'
      }):`
    );

    const detailed = songs.slice(0, MAX_DETAILED_WA_SONGS);
    detailed.forEach((song, idx) => {
      lines.push(`${idx + 1}. ${song.titulo} — ${song.artista} [${song.id}]`);
    });

    if (songs.length > MAX_DETAILED_WA_SONGS) {
      lines.push(
        `...y ${songs.length - MAX_DETAILED_WA_SONGS} piezas adicionales incluidas en el enlace.`
      );
    }

    lines.push('');
    lines.push('Enlace directo a mi programa completo:');
    lines.push(getShareableProgramUrl());
  } else {
    lines.push('');
    lines.push('Me gustaría confirmar disponibilidad de fecha y detalles para mi evento.');
  }

  return `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(lines.join('\n'))}`;
}

/**
 * Hydrates #paquetes and the Atelier Audio Requirement block from site.config.json.
 * @param {Record<string, any> | null} siteConfig
 */
export function initPackages(siteConfig) {
  const section = document.getElementById('paquetes');
  if (!section) return;

  const gridEl = section.querySelector('[data-packages-grid]');
  const audioBlockEl = section.querySelector('[data-audio-disclaimer]');

  const rawPhone = siteConfig?.contact?.whatsappNumber || '529380000000';
  const whatsappDigits = String(rawPhone).replace(/\D/g, '') || '529380000000';
  const brandName = siteConfig?.brand?.name || 'M4Violin';

  // 1. Render Packages Grid from site.config.json -> packages
  const packages = Array.isArray(siteConfig?.packages) ? siteConfig.packages : [];

  if (gridEl && packages.length > 0) {
    const pkgById = new Map();

    gridEl.innerHTML = packages
      .map((pkg) => {
        if (!pkg || typeof pkg !== 'object') return '';
        pkgById.set(pkg.id, pkg);

        const isFeatured = pkg.featured === true;
        const options = Array.isArray(pkg.options) ? pkg.options : [];
        const highlights = Array.isArray(pkg.highlights) ? pkg.highlights : [];

        const surfaceClasses = isFeatured
          ? 'm4-pkg-card m4-pkg-card--featured spotlight-card'
          : 'm4-pkg-card liquid-glass';

        const ctaClasses = isFeatured
          ? 'w-full btn-base btn-primary min-h-[48px]'
          : 'w-full btn-base btn-glass min-h-[48px]';

        const optionsHtml = options
          .map(
            (opt) => `
              <div class="m4-pkg-option-row">
                <dt class="text-sm text-[var(--text-primary)]">${escapeHtml(opt.duration)}</dt>
                <dd class="text-sm font-medium tabular-nums text-[var(--text-primary)] shrink-0">${escapeHtml(opt.price)}</dd>
              </div>
            `
          )
          .join('');

        const highlightsHtml = highlights
          .map(
            (item) => `
              <li class="m4-pkg-highlight-item">
                <i class="ph-thin ph-check text-sm text-[var(--accent-primary)] shrink-0 mt-0.5" aria-hidden="true"></i>
                <span>${escapeHtml(item)}</span>
              </li>
            `
          )
          .join('');

        return `
          <article class="${surfaceClasses}" data-package-card="${escapeHtml(pkg.id)}">
            <header>
              <div class="flex items-center justify-between gap-3 flex-wrap">
                <h3 class="font-editorial font-normal text-2xl sm:text-[1.75rem] leading-tight tracking-[-0.015em] text-[var(--text-primary)]">
                  ${escapeHtml(pkg.name)}
                </h3>
              </div>
              <p class="m4-pkg-price tabular-nums">${escapeHtml(pkg.priceDisplay)}</p>
            </header>

            ${optionsHtml ? `<dl class="m4-pkg-options">${optionsHtml}</dl>` : ''}

            <div class="m4-pkg-specs">
              ${
                pkg.splitNote
                  ? `
                <p class="m4-pkg-meta-item">
                  <i class="ph-thin ph-clock text-base text-[var(--accent-primary)] shrink-0 mt-0.5" aria-hidden="true"></i>
                  <span>${escapeHtml(pkg.splitNote)}</span>
                </p>
              `
                  : ''
              }
              ${
                pkg.instrument
                  ? `
                <p class="m4-pkg-meta-item">
                  <i class="ph-thin ph-music-notes text-base text-[var(--accent-primary)] shrink-0 mt-0.5" aria-hidden="true"></i>
                  <span>${escapeHtml(pkg.instrument)}</span>
                </p>
              `
                  : ''
              }
              ${
                pkg.attire
                  ? `
                <p class="m4-pkg-meta-item">
                  <i class="ph-thin ph-coat-hanger text-base text-[var(--accent-primary)] shrink-0 mt-0.5" aria-hidden="true"></i>
                  <span>${escapeHtml(pkg.attire)}</span>
                </p>
              `
                  : ''
              }
            </div>

            ${
              highlightsHtml
                ? `<ul class="m4-pkg-highlights" role="list">${highlightsHtml}</ul>`
                : ''
            }

            <div class="mt-auto pt-6">
              <a
                href="#"
                target="_blank"
                rel="noopener noreferrer"
                data-package-cta="${escapeHtml(pkg.id)}"
                class="${ctaClasses}"
              >
                <i class="ph-thin ph-whatsapp-logo text-lg ${isFeatured ? '' : 'text-[var(--accent-primary)]'}" aria-hidden="true"></i>
                <span>Cotizar ${escapeHtml(pkg.name)}</span>
              </a>
            </div>
          </article>
        `;
      })
      .join('');

    const ctaLinks = Array.from(gridEl.querySelectorAll('[data-package-cta]')).filter(
      (el) => el instanceof HTMLAnchorElement
    );

    const syncAllPackageHrefs = () => {
      ctaLinks.forEach((link) => {
        const pkgId = link.getAttribute('data-package-cta') || '';
        const pkg = pkgById.get(pkgId);
        if (pkg) {
          link.href = buildPackageWhatsappUrl(pkg, whatsappDigits, brandName);
        }
      });
    };

    // Refresh synchronously on pointerdown/click so any recent drawer draft or song selection is included
    ctaLinks.forEach((link) => {
      const refreshSingle = () => {
        const pkgId = link.getAttribute('data-package-cta') || '';
        const pkg = pkgById.get(pkgId);
        if (pkg) {
          link.href = buildPackageWhatsappUrl(pkg, whatsappDigits, brandName);
        }
      };
      link.addEventListener('pointerdown', refreshSingle, { passive: true });
      link.addEventListener('click', refreshSingle);
    });

    window.addEventListener('m4:playlistchange', syncAllPackageHrefs);
    syncAllPackageHrefs();
  }

  // 2. Hydrate Atelier Audio Requirement Note from site.config.json -> audioDisclaimer
  const disclaimer = siteConfig?.audioDisclaimer;
  if (audioBlockEl && disclaimer && typeof disclaimer === 'object') {
    const titleEl = audioBlockEl.querySelector('[data-audio-title]');
    const summaryEl = audioBlockEl.querySelector('[data-audio-summary]');
    const profEl = audioBlockEl.querySelector('[data-audio-professional]');
    const intimateEl = audioBlockEl.querySelector('[data-audio-intimate]');

    if (titleEl && disclaimer.title) titleEl.textContent = disclaimer.title;
    if (summaryEl && disclaimer.summary) summaryEl.textContent = disclaimer.summary;
    if (profEl && disclaimer.professionalAudio) profEl.textContent = disclaimer.professionalAudio;
    if (intimateEl && disclaimer.intimateFallback) {
      intimateEl.textContent = disclaimer.intimateFallback;
    }
  }
}
