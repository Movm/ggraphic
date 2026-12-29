# ggraphic website

The public start page of ggraphic: one static page, built with Vite, no framework. It is not part of Studio, so self-hosted instances do not ship it.

```bash
pnpm --filter @ggraphic/website dev      # http://localhost:5174
pnpm --filter @ggraphic/website build    # static files in dist/
```

- **Hero:** `HERO` in `vite.config.ts` switches between `dark` and `light`.
- **Template count:** taken from `@ggraphic/templates-open` at build time.
- **Studio commands** in `index.html` are the ones in the root `README.md`. If those change, change them here too.

## Hero photo

The photo is not in the repository. It is an edit of a [photo by Mika Baumeister](https://unsplash.com/photos/people-in-a-concert-during-daytime-t1tP-Xf8cS4) under the Unsplash licence, and it shows a recognisable person at a demonstration, whose rights that licence does not cover. Until it is cleared, `src/assets/photo/` is ignored by Git and a build without it renders the hero without photo and frame.

To work with it, put these files there: `dark-{960,1440,1904}` (ratio 1904:1185) and `light-{960,1440,1904}` (ratio 1904:972), each as `.avif` and `.jpg`. The frame is placed in percent of the photo, so a different crop needs new values in `style.css`.

## Container

```bash
docker build -f apps/website/Dockerfile -t ggraphic-website .   # from the repository root
docker run --rm -p 8081:80 ggraphic-website
```
