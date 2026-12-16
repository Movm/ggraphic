---
'@ggraphic/brand-default': minor
---

New entry `@ggraphic/brand-default/fonts-faces`: the same brand fonts registered through the `FontFace` API, with each `.woff2` imported as a bundler asset. Use it where the bundler leaves `url()` in imported CSS unresolved, such as an Expo DOM component on Metro, where `@ggraphic/brand-default/fonts` loads no font. `./fonts` is unchanged.
