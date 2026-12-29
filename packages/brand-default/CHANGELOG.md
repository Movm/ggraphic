# @ggraphic/brand-default

## 0.1.0-alpha.13

### Patch Changes

- a53754b: The homepage of the packages is https://ggraphic.eu.
- Updated dependencies [a53754b]
  - @ggraphic/core@0.1.0-alpha.11

## 0.1.0-alpha.12

### Patch Changes

- d94f8ed: The npm page of every package now has a description, keywords and links to the website and the issue tracker.
- Updated dependencies [d94f8ed]
  - @ggraphic/core@0.1.0-alpha.10

## 0.1.0-alpha.11

### Patch Changes

- a247b6e: Dependency updates (minor and patch). `@ggraphic/brand-default` keeps the `unicode-range` of its font faces per family: @fontsource 5.3.2 extends latin-ext of Bricolage Grotesque and Fraunces to U+20C4, while Anton and Instrument Sans still end at U+20C0.

## 0.1.0-alpha.10

### Minor Changes

- 567607a: New entry `@ggraphic/brand-default/fonts-faces`: the same brand fonts registered through the `FontFace` API, with each `.woff2` imported as a bundler asset. Use it where the bundler leaves `url()` in imported CSS unresolved, such as an Expo DOM component on Metro, where `@ggraphic/brand-default/fonts` loads no font. `./fonts` is unchanged.

## 0.1.0-alpha.9

### Patch Changes

- Updated dependencies [3dfcbbe]
  - @ggraphic/core@0.1.0-alpha.9

## 0.1.0-alpha.8

### Patch Changes

- Updated dependencies [dcfa7da]
  - @ggraphic/core@0.1.0-alpha.8

## 0.1.0-alpha.7

### Patch Changes

- Updated dependencies [68baa26]
  - @ggraphic/core@0.1.0-alpha.7

## 0.1.0-alpha.6

### Patch Changes

- Updated dependencies [234f4f9]
  - @ggraphic/core@0.1.0-alpha.6

## 0.1.0-alpha.5

### Patch Changes

- Updated dependencies [671a0ba]
- Updated dependencies [b210a60]
  - @ggraphic/core@0.1.0-alpha.5

## 0.1.0-alpha.4

### Patch Changes

- Updated dependencies [5d34304]
  - @ggraphic/core@0.1.0-alpha.4

## 0.1.0-alpha.3

### Patch Changes

- Updated dependencies [064350e]
- Updated dependencies [d570cbc]
  - @ggraphic/core@0.1.0-alpha.3

## 0.1.0-alpha.2

### Minor Changes

- cfeca71: Relicensed from MPL-2.0 to AGPL-3.0-only. Versions published before this change remain available under MPL-2.0.

### Patch Changes

- Updated dependencies [cfeca71]
  - @ggraphic/core@0.1.0-alpha.2

## 0.1.0-alpha.1

### Patch Changes

- 8b1674f: Republish through trusted publishing. No code change.

## 0.1.0-alpha.0

### Minor Changes

- 0a2be62: Brands and templates as data. `defineBrand` (core) derives a full `BrandPack` from an id, a name, three colours, the fonts (with `cuts`) and an optional logo: the colour roles and grounds come from `deriveBrandColors` and `deriveGrounds`, and the pickers offer the roles bound to them. `templatePackFromJson` (`@ggraphic/editor/page/templatePack`) reads template files into a pack whose `definitions` go straight into `registerTemplates`; each template is a free page (`createPageConfig`), and files that do not read are reported, not half-loaded. The new `@ggraphic/brand-default` is the neutral pack ready to render: `brandDefault` with the cuts of its families declared, and `@ggraphic/brand-default/fonts` to load the OFL families.

### Patch Changes

- Updated dependencies [0a2be62]
  - @ggraphic/core@0.1.0-alpha.1
