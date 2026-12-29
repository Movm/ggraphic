// SPDX-License-Identifier: AGPL-3.0-only

import path from 'node:path';

import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

// The pack's source: its dist is not built in the workspace, and the count belongs in the HTML,
// not in a script that would ship 79 templates to the visitor.
import { OPEN_TEMPLATES } from '../../packages/templates-open/src/index.ts';
import { footerHtml } from './src/footer.ts';
import { headHtml } from './src/head.ts';
import { headerHtml } from './src/header.ts';
import { heroHtml, type HeroVariant } from './src/hero.ts';
import { PAGES, languageLink } from './src/locale.ts';
import { startHtml } from './src/start.ts';

/** The one setting that switches the hero: `dark` (photo fills it) or `light` (claim on white). */
const HERO: HeroVariant = 'dark';

/** Fills the placeholders of the pages before Vite resolves the images in them. */
function page(): Plugin {
  const fill = (html: string, placeholder: string, value: string) => {
    if (!html.includes(placeholder)) throw new Error(`The page has no ${placeholder}`);
    return html.replace(placeholder, () => value);
  };
  return {
    name: 'ggraphic-website-page',
    transformIndexHtml: {
      order: 'pre',
      handler(html, { path }) {
        const known = PAGES.find(({ file }) => file === path);
        if (!known) throw new Error(`No page at ${path}`);
        const { page, locale } = known;
        const headed = fill(html, '<!--head-->', headHtml(page, locale));
        // The demo is the editor and a bar, without the footer.
        if (page === 'demo') return fill(headed, '<!--language-->', languageLink(page, locale));
        const framed = fill(headed, '<!--footer-->', footerHtml(page, locale));
        if (page === 'privacy') return fill(framed, '<!--header-->', headerHtml(page, locale));
        const start = startHtml(locale, heroHtml(HERO, locale), OPEN_TEMPLATES.length);
        return fill(framed, '<!--page-->', start);
      },
    },
  };
}

const packages = path.resolve(import.meta.dirname, '../../packages');

export default defineConfig({
  plugins: [react(), page()],
  resolve: {
    // These packages point `import` at a dist nobody builds in the workspace: read their source.
    alias: [
      { find: /^@ggraphic\/core$/, replacement: `${packages}/core/src/index.ts` },
      { find: /^@ggraphic\/core\/ydoc$/, replacement: `${packages}/core/src/ydoc/index.ts` },
      { find: /^@ggraphic\/core\/internal\/(.*)$/, replacement: `${packages}/core/src/$1.ts` },
      { find: /^@ggraphic\/schema(\/.*)?$/, replacement: `${packages}/schema/src$1` },
      { find: /^@ggraphic\/editor-chrome$/, replacement: `${packages}/editor-chrome/src/index.ts` },
    ],
    dedupe: ['react', 'react-dom'],
  },
  build: {
    rollupOptions: { input: PAGES.map(({ file }) => file.slice(1)) },
    // The editor is one large chunk by design; only the demo loads it.
    chunkSizeWarningLimit: 6000,
  },
  server: { port: 5174 },
});
