/**
 * M4 Violin — Compact Editorial FAQ Accordion
 * - Hydrates questions and direct answers from /data/site.config.json -> faq
 * - Ultra-clean 1px hairline dividers, ph-thin ph-plus rotating 45deg on open,
 *   smooth CSS Grid 0fr -> 1fr height transition, and full WAI-ARIA button/region semantics
 */

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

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
 * Initializes the #faq editorial accordion section.
 * @param {Record<string, any> | null} siteConfig
 */
export function initFaq(siteConfig) {
  const section = document.getElementById('faq');
  if (!section) return;

  const listEl = section.querySelector('[data-faq-list]');
  if (!(listEl instanceof HTMLElement)) return;

  const items = Array.isArray(siteConfig?.faq) ? siteConfig.faq : [];
  if (items.length === 0) return;

  listEl.innerHTML = items
    .map((item, idx) => {
      const btnId = `m4-faq-btn-${idx}`;
      const panelId = `m4-faq-panel-${idx}`;

      return `
        <div class="m4-faq-item" data-faq-item="${idx}">
          <h3>
            <button
              type="button"
              id="${btnId}"
              data-faq-trigger="${idx}"
              aria-expanded="false"
              aria-controls="${panelId}"
              class="m4-faq-trigger"
            >
              <span class="m4-faq-question">${escapeHtml(item.question)}</span>
              <span class="m4-faq-icon-wrap" aria-hidden="true">
                <i class="ph-thin ph-plus text-lg m4-faq-icon"></i>
              </span>
            </button>
          </h3>

          <div
            id="${panelId}"
            role="region"
            aria-labelledby="${btnId}"
            aria-hidden="true"
            data-faq-panel
            class="m4-faq-panel"
          >
            <div class="m4-faq-panel-inner">
              <p class="m4-faq-answer">${escapeHtml(item.answer)}</p>
            </div>
          </div>
        </div>
      `;
    })
    .join('');

  const itemEls = Array.from(listEl.querySelectorAll('[data-faq-item]')).filter(
    (el) => el instanceof HTMLElement
  );

  let refreshTimer = 0;

  function setItemState(itemEl, open) {
    const btn = itemEl.querySelector('[data-faq-trigger]');
    const panel = itemEl.querySelector('[data-faq-panel]');
    itemEl.classList.toggle('is-open', open);
    if (btn) {
      btn.setAttribute('aria-expanded', String(open));
    }
    if (panel) {
      panel.setAttribute('aria-hidden', String(!open));
    }
  }

  listEl.addEventListener('click', (event) => {
    const trigger =
      event.target instanceof Element ? event.target.closest('[data-faq-trigger]') : null;
    if (!trigger) return;

    const currentItem = trigger.closest('[data-faq-item]');
    if (!(currentItem instanceof HTMLElement)) return;

    const willOpen = !currentItem.classList.contains('is-open');

    itemEls.forEach((el) => {
      setItemState(el, el === currentItem ? willOpen : false);
    });

    window.clearTimeout(refreshTimer);
    refreshTimer = window.setTimeout(() => {
      ScrollTrigger.refresh();
    }, 380);
  });
}
