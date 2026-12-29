# ggraphic website

The public website of ggraphic: static pages built with Vite, and a demo with the real editor. Only the demo loads React. It is not part of Studio, so self-hosted instances do not ship it.

```bash
pnpm --filter @ggraphic/website dev      # http://localhost:5174
pnpm --filter @ggraphic/website build    # static files in dist/
```

- **Hero:** `HERO` in `vite.config.ts` switches between `dark` and `light`.
- **Template count:** taken from `@ggraphic/templates-open` at build time.
- **Studio commands** in `src/start.ts` are the ones in the root `README.md`. If those change, change them here too.

- **Demo** (`/demo/`, `/de/demo/`): `GgraphicEditor` from this checkout, opened with `src/demo/poster.ts`, the poster of the screenshot on the start page. It has no server: nothing is saved or uploaded. `demo.css` must not import `style.css`, whose unlayered rules would win over the editor's. `nginx.conf` gives the demo a content security policy of its own.
- **Studio demo** (`/demo/studio/`, English only): the Studio itself, built with `pnpm --filter @ggraphic/core build && pnpm --filter @ggraphic/studio build:demo` and copied in by the `Dockerfile`; `dev` and `build` of this package do not contain it. `apps/studio/src/demo/server.ts` stands in for the server, inside the visitor's tab. The brand and the eight templates are fixed, and nothing can be downloaded.
- **Editor styles:** `dev` and `build` first run `editor:css`, which compiles the editor's stylesheet.

- **Languages:** English at `/`, German at `/de/`. `src/locale.ts` lists the pages and their addresses. The texts are next to the markup in `src/start.ts`, `hero.ts`, `header.ts`, `footer.ts` and `head.ts`; only the privacy and demo pages have one HTML file per language. Change both languages together.
- **Editor screenshots** (`src/assets/editor-{en,de}-*`) show the demo of that language at 1200×800, twice the size.
- **Domain:** `ggraphic.eu`. `nginx.conf` sends `ggraphic.de` to the German pages.
- **Legal:** the privacy page is `privacy/index.html` and `de/datenschutz/index.html`, the imprint is linked on moritz-waechter.de. The privacy page says there are no cookies, no tracking and no foreign servers: change it before adding any of those.

- **Icons and share image** are in `public/`: `favicon.svg` (with `favicon.png` as fallback), `apple-touch-icon.png` with the full selection frame, and `share.jpg` (1200×630, contains the hero photo). `src/head.ts` names `share.jpg` by its full address, because link previews need one.

## Hero photo

An edit of a [photo by Daimian Lewis](https://unsplash.com/photos/mytR3RPU9OI) under the [Unsplash licence](https://unsplash.com/license), not under the AGPL. The original shows part of a face at the left edge. The crop leaves it out on purpose, so keep it out.

The files are `dark-{960,1440,1904}` (ratio 1904:1185) and `light-{960,1440,1904}` (ratio 1904:972) in `src/assets/photo/`. The frame is placed in percent of the photo, so a different crop needs new values in `style.css`.

## Container

```bash
docker build -f apps/website/Dockerfile -t ggraphic-website .   # from the repository root
docker run --rm -p 8081:80 ggraphic-website
```
