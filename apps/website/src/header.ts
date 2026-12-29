// SPDX-License-Identifier: AGPL-3.0-only
/** The top bar of the start and privacy pages. Runs in vite.config.ts only. */
import { PATHS, languageLink, type Locale, type PageId } from './locale.ts';

export function headerHtml(page: PageId, locale: Locale): string {
  const home = page === 'start' ? '#start' : PATHS.start[locale];
  const label = { en: 'Main menu', de: 'Hauptmenü' }[locale];
  return `<header class="top">
          <a class="wordmark" href="${home}">ggraphic</a>
          <nav aria-label="${label}"><a href="${PATHS.demo[locale]}">Demo</a><a href="https://github.com/Movm/ggraphic">GitHub</a>${languageLink(page, locale)}</nav>
        </header>`;
}
