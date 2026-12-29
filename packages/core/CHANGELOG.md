# @ggraphic/core

## 0.1.0-alpha.11

### Patch Changes

- a53754b: The homepage of the packages is https://ggraphic.eu.

## 0.1.0-alpha.10

### Patch Changes

- d94f8ed: The npm page of every package now has a description, keywords and links to the website and the issue tracker.

## 0.1.0-alpha.9

### Minor Changes

- 3dfcbbe: Größe ändern (Resize): a design can be laid out for another canvas size.

  - `resizePageState(state, from, to)` (`@ggraphic/editor/page`) scales one page state with a uniform factor `min(wTo / wFrom, hTo / hFrom)` and centres the content; a full-bleed photo fills the new canvas again (cover). Every core kind has a rule in a table typed over `ELEMENT_KINDS`. A host kind brings its own with the new optional `scale(data, scale)` of `registerElementKind`, or gets `scaleHostInstance` (x, y, width, height, fontSize, strokeWidth, cornerRadius).
  - The Y.Doc carries its format in a new additive `meta.format` key (`YDOC_KEYS.format` in `@ggraphic/core/ydoc`, no document version). When present it wins over the format the host opens the document with, and every peer follows it live: `readDocumentFormat`, `setDocumentFormat`, `observeDocumentFormat`, `useDocumentFormat` (`@ggraphic/editor/collab`). The page manager returns the effective `formatId`; mounted canvases and the loaded configs follow a change.
  - `ReplaceDeckOps.format` sets the format in the same transaction as the replaced pages, so one Undo reverts both.
  - New host service `CanvasEditorServices.resize` (`CanvasResizeService`: `copy`, optional `persistFormat`, `recompose`, `canResizeTo`). Without it the editor offers no Resize button. With it, a „Größe ändern“ popover (`ResizePopover`, `@ggraphic/editor/shell`) sits in the top bar after `chromeLeft`: search, recommended formats, grouped formats, page selection, „Kopieren & Größe ändern“ and „Die Größe dieses Designs anpassen“. A host that draws its own bar passes `hostChrome.resizeOpen` / `onResizeOpenChange` and gets the popover anchored at the top right.

## 0.1.0-alpha.8

### Patch Changes

- dcfa7da: Tagged PDF: a picture with alt text is now a `/Figure` structure element with `/Alt` and its own marked content, so a screen reader reads it out; a picture without alt text stays an artifact (decoration). Alt text comes from the new optional `UserImageInstance.alt` (own images) or from the state key named by the new optional `ImageElementConfig.altKey` (template pictures). The export passes it as the new optional `SceneItem.alt` (`RecordPageOptions.alts`). A PDF with a title also gets an XMP metadata stream with `pdfuaid:part` 1 and `dc:title`, so validators recognise it as PDF/UA-1. All new fields are optional: stored documents load unchanged.

## 0.1.0-alpha.7

### Minor Changes

