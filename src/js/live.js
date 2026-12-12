/**
 * M4Violin — Lightweight High-Speed NFC Digital Card (/live)
 * - Zero heavy runtime dependencies (no GSAP, no Lenis, no 113-song JSON, no video carousel)
 * - Shares m4-theme localStorage and circular View Transitions API wave via theme.js
 * - Pre-decodes dual PNG portraits for zero-flicker outfit transitions
 * - Hydrates 100% of vCard, WhatsApp, email, and social links from /data/site.config.json
 * - Native Web Share API (navigator.share) with 2.2s clipboard fallback feedback
 */

import '@phosphor-icons/web/thin';
import '../styles/main.css';

import { loadSiteConfig } from './config.js';
import { initTheme, toggleTheme, getCurrentTheme } from './theme.js';
import { initLiquidGlass } from './liquid-glass.js';

const CANONICAL_LIVE_URL = 'https://m4violin.com/live';
const DEFAULT_WA_MESSAGE =
  'Hola Miguel, acabo de escanear tu tarjeta M4Violin y me gustaría recibir información para un evento.';

/**
 * Ensures external social URLs always include an explicit https:// scheme.
 * @param {string} rawUrl
 * @returns {string}
 */
function normalizeExternalUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  if (/^(https?:\/\/|mailto:|tel:)/i.test(trimmed)) return trimmed;
  return `https://${trimmed.replace(/^\/+/, '')}`;
}

/**
 * Safely updates textContent on all nodes matching a selector.
 * @param {string} selector
 * @param {string} value
 */
function setTextAll(selector, value) {
  if (typeof value !== 'string' || !value.trim()) return;
  document.querySelectorAll(selector).forEach((el) => {
    el.textContent = value;
  });
}

/**
 * Safely updates href on all anchor nodes matching a selector.
 * @param {string} selector
 * @param {string} href
 */
function setHrefAll(selector, href) {
  if (typeof href !== 'string' || !href.trim()) return;
  document.querySelectorAll(selector).forEach((el) => {
    if (el instanceof HTMLAnchorElement) {
      el.href = href;
    }
  });
}

/**
 * Copies text to clipboard with textarea fallback for older mobile WebViews.
 * @param {string} text
 * @returns {Promise<boolean>}
 */
async function copyToClipboard(text) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback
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
    const copied = document.execCommand('copy');
    document.body.removeChild(ta);
    return copied;
  } catch {
    return false;
  }
}

/**
 * Pre-decodes both Day and Night portrait bitmaps and keeps ARIA visibility synchronized.
 * @param {'day' | 'night'} activeTheme
 */
function syncPortraits(activeTheme) {
  const dayImg = document.querySelector('[data-live-portrait="day"]');
  const nightImg = document.querySelector('[data-live-portrait="night"]');
  const isNight = activeTheme === 'night';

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
}

function warmPortraitBitmaps() {
  document.querySelectorAll('[data-live-portrait]').forEach((img) => {
    if (img instanceof HTMLImageElement && typeof img.decode === 'function') {
      img.decode().catch(() => {});
    }
  });
}

/**
 * Synchronizes compact theme button icon, label, and ARIA state.
 * @param {'day' | 'night'} theme
 * @param {Record<string, any> | null} config
 */
function syncLiveThemeControl(theme, config) {
  const themeConfig = config?.themes?.[theme];
  const oppositeTheme = theme === 'day' ? 'night' : 'day';
  const oppositeConfig = config?.themes?.[oppositeTheme];

  const shortLabel = themeConfig?.shortLabel ?? (theme === 'day' ? 'Día' : 'Noche');
  const nextLabel =
    oppositeConfig?.label ?? (oppositeTheme === 'day' ? 'Día · Champagne' : 'Noche · Borgoña');

  setTextAll('[data-live-theme-short]', shortLabel);

  document.querySelectorAll('[data-live-theme-toggle]').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(theme === 'night'));
    btn.setAttribute('aria-label', `Cambiar a modo ${nextLabel}`);
    btn.setAttribute('title', `Cambiar a ${nextLabel}`);
  });

  document.querySelectorAll('[data-live-theme-icon]').forEach((icon) => {
    icon.classList.toggle('ph-sun', theme === 'day');
    icon.classList.toggle('ph-moon-stars', theme === 'night');
  });

  syncPortraits(theme);
}

/**
 * Hydrates brand copy, vCard path, WhatsApp quote CTA, email, and social URLs from site.config.json.
 * @param {Record<string, any>} config
 */
