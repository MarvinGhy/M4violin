import '@phosphor-icons/web/thin';
import '../styles/main.css';

import { loadSiteConfig } from './config.js';
import { initTheme, getCurrentTheme } from './theme.js';
import { initFontLab } from './font-lab.js';
import { initSpotlight } from './spotlight.js';

/**
 * Palette metadata mapped directly to DESIGN.md for the live token validation bar.
 */
const THEME_PALETTES = {
  day: [
    { token: '--bg-canvas', label: 'Marfil Alabastro', hex: '#F7F3EC' },
    { token: '--bg-surface', label: 'Champagne Seda', hex: '#EFE8DC' },
    { token: '--bg-surface-elevated', label: 'Porcelana Cálida', hex: '#FAF7F2' },
    { token: '--text-primary', label: 'Espresso Profundo', hex: '#1E1815' },
    { token: '--text-secondary', label: 'Taupe Editorial', hex: '#5C5048' },
    { token: '--text-muted', label: 'Piedra Cálida', hex: '#82746A' },
    { token: '--accent-primary', label: 'Oro Viejo', hex: '#9A7432' },
    { token: '--accent-secondary', label: 'Borgoña Sutil', hex: '#6E1E2B' },
  ],
  night: [
    { token: '--bg-canvas', label: 'Obsidiana Cálida', hex: '#0D0A0B' },
    { token: '--bg-surface', label: 'Ébano Vino', hex: '#161012' },
    { token: '--bg-surface-elevated', label: 'Terciopelo Oscuro', hex: '#1F1619' },
    { token: '--text-primary', label: 'Marfil Lunático', hex: '#F5EFE6' },
    { token: '--text-secondary', label: 'Plata Cálida', hex: '#B8ACA2' },
    { token: '--text-muted', label: 'Ceniza Cálida', hex: '#8A7E75' },
    { token: '--accent-primary', label: 'Oro Champagne', hex: '#D6B46C' },
    { token: '--accent-secondary', label: 'Borgoña Gala', hex: '#8C2135' },
  ],
};

/**
 * Safely sets textContent for every element matching a selector.
 * @param {string} selector
 * @param {string} value
 */
function setTextAll(selector, value) {
  if (typeof value !== 'string') return;
  document.querySelectorAll(selector).forEach((el) => {
    el.textContent = value;
  });
}

/**
 * Renders the active theme's color token strip.
 * @param {'day' | 'night'} theme
 */
function renderTokenPalette(theme) {
  const container = document.querySelector('[data-token-grid]');
  if (!container) return;

  const palette = THEME_PALETTES[theme] ?? THEME_PALETTES.day;
  container.innerHTML = palette
    .map(
      (item) => `
      <div class="group flex items-center gap-3.5 py-3 px-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]">
        <span
          class="w-9 h-9 rounded-lg shrink-0 border border-[var(--border-subtle)] shadow-inner"
          style="background-color: var(${item.token});"
          aria-hidden="true"
        ></span>
        <div class="min-w-0">
          <p class="text-xs font-medium text-[var(--text-primary)] truncate">${item.label}</p>
          <p class="font-mono text-[11px] text-[var(--text-secondary)] tabular-nums truncate">${item.hex}</p>
          <p class="font-mono text-[10px] text-[var(--text-muted)] truncate">${item.token}</p>
        </div>
      </div>
    `
    )
    .join('');
}

/**
 * Updates theme-reactive UI elements (labels, subtitles, attire, icons, aria states, swatches).
 * @param {'day' | 'night'} theme
 * @param {Record<string, any> | null} config
 */
function syncThemeUI(theme, config) {
  const themeConfig = config?.themes?.[theme];
  const oppositeTheme = theme === 'day' ? 'night' : 'day';
  const oppositeConfig = config?.themes?.[oppositeTheme];

  const activeLabel = themeConfig?.label ?? (theme === 'day' ? 'Día · Champagne' : 'Noche · Borgoña');
  const nextLabel =
    oppositeConfig?.label ?? (oppositeTheme === 'day' ? 'Día · Champagne' : 'Noche · Borgoña');

  setTextAll('[data-theme-label]', activeLabel);
  setTextAll('[data-theme-next-label]', nextLabel);

  if (themeConfig?.heroSubtitle) {
    setTextAll('[data-theme-subtitle]', themeConfig.heroSubtitle);
  }
  if (themeConfig?.attire) {
    setTextAll('[data-theme-attire]', themeConfig.attire);
  }

  document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(theme === 'night'));
    btn.setAttribute('aria-label', `Cambiar a modo ${nextLabel}`);
  });

  document.querySelectorAll('[data-theme-icon]').forEach((icon) => {
    icon.classList.toggle('ph-sun', theme === 'day');
    icon.classList.toggle('ph-moon-stars', theme === 'night');
  });

  document.querySelectorAll('[data-theme-next-icon]').forEach((icon) => {
    icon.classList.toggle('ph-moon-stars', theme === 'day');
    icon.classList.toggle('ph-sun', theme === 'night');
  });

  renderTokenPalette(theme);
}

