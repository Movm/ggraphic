# @ggraphic/brand-default

The neutral ggraphic brand pack, ready to render: colours, grounds and pickers from `brandDefault` in `@ggraphic/core`, with the real cuts of its open-licensed families declared.

```ts
import { defaultBrand } from '@ggraphic/brand-default';
import '@ggraphic/brand-default/fonts'; // Bricolage Grotesque, Instrument Sans, Fraunces, Anton (OFL)
import { registerBrandPacks } from '@ggraphic/editor/host';

registerBrandPacks([defaultBrand]);
```

Hosts whose bundler resolves `url()` inside imported CSS (Vite, webpack, Next.js) use `@ggraphic/brand-default/fonts` as above. Metro does not: in an Expo DOM component the stylesheet's `url()` stays a path nothing serves, and the fonts never load. Import `@ggraphic/brand-default/fonts-faces` instead (one or the other, not both). It registers the same faces through the `FontFace` API, with each `.woff2` imported as a bundler asset, so the bundler emits and resolves the files itself. On Metro, `woff2` must be an asset extension; Expo's default config already lists it.

```ts
import '@ggraphic/brand-default/fonts-faces';
```

For a brand of your own, `defineBrand` in `@ggraphic/core` derives a full pack from three colours, the fonts and a logo.

Licence: AGPL-3.0-only. The fonts are under the SIL Open Font License 1.1; see `THIRD_PARTY_NOTICES`.