- 68baa26: Order keys no longer grow linearly (#208). The lift and `buildStateMap` give the n ids of a list a deterministic spread set (`posRange(null, null, n)`) instead of the chain `posBetween(previous, null)`: 5,000 elements now get keys of three characters where the chain gave up to 1,000 and a 2.6 MB update. A write that places several new ids into one gap, and a re-space, use a spread set too, each key with the random suffix as before. One new key is still `posBetween(before, after)`. The key format (alphabet, plain string comparison, no trailing `0`) is unchanged, and documents lifted earlier keep their chained keys.

  This changes the bytes the lift writes, so `LIFT_ID_ALGORITHM` is now `ggraphic-lift-id/2`. A build on `ggraphic-lift-id/1` still converges with this one, but their lifts of the same state no longer merge: they meet at key level, as two lifts of different states always did. Deploy all lifting clients of one document together.

  `DOCUMENT_VERSIONING.md` specifies the spread set, corrects the old size note and records that an element restored by undo after a delete gets a fresh key between the same neighbours (#214, accepted).

## 0.1.0-alpha.6

### Patch Changes

- 234f4f9: `@ggraphic/core/ydoc` no longer exports `cyrb53`, `isDerivedClientId`, `posJitter`, `runAfterWrite`, `canonicalJsonValue`, `sameStateValue` and `representableProblem`: they are implementation details of the codec and the deterministic lift, not API. This removes public exports in an alpha (none of them was used by the Grünerator). The first six, which `@ggraphic/editor` needs across the package boundary, moved to the unstable channel `@ggraphic/core/internal/*` (`@ggraphic/core/internal/ydoc/internal`, no semver promise, like `@ggraphic/editor/internal/*`); `representableProblem` is private to the core. `liftSalt` stays public: a host that lifts documents itself needs it. The values the functions return are unchanged, so the bytes of the deterministic lift are identical.

## 0.1.0-alpha.5

### Minor Changes

- 671a0ba: `writeStateKeys` and `buildStateMap` reject, before writing anything, every value Yjs would refuse or not decode back as the same JSON, at every depth they hand to Yjs: functions, symbols, BigInts, `Date`s (Yjs stores them and decodes `{}`), `Map`s, `Set`s, typed arrays and `ArrayBuffer`s, class instances and boxed primitives, objects without a prototype where they are set directly, symbol or non-enumerable keys, a `__proto__` key inside an encoded value, and cycles. Before, a function inside an element threw `Unexpected content type` after the element's other properties had been written. `null`, `undefined` (also in arrays), `NaN` and `±Infinity` are still accepted. New `assertWritableState(partial, options, stateY?)` runs the same check without writing, for a caller that writes more than one codec call (deletes keys, writes several pages) and must not start when a part would be rejected.
- b210a60: The deterministic lift identity of document version 4, in `@ggraphic/core/ydoc`: `transactDeterministically(doc, salt, fn, origin)` runs `fn` in an outermost transaction under `deterministicClientId(doc, salt)`, a client id derived from the document's state vector and delete set, the salt (`liftSalt`) and the algorithm tag `LIFT_ID_ALGORITHM` (`ggraphic-lift-id/1`), mapped above every Yjs-generated id. Two replicas that lift the same state therefore write identical structs, which Yjs keeps once, so the edits both make afterwards merge. The algorithm is part of the stored format: every build that lifts must use it. `liftStateMap` and `liftDocumentState` now lift pages and keys in UTF-16 code-unit order and build canonically, and `StateWriteOptions.deterministic` makes `writeStateKeys` and `buildStateMap` write keys, properties and record entries in UTF-16 code-unit order with canonical values (`canonicalJsonValue`) and no random order-key suffix.

  A key the classes name that is written plain because its value cannot be a structure is still stored plain, and is now reported once per state map and key through `StateWriteOptions.onPlainFallback` (and the lift's `LiftOptions.onPlainFallback`) with the reason (`representableProblem`); the core does not log. Reports are delivered only after the write's transaction (after `transactDeterministically` has returned, for the lift; `runAfterWrite`), never inside it, and a hook that throws is ignored, so a hook can neither write under the derived id nor abort a write halfway.

## 0.1.0-alpha.4

### Minor Changes

- 5d34304: New entry `@ggraphic/core/ydoc`: the page-state codec of canvas document version 4 (`readStateKey`, `readState`, `writeStateKeys`, `buildStateMap`, `liftStateMap`, `liftDocumentState`, `mayWriteStructured`, `sameStateValue`), the key classes (`stateKeyClasses`, `CORE_ELEMENT_COLLECTION_KEYS`, `ORDERED_ID_KEYS`, `RECORD_KEYS`, the reserved names `$kind` and `$pos`), and `YDOC_KEYS`, `posBetween` and `posJitter`, moved from the editor. `yjs` is an optional peer dependency of this entry; the root entry still loads no package. `writeStateKeys` creates structure only in a document stamped version 4 or above, and rejects a write it cannot complete (unknown class, a Yjs value, a value that is not JSON) before changing anything. Nothing writes the new format yet.

## 0.1.0-alpha.3

### Minor Changes

- 064350e: Vector export follow-ups. `defineBrand` takes `print.cmyk` and validates it. A variable TTF is exported at the requested weight; a variable WOFF/WOFF2 or CFF2 font that cannot be set is listed in the new `ExportReport.defaultInstanceFonts`. A regular cut that stands in for a bold is emboldened like the canvas draws it. The soft hyphen no longer moves the PDF pen. `ExportReport.fallback` is now `{ kind: 'fonts' | 'timeout' | 'error', reason }`, and the download notice names the actual reason; raster islands no longer count against the 60 s timeout. Raster islands above 16.7 MP are scaled down and listed in `ExportReport.reducedRasters`. SVG shadows are written as filter primitives instead of `feDropShadow`. An image without an element id is rasterised instead of reported missing. SVG assets from the host catalogue are exported as trusted, so hosts must not list user uploads there. `isSafeColor` accepts `oklch()`, `lab()`, `color-mix()` and angle units. The text baseline falls back to measured ascents in engines without `alphabeticBaseline`.

  Breaking for hosts that build these types by hand: `Messages.downloadPanel.pdfFallbackNotice` is now an object `{ fonts, timeout, error }` instead of a string, and `reducedRasterNotice` and `variableFontNotice` are new required keys, so a host that supplies or extends a full `Messages` object must add them. `FontFile` (from `export/fonts/fontFiles`) gained the required fields `fakeBold` and `variation`. New exports: `fitPixelRatio`, `variationInstance`, `isCatalogueInstance` and `embeddableBytes`; `FontkitFont` is extended. A host `exportFonts` file lighter than the weight asked (by its `OS/2.usWeightClass`) is emboldened too, and a raster island that does not finish within `islandTimeoutMs` (default 60 s) falls back to the raster PDF.

- d570cbc: Vector PDF: print, slide and digital PDFs are now written as vectors with real, selectable text and subset-embedded fonts, instead of page images. Print PDFs keep the bleed, trim and crop-mark geometry. If the vector export fails (a font that cannot be loaded for more than one element, a writer error, or a 60 s timeout), the download falls back to the image PDF and says so. Digital formats offer PDF too.

  `BrandPack.print.cmyk` (optional, keys `#rrggbb`, values 0–100): vector fills, strokes and text in these colours, and gradients whose stops are all mapped, are written as DeviceCMYK with exactly these values. Everything else, photos included, stays RGB. The export report lists brand colours that left the PDF in RGB. New: `CanvasEditorExportApi.exportPdf`.

  `@ggraphic/editor/export` also exports `exportPagesPdf` and the browser helpers the exports are wired with (`fetchImageBytes`, `reencodeImage`, `rasterizeOps`, `pngFromDataUrl`), and `PagePreview` takes an `onCanvas` callback that hands over the page's canvas handle, so a host can export the page it previews.

## 0.1.0-alpha.2

### Minor Changes

- cfeca71: Relicensed from MPL-2.0 to AGPL-3.0-only. Versions published before this change remain available under MPL-2.0.

## 0.1.0-alpha.1

### Minor Changes

- 0a2be62: Brands and templates as data. `defineBrand` (core) derives a full `BrandPack` from an id, a name, three colours, the fonts (with `cuts`) and an optional logo: the colour roles and grounds come from `deriveBrandColors` and `deriveGrounds`, and the pickers offer the roles bound to them. `templatePackFromJson` (`@ggraphic/editor/page/templatePack`) reads template files into a pack whose `definitions` go straight into `registerTemplates`; each template is a free page (`createPageConfig`), and files that do not read are reported, not half-loaded. The new `@ggraphic/brand-default` is the neutral pack ready to render: `brandDefault` with the cuts of its families declared, and `@ggraphic/brand-default/fonts` to load the OFL families.

## 0.1.0-alpha.0

### Minor Changes

- f1886fc: Brand binding follow-ups: font bindings follow only the first family of a stack and keep its
  fallbacks, `brandFingerprint` now includes `markers` (every stored brand stamp changes once, so
  each project saves once on its next open), a logo swapped before its size was known carries
  `pendingFit` and is fitted once the size is known, and `resolveScheme` looks only at earlier
  worlds.
- abbea93: Brand bindings, colour worlds and colour math.
- 74008f0: A brand can set `serif` and `condensed` display fonts (falling back to the quote and headline fonts) and a second logo, `logoAlt`, chosen by how dark the ground is. `logoSizeOf` sizes whichever logo is swapped in.

  A brand can set a `layout` (margin and logo corner and envelope); `brandLayout`, `safeArea` and `logoEnvelope` read it, and the defaults match today's seed geometry.

- 6c342cb: `BrandPack.shapeCycle` (optional) names the palette ids the shape tiles cycle through, in order. Without it, or when it names no palette colour, the tiles cycle through the colour roles as before.
- 7c31154: A circle badge can be drawn as a burst or an ellipse: `CircleBadgeInstance.outline` is `'circle'`
  (the default), `'burst'` or `'ellipse'`, and `CircleBadge` takes it as a prop.
- 591386d: Hold the canvas element data model: `AdditionalText`, `ShapeInstance`, `UserImageInstance`,
  `IconState`, `AssetInstance`, `ChartInstance`, `FrameInstance`, `CircleBadgeInstance`,
  `PillBadgeInstance`, `IllustrationInstance` (with `KawaiiInstance` and `SvgInstance`) and the types
  they are built from (`GradientFill`, `TextAccent`, `TextMarker`, `TextAlign`, `FontWeight`,
  `CornerRadius`, `TailSide`, `IconSource`, `ShapeType` and the rest), plus `ASSET_TARGET_SIZE` and
  `TEXT_ALIGNS`. Also `BackgroundColorOption`. All of it is types and two constants with no
  dependency, so a server can build, read and change pages in plain Node. The shapes are stored in
  documents: fields are added, never renamed.
- 811b5f5: Add `deriveBrandColors` and `deriveGrounds`: the eight brand colour roles and the solid grounds, derived from a primary, a secondary and an accent colour, each text and accent role checked against the WCAG thresholds the colour worlds use.
- c7e390f: Two-colour duotone bound to the colour world. An image with `duotoneLow` and `duotoneHigh` maps the photo's luma between the two colours; the Duotone look binds them to the page world's `duo-low` / `duo-high`, so they follow a world change. The field names are stored, so they are fixed. Core adds `duotoneRamp`. A legacy tinted image and an image without the new fields render and export as before.
- d44dc48: Add `fontRoleOptions(brand)` and `currentFontRole(text, options)`: the font roles a brand offers on a
  text (headline, body, condensed, serif; a role whose font an earlier one already has is left out) and
  the role a text stands for, by its binding or else by its first family.
- f371673: The render gate now judges text over photos by the worst ground it can prove. A photo is any mix of its darkest and lightest colour (black and white, or its duotone pair), a translucent shape is a veil, a shade shape fades in along `SHADE_STOPS`, and the text passes only if the least contrast over all of them meets the threshold. The editor reports photos, shades and veils to the gate; tinted, masked, blended, rotated or recoloured duotone images stay not determinable. `SHADE_STOPS` and `shadeAlphaAt` move to `@ggraphic/core`.
- cc5ee96: `BrandFonts.cuts` declares the real cuts of families the host loads itself: `{ bold, italic, boldItalic }` per family. Bold and italic buttons follow it ahead of the built-in table, and a bold italic run keeps `bold italic` where `boldItalic` is set (for example a Black Italic). Fraunces stays built in. Exported page files, slider shares and ZIP entries now take their page word from the catalogue (`export.pageFile`): `seite-1.png` in German, `page-1.png` in English.
- 2761974: Hosts can ship SVG illustration sets of their own. `SvgSource` is now `keyof SvgSources`. A host adds its set with `declare module '@ggraphic/core' { interface SvgSources { mine: true } }` and lists it through `IllustrationSources.loadSvg` as before. The new `IllustrationSources.recolor` names, per set, the colour its files draw their main shapes in, and tinting swaps that colour. Open Doodles keeps its built-in `#ff5678`.
- 5807f36: Initial import of the document schema, core and canvas editor packages.
- 3534ffa: Replace the bundled fonts PT Sans and Vollkorn with the open Instrument Sans and Fraunces. `brandDefault.fonts` now names Raleway, Instrument Sans and Fraunces. Saved designs and brand packs that still name "PT Sans" or "Vollkorn" keep rendering: the editor maps the old families to the new ones when loading, painting, measuring and exporting to PPTX (`FONT_FAMILY_ALIASES`); stored data is not rewritten.
- 45d469b: Add `checkSlotBudget`, a pure runtime check of a text against its slot budget (words, characters, lines, minimum font size), with `countWords` and `countChars` that ignore the `**`, `==` and `++` markers.
- 10cce2c: `instantiateTemplatePage` places a template on a page: fractions of the brand grid become pixels, bound fields take the values of the chosen colour world, the logo goes to a free corner, and the page records its template and groups. `offeredSchemes` lists the template worlds a brand keeps.

  The editor declares per element kind how its numbers scale when a template is placed (`TEMPLATE_GEOMETRY`, `UNSCALED_FIELDS`), with a guard test per kind, and the adapter the render gate reads elements through.

  `checkTemplate` is stage 1 of the render gate: it places a template on each brand, colour world, format and logo corner and checks bounds, logo overlap, contrast, slot budgets, unbound colours, asset licences, marker roles, world coverage and logo corners (`GATE_RULES`).

  The gate fails closed: a text whose ground it cannot prove opaque and flat (a photo, a translucent or gradient shape, a badge) is a `contrast` failure. It sweeps the layout extremes (margin 0.04 and 0.12, logo box 0.3 × 0.12 and 0.05 × 0.03) for every logo corner a template declares. The gate adapter lists image fields (`assetFields`) and nested colours (`nestedColors`) and describes grounds through `cover`, which replaces `fill`.

  The logo box of a brand layout is bounded to 30 % of the canvas width and 12 % of its height (`BRAND_LAYOUT_BOUNDS`, was 40 % and 20 %); `clampBrandLayout` pulls a stored layout into the bounds.

### Patch Changes

- d9847b8: Resolve `import` to the built `dist/` outside development, so Node can load the package in a deployed install (the Studio server image).
