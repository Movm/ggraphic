// SPDX-License-Identifier: AGPL-3.0-only
import path from 'node:path';

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const schemaSrc = path.resolve(import.meta.dirname, '../../packages/schema/src');
const uiSrc = path.resolve(import.meta.dirname, '../../packages/ui/src/index.ts');
const editorChromeSrc = path.resolve(
  import.meta.dirname,
  '../../packages/editor-chrome/src/index.ts'
);
const templatesOpenSrc = path.resolve(
  import.meta.dirname,
  '../../packages/templates-open/src/index.ts'
);
const templatesOpenPhotosSrc = path.resolve(
  import.meta.dirname,
  '../../packages/templates-open/src/samples/index.ts'
);
// The test brands the render gate draws with; reachable only through this alias, which the
// production build never imports (nothing in `src/` outside `src/gate/` names it).
const testBrandsSrc = path.resolve(
  import.meta.dirname,
  '../../packages/templates-open/test/testBrands.ts'
);

/**
 * `vite build --mode gate` (with `NODE_ENV=development`) builds the render gate's own entries into
 * `dist-gate`, and `vite preview --mode gate` serves them. The gate used to run on the dev server,
 * whose transform middleware crashed V8 while sending the multi-MB editor module (#109).
 */
const GATE_MODE = 'gate';

/**
 * `vite build --mode demo` builds the public demo for the ggraphic website into `dist-demo`: the
 * Studio with a server that lives in the visitor's tab (`src/demo/`).
 */
const DEMO_MODE = 'demo';

/** What search engines and link previews read about the demo; the Studio itself has no public page. */
function demoHead(): Plugin {
  const about =
    'Try ggraphic Studio in your browser: pick a template and make it yours. No account, your drafts stay in the tab.';
  const meta = (key: 'name' | 'property', name: string, content: string) => ({
    tag: 'meta',
    attrs: { [key]: name, content },
    injectTo: 'head' as const,
  });
  return {
    name: 'ggraphic-studio-demo-head',
    transformIndexHtml: (html) => ({
      html: html.replace(/<title>.*<\/title>/, '<title>Studio demo: ggraphic</title>'),
      tags: [
        meta('name', 'description', about),
        meta('property', 'og:title', 'Try ggraphic Studio'),
        meta('property', 'og:description', about),
        meta('property', 'og:image', 'https://ggraphic.eu/share.jpg'),
        {
          tag: 'link',
          attrs: { rel: 'canonical', href: 'https://ggraphic.eu/demo/studio/' },
          injectTo: 'head',
        },
        {
          tag: 'link',
          attrs: { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
          injectTo: 'head',
        },
      ],
    }),
  };
}

export default defineConfig(({ mode }) => ({
  base: mode === DEMO_MODE ? '/demo/studio/' : '/',
  plugins: [react(), tailwindcss(), mode === DEMO_MODE && demoHead()],
  resolve: {
    // @ggraphic/schema points `import` at a dist nobody builds in the workspace; read its source,
    // as the editor's own lanes do (they resolve the `development` condition).
    // @ggraphic/ui and @ggraphic/editor-chrome likewise point `import` at an unbuilt dist; their CSS
    // subpaths resolve as exported.
    // @ggraphic/templates-open too: the image builds apps/studio alone, never the pack's dist.
    alias: [
      { find: /^@ggraphic\/schema(\/.*)?$/, replacement: `${schemaSrc}$1` },
      { find: /^@ggraphic\/ui$/, replacement: uiSrc },
      { find: /^@ggraphic\/editor-chrome$/, replacement: editorChromeSrc },
      { find: /^@ggraphic\/templates-open$/, replacement: templatesOpenSrc },
      { find: /^@ggraphic\/templates-open\/photos$/, replacement: templatesOpenPhotosSrc },
      { find: /^@ggraphic\/templates-open\/test\/testBrands$/, replacement: testBrandsSrc },
    ],
    // One React: @tanstack/react-query and the editor must not bring their own copy.
    dedupe: ['react', 'react-dom'],
  },
  server: {
    port: 5173,
    // The Studio server; same origin for the browser, it has no CORS.
    proxy: { '/api': 'http://127.0.0.1:8080' },
  },
  build:
    mode === GATE_MODE
      ? {
          outDir: 'dist-gate',
          rollupOptions: {
            input: {
              gate: path.resolve(import.meta.dirname, 'gate.html'),
              compiled: path.resolve(import.meta.dirname, 'compiled.html'),
            },
          },
          chunkSizeWarningLimit: 6000,
          // Unminified, so `e2e/compiledCss.spec.ts` can compare the served rules with the
          // editor's compiled.css; the minifier merges and rewrites `@layer` blocks.
          cssMinify: false,
        }
      : {
          outDir: mode === DEMO_MODE ? 'dist-demo' : 'dist',
          // One page. `gate.html` (the render gate) and `compiled.html` are test entries with a
          // build of their own (`--mode gate`); naming the input keeps them out of this build, and
          // `e2e/renderGate.spec.ts` builds to prove it.
          rollupOptions: { input: path.resolve(import.meta.dirname, 'index.html') },
          // The editor is one large chunk by design; it loads only on the editor route.
          chunkSizeWarningLimit: 6000,
        },
}));
