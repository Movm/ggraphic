// SPDX-License-Identifier: AGPL-3.0-only
/** The two languages of the website and where each page lives in them. Runs in vite.config.ts only. */
export const ORIGIN = 'https://ggraphic.eu';

export const LOCALES = ['en', 'de'] as const;
export type Locale = (typeof LOCALES)[number];

export const PATHS = {
  start: { en: '/', de: '/de/' },
  demo: { en: '/demo/', de: '/de/demo/' },
  privacy: { en: '/privacy/', de: '/de/datenschutz/' },
} as const;
export type PageId = keyof typeof PATHS;

/** The Studio demo, in English only; built from apps/studio, not by this app. */
export const STUDIO_DEMO = '/demo/studio/';

/** The section on the start page that shows the five lines. */
export const START_ANCHOR = { en: 'get-started', de: 'loslegen' } as const;

export const PAGES = (Object.keys(PATHS) as PageId[]).flatMap((page) =>
  LOCALES.map((locale) => ({ page, locale, file: `${PATHS[page][locale]}index.html` }))
);

/** The link to the same page in the other language, named in that language. */
export function languageLink(page: PageId, locale: Locale): string {
  const other = locale === 'en' ? 'de' : 'en';
  const name = { en: 'English', de: 'Deutsch' }[other];
  return `<a href="${PATHS[page][other]}" hreflang="${other}" lang="${other}">${name}</a>`;
}
