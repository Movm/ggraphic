// SPDX-License-Identifier: AGPL-3.0-only
/** The footer of the start and privacy pages. Runs in vite.config.ts only, like the hero. */
import { PATHS, START_ANCHOR, languageLink, type Locale, type PageId } from './locale.ts';

const TEXT = {
  en: {
    start: 'Get started',
    guide: 'Guide',
    legal: 'Legal',
    imprint: 'Imprint',
    privacy: 'Privacy',
    photo: 'Photo',
  },
  de: {
    start: 'Loslegen',
    guide: 'Anleitung',
    legal: 'Rechtliches',
    imprint: 'Impressum',
    privacy: 'Datenschutz',
    photo: 'Foto',
  },
};

export function footerHtml(page: PageId, locale: Locale): string {
  const t = TEXT[locale];
  const current = page === 'privacy' ? ' aria-current="page"' : '';
  // Only the start page shows the photo.
  const credit =
    page === 'start'
      ? `
          <p>${t.photo}: <a href="https://unsplash.com/photos/mytR3RPU9OI">Daimian Lewis, Unsplash</a></p>`
      : '';
  return `<footer class="foot">
        <div class="foot-links">
          <nav aria-label="ggraphic">
            <a href="${PATHS.start[locale]}#${START_ANCHOR[locale]}">${t.start}</a>
            <a href="${PATHS.demo[locale]}">Demo</a>
            <a href="https://github.com/Movm/ggraphic/blob/main/docs/self-hosting.md">${t.guide}</a>
            <a href="https://github.com/Movm/ggraphic">GitHub</a>
          </nav>
          <nav aria-label="${t.legal}">
            <a href="https://moritz-waechter.de/impressum">${t.imprint}</a>
            <a href="${PATHS.privacy[locale]}"${current}>${t.privacy}</a>
            ${languageLink(page, locale)}
          </nav>
        </div>
        <div class="foot-mark" aria-hidden="true">
          <p><span>g<span class="frame"><i></i><i></i><i></i><i></i></span></span>graphic</p>
        </div>
        <div class="foot-note">
          <p>Open Source, AGPL-3.0</p>${credit}
        </div>
      </footer>`;
}
