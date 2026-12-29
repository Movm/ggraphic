// SPDX-License-Identifier: AGPL-3.0-only
import { existsSync } from 'node:fs';
import path from 'node:path';

import { defineConfig, type Plugin } from 'vite';

// The pack's source: its dist is not built in the workspace, and the count belongs in the HTML,
// not in a script that would ship 79 templates to the visitor.
import { OPEN_TEMPLATES } from '../../packages/templates-open/src/index.ts';
import { heroHtml, type HeroVariant } from './src/hero.ts';

/** The one setting that switches the hero: `dark` (photo fills it) or `light` (claim on white). */
const HERO: HeroVariant = 'dark';

/** Fills the two placeholders of index.html before Vite resolves the images in it. */
function page(): Plugin {
  const fill = (html: string, placeholder: string, value: string) => {
    if (!html.includes(placeholder)) throw new Error(`index.html has no ${placeholder}`);
    return html.replace(placeholder, () => value);
  };
  return {
    name: 'ggraphic-website-page',
    transformIndexHtml: {
      order: 'pre',
      handler(html, { server }) {
        const photo = path.resolve(import.meta.dirname, `src/assets/photo/${HERO}-1904.jpg`);
        const withPhoto = existsSync(photo);
        if (!withPhoto && !server) this.warn('hero photo missing, building without it (README.md)');
        return fill(
          fill(html, '<!--hero-->', heroHtml(HERO, withPhoto)),
          '<!--template-count-->',
          String(OPEN_TEMPLATES.length)
        );
      },
    },
  };
}

export default defineConfig({
  plugins: [page()],
  server: { port: 5174 },
});
