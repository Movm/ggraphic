// SPDX-License-Identifier: AGPL-3.0-only
/** Title, description, language links and share card of a page. Runs in vite.config.ts only. */
import { LOCALES, ORIGIN, PATHS, type Locale, type PageId } from './locale.ts';

const CLAIM = 'Good graphics for good people';

const TEXT: Record<PageId, Record<Locale, { title: string; share?: string; about?: string }>> = {
  start: {
    en: {
      title: `ggraphic: ${CLAIM}`,
      about:
        'The open design editor for clubs, initiatives and campaigns. In the browser, on your own server.',
    },
    de: {
      title: `ggraphic: ${CLAIM}`,
      about:
        'Der offene Design-Editor für Vereine, Initiativen und Kampagnen. Im Browser, auf deinem eigenen Server.',
    },
  },
  demo: {
    en: {
      title: 'Demo: ggraphic',
      share: 'Try ggraphic',
      about:
        'Try the open design editor ggraphic right in your browser. No account, your design stays on your device.',
    },
    de: {
      title: 'Demo: ggraphic',
      share: 'ggraphic ausprobieren',
      about:
        'Probier den offenen Design-Editor ggraphic direkt im Browser aus. Ohne Konto, dein Entwurf bleibt auf deinem Gerät.',
    },
  },
  privacy: {
    en: { title: 'Privacy: ggraphic' },
    de: { title: 'Datenschutz: ggraphic' },
  },
};

const SHARE_ALT = {
  en: `${CLAIM}. Next to it a raised fist in a pink selection frame`,
  de: `${CLAIM}. Daneben eine erhobene Faust in einem pinken Auswahlrahmen`,
};

export function headHtml(page: PageId, locale: Locale): string {
  const { title, share = title, about } = TEXT[page][locale];
  const url = ORIGIN + PATHS[page][locale];
  const alternates = LOCALES.map(
    (l) => `<link rel="alternate" hreflang="${l}" href="${ORIGIN}${PATHS[page][l]}" />`
  );
  const card = about
    ? [
        `<meta name="description" content="${about}" />`,
        '<meta property="og:type" content="website" />',
        `<meta property="og:url" content="${url}" />`,
        `<meta property="og:locale" content="${{ en: 'en_GB', de: 'de_DE' }[locale]}" />`,
        `<meta property="og:title" content="${share}" />`,
        `<meta property="og:description" content="${about}" />`,
        `<meta property="og:image" content="${ORIGIN}/share.jpg" />`,
        '<meta property="og:image:width" content="1200" />',
        '<meta property="og:image:height" content="630" />',
        `<meta property="og:image:alt" content="${SHARE_ALT[locale]}" />`,
        '<meta name="twitter:card" content="summary_large_image" />',
      ]
    : [];
  return [
    `<title>${title}</title>`,
    `<link rel="canonical" href="${url}" />`,
    ...alternates,
    `<link rel="alternate" hreflang="x-default" href="${ORIGIN}${PATHS[page].en}" />`,
    '<link rel="icon" href="/favicon.png" sizes="48x48" />',
    '<link rel="icon" href="/favicon.svg" type="image/svg+xml" />',
    '<link rel="apple-touch-icon" href="/apple-touch-icon.png" />',
    ...card,
  ].join('\n    ');
}
