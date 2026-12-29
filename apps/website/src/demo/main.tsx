// SPDX-License-Identifier: AGPL-3.0-only
/** The demo: the real editor, opened with one poster. No server behind it, nothing is stored. */
import { defineBrand } from '@ggraphic/core';
import '@fontsource/schibsted-grotesk/400.css';
import '@fontsource/schibsted-grotesk/700.css';
import '@fontsource/schibsted-grotesk/800.css';
import '@ggraphic/editor/styles/compiled.css';
import { GgraphicEditor, loadTemplatePack } from '@ggraphic/editor/embed';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { FONT, posterIn } from './poster';
import { mediaLibrary } from './uploads';

const locale = document.documentElement.lang === 'de' ? 'de' : 'en';

const brand = defineBrand({
  id: 'ggraphic-website',
  name: 'ggraphic',
  colors: { primary: '#0a0a0a', secondary: '#4a4a4a', accent: '#ff3d96' },
  fonts: {
    headline: FONT,
    body: FONT,
    cuts: { [FONT]: { bold: true, italic: false, boldItalic: false } },
  },
});

// The embedded editor has no template picker, so the pack would only be weight here.
const templates = loadTemplatePack([]);

const services = { mediaLibrary };
const poster = posterIn(locale);

const status = document.querySelector<HTMLElement>('#status')!;

createRoot(document.querySelector('#editor')!, {
  onUncaughtError(error) {
    console.error(error);
    status.hidden = false;
    status.textContent =
      locale === 'de'
        ? 'Der Editor konnte nicht starten. Lade die Seite bitte neu.'
        : 'The editor could not start. Please reload the page.';
  },
}).render(
  <StrictMode>
    <GgraphicEditor
      locale={locale}
      title="ggraphic-demo"
      brand={brand}
      templates={templates}
      document={poster}
      services={services}
      exportApiRef={(api) => {
        status.hidden = api !== null;
      }}
    />
  </StrictMode>
);