/**
 * Hydrates brand copy, audio disclaimer, and specimen texts from site.config.json.
 * @param {Record<string, any>} config
 */
function hydrateBrandSpecimen(config) {
  const brand = config.brand ?? {};
  const audio = config.audioDisclaimer ?? {};

  if (brand.name) {
    setTextAll('[data-brand-name]', brand.name.toUpperCase());
  }
  if (brand.signature) {
    setTextAll('[data-brand-signature]', brand.signature);
  }
  if (brand.city) {
    const coverage = brand.coverageRadiusKm
      ? `${brand.city} · Radio ${brand.coverageRadiusKm} km`
      : brand.city;
    setTextAll('[data-brand-location]', coverage);
  }

  const microParts = [
    brand.city,
    brand.eventsCount ? `${brand.eventsCount} eventos` : null,
    brand.coverageRadiusKm ? `Radio ${brand.coverageRadiusKm} km` : null,
  ].filter(Boolean);

  if (microParts.length > 0) {
    setTextAll('[data-specimen-micro]', microParts.join(' · '));
  }

  if (brand.instruments?.acoustic && brand.instruments?.electric) {
    setTextAll(
      '[data-specimen-body]',
      `Cada presentación se adapta a la arquitectura sonora y la atmósfera de tu evento: desde la calidez artesanal del ${brand.instruments.acoustic.toLowerCase()} hasta la proyección contemporánea del ${brand.instruments.electric.toLowerCase()}.`
    );
  }

  if (audio.title) setTextAll('[data-audio-title]', audio.title);
  if (audio.summary) setTextAll('[data-audio-summary]', audio.summary);
  if (audio.professionalAudio) setTextAll('[data-audio-pro]', audio.professionalAudio);
  if (audio.intimateFallback) setTextAll('[data-audio-intimate]', audio.intimateFallback);
}

/**
 * Wires interactive tactile preview buttons inside the specimen card so no button feels dead.
 */
function initSpecimenButtonPreview() {
  const feedbackEl = document.querySelector('[data-btn-feedback]');
  const previewButtons = document.querySelectorAll('[data-preview-action]');
  if (!feedbackEl || previewButtons.length === 0) return;

  previewButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const label = btn.getAttribute('data-preview-action') ?? 'Acción verificada';
      feedbackEl.textContent = label;
    });
  });
}

/**
 * Displays a calm inline recovery banner if site.config.json cannot be fetched.
 * @param {string} message
 */
function showConfigError(message) {
  const banner = document.querySelector('[data-config-error]');
  if (!banner) return;
  banner.textContent = message;
  banner.classList.remove('hidden');
}

async function bootstrap() {
  let siteConfig = null;

  // Bind reactive theme listener before initTheme fires initial event
  window.addEventListener('m4:themechange', (event) => {
    const theme = event.detail?.theme ?? getCurrentTheme();
    syncThemeUI(theme, siteConfig);
  });

  // Sync specimen typography readout whenever Font Lab changes pairing
  window.addEventListener('m4:fontchange', (event) => {
    const pair = event.detail?.pair;
    if (!pair) return;
    setTextAll('[data-active-font-name]', pair.name);
    setTextAll('[data-active-font-families]', `${pair.display} / ${pair.body}`);
  });

  initTheme();
  initSpotlight();
  initSpecimenButtonPreview();

  try {
    siteConfig = await loadSiteConfig();
    hydrateBrandSpecimen(siteConfig);
    syncThemeUI(getCurrentTheme(), siteConfig);
    initFontLab(siteConfig.fontPairings);
  } catch (error) {
    showConfigError(
      error instanceof Error
        ? `${error.message} Verifica que public/data/site.config.json esté disponible.`
        : 'No se pudo cargar la configuración del sitio.'
    );
  }
}

bootstrap();