function hydrateLiveCard(config) {
  const brand = config?.brand ?? {};
  const contact = config?.contact ?? {};

  setTextAll('[data-copyright-year]', String(new Date().getFullYear()));

  if (brand.name) {
    setTextAll('[data-brand-name]', brand.name.toUpperCase());
    setTextAll('[data-brand-display]', brand.name);
  }

  if (brand.signature) {
    setTextAll('[data-brand-signature]', brand.signature);
  }

  if (brand.city) {
    setTextAll('[data-brand-city]', brand.city);
  }

  if (contact.vcardPath) {
    setHrefAll('[data-live-vcard]', contact.vcardPath);
  }

  if (contact.whatsappNumber) {
    const digits = String(contact.whatsappNumber).replace(/\D/g, '');
    if (digits) {
      const brandLabel = brand.name || 'M4Violin';
      const msg = `Hola Miguel, acabo de escanear tu tarjeta ${brandLabel} y me gustaría recibir información para un evento.`;
      setHrefAll('[data-live-whatsapp]', `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`);
    }
  }

  if (contact.instagram) {
    setHrefAll('[data-contact-instagram]', normalizeExternalUrl(contact.instagram));
  }

  if (contact.facebook) {
    setHrefAll('[data-contact-facebook]', normalizeExternalUrl(contact.facebook));
  }

  if (contact.youtube) {
    setHrefAll('[data-contact-youtube]', normalizeExternalUrl(contact.youtube));
  }

  if (contact.tiktok) {
    setHrefAll('[data-contact-tiktok]', normalizeExternalUrl(contact.tiktok));
  }

  if (contact.email) {
    const cleanEmail = String(contact.email).trim();
    setHrefAll('[data-contact-email]', `mailto:${cleanEmail}`);
    setTextAll('[data-contact-email-label]', cleanEmail);
  }
}

/**
 * Wires the "Compartir tarjeta" button using Web Share API with clipboard fallback.
 * @param {() => Record<string, any> | null} getConfig
 */
function initShareAction(getConfig) {
  const shareBtn = document.querySelector('[data-live-share]');
  const shareIcon = document.querySelector('[data-live-share-icon]');
  const shareLabel = document.querySelector('[data-live-share-label]');
  if (!(shareBtn instanceof HTMLButtonElement)) return;

  let feedbackTimer = 0;

  const showCopiedFeedback = (message) => {
    window.clearTimeout(feedbackTimer);
    if (shareIcon) {
      shareIcon.classList.remove('ph-share-network');
      shareIcon.classList.add('ph-check');
    }
    if (shareLabel) {
      shareLabel.textContent = message;
    }

    feedbackTimer = window.setTimeout(() => {
      if (shareIcon) {
        shareIcon.classList.remove('ph-check');
        shareIcon.classList.add('ph-share-network');
      }
      if (shareLabel) {
        shareLabel.textContent = 'Compartir tarjeta';
      }
    }, 2200);
  };

  shareBtn.addEventListener('click', async () => {
    const cfg = getConfig();
    const brandName = cfg?.brand?.name || 'M4Violin';
    const signature = cfg?.brand?.signature || 'por Miguel Valdés';
    const city = cfg?.brand?.city || 'Ciudad del Carmen, Campeche';

    const sharePayload = {
      title: `${brandName} · ${signature}`,
      text: `Violín acústico y eléctrico en vivo para eventos en ${city}.`,
      url: CANONICAL_LIVE_URL,
    };

    if (typeof navigator.share === 'function') {
      try {
        await navigator.share(sharePayload);
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') {
          return;
        }
        // Fall through to clipboard fallback if share failed
      }
    }

    const ok = await copyToClipboard(CANONICAL_LIVE_URL);
    showCopiedFeedback(ok ? 'Enlace copiado' : CANONICAL_LIVE_URL);
  });
}

async function bootstrapLive() {
  let siteConfig = null;

  setTextAll('[data-copyright-year]', String(new Date().getFullYear()));
  warmPortraitBitmaps();

  window.addEventListener('m4:themechange', (event) => {
    const nextTheme = event.detail?.theme ?? getCurrentTheme();
    syncLiveThemeControl(nextTheme, siteConfig);
  });

  const initialTheme = initTheme();
  syncLiveThemeControl(initialTheme, null);
  initLiquidGlass();

  document.querySelectorAll('[data-live-theme-toggle]').forEach((btn) => {
    btn.addEventListener('click', (event) => {
      toggleTheme(event);
      if (event.detail > 0 && btn instanceof HTMLElement) {
        btn.blur();
      }
    });
  });

  initShareAction(() => siteConfig);

  // Set default clean WhatsApp fallback immediately before network fetch settles
  setHrefAll(
    '[data-live-whatsapp]',
    `https://wa.me/528147951132?text=${encodeURIComponent(DEFAULT_WA_MESSAGE)}`
  );

  try {
    siteConfig = await loadSiteConfig();
    hydrateLiveCard(siteConfig);
    syncLiveThemeControl(getCurrentTheme(), siteConfig);
  } catch (error) {
    console.warn('[M4 Live] Usando datos base de respaldo:', error);
  }
}

bootstrapLive();
