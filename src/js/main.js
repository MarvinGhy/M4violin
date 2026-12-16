import '@phosphor-icons/web/thin';
import '../styles/main.css';

import { loadSiteConfig } from './config.js';
import { initTheme, getCurrentTheme } from './theme.js';
import { initScroll } from './scroll.js';
import { initNavbar } from './navbar.js';
import { initHero, revertHeroSubtitleSplit } from './hero.js';
import { initRepertoire } from './repertoire.js';
import { initWhatsappDock } from './whatsapp-dock.js';
import { initLiquidGlass } from './liquid-glass.js';
import { initGalleryModal } from './gallery-modal.js';
import { initVideoCarousel } from './video-carousel.js';
import { initPackages } from './packages.js';
import { initFaq } from './faq.js';
import { initSpotlight } from './spotlight.js';

/**
 * Safely updates textContent on all nodes matching a selector.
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
 * Synchronizes reactive Día · Champagne ⇄ Noche · Borgoña UI labels, icons, and hero subtitle.
 * @param {'day' | 'night'} theme
 * @param {Record<string, any> | null} config
 */
function syncThemeUI(theme, config) {
  const themeConfig = config?.themes?.[theme];
  const oppositeTheme = theme === 'day' ? 'night' : 'day';
  const oppositeConfig = config?.themes?.[oppositeTheme];

  const activeLabel =
    themeConfig?.label ?? (theme === 'day' ? 'Día · Champagne' : 'Noche · Borgoña');
  const activeShortLabel = themeConfig?.shortLabel ?? (theme === 'day' ? 'Día' : 'Noche');
  const nextLabel =
    oppositeConfig?.label ?? (oppositeTheme === 'day' ? 'Día · Champagne' : 'Noche · Borgoña');

  setTextAll('[data-theme-label]', activeLabel);
  setTextAll('[data-theme-short-label]', activeShortLabel);

  if (themeConfig?.heroSubtitle) {
    // Ensure any active SplitText mask on the hero subtitle is cleanly reverted before swapping copy
    revertHeroSubtitleSplit();
    setTextAll('[data-theme-subtitle]', themeConfig.heroSubtitle);
  }

  if (themeConfig?.attire) {
    setTextAll('[data-theme-attire]', themeConfig.attire);
  }

  document.querySelectorAll('[data-nav-theme-toggle]').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(theme === 'night'));
    btn.setAttribute('aria-label', `Cambiar a modo ${nextLabel}`);
    btn.setAttribute('title', `Cambiar a ${nextLabel}`);
  });

  document.querySelectorAll('[data-theme-icon]').forEach((icon) => {
    icon.classList.toggle('ph-sun', theme === 'day');
    icon.classList.toggle('ph-moon-stars', theme === 'night');
  });
}

/**
 * Hydrates brand identity and real authority metrics from site.config.json (zero hardcoded business data).
 * @param {Record<string, any>} config
 */
function hydrateLandingCopy(config) {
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

  if (brand.eventsCount) {
    const formattedEvents = brand.eventsCount.startsWith('+')
      ? `${brand.eventsCount} eventos`
      : `+${brand.eventsCount.replace(/\+$/, '')} eventos`;
    setTextAll('[data-brand-events]', formattedEvents);
  }

  if (brand.city) {
    setTextAll('[data-brand-city]', brand.city);
  }

  if (contact.instagram) {
    setHrefAll('[data-contact-instagram]', contact.instagram);
  }

  if (contact.facebook) {
    setHrefAll('[data-contact-facebook]', contact.facebook);
  }

  if (contact.youtube) {
    setHrefAll('[data-contact-youtube]', contact.youtube);
  }

  if (contact.tiktok) {
    setHrefAll('[data-contact-tiktok]', contact.tiktok);
  }

  if (contact.email) {
    setHrefAll('[data-contact-email]', `mailto:${contact.email}`);
    setTextAll('[data-contact-email-label]', contact.email);
  }

  if (contact.whatsappNumber) {
    const digits = String(contact.whatsappNumber).replace(/\D/g, '');
    if (digits) {
      setHrefAll('[data-contact-whatsapp]', `https://wa.me/${digits}`);
    }
  }
}

async function bootstrap() {
  let siteConfig = null;

  setTextAll('[data-copyright-year]', String(new Date().getFullYear()));

  // Subscribe before initTheme emits the initial theme state
  window.addEventListener('m4:themechange', (event) => {
    const theme = event.detail?.theme ?? getCurrentTheme();
    syncThemeUI(theme, siteConfig);
  });

  // 1. Initialize core theme state & immediate navbar optical glass on first frame
  initTheme();
  initLiquidGlass();

  // 2. Load configuration first so Hero SplitText, Packages, FAQ, Footer & WhatsApp Dock receive real data
  try {
    siteConfig = await loadSiteConfig();
    hydrateLandingCopy(siteConfig);
    syncThemeUI(getCurrentTheme(), siteConfig);
  } catch (error) {
    console.warn('[M4 Main] Usando textos base de respaldo:', error);
    syncThemeUI(getCurrentTheme(), null);
  }

  // 3. Initialize interactive engines (render Packages & FAQ before Navbar ScrollTrigger setup)
  // Mount WhatsApp dock before Liquid Glass so both floating capsules receive dynamic optical refraction
  initScroll();
  initPackages(siteConfig);
  initFaq(siteConfig);
  initNavbar();
  initHero();
  initWhatsappDock(siteConfig);
  initLiquidGlass();
  initGalleryModal(siteConfig);
  initVideoCarousel(siteConfig);
  await initRepertoire(siteConfig);
  initSpotlight();
}

bootstrap();
