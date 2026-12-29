# @ggraphic/editor

## 0.1.0-alpha.43

### Patch Changes

- a53754b: The homepage of the packages is https://ggraphic.eu.
- 7ebdb73: A new text on a page starts in the language of the editor ("Überschrift", "Untertitel", "Text hier eingeben" with `locale="de"`). It was always English.
- Updated dependencies [a53754b]
  - @ggraphic/core@0.1.0-alpha.11
  - @ggraphic/editor-chrome@0.1.0-alpha.3
  - @ggraphic/schema@0.1.0-alpha.9

## 0.1.0-alpha.42

### Patch Changes

- 7d77796: Three fixes that bring the editor in line with Konva 10.9 and later:

  - Letter spacing is measured per grapheme, as Konva draws it. A flag, a joined emoji or a letter with a combining accent counted as several characters, so spaced text with them was measured too wide (or too narrow with negative spacing) and could wrap at the wrong place.
  - Rotating with Shift uses Konva's own 15° steps. The rotation no longer snaps to a 15° step once more after Shift is released.
  - Deleting an icon while it is being dragged no longer leaves its position behind in the document.

- 102c61c: A crafted SVG or font list can no longer freeze the export: the SVG type check, the CSS scoping of inlined SVGs and the font family parser now take linear time. `@ggraphic/schema` exports `startsWithSvgRoot`.
- d94f8ed: The npm page of every package now has a description, keywords and links to the website and the issue tracker.
- Updated dependencies [102c61c]
- Updated dependencies [d94f8ed]
  - @ggraphic/schema@0.1.0-alpha.8
  - @ggraphic/core@0.1.0-alpha.10
  - @ggraphic/editor-chrome@0.1.0-alpha.2

## 0.1.0-alpha.41

### Minor Changes

- 2ffd9ad: `renderPageOverlay` on `CanvasEditorShell`: the host draws its own DOM over each page, e.g. comment pins. It gets the page's elements in reading order with their label, place and paint order, and follows edits, drags and zoom. It works for viewers too and is never part of an export.

## 0.1.0-alpha.40

### Minor Changes

- 753fdb2: New optional host service `finishPageImage(dataUrl, page)`: the last step of every page image that leaves the editor (download, ZIP entries, share sheet, gallery autosave, `captureActivePage` and `capturePages`). It gets the page's `configId` and `state`, so a host can write metadata that depends on the content, such as an AI provenance marker. PDF, PPTX and SVG files do not pass through it. Without the service nothing changes.

### Patch Changes

- a247b6e: Dependency updates (minor and patch). `@ggraphic/brand-default` keeps the `unicode-range` of its font faces per family: @fontsource 5.3.2 extends latin-ext of Bricolage Grotesque and Fraunces to U+20C4, while Anton and Instrument Sans still end at U+20C0.
- Updated dependencies [a247b6e]
  - @ggraphic/editor-chrome@0.1.0-alpha.1

## 0.1.0-alpha.39

### Patch Changes

- 78449da: Undo after „Die Größe dieses Designs anpassen“ brings the old format back. A document without `meta.format` now gets the format it has stamped first, outside the undo step (new optional `ReplaceDeckOps.previousFormat`). Before, undo removed the key, the host's stored format took over, and since the host had already stored the new size, the page stayed resized while its elements went back to the old layout.

## 0.1.0-alpha.38

### Minor Changes

- 4e122cd: `CanvasEditorProps.resizeControl` (optional): the host opens „Größe ändern“ itself, for example from a title menu, while the editor keeps drawing its own bar. The bar then shows no Resize button, and the popover hangs under the middle of the bar. `ResizePopover`'s `hostControl` takes `anchor: 'top-right' | 'bar'` for this; without it nothing changes. Ignored together with `hostChrome`.

## 0.1.0-alpha.37

### Minor Changes

- 0608e11: `GgraphicPreview` in `@ggraphic/editor/embed` draws a template of a pack (`templateId`) or a stored page (`page`) as an image, without mounting an editor: `<GgraphicPreview brand templates templateId />`. It takes the same `brand`, `templates` and `locale` as `GgraphicEditor` and fills the same registers, now in one shared function. Pages are drawn through the editor's own canvas, one at a time offscreen, and cached per template, format, scheme, size and brand. `schemeId` picks a colour scheme of the template.

  The queue that renders previews moved from the Studio into the package and is exported from `@ggraphic/editor/shell` (`requestPreview`, `PreviewHost`, `cachedPreview`, `resetPreviews`, `PreviewJob`); the Studio's template gallery uses it.

### Patch Changes

- b1ce2ef: The thin hover outline no longer stays behind at a photo's uncropped size after a crop. While cropping, the full photo is an element of its own; ending the crop by keyboard (Done, Esc, Enter) sent no pointer event, so the outline drawn around it stayed next to the cropped selection. The outline is now checked again after every redraw: it goes when its element is selected, removed or no longer an element of its own, and follows the element when its size changes.
- 6a18662: An open text field closes when its element leaves the document. Undoing a new sticky note while its text was open, or another client deleting it, left an empty, focused field on the page; typing into it changed nothing. Sticky notes, section titles, pill badges and circle badges now open their field through one hook, `useOverlayField`, which commits on blur and discards the field, without writing, when the element unmounts.
- 03ecff8: A side handle cannot make a text box narrower than its widest word any more. Konva broke such a word between two letters without a hyphen ("Übers" / "chrift"), and the export kept it. The limit is the widest word as the text renders it, bold runs measured in bold, plus padding and a list's indent. Widening stays free, also for a box that is already narrower than its word, and a corner drag, which scales the font with the box, is not limited.

## 0.1.0-alpha.36

### Minor Changes

- 615b870: Colours are picked in a colour panel, as in Canva, instead of the swatch row that expanded inside the context bar. The colour button opens a new sidebar tab `'color'` (`CoreSidebarTabId`). The tab offers:

  - search by name or hex
  - recent colours
  - the colours in this design
  - the brand colours (`textPalette` first for text)
  - basic colours
  - a pipette where the browser has `EyeDropper`
  - the colours of the page's photos (read through `services.imageUrls`, so they need CORS-readable images)
  - a custom colour

  On phones the button opens a quick strip above the bottom bar; its ↑ opens the same panel as a sheet.

  - Every colour in the design has a "…" badge that replaces that colour on all pages in one undo step. A brand colour picked as the replacement keeps its binding; a plain colour releases it.
  - Recent colours are a host service: `CanvasEditorServices.recentColors` (`CanvasRecentColorsService`, `CanvasRecentColorsState` and `pushRecentColor` from the services entry). Without it the editor keeps the list for the session.
  - Every swatch row (text format popover, effects, tools) is drawn by the same grid, shows recent colours first and adds to them once per finished pick, not on every drag tick.
  - `handleColorSelect` and the toolbar handler types take `(color, ref?)`, so brand picks keep their binding.
  - Removed: the message keys `topBar.palette` and `topBar.openPalette`. The colour button is now called "Textfarbe ändern" or "Farbe ändern"; tests that looked for "Farbpalette öffnen" need the new name. Added: a `colorPanel` message block. A host locale built on the full `Messages` type has to add it.
  - A photo with both a fill and background controls offers only the background target.

## 0.1.0-alpha.35

### Patch Changes

- 4c8a848: A preview stage (`preview` on `GenericCanvas`, used by `PagePreview` and off-screen renders) is sized by its page format, no longer by the window. In a window lower than the stage chrome — an MCP Apps widget iframe starts at about 100 px — the height cap went negative, the stage took a negative scale and every capture came back rotated by 180°. `CanvasStage` also never lays itself out below 1 px.

## 0.1.0-alpha.34

### Minor Changes

- 9e72307: On desktop the „Ebenen“ are no longer a sidebar tab: a stack button in the zoom bar (`CanvasMetaBar`, new props `layersOpen`/`onToggleLayers`) opens and closes the same panel. On mobile, where there is no zoom bar, they keep the last slot of the bottom bar. The „Seitenelemente“ area and its Alt+Shift+E shortcut are now off by default; a host turns them on with `showPageElements` on `CanvasEditorShell`. `withLayersTab` takes `{ mobile, pageElements }` instead of a boolean.

### Patch Changes

- 34fa740: Chart series are told apart by more than colour (WCAG 1.4.1): from the second series on, lines and area outlines are dashed and bars carry a fill pattern, with the same cue in the legend; every pie or donut slice carries its name, also in the native PowerPoint chart.
- 814ffa9: The page surface (`role="img"`) takes the alt text the person wrote in the share panel as its accessible description, so a screen reader hears what the page shows as a whole, not only the layer summary.

## 0.1.0-alpha.33

### Minor Changes

- 8de52cc: "Group" joins the selected elements into one group (Cmd/Ctrl+G, context menu). Until now a group could only come from a placed block and be dissolved.

## 0.1.0-alpha.32

### Minor Changes

- 3dfcbbe: Größe ändern (Resize): a design can be laid out for another canvas size.

  - `resizePageState(state, from, to)` (`@ggraphic/editor/page`) scales one page state with a uniform factor `min(wTo / wFrom, hTo / hFrom)` and centres the content; a full-bleed photo fills the new canvas again (cover). Every core kind has a rule in a table typed over `ELEMENT_KINDS`. A host kind brings its own with the new optional `scale(data, scale)` of `registerElementKind`, or gets `scaleHostInstance` (x, y, width, height, fontSize, strokeWidth, cornerRadius).
  - The Y.Doc carries its format in a new additive `meta.format` key (`YDOC_KEYS.format` in `@ggraphic/core/ydoc`, no document version). When present it wins over the format the host opens the document with, and every peer follows it live: `readDocumentFormat`, `setDocumentFormat`, `observeDocumentFormat`, `useDocumentFormat` (`@ggraphic/editor/collab`). The page manager returns the effective `formatId`; mounted canvases and the loaded configs follow a change.
  - `ReplaceDeckOps.format` sets the format in the same transaction as the replaced pages, so one Undo reverts both.
  - New host service `CanvasEditorServices.resize` (`CanvasResizeService`: `copy`, optional `persistFormat`, `recompose`, `canResizeTo`). Without it the editor offers no Resize button. With it, a „Größe ändern“ popover (`ResizePopover`, `@ggraphic/editor/shell`) sits in the top bar after `chromeLeft`: search, recommended formats, grouped formats, page selection, „Kopieren & Größe ändern“ and „Die Größe dieses Designs anpassen“. A host that draws its own bar passes `hostChrome.resizeOpen` / `onResizeOpenChange` and gets the popover anchored at the top right.

### Patch Changes

- Updated dependencies [3dfcbbe]
  - @ggraphic/core@0.1.0-alpha.9

## 0.1.0-alpha.31

### Minor Changes

- 431f926: Board PDF export is vector and tagged (#277). `BoardChromeApi.exportPdf` takes `lang` and `title` next to `padding` and goes through `exportPagesPdf` (mode `digital`): the PDF carries `/Lang`, `/Title`, a structure tree in reading order, and the texts of sticky notes, section titles, connector labels and text elements as real text. `BoardSurface` gains `fontFamily` (the family the board's own texts are drawn in; default `sans-serif`, `BOARD_DEFAULT_FONT_FAMILY`) and `exportFonts` (a `CanvasExportFontService` for the PDF's font files). A board whose family has no file that may be embedded, which includes the default, still exports the picture PDF as before; so does any board the vector writer cannot handle. `exportBoardPdf` takes `BoardPdfOptions` (`lang`, `title`, `fontFamily`, `fontDeps`, `labels`, `alts`, all optional); `BoardToolContext` gains `fontFamily`, which the text tool gives new texts; kinds read it with `useBoardFontFamily()`. The raster islands of the vector PDF are drawn under the export camera, not the person's current one.
- 5e52d94: Add "Seitenelemente" / "Page elements": a sidebar list of every element on the active page in reading order — the order the tagged PDF uses (`export/pdf/readingOrder.ts`), not the stacking order of "Ebenen". Each entry names the kind with its text or alt text, its rough position on the page ("oben links" / "top left") and whether it is a background or locked; a picture that can carry alt text and has none says so. It is the same listbox as the layer list, so selection runs both ways with the canvas, the arrow keys move within it, Enter/F2 edit a text, and Delete and undo go through the page keyboard and its live-region announcements. Open it from its sidebar tab (desktop) or with Alt+Shift+E from anywhere outside a text field; focus moves into the list. `ToolbarStateReport` gains `pageElements`, `CoreSidebarTabId` gains `'page-elements'`.
- ff5f6db: Give every page of a multi-page design its own alt text in the share panels (WCAG 1.1.1). The description page of the top-bar share and the sidebar share show one labelled field per page („Bildbeschreibung (Alt-Text), Seite N“), each prefilled from its page's text, with one „Bildbeschreibung im Beitragstext mitschicken“ checkbox. The copied post text and „Alle Seiten teilen“ carry each page's alt text under its page number; „Senden“ and „Diese Seite teilen“ carry the alt text of the page on screen. The host passes the pages through the new `getSharePages` prop (the editor shell does). Breaking for direct store users: `shareAltText` is now `shareAltTexts`, keyed by page id, and `setShareAltText` takes the page key.

### Patch Changes

- f395857: Tagged PDF export puts the structure elements of a page in reading order instead of drawing order: top to bottom, and column by column where a vertical gap splits the page into columns (a headline over the columns is read first, in its own band). The content stream, the MCIDs and the artifacts are unchanged; only the order of the `/P` and `/Figure` elements under each `/Sect` follows the layout, so a screen reader no longer reads text in stacking order.
- c74cef4: SVG export carries its text for assistive technology: the root is a `graphics-document` named by the document title (`<title>`, new `title` option on `writeSvg` and `exportPagesSvg`), an element whose text is drawn as glyph outlines or as a raster island with `text` is `role="img"` with its words as `aria-label`, a picture with alt text is `role="img"` with the alt text, live `<text>` is left as it is, and decoration (shapes, pictures without alt text) is `aria-hidden`. The drawing does not change.

## 0.1.0-alpha.30

### Patch Changes

- 7471b9f: Pin that undo and redo of a photo swap keep each alt text on its own photo: a history entry is the committed state, never the snapshot an action hands `saveToHistory`, so a host's hand-built snapshot needs no alt handling (#266).
- 255f97a: Vector PDF: text that a picture shows keeps its words in three more places, and outlined text is read once. An SVG picture with `<text>` in it (a chart), drawn as shapes or as one picture, is a `/P` with its visible text as `/ActualText` instead of an `/Artifact`; `<title>`, `<desc>` and hidden text are left out. A foreign SVG with text, which the stage draws, keeps that text on its island. An element recorded as one island because of a filter or a canvas call the recorder does not know keeps its lines of text (`text`) too. The outline of a line drawn as fill and stroke is an `/Artifact`, so a screen reader no longer reads the line twice. `svgToScene` reports what each `<text>` says (`text`).
- 559d70d: PPTX: a picture that stands in for text or has alt text is described for screen readers instead of being an unnamed picture. A text with a gradient fill, drawn as a picture, carries its words as the picture's `descr` (paragraphs and lines joined by a space, soft hyphens and markup dropped). A photo with alt text (`UserImageInstance.alt`, or a template picture's `altKey` such as the background photo) carries it as `descr`, native or rastered; a photo without stays declared decorative. Any other raster (an asset, a chart, a host kind) gets the words the stage draws in it, else its alt text, from the same recording the SVG pictures come from; without either, shape-like rasters stay decorative and the rest unmarked. New: `PptxImageItem.alt` and `PptxRasterRequest.alt` (optional), `WritePptxDeps.describe`, `BuildPptxModelOptions.alts` and `ExportPptxDeckOptions.alts`. The `descr` value is XML-escaped and keeps line breaks.

## 0.1.0-alpha.29

### Minor Changes

- 2f76011: A picture's alt text is now page state the editor keeps on its own (#258):

  - Every `altKey` a page's image elements name is persisted and synced like the page's other keys: the page emits it, the shell mints its writer from the page's config (`pagePersistedStateKeysOf` / `hostEmittedStateKeysOf` in `collab/pageElementStateKeys`), and the editor reads it back after `createInitialState` when the config leaves it out (`carryPictureAlts`). A host no longer needs to carry it in `createInitialState` or exempt it from its writer checks.
  - A local edit that changes the value under an element's `srcKey` blanks its `altKey` value, and one that changes an own image's `src` drops its `alt`, unless the same edit sets the text too. A `blob:` preview turning into its uploaded URL keeps the text. This covers every edit on the page (host actions, AI ops, drag and drop), so a host need not clear the text in each photo action.
  - The context toolbar shows „Bildbeschreibung“ for an own image with a source and for a template picture whose element names an `altKey` and shows a photo: a labelled field with the hint that empty means decoration. It writes through the new page door `handleImageAltChange(id, alt)` (`GenericCanvasRef`, the toolbar handlers). With text, the tagged PDF writes the picture as a `/Figure` with that `/Alt`.

  Additive: documents without alt text load unchanged.

### Patch Changes

- f26a77b: Vector PDF: text that no embedded font can draw (a font that did not load, a bitmap-only font, or one whose licence allows outlines only) keeps its words. The picture or outlines are wrapped in a `/Span` with the run's `/ActualText`, and the item's `/P` structure element carries all of its text as `/ActualText`. Before, such a PDF claimed PDF/UA-1 and passed veraPDF while a screen reader found no text in it.
- a196b68: Vector PDF: an element drawn from the stage as one picture, because an image of it could not be read, keeps its words. Its raster op carries the element's lines of text (`text`), and the PDF writes the picture as a `/P` with that text as `/ActualText`, as for text no font can draw. Before, the picture was an `/Artifact`, so a screen reader and text extraction found none of the element's text while the file still claimed PDF/UA-1. A picture without text stays an artifact, or a `/Figure` with its alt text.

## 0.1.0-alpha.28

### Patch Changes

- dcfa7da: Tagged PDF: a picture with alt text is now a `/Figure` structure element with `/Alt` and its own marked content, so a screen reader reads it out; a picture without alt text stays an artifact (decoration). Alt text comes from the new optional `UserImageInstance.alt` (own images) or from the state key named by the new optional `ImageElementConfig.altKey` (template pictures). The export passes it as the new optional `SceneItem.alt` (`RecordPageOptions.alts`). A PDF with a title also gets an XMP metadata stream with `pdfuaid:part` 1 and `dc:title`, so validators recognise it as PDF/UA-1. All new fields are optional: stored documents load unchanged.
- Updated dependencies [dcfa7da]
  - @ggraphic/core@0.1.0-alpha.8

## 0.1.0-alpha.27

### Patch Changes

- b6f4082: The editor's PDF export now names the document's language and title. `lang` is the document's audience (`documentAudience` of `registerEditorShell`), else the host's `userLocale`, else the language of the editor's texts; `title` is the document title when there is one. Until now only direct callers of `exportPagesPdf` could set them.

## 0.1.0-alpha.26

### Patch Changes

- 7221b8b: Tagged PDF export and decorative marking in PPTX. The vector PDF now carries a structure tree (`/MarkInfo`, `/StructTreeRoot` with a parent tree, one `/Document` with a `/Sect` per page and a `/P` per text element in draw order); text is marked content, everything else (paths, pictures, shadows, crop marks) is an `/Artifact`; pages get `/StructParents` and `/Tabs /S`. New optional `WritePdfOptions.lang` (and `PdfExportOptions.lang`/`title` for `exportPagesPdf`) becomes the catalog `/Lang` (not written when absent); a title also sets `/ViewerPreferences /DisplayDocTitle`. In PPTX, shapes, pictures and shape-like raster stand-ins are declared decorative (Office `adec:decorative`), and the file name pptxgenjs wrote as the description of every picture is gone.

## 0.1.0-alpha.25

### Minor Changes

- 8aba8a4: The board can be used without a pointer (WCAG 2.1.1, 2.5.7, 4.1.2). `BoardSurface` now renders an element list (the canvas editor's `LayersSection`, named "Elemente", in reading order from top left to bottom right, connectors named by their two ends), the position and size fields of the selected element, and "Connect to ..." for making a connector between two chosen elements. The panel is always in the DOM and visually hidden until focus is inside it. The surface points `aria-describedby` at a short instruction. The page's own keys now work on the board: arrow keys move the selected element (Shift: ten times as far), Enter edits its text, Delete removes it, Escape clears the selection, and Ctrl/Cmd+A, C, X, V, D as on a page. With a creating tool active, Enter on the surface places a default-sized element at the middle of the view (a click there); the new `BoardTool.freehand` flag marks a tool (the pen) for which that does nothing. New optional prop `BoardSurfaceProps.announce(text)`: the host's own live region, called for deletions, new elements, moves, connections and selection; without it the board stays silent. `LayersSection` takes optional `title`, `hint` and `empty`; new catalogue texts under `board.access` and `board.announce` (German and English).

## 0.1.0-alpha.24

### Minor Changes

- 88e1253: The background "Replace" picker gets an Unsplash tab when the host provides `searchUnsplashImages`. A picked photo keeps its hotlinked URL and credit, pings the download location, and never goes through the uploads. The search grid is shared with the sidebar Unsplash tool (`UnsplashSearch`).

## 0.1.0-alpha.23

### Patch Changes

- 3987775: Layers panel: after "Skip to layers", focus follows a selection that arrives a moment later (for example a just-inserted text) until the person acts in the list, instead of staying on the first entry.

## 0.1.0-alpha.22

### Patch Changes

- 8ea015a: Board: below zoom 0.3 sticky notes are drawn without their text (`BOARD_DETAIL_ZOOM`, `useBoardDetail` exported from `@ggraphic/editor/board`); export always draws full detail.

## 0.1.0-alpha.21

### Patch Changes

- 11552c1: Host kinds augmented through `@ggraphic/editor/kinds` or `@ggraphic/editor/host` merge again (regressed in alpha.20). The built-in board kinds no longer augment `HostElementKinds` and `HostCanvasActions` by relative path in the emitted d.ts; the two interfaces extend `BuiltinBoardKinds` and `BuiltinBoardActions` instead, so a host's augmentation no longer depends on the order TypeScript reads the files.

## 0.1.0-alpha.20

### Minor Changes

- 676178b: Built-in board tools and whiteboard page config. `@ggraphic/editor/board` now exports `registerBuiltinBoardTools` (select, hand, text and shape tools, `setShapeToolKind` for the shape kind) and `registerWhiteboardConfig`, which registers the brand-neutral `whiteboard` page config the board surface opens its page with. `BoardToolContext` gains `editText(id)`.
- 6f882cf: Board camera, gestures and culling. New `board/` modules: pure camera math (`screenToWorld`, `zoomAt`, `panBy`, `fitBounds`, `visibleWorldRect`), `useBoardCamera` (wheel pan, ctrl/cmd + wheel and pinch zoom, space + drag pan) and `itemsInRect`, which `CanvasScene` now uses for culling.
- 42cc465: Connectors bound to board elements: the `connector` kind (state key `connectors`) and its tool, with `registerConnectorKind` and `routeConnector` exported from `@ggraphic/editor/board`. The route is derived at every render from the bound elements' boxes, so moving an element writes only that element; a bound end whose element is gone is drawn at its `lastPoint`. A host element kind can declare `dependents`, the instances that cannot outlive removed elements: the editor's delete door removes them in the same history step. `BoardToolContext` gains `elementKind` and `elementBounds`, and the board answers Delete and Backspace through the delete door.
- 49faad0: Live cursors and board export. `BoardSurface` publishes the pointer in the awareness field `boardCursor` (world coordinates, `null` when it leaves; throttled to `CURSOR_THROTTLE_MS`, also for read-only viewers) and draws the other people's cursors with their awareness name and colour, off-screen ones as an arrow on the viewport edge (`useBoardPresence`, `RemoteCursorsLayer`). `BoardChromeApi` gains `canExport`, `exportPng` and `exportPdf`: the whole content, whatever the camera shows or culls, with the selection chrome hidden and the camera left as it was (`exportBoardPng` / `exportBoardPdf` for a stage in hand; both resolve `null` for an empty board). The content bounds come from the document (`contentBounds`, `stateItemBounds`), and `fitContent` uses them, so culled elements count. A host element kind can declare `bounds(data, state)` to say where an instance draws; the four board kinds do. A host element kind can also declare `createActions`; without it a board gives the kind plain `update` and `remove` actions over its `stateKey` list, so a custom kind needs no `whiteboard` template of its own. Board exports wait for the images of elements that were off screen and for the fonts (10 s at most), and queue.
- 519b618: Pen strokes on boards: `registerPenStrokeKind()` from `@ggraphic/editor/board` registers the built-in `penStroke` element kind (state key `penStrokes`; `x` / `y` are the top-left of the points' bounds, `points` are flat and relative to it), its renderer and the `pen` tool (shortcut `p`). Points are simplified (`simplifyPoints`, Ramer–Douglas–Peucker) and capped at `PEN_MAX_POINTS`; one document write per stroke. The `whiteboard` page config carries the list.
- 3c815f4: Board sections: the `boardSection` kind (state key `boardSections`) and its `section` tool (shortcut `f`), with `registerBoardSectionKind` and the pure `elementsInside` exported from `@ggraphic/editor/board`. A section is a titled, tinted area drawn behind the other elements; dragging it carries the elements fully inside it, worked out when the drag starts and never stored, in one history step (locked elements stay). A host element kind can declare `layer: 'back'`: every insert (action, duplicate, paste) draws it above the back kinds already there and below everything else.
- fb21291: Shared utilities changed for the board; every host sees these.

  - **`registerKindRenderers` is now additive.** It merges into the registered renderers instead of replacing them. A host that passed `{}` to clear the registry must adapt (it no longer clears anything).
  - `commands.remove()` returns a boolean (whether anything was removed).
  - `isGroupDrag` honours `GROUP_DRAG_ATTR`, so nodes carried along by a drag do not snap on their own.
  - Inserts re-sort through `buildSortedRenderList`: a kind with `layer: 'back'` stays behind the other kinds on every insert (tool, Duplizieren, Einfuegen).
  - Cut, Entf and AI removal go through `findRemovals` and also remove what cannot outlive the element (`dependents`, e.g. a connector bound to it) in the same history step.
  - `ElementKindRegistration` gained `layer`, `dependents`, `bounds` and `createActions`.
  - `CanvasScene` culls from the document's bounds for an item that has not been drawn yet, and drops the drawn position of a removed element.
  - `@ggraphic/editor/board` exports `BOARD_SOFT_LIMIT` and `BoardChromeApi.elementCount`.

- b14e7bc: Sticky notes on boards: `registerStickyNoteKind()` from `@ggraphic/editor/board` registers the built-in `stickyNote` element kind (state key `stickyNotes`, colour ids `yellow`, `peach`, `pink`, `green`, `blue`, `purple`, `white`), its renderer and the `sticky` tool. The `whiteboard` page config carries the list and brings the actions to add, update and remove a note. Theme a colour with `--editor-board-sticky-<id>`.

  `registerKindRenderers` is now additive: it merges into the installed renderers (the same kind registered again wins) instead of replacing them all. A host that relied on replace-all, for example passing `{}` to clear, must adapt.

- 1268fe7: Board surface with tool registry. `@ggraphic/editor/board` exports `BoardSurface`, an unbounded collaborative whiteboard over a ggraphic document whose one page uses the `whiteboard` template, with a per-person camera (wheel pan, ctrl+wheel zoom, space+drag pan), a tool registry (`registerBoardTool`, `getBoardTools`) and host-drawn chrome through `renderChrome`. `CanvasScene` now follows element positions when it culls.

### Patch Changes

- 6835ff5: Extract CanvasScene from GenericCanvas. The element scene of a page (layout, render list, element handlers, selection, commands) is now `useCanvasSceneModel`, drawn by the presentational `CanvasScene`; `GenericCanvas` calls the hook once and renders the page frame around the scene. No behaviour change.

## 0.1.0-alpha.19

### Minor Changes

- e4fe77b: Add `@ggraphic/editor-chrome`: the sidebar shell (`SidebarTabBar`, `SidebarPanel`, `SubsectionTabBar`, `useIsCanvasMobile`, `EditorBoxProvider`, the mobile sheet) with its tokens, rules and Tailwind entry, without konva, tiptap, yjs or the editor store. `@ggraphic/editor` builds its sidebar from it and keeps exporting the same names from `./sidebar` and `./shell`. New for hosts of the chrome: `SidebarTabBar` takes `footer` and `ariaLabel`, `SidebarPanel` takes `closeLabel` and `collapseLabel`, `SubsectionTabBar` takes `viewLabel`; the panel finds its layout root by `data-editor-chrome-root` (the editor's layout sets it) instead of `.canvas-editor-layout`. `SidebarTabBarProps` no longer has `onExport`; it was never read.

### Patch Changes

- da074cb: Picking the text colour of a whole text element now recolours the whole text. An accent in its own colour (`=={#RRGGBB}…==`) used to cover the picked `fill`, so a text whose accent spanned all of it could not be recoloured from the colour button at all, and the button showed `fill` while the page showed the accent colour. The pick now takes coloured accents off in the same step (free texts through `updateAdditionalText`, template text fields together with their colour key and their `on<Key>Change` callback); accents in the template's colour stay. The colour button shows the accent colour when one coloured accent covers the whole text. New in `@ggraphic/schema`: `withoutAccentColors(text)`. `ToolbarStateBridge` and `useFloatingModuleHandlers` take the host's `callbacks` as an optional option.
- Updated dependencies [e4fe77b]
- Updated dependencies [cb2479a]
- Updated dependencies [da074cb]
  - @ggraphic/editor-chrome@0.1.0-alpha.0
  - @ggraphic/schema@0.1.0-alpha.7

## 0.1.0-alpha.18

### Minor Changes

- 6247faa: A host document tab's `isAvailable` now also gets the deck's `pages` and is asked again whenever they change, so a tab can follow what the document holds (for example only pages the host composed). The sidebar tab list still changes only when an answer does.

## 0.1.0-alpha.17

### Patch Changes

- Updated dependencies [68baa26]
  - @ggraphic/core@0.1.0-alpha.7
  - @ggraphic/schema@0.1.0-alpha.6

## 0.1.0-alpha.16

### Patch Changes

- cad2851: Share panel: on desktop all tiles stay in one row (the panel is `w-[26rem]`); with a fifth host tile ("Präsentieren" on slide formats) the last tile no longer wraps into a row of its own. Mobile keeps wrapping four tiles per row.

## 0.1.0-alpha.15

### Patch Changes

- 7e0ec79: Share panel polish after the first host test: the native share tile ("Senden …") is shown on mobile only, where it leads the tiles; on mobile the tiles sit above the host access section. The description page no longer shows the alt-text field's own copy button next to "Beitragstext kopieren" (`AltTextField` gained `showCopy`, default `true`).

## 0.1.0-alpha.14

### Minor Changes

- 0960e2e: The share popover is now one panel. `CanvasEditorShell` takes `accessSection?: (nav: ShareNav) => ReactNode` (a host-owned section under the heading, followed by a divider) and `shareActions?: ShareAction[]` (host tiles between "Download" and "Vorlage"; each runs `onSelect(nav)` or opens a `page` inside the panel). `ShareNav` (`openPage`, `back`, `close`, `captureImage`, which resolves to the PNG data URL of the current page) and `ShareAction` are exported from `@ggraphic/editor/shell`. The actions are a grid of tiles; Download, the new "Beschreibung" page (alt text, photo credit, "Copy post text") and the host pages slide in inside the panel with a back arrow instead of opening modals. The alt-text field and the photo-credit card left the main view; "Beschreibung" shows a dot while the alt text is empty. The native share tile is called "Senden …" (`shell.send`), sits first on phones and last on desktop. On phones the panel is a bottom sheet. New messages: `shell.send`, `shell.describe`, `shell.copyPostText`. `onInvitePeople` is deprecated in favour of `accessSection`; its "Personen" tile is hidden when `accessSection` is set.

## 0.1.0-alpha.13

### Patch Changes

- 234f4f9: `@ggraphic/core/ydoc` no longer exports `cyrb53`, `isDerivedClientId`, `posJitter`, `runAfterWrite`, `canonicalJsonValue`, `sameStateValue` and `representableProblem`: they are implementation details of the codec and the deterministic lift, not API. This removes public exports in an alpha (none of them was used by the Grünerator). The first six, which `@ggraphic/editor` needs across the package boundary, moved to the unstable channel `@ggraphic/core/internal/*` (`@ggraphic/core/internal/ydoc/internal`, no semver promise, like `@ggraphic/editor/internal/*`); `representableProblem` is private to the core. `liftSalt` stays public: a host that lifts documents itself needs it. The values the functions return are unchanged, so the bytes of the deterministic lift are identical.
- 49cfc0b: Deleting an element through the factory actions (`createShapeActions` and the other `create*Actions` that remove an element) now also takes its id out of the page's `layerOrder`, as the page engine already did; before, the id stayed in the stored order (`$kind: order`) until a later reorder rewrote the list (#214). `updatePageStateById` no longer writes an empty collection, id list or record to a key of the format that the page does not hold: the canvas reports every collection after an undo, and each empty write created an empty structure (about 15 per page) that could win the key against a peer's first element of that kind. A key the page holds, and an empty value of a key the format does not classify, are written as before. `DOCUMENT_VERSIONING.md`: the measured growth of the deterministic position chain (#208), no change to the chain.
- Updated dependencies [234f4f9]
- Updated dependencies [49cfc0b]
  - @ggraphic/core@0.1.0-alpha.6
  - @ggraphic/schema@0.1.0-alpha.5

## 0.1.0-alpha.12

### Minor Changes

- 6c20561: Canvas document version 4: element storage in the Y.Doc (#176). Breaking change to the stored format of collaborative documents.

  The core step 3 → 4 is the identity on JSON documents: flat documents (a host's initial state, deck autosaves, Studio projects) keep their shape and only carry `schemaVersion: 4`. In a Y.Doc, the editor now stores element collections (`shapeInstances` and the other core collections, and every registered host kind's `stateKey`), the id lists `layerOrder`, `selectedIcons` and `lockedLayerIds`, and the records `iconStates`, `templateRotations` and `templateTextAligns` as Yjs structures, so two people editing different elements, properties or ids of one page no longer lose one side's edit. Every writer of page state (`updatePageStateById`, `replaceDeck`, `setPageConfigById`, a new, seeded or duplicated page, the deck undo's restore, the legacy form-state fold) goes through `@ggraphic/core/ydoc`. The JSON view (`readPages`, `serializeDeck`, the canvas, exports) is unchanged.

  Opening a version 3 Y.Doc with a writing, synced client lifts every classed key and raises the stamp to 4 in one untracked transaction, under the deterministic lift identity of `@ggraphic/core/ydoc`: two clients that lift the same document state write identical Yjs structs, so the edits each makes afterwards, also in an offline session, merge instead of one client's lift winning over the other's. The legacy lifts (documents from before version 1) run in a transaction of their own before it. Previews and refused clients never write. Plain data found under a classed key of a version 4 document (an old writer) is lifted again on the next open and on the next write of that key. An empty document is stamped 4 by its seed, which then builds its pages structured.

  For hosts:

  - **Observe plain fallbacks** with `onStateWriteWarning(listener)` from `@ggraphic/editor/collab`: a key the format stores as a structure that a write stored as plain JSON, because its value cannot be one (duplicate ids, an element without a string id), is reported once per page and key; without a listener the editor logs it with `console.warn`. A warning carries the `doc` it is about and arrives after the write has finished; a listener may write, and one that throws is logged with `console.error`. Such a write replaces the structure, so a peer's concurrent per-element edit of that key is lost.
  - **A host that lifts documents itself** (a server, a tool) must use `transactDeterministically` with `liftSalt` exactly as the editor does, or its lifts do not merge with the editor's. A server must not lift at all; a document it creates must be seeded structured and stamped 4 in one transaction. A host migration step runs inside the lift: it must be pure, and its output is frozen once its kind version is published.
  - **Pass `collaborative.canWrite`** (new, on `usePageManager`, `CanvasEditor` and `useYjsPages`' fourth argument): the connection's write scope. `true` lifts on open and writes. `false` (a read-only share) writes nothing at all, not even on open (no lift, no stamp, no legacy lift, no seed, no canvas config); its pages stay live and every page op is a no-op. Omitted, page ops write as before but the open does not lift; a key is lifted when that client writes it. `CanvasEditor` defaults it to `!readOnly`, so a host that already passes `readOnly` for a viewer's session needs no change. A host that calls `usePageManager` or `useYjsPages` directly must pass it: a read-only connection that lifts while its server drops the update keeps its own structure winning locally over everyone's edits, so its view freezes, and its cached updates can later revert others' edits.
  - A build with version 3 or older opens a version 4 document read-only, flat or Y.Doc, and live as soon as the stamp arrives (the lift and the stamp come in one update). Roll out this build to every client before documents are opened with it, or accept that older clients go read-only on documents a newer client has opened.
  - A server-side writer of canvas Y.Docs (seeds, state patches, deck changes, version restore) must follow "Server-side writers" in `DOCUMENT_VERSIONING.md` before this build opens its documents: read and write page state only through `@ggraphic/core/ydoc` (never `toJSON()` a state value, never `state.set(key, plainJson)` over a structured key, never copy a Yjs value between maps), stamp `meta.schemaVersion` in the transaction that creates a document, refuse to write a newer or malformed document, leave the stamp of an existing document alone (write with `lift: false` below 4), pass the host's collection keys, and report a refusal as an error instead of patching a flat mirror. A writer that keeps writing whole plain values per key is an old writer: its value wins at key level as in version 3, and the next open lifts it again.
  - `@ggraphic/editor/collab`'s `updatePageStateById`, `seedPagesIfEmpty`, `replaceDeck` and `setPageConfigById` now write structured state into a document stamped 4 or above, and plain JSON below. `seedPagesIfEmpty` does not stamp: to seed structured pages, set `meta.schemaVersion` (`YDOC_KEYS` from `@ggraphic/core/ydoc`) to `CANVAS_DOCUMENT_VERSION` first, in the same transaction. Unstamped, the pages are seeded plain and the editor's open lifts them.

### Patch Changes

- Updated dependencies [671a0ba]
- Updated dependencies [b210a60]
- Updated dependencies [6c20561]
  - @ggraphic/core@0.1.0-alpha.5
  - @ggraphic/schema@0.1.0-alpha.4

## 0.1.0-alpha.11

### Patch Changes

- 6fc2f59: Read every page state through the document codec, so the editor can read both the plain and the structured form of a page's state (document version 4). Nothing writes the structured form yet. A change inside a structured key reaches the canvas as the whole key, and the history comparison no longer depends on the order of an object's keys.
- 56e9208: `YDOC_KEYS`, `posBetween` and `sameStateValue` now come from `@ggraphic/core/ydoc`; the editor's `collab/ydocKeys` and `collab/pagesDoc` modules (reachable as `@ggraphic/editor/internal/collab/…`) re-export them, so every import keeps working. No behaviour change.
- Updated dependencies [5d34304]
  - @ggraphic/core@0.1.0-alpha.4

## 0.1.0-alpha.10

### Minor Changes

- 2297fbb: **Breaking (alpha):** the export maps are closed (D2f).

  - **`@ggraphic/editor`:** the `./*` wildcard is gone. The published entries are the facades (`@ggraphic/editor/embed`, `/host`, `/shell`, `/page`, `/config`, `/services`, `/text`, … — `api-report.md` lists every name), the stylesheets, the illustration sets and `@ggraphic/editor/internal/*`. A deep path such as `@ggraphic/editor/utils/snapping` now fails with `ERR_PACKAGE_PATH_NOT_EXPORTED`. Import the name from its facade, or from `@ggraphic/editor/internal/utils/snapping`, which reaches the same file with no semver promise.
  - **`@ggraphic/schema`:** only the root is published. Every name a subpath had is exported from `@ggraphic/schema`.
  - **Module augmentation:** augment the facades (`declare module '@ggraphic/editor/host'`, `'@ggraphic/editor/services'`, `'@ggraphic/editor/kinds'`); a `declare module` on a removed deep path no longer reaches the editor's interface.
  - **Stylesheets type-check under TypeScript 6** without a `*.css` declaration (#137): every stylesheet entry, with and without `.css`, has a `types` stub.
  - **Removed Grünerator-specific code**, which hosts keep in their own code: `composer/steckbriefLayout`, the Störer fitting in `composer/textFit` (`fitStoererText`, `STOERER_*`; the generic `wrapWords`, `balancedWrap`, `largestSizeWordsFit` stay in `@ggraphic/editor/text`), `brand/composerBrand`, and the deprecated aliases `buildSharepicText`, `StudioGalleryGrid` and `VORLAGE_DRAG_TYPE`, `isVorlageDrag`, `readVorlageDrag`. Their neutral names are not public yet: `buildCanvasText` (`@ggraphic/editor/internal/configs/buildCanvasText`), `AssetGalleryGrid` (`…/internal/sidebar/sections/AssetGallery`) and `TEMPLATE_DRAG_TYPE`, `isTemplateDrag`, `readTemplateDrag` (`…/internal/utils/mediaDrop`).

### Patch Changes

- Updated dependencies [2297fbb]
  - @ggraphic/schema@0.1.0-alpha.3

## 0.1.0-alpha.9

### Minor Changes

- ab6dea2: A failed upload no longer leaves an undo step that brings back its revoked `blob:` preview. The new `discardPlacedUserImage` action takes the placement out of the canvas and the history; wire the uploads section's `onRemovePlaced` to it. `createActions`' history argument gains `rewriteHistory`, and the store gains `rewriteHistory` too.

### Patch Changes

- b2d1dd1: `ConfigCanvas` and `StandaloneCanvas` take `previewCaptureRatio` and pass it to `GenericCanvas`. Until now only `preview` got through, so a host that renders offscreen through `StandaloneCanvas` could not say what it captures at: a filtered photo was cached at the offscreen stage's display scale, which settles only after the first effects. The same slide then rendered in two ways depending on whether the photo loaded before or after that scale was set, and a capture at 2x drew the photo from a cache at about 0.4.

## 0.1.0-alpha.8

### Minor Changes

- f585f15: A photo's look (adjustments, background tint) is now a bitmap made once per look instead of Konva filters run over the node's cache. Panning, zooming and dragging the crop frame of a filtered photo (background or framed) no longer filter again; a slider drag shows a small bitmap and builds the full one once the look rests. Flip and vignette are drawn over the frame; the vignette darkens only the photo's own pixels. A filtered photo now exports as an image of its bitmap instead of a raster island. Removed `cacheFiltered`, `cropGhostSource`, `recacheNextFrame` and `straightSceneFunc` (no consumers).

## 0.1.0-alpha.7

### Minor Changes

- e3124dd: Text size like in Canva. The size field in the toolbar takes a typed number: Enter or leaving the field applies it, Escape drops it, the arrow keys step by 1 (10 with Shift). A text has corner handles: dragging a corner scales the text, the size field follows the drag live, and the size is written on release in the same undo step as the box. A free text kept only its new width before. A template text gets corners where its size persists (`fontSizeStateKey`). A size set by hand fixes the size: `updateAdditionalText` with `fontSize` drops `maxFontSize`, so no later edit, font or brand change refits the text over it.

### Patch Changes

- 95288f2: Panning a background photo in Ausschnitt mode no longer jumps back when the pointer rests. The pan read its offset from the node, which it puts back on its box after every move. Konva fires `dragmove` without placing the node again when the pointer did not move, so a resting mouse or trackpad read a pan of zero and the photo jumped to where the drag began, back and forth while dragging and lost entirely when released during a pause. The offset now comes from the pointer, as Konva places a dragged node.
- Panning a filtered background photo in Ausschnitt mode runs at frame rate. Every pointer move used to re-cache the node and so ran every filter over the whole bitmap again (about 85 ms per move). Now the node shows a copy of the whole photo, filtered once at the resolution it is shown at, with its crop scaled to that copy and no filters or cache. The copy is made when Ausschnitt mode opens, and again after a zoom. On release the photo, its filters and a sharp cache come back before the store updates. `cropGhostSource` takes an optional `maxSide`.

## 0.1.0-alpha.6

### Minor Changes

- 064350e: Vector export follow-ups. `defineBrand` takes `print.cmyk` and validates it. A variable TTF is exported at the requested weight; a variable WOFF/WOFF2 or CFF2 font that cannot be set is listed in the new `ExportReport.defaultInstanceFonts`. A regular cut that stands in for a bold is emboldened like the canvas draws it. The soft hyphen no longer moves the PDF pen. `ExportReport.fallback` is now `{ kind: 'fonts' | 'timeout' | 'error', reason }`, and the download notice names the actual reason; raster islands no longer count against the 60 s timeout. Raster islands above 16.7 MP are scaled down and listed in `ExportReport.reducedRasters`. SVG shadows are written as filter primitives instead of `feDropShadow`. An image without an element id is rasterised instead of reported missing. SVG assets from the host catalogue are exported as trusted, so hosts must not list user uploads there. `isSafeColor` accepts `oklch()`, `lab()`, `color-mix()` and angle units. The text baseline falls back to measured ascents in engines without `alphabeticBaseline`.

  Breaking for hosts that build these types by hand: `Messages.downloadPanel.pdfFallbackNotice` is now an object `{ fonts, timeout, error }` instead of a string, and `reducedRasterNotice` and `variableFontNotice` are new required keys, so a host that supplies or extends a full `Messages` object must add them. `FontFile` (from `export/fonts/fontFiles`) gained the required fields `fakeBold` and `variation`. New exports: `fitPixelRatio`, `variationInstance`, `isCatalogueInstance` and `embeddableBytes`; `FontkitFont` is extended. A host `exportFonts` file lighter than the weight asked (by its `OS/2.usWeightClass`) is emboldened too, and a raster island that does not finish within `islandTimeoutMs` (default 60 s) falls back to the raster PDF.

- d570cbc: Vector PDF: print, slide and digital PDFs are now written as vectors with real, selectable text and subset-embedded fonts, instead of page images. Print PDFs keep the bleed, trim and crop-mark geometry. If the vector export fails (a font that cannot be loaded for more than one element, a writer error, or a 60 s timeout), the download falls back to the image PDF and says so. Digital formats offer PDF too.

  `BrandPack.print.cmyk` (optional, keys `#rrggbb`, values 0–100): vector fills, strokes and text in these colours, and gradients whose stops are all mapped, are written as DeviceCMYK with exactly these values. Everything else, photos included, stays RGB. The export report lists brand colours that left the PDF in RGB. New: `CanvasEditorExportApi.exportPdf`.

  `@ggraphic/editor/export` also exports `exportPagesPdf` and the browser helpers the exports are wired with (`fetchImageBytes`, `reencodeImage`, `rasterizeOps`, `pngFromDataUrl`), and `PagePreview` takes an `onCanvas` callback that hands over the page's canvas handle, so a host can export the page it previews.

- 3d987af: PowerPoint export: elements PowerPoint cannot draw natively (path shapes, icons, illustrations) now go into the slide as SVG pictures with a PNG preview instead of PNG only, so they stay sharp when zoomed or printed. An element that is not fully vector, carries a shadow, or whose SVG picture fails to render keeps the PNG path. `PagePreview` takes an optional `onCanvas` callback that hands over the page's canvas once it has settled.
- 5c0f142: SVG download: every page can be downloaded as a real vector SVG, recorded from what Konva draws. Text is written as outlines by default, or as editable `<text>` with the switch "Text bearbeitbar lassen". Icons, illustrations and charts stay vector, and only what has no vector form (filtered photos, unknown effects) is embedded as an image and listed in a notice. New: `CanvasEditorExportApi.exportSvg`, the optional host service `exportFonts`, and `@ggraphic/editor/export` exports the recorder (`recordPageScene`, `resolveScene`), `writeSvg` and `resolveFontFiles`.

  Visible change: chart labels now draw in the brand body font on the canvas too (the font is embedded in the chart SVG), so canvas and export match. Chart colours that are not plain colours are replaced by the brand chart colour.

### Patch Changes

- e7a5637: Two brand leaks in a document of another pack. The image tint fallback follows the document's brand: its accent when that is one of its tint swatches, else the first swatch, and the „Stärke" slider on an image without a tint now writes that colour, so the highlighted swatch and the painted colour are always one the picker offers. `registerEditorShell` takes an optional `documentAudience(pages)`: whose assets (logos, marks) the Elemente tab offers for the document, `null` for the user's locale. A host without it keeps following `userLocale`. It is separate from `deckLocale`, which only says whose fonts a deck carries.
- Updated dependencies [064350e]
- Updated dependencies [d570cbc]
  - @ggraphic/core@0.1.0-alpha.3

## 0.1.0-alpha.5

### Patch Changes

- a9a467c: Undoing a deck op ("apply a template to all slides", `replaceDeck`) no longer takes the step before it along. Since 0.1.0-alpha.3, this client's own writes from another stack (a deck op, its undo by the page-level `Y.UndoManager`, a version lift) were written into every entry of the page's undo history, like another client's edit. The deck op and its undo overwrote the older entries, so after undoing the deck, undo no longer reverted the step before it. Such a write now reaches only the entries that still hold the value it replaced, and its undo restores every entry. Remote edits are handled as before (#160).

  `useYjsPageStateSync` passes `own` (a local Yjs transaction) to `onRemoteState` as a third argument, and the store's `rebaseHistory` takes it as a third argument.

## 0.1.0-alpha.4

### Patch Changes

- 0ed7bdb: A newly added text starts at 120 / 72 / 56 px (heading / subheading / text) across 80 % of a 1080 px page, and grows with the page width on every format. Before, it started at 48 / 36 / 32 px in a 400 px box and scaled only on slides, a third of the size of the headlines templates set.

## 0.1.0-alpha.3

### Minor Changes

- 532ecff: `addPage` and the host's `EditorAddPage` take `inherit: boolean | PageInheritance`. `{ brand: true, background: false }` adds a page that keeps the active page's scheme and brand bindings (`colorScheme`, `colorSchemeId`, `bind`, `brandScheme`, `brandStamp`) without its background (photo, colour, composer planes). Such a page drops the bindings of background fields (for example `bind.backgroundColor`), since it carries none of those fields. `{ brand: false, background: true }` is the reverse. `true` and `false` mean what they meant before. `PageInheritance` is exported from `@ggraphic/editor/shell`, and `extractInheritablePageState` takes it as an optional third argument.
- 5be7dcc: Export `BLANK_PAGE_ID` from `@ggraphic/editor/embed` and `@ggraphic/editor/host`: the page config id of the empty page `GgraphicEditor` registers, for a host that starts a blank design (`pages: [{ configId: BLANK_PAGE_ID, state: {} }]`). The host entry loads no React, so a server component can read it too.
- 24a0d79: `captureActivePage` takes `fontWaitMs`: the longest wait for fonts before the export, after which the fallback faces are used. Without it the export waits until the fonts settle, as before.

  A web view that cannot fetch a font file can leave its faces loading for good (WKWebView in an Expo DOM component), and `captureActivePage` then never returned. `@ggraphic/react-native` passes 3000.

- 34c88be: `GenericCanvasRef.imageLoadState()` returns how many image elements are still loading (`pending`) and how many failed to load (`failed`). A capture is complete only when both are 0. `imagesSettled()` is also true after a failed load, so a host could not tell a complete capture from one without its photo.

  `GenericCanvasRef.retryFailedImages()` loads every failed image element again and returns how many. They count as pending at once. Before, a failed image stayed failed: `use-image` loads again only for a new url.

  **Breaking for direct importers of `utils/pendingImages`** (the deep path under the `./*` export): `PendingImagesContext` now holds `ImageLoads` (`{ pending, failed }`) instead of one `Set<string>`, and the module adds `ImageRetryContext` and `useImageRetry`. The public entries are unchanged.

- 8b286ef: Export `formatLabel` and `formatDescription` from `@ggraphic/editor/host` and `@ggraphic/editor/templates`: a format's name and size line in the language of the message catalogue (`registerMessages('en' | 'de')`). The built-in formats' `label` and `description` fields stay in their original language (German); show these functions instead. The host entry loads no React, so a server component can list formats in English after `registerMessages('en')`.
- cfeca71: Relicensed from MPL-2.0 to AGPL-3.0-only. Versions published before this change remain available under MPL-2.0.
- 73f7316: An uploaded photo's durable URL replaces its `blob:` preview in the whole undo history instead of becoming an undo step of its own. Before, undo after a slow upload could bring back the revoked preview and save it, so the photo was lost for everyone. `createActions` gets an optional sixth argument, `history` (`CanvasActionHistory`), which `createUserImageActions` and `createElementActions` take as their last argument. A template that builds its own actions passes it on; without it the swap stays an undo step as before.

### Patch Changes

- 49f3140: Undo in a collaborative session no longer reverts other people's edits. An edit that arrives from another client is written into this client's undo history, so undo and redo only revert this client's own steps. They are patched per element and property, so an own change to another element in the same collection still undoes.

  The edit is measured from the value its writer started from, so an own step that lost a simultaneous write to the same key stays in the history and can be redone. Layer order and locked layers merge per id, so undo of a reorder still works after someone adds a layer. Undo of an own add removes the element even after someone else changed it. `useYjsPageStateSync` passes that starting value to `onRemoteState` as a second argument.

- 74f0c84: The editor is as tall as the viewport again in hosts that import `@ggraphic/editor/styles/editor` without `tokens.css` and don't declare `--editor-height` themselves (#152). Its root used to read the token without a fallback, so its height became `auto`, the editor grew with its content and the canvas fit grew with it. The root now falls back to `100dvh`, the default of `tokens.css`.
- 6fad500: Escape ends a pill-badge edit the way it ends a normal text edit: the typed text is kept. Before, Escape discarded the edit on badges while it committed on normal text.
- 137096d: A newly inserted element (text, shape, icon, chart, ...) is selected, and only it. Before, the previous selection stayed, and the new element had to be found and clicked first, which was awkward when it landed on top of other elements.
- Updated dependencies [cfeca71]
  - @ggraphic/core@0.1.0-alpha.2
  - @ggraphic/schema@0.1.0-alpha.2

## 0.1.0-alpha.2

### Minor Changes

- bdd1320: The canvas fills the available area on desktop and follows it when the window grows or shrinks (#112). **This is a visible size change for all hosts.**

  - **Before:** a desktop stage was effectively capped at 400 px wide: 400 × 500 for 4:5 and 400 × 225 for 16:9, at any window size. After the window had been made smaller, the stage never grew back.
  - **Now:** the stage takes the part of the canvas area that nothing covers. That is the area below the context bar slot and the page toolbar, and above the bottom bar, with the same 24 px gap above and below. Every page of a multi-page document gets that full size and is reached by scrolling.
  - **Mobile:** the mobile layout, including an open sheet, keeps its own fit and is unchanged.
  - **`CanvasStage`:** a new prop `fitToParent` (default `true`). Inside the editor it is off, because there the stage's parent sizes itself to the stage.
  - **Shell measurement:** the shell measures the area with `useMeasuredStageFit` (`hooks/stageFit`).

- 6676a77: New entry `@ggraphic/editor/host`. It holds what a host's start-up code and test setup need, without loading the editor UI:

  - the `register*` seams: element kinds, asset catalogue, formats and format groups, templates, brand packs, messages, toasts, storage keys, PPTX fonts and screen-corner reservations;
  - the format lookups a host's template registry needs: `canvasFormats`, `getCanvasFormat` and `getCanvasFormatOrDefault`;
  - `useCanvasEditorServices` and `BlockInsertContext`;
  - the interfaces a host augments: `CanvasEditorHostServices`, `HostElementKinds`, `HostCanvasActions` and `CanvasAiHostTypes`.

  It loads 17 modules, none of them a component, store or primitive. Each of `shell`, `kinds` and `elements` loads at least 31. A host that `vi.mock`s editor modules can import its start-up code from `host`, and its mocks still apply. Every name is also in its domain entry.

  Also added:

  - `CanvasAiHostTypes` in `@ggraphic/editor/ai`, so a host can augment it through a public path.
  - `stripMarks` in `@ggraphic/editor/text`.
  - `surfaceGlow` in `@ggraphic/editor/brand`.
  - `registerMeasuredCornerReservation` and its types in `@ggraphic/editor/services`.

  **Breaking (alpha):** `BlockInsertApi.bloecke` is now `blocks`. The field only lives in the React context a host provides, nothing persists it, so there is no alias: a host that provides or reads the context renames it (a type error points at each site).

  `CanvasFormatGroupDef` takes an optional `order`. It places a host group among the built-in picker groups, whose positions are in `CANVAS_FORMAT_GROUP_ORDER` (`templates`, `host`): `post` is 100, `square` 200, `slides` 300. A group without `order` follows the positioned ones, as before.

- ef97b05: Public entry points. Each is a facade that re-exports a curated list of names:

  - `@ggraphic/editor` (the same as `./embed`), `./embed`, `./page`, `./config`, `./shell`, `./canvas`, `./kinds`, `./store`, `./services`, `./brand`, `./templates`, `./elements`, `./text`, `./sidebar`, `./collab`, `./ai`, `./export`, `./i18n`;
  - `./illustrations/<set>` for each of the seven illustration sets.

  `./kinds` carries what a custom element kind needs, with a documented example. `./text` adds the generic text fitting (`wrapWords`, `balancedWrap`, `largestSizeWordsFit`).

  `@ggraphic/editor/internal/*` reaches any compiled module, with no semver promise.

  Deprecated: the deep paths (`@ggraphic/editor/utils/…`, `…/components/…` and the rest). They keep working in this alpha and are removed in the next one; move to the entries above, or to `internal/*` where an entry has no home for a name yet.

- e9a3d1a: `<GgraphicEditor>` takes an `exportApiRef`: once the editor has loaded it receives `CanvasEditorExportApi`, so a host can render the active page or every page as PNG, export the deck as .pptx and read the pages from its own UI. `CanvasEditorExportApi` is exported from `@ggraphic/editor/embed`. The embedding skill has a new Export section.
- 0a75b5c: New `loadTemplatePack(files)` in `@ggraphic/editor/embed`: `templatePackFromJson` in a chunk of its own, returning a promise of the pack. `<GgraphicEditor templates>` accepts that promise and resolves it while the editor loads. A host that called `templatePackFromJson` at module level carried zod, the XML parser and the page config in its entry chunk; with `loadTemplatePack` they load next to the editor (a minimal Vite host: entry chunk 561 kB → 221 kB minified). `templatePackFromJson` is unchanged.
- 6dd815a: `GgraphicEditor` (`@ggraphic/editor/embed`): the editor in one component. A host passes a brand pack, a template pack (`templatePackFromJson`, also exported here), the document and an `onChange`; the component fills the brand, message and template registers, provides a React Query client and the host services, and renders the shell. Defaults: browser downloads, object-URL uploads, no AI and no collaboration, English texts (`locale`). The import is SSR-safe; the editor renders in the browser only. `CanvasEditorShell` gets `onPagesChange`, called with every page after each change to the deck.
- 6c4abd9: `@ggraphic/editor/host` loads no React, so a server component (a Next.js layout, a route handler) can import it and call the `register*` functions. Before, `next build` failed with `createContext is not a function`.

  The three React names left `host` for the new client entry `@ggraphic/editor/host-react` (`'use client'`, three modules, React only). Migration:

  ```diff
  - import { useCanvasEditorServices, BlockInsertContext, useBlockInsert } from '@ggraphic/editor/host';
  + import { useCanvasEditorServices, BlockInsertContext, useBlockInsert } from '@ggraphic/editor/host-react';
  ```

  Everything else in `host` stays where it is. The three names are also still in `@ggraphic/editor/shell`.

- c8b3945: The format catalogue is now the host's. The editor ships three neutral formats; hosts add their own with `registerCanvasFormatGroups` / `registerCanvasFormats`.

  **Breaking for hosts that rely on the built-in formats.** Before this release the editor had 18 formats built in; now it has three.

  - Built in: `post-portrait` (4:5), `profile-square` (1:1) and `slide-16-9` (16:9). Their ids are unchanged.
  - Built-in groups are now `post`, `square`, `slides` and `print`. They were `sharepic`, `sharepic-tall`, `profilbild`, `praesentation` and `print`.
    - `isSlideFormat` now checks the `slides` group: a host's slide format joins it.
    - `print` has no built-in format; it holds a host's print formats.
  - Moved out: `post-portrait-tall`, the 14 `print-*` formats and the `sharepic-tall` group. A stored document with one of these ids opens again once the host registers it under the same id. Until then, a print id is refused (`UnsupportedCanvasFormatError`) and an unknown digital id falls back to `post-portrait`, as before.
  - For one alpha the moved catalogue stays unchanged in `@ggraphic/editor/formats/legacyCatalog` (deprecated):

    ```ts
    registerCanvasFormatGroups(LEGACY_CANVAS_FORMAT_GROUPS);
    registerCanvasFormats(LEGACY_CANVAS_FORMATS);
    ```

  - `pinnedFormatId` maps a host's template ids, so it moved to `formats/legacyCatalog` (deprecated). It is still re-exported from `formats/index`, but is no longer in the `templates` entry.
  - Message catalogue:
    - `formats.names` holds only the three built-ins, with neutral names ("Post 4:5", "Square 1:1", "Presentation").
    - `formats.groups` uses the new group ids.
  - Image looks `gruen` → `tinted` and `grau` → `grayscale`, with the message keys `imageLooks.*` renamed the same way. Look ids are never stored: applying a look writes its values.
  - `CoreSidebarTabId` no longer lists `'vorlagen'`. The editor has no such tab; a host tab with that id still type-checks as a `SidebarTabId`.
  - `getCanvasFormatOrDefault` warns once per unknown id (`unknown canvas format 'x', falling back to 'post-portrait'; register it with registerCanvasFormats`), so a host that forgot to register a digital format sees it in its logs instead of shipping 4:5.

- ba99f4f: Neutral names on the public surface. Every German or host-specific name reachable from the entry points is renamed; nothing here is persisted, so documents, template packs and stored state are unaffected.

  - Types and functions (the old name stays as a `@deprecated` alias on its deep path until the next alpha):
    - `CanvasImpressumService`, `CanvasImpressumParts`, `CanvasImpressumLabels`, `CanvasImpressumLocale` → `CanvasImprintService`, `CanvasImprintParts`, `CanvasImprintLabels`, `CanvasImprintLocale`
    - `CanvasStudioAssetKind`, `CanvasStudioAssetScope`, `CanvasStudioAssetItem`, `CanvasStudioAssetsFilter`, `CanvasStudioAssetsState`, `UseCanvasStudioAssets`, `useNoStudioAssets` → `CanvasAssetLibraryKind`, `CanvasAssetLibraryScope`, `CanvasAssetLibraryItem`, `CanvasAssetLibraryFilter`, `CanvasAssetLibraryState`, `UseCanvasAssetLibrary`, `useNoAssetLibrary`
    - `VORLAGE_DRAG_TYPE`, `isVorlageDrag`, `readVorlageDrag` → `TEMPLATE_DRAG_TYPE`, `isTemplateDrag`, `readTemplateDrag`
    - `DiagrammeSection`, `FormenSection` → `ChartsSection`, `ShapesSection`; `StudioGalleryGrid` → `AssetGalleryGrid`; `buildSharepicText` → `buildCanvasText`
  - Files (the old path re-exports the new one until the next alpha): `sidebar/sections/DiagrammeSection`, `FormenSection`, `RahmenSection`, `StudioGallery` → `ChartsSection`, `ShapesSection`, `FramesSection`, `AssetGallery`; `configs/buildSharepicText` → `configs/buildCanvasText`
  - Props, fields and keys (no alias; rename them in the host):
    - `CanvasEditorServices.useStudioAssets` → `useAssetLibrary`
    - `CanvasPrintService.impressum` → `imprint`; `CanvasImprintParts.anschrift` → `address`
    - `CanvasPrintSpec.seiten` → `pageCount`; `CanvasPrintSpec.impressum` → `imprint`, with the values `'jede-seite' | 'erste-seite' | 'letzte-seite'` → `'every-page' | 'first-page' | 'last-page'`
    - `PageWrapperProps.onDropVorlage` → `onDropTemplate`
    - `ChatSectionContentProps.getSharepicText` → `getCanvasText`
    - `PendingAiSuggestion.source: 'vorlage'` → `'template'`
    - Messages: `sharepicText` → `canvasText`, `sidebar.studio` → `sidebar.assetLibrary`, `shell.downloadPanel.impressum*` → `shell.downloadPanel.imprint*`
  - The template drag type is now `application/x-ggraphic-template` (it only ever lives in a drag's `DataTransfer`).

### Patch Changes

- 01c1fab: The data entries `page`, `elements`, `templates`, `text` and `config` load without React, Konva or React-dependent packages, so they work in React Server Components and plain Node. As a side effect, the `embed` entry loads under React's server build too (the editor itself stays lazy).

  - No exported name changes. Only the internal module graph does: React-free core modules sit next to the old ones, and the old modules re-export them.
    - `i18n/catalogue` (`messages()` and the registers, without `useMessages`);
    - `utils/fontGeneration`;
    - `utils/fontSpecs`;
    - `utils/framePresets`;
    - `sidebar/coreSidebar`.
  - `createPageConfig` and `createShareSection` name the core sidebar sections and tab icons by id. The editor shell provides them when its module loads. Reading a section's `component` or a tab's `icon` outside `CanvasEditorShell` throws a `coreSidebar:` error.
  - `shareTab.icon` is now a getter, so its type is `readonly`.
  - `canvasIcons` no longer registers icon sets with `@iconify/react` itself. The sidebar does that through `onIconSetLoaded`.
  - `sideEffects` now names `utils/fontGeneration` (the `document.fonts` listener moved there) instead of `hooks/useFontGeneration`.

- 0b8da42: The mobile layout and the canvas fit follow the editor's box instead of the window (#106). An editor embedded in a box narrower than 900 px uses the phone layout also in a wide window, and its pages are sized to the box's width and height. The editor root measures itself and carries `data-canvas-mobile` while it is narrow; the `max-canvas-mobile:` / `canvas-mobile:` variants of `@ggraphic/editor/styles/tailwind` and the mobile rules of the editor stylesheet key on it. Dialogs and menus, which open over the page, still follow the window. A full-screen host measures exactly the window, so nothing changes there. `isMobile()` and `getOptimalContainerWidth()` of `@ggraphic/editor/utils/viewport` take an optional width (the window's by default).
- 3211079: Declare `@tiptap/pm`, `react-is` and `y-protocols` as dependencies. The editor's tiptap packages, recharts and `@hocuspocus/provider` need them as peers; package managers that don't install missing peers (yarn) failed to build a host.
- d101d84: The editor's chrome sits inside the editor instead of the viewport, so a host can put its own bar or sidebar next to it (#100). The sidebar, the panel and the bottom bar are positioned against the editor's root, and the pages scroll inside the editor instead of the host page. Its height is the new token `--editor-height`: `100dvh` by default, as before, and `100%` in `GgraphicEditor`, which now fills exactly the box the host gives it. `--canvas-host-inset-left` is no longer read; a host that set it to clear its own sidebar can drop it.
- a95f304: Internal imports are relative; no API change.
- 89a7b84: The embedding skill notes that `@ggraphic/templates-open` ships its sample photos only from the `./photos` subpath.
- bd40ea0: The `ggraphic-embed` skill no longer asks for one shared version across `@ggraphic/*`: the packages are versioned independently, so a host pins each one to the version under the `alpha` tag and takes core and schema at the versions the editor depends on.
- feb274d: The `embed` entry (and the package root, its alias) starts with `'use client'`. A React Server Component that imports it now gets a client reference instead of failing with `createContext is not a function`. `templatePackFromJson` and `loadTemplatePack` are not server APIs: the skill now says so and shows the App Router setup.
- fe90a3b: Auto-fit measures a bold word in bold. Words in `**bold**` runs were measured in the regular face, so a bold word that only fit in regular weight ran past the edge of its box. `SlotFit` gets an optional `widestWord` for callers that know the widest word better than `measureAt`, as `countLines` already does for the line count.
- facbe6b: Importing the sidebar no longer registers the bundled icon sets with `@iconify/react`. The registration now runs when an icon first renders, so a host's `@iconify/react` mock without `addCollection` no longer fails at import.
- 45b8f3a: On mobile, a page that the height limits now fits above the tab bar (#139). The mobile fit used to take the box height minus a fixed 120 px, too little for the header, page toolbar and tab bar, so a portrait page at 500 × 701 ran 38 px under the tab bar. The shell now measures the free canvas area on mobile too (`useMeasuredStageFit`), as it does on desktop. Pages the width limits, as on most phones, keep their size.

  - **`useMeasuredStageFit(container, enabled, hold?)`:** new optional `hold`. While it is true, the last fit stays and nothing is measured. The shell sets it while a mobile sheet is open: the sheet takes space from the main column, and `useMobileSheetFit` scales the pages into what is left.

- bbede91: webpack hosts can build the embed entry again (#133). `next build --webpack` and other webpack builds stopped with `UnhandledSchemeError: Reading from "node:https"`: pptxgenjs, the writer behind the PPTX export, loads `node:fs` and `node:https` with `import()`, and webpack rejects the `node:` scheme in a browser build even inside a lazy chunk.

  - **The fix:** the package now ships a browser build of pptxgenjs 4.0.1 in `dist/vendor/pptxgen.js`, with JSZip and its dependencies. The PPTX export loads it through the package's `imports` map (`#pptxgenjs`), still lazily, and it loads no `node:` module. The licence texts of every bundled package are in `dist/vendor/pptxgen.LICENSES.txt`; JSZip is used under MIT.
  - **Dependencies:** pptxgenjs is no longer a dependency of `@ggraphic/editor`, so hosts no longer install it.
  - **Unchanged:** the export itself. Turbopack and Vite hosts were not affected.

- 7a3bf1b: The editor shell preloads the Elements and Tools panels while the browser is idle, so their first open renders directly instead of suspending behind the chunk import. Any section of the config's tabs built with `lazyWithPreload` is warmed the same way.
- 88aa4d8: The `react` and `react-dom` peer ranges now start at `^19.3.0` instead of `^19.0.0` (#134). The editor's `react-konva ^19.3.2` peer already required React 19.3, so a host on React 19.0–19.2 got `ERESOLVE` from npm naming react-konva, not the editor. Nothing changes for hosts on 19.3 or later. The README install line now uses the `alpha` dist-tag instead of a fixed version.
- 555a2e6: The stylesheet entries get a second export key with the `.css` extension: `styles/compiled.css`, `styles/index.css`, `styles/editor.css`, `styles/tokens.css` and `styles/tailwind.css`. TypeScript 6 rejects a JavaScript side-effect import of a key without the extension (TS2882), because the bundler's `declare module '*.css'` does not match it. Import the `.css` keys from JavaScript; the old keys stay and resolve to the same files.
- Updated dependencies [fe90a3b]
  - @ggraphic/schema@0.1.0-alpha.1

## 0.1.0-alpha.1

### Minor Changes

- 0a2be62: Brands and templates as data. `defineBrand` (core) derives a full `BrandPack` from an id, a name, three colours, the fonts (with `cuts`) and an optional logo: the colour roles and grounds come from `deriveBrandColors` and `deriveGrounds`, and the pickers offer the roles bound to them. `templatePackFromJson` (`@ggraphic/editor/page/templatePack`) reads template files into a pack whose `definitions` go straight into `registerTemplates`; each template is a free page (`createPageConfig`), and files that do not read are reported, not half-loaded. The new `@ggraphic/brand-default` is the neutral pack ready to render: `brandDefault` with the cuts of its families declared, and `@ggraphic/brand-default/fonts` to load the OFL families.
- ee8b50f: New export `@ggraphic/editor/styles/compiled`: one stylesheet for hosts without Tailwind. It holds
  the token defaults, the editor rules and every Tailwind class the editor uses, compiled. All of it
  sits in `@layer ggraphic`, so unlayered host rules win without `!important`, and it applies only
  inside `[data-ggraphic]` (Tailwind's reset included), which the editor root and every portal the
  editor opens on `<body>` now carry. The token defaults stay global, so theming and dark mode work
  through the `--editor-*` properties as before. `styles` and `styles/tailwind` are unchanged.
- d17ef7d: New `@ggraphic/editor/page/*` modules: the free page model a host used to write itself. `createPageConfig` builds the page config (colour ground, Text/Elements/Uploads/Tools tabs, the free elements) from a seed and the host's template lookup; `createPageActions` holds the page's actions; `pageStateFrom`, `seedFromTemplate`, `storedPageSeed`, `placeTemplate`, `fittedFontSize`, `withHuggedPlates`, `slotBudgetFor` and the typography and logo-size helpers come with it. The tab texts are new catalogue entries (`pageTabs`) in German and English. The code moved from the Studio, which now uses it from the package.

### Patch Changes

- 37bceca: Ship the `ggraphic-embed` agent skill in the package (`skills/ggraphic-embed/SKILL.md`): how to install, register, mount, style and test the editor in a host app. The README now describes the editor as it is.
- d74febd: A newly inserted element (icon, shape, chart, text, asset, ...) is now drawn on top of everything on the page and listed first in the layers, whatever its kind. Before, it was stacked among the untracked elements in per-kind order and could land under an older one.
- e092ec1: Fix three text editing details. Bold is disabled (and shown as not pressed, with an explanatory label)
  while italic is on in a font without a bold italic cut; `FontMarkSupport` gains `boldItalic`, the one
  answer `runFont` also reads. Layer names no longer show italic markers (`_text_`) literally. The
  canvas texts in the Text tab are textareas, so editing no longer drops their line breaks.
- Updated dependencies [0a2be62]
  - @ggraphic/core@0.1.0-alpha.1

## 0.1.0-alpha.0

### Minor Changes

- 6c342cb: `BrandPack.shapeCycle` (optional) names the palette ids the shape tiles cycle through, in order. Without it, or when it names no palette colour, the tiles cycle through the colour roles as before.
- 7c31154: A circle badge can be drawn as a burst or an ellipse: `CircleBadgeInstance.outline` is `'circle'`
  (the default), `'burst'` or `'ellipse'`, and `CircleBadge` takes it as a prop.
- 082e890: Compact context bar. Opacity is a popover button; Position is a text button whose popover also
  holds the layer order; gradient, outline and shadow move into a new "Effects" sidebar area
  (`EffectsSection`, tab id `effects`) opened from the bar. `MobileSelectionPill` is now
  `SelectionPill` (`variant: 'touch' | 'pointer'`) and also stands above the selection on desktop,
  with lock, duplicate, delete and a "..." menu. On mobile the "..." opens `CanvasActionSheet`, built
  from the same menu model as the desktop context menu, and the selection bar shows its tools as
  labelled tiles (`barTiles`). `FloatingGradientControl`, `FloatingOutlineControl` and
  `FloatingShadowControl` are removed. Breaking for hosts that import them or
  `components/MobileSelectionPill`.
- 07d120c: The brand of a document comes from the document. `FullCanvasConfig.brand` names the pack of a page; the shell and `GenericCanvas` provide it to the page's tree (`useDocumentBrand()`, new export `@ggraphic/editor/brand/documentBrand`), so with several packs registered a page of the second pack no longer draws the first pack's markers, swatches, effect presets, shape and chart tiles or backdrop. The element factories (`createElementActions` and the single-kind ones) take the pack as a trailing `brand` parameter, as do `markerSwatches`, `defaultMarkerFill`, `defaultTextMarker`, `markerInkOn`, `createShape`, `createFrameInstance`, `createIllustration`, `createPillBadgeInstance`, `createCircleBadgeInstance`, `duotoneLook`, `imageLookPatch`, `photoPlaceholderLook`, `headlineFontStack` and the PPTX export (`BuildPptxModelOptions.brand`, `exportPptxDeck`), all defaulting to the active brand. `FullCanvasConfig.chartColors` stays as a deprecated fallback.

  Breaking for hosts that call them: `colorName(hex, brand)` takes the pack, and `SHAPE_ITEMS` is now `shapeItems(brand)`.

- cd4897e: Canvas document version 2 for brand bindings. The core step 1 → 2 is the identity on pages; the page keys `bind`, `brandScheme` and `brandStamp` persist, are inherited by added and converted pages, and are known to the PPTX export. A build without version 2 now opens such a document read-only.
- b9037ee: Canvas document version 3 for templates. The core step 2 → 3 is the identity on pages; the page keys `templateRef` and `groups` persist, are not inherited by added pages, and are known to the PPTX export. A build without version 3 now opens such a document read-only.
- c7e390f: Two-colour duotone bound to the colour world. An image with `duotoneLow` and `duotoneHigh` maps the photo's luma between the two colours; the Duotone look binds them to the page world's `duo-low` / `duo-high`, so they follow a world change. The field names are stored, so they are fixed. Core adds `duotoneRamp`. A legacy tinted image and an image without the new fields render and export as before.
- 51310c0: A replaced family that a registered brand pack declares is no longer aliased. If a pack names "PT Sans" or "Vollkorn" in `fonts` or ships it in `fontFaces`, the editor paints, measures, loads and exports that family as it is, because the host provides the font. Documents of hosts without such a pack still map the old families to Instrument Sans and Fraunces. New: `declaredFontFamilies()` in `brand/brandRegistry`.
- f4876b4: Pick the font of a free text by brand role. When the host provides `setAdditionalTextFontRole`
  (`OptionalCanvasActions`), the context bar of a free text shows a role picker (Headline, Text,
  Condensed, Accent), each role in its own font and only the brand's own fonts offered; the text
  stays bound to its role, so a brand change takes it along. New texts from the editor's own
  `addHeader`, `addSubheader` and `addText` are born bound (`font.headline`, `font.body`).
  `FloatingModuleState.data` of a free text carries `fontFamily` and `bind`, `ToolbarStateReport`
  gains `canChangeFontRole`, and `requestFontFace` starts loading a family's face ahead of its first
  draw.
- f371673: The render gate now judges text over photos by the worst ground it can prove. A photo is any mix of its darkest and lightest colour (black and white, or its duotone pair), a translucent shape is a veil, a shade shape fades in along `SHADE_STOPS`, and the text passes only if the least contrast over all of them meets the threshold. The editor reports photos, shades and veils to the gate; tinted, masked, blended, rotated or recoloured duotone images stay not determinable. `SHADE_STOPS` and `shadeAlphaAt` move to `@ggraphic/core`.
- cc5ee96: `BrandFonts.cuts` declares the real cuts of families the host loads itself: `{ bold, italic, boldItalic }` per family. Bold and italic buttons follow it ahead of the built-in table, and a bold italic run keeps `bold italic` where `boldItalic` is set (for example a Black Italic). Fraunces stays built in. Exported page files, slider shares and ZIP entries now take their page word from the catalogue (`export.pageFile`): `seite-1.png` in German, `page-1.png` in English.
- 2761974: Hosts can ship SVG illustration sets of their own. `SvgSource` is now `keyof SvgSources`. A host adds its set with `declare module '@ggraphic/core' { interface SvgSources { mine: true } }` and lists it through `IllustrationSources.loadSvg` as before. The new `IllustrationSources.recolor` names, per set, the colour its files draw their main shapes in, and tinting swaps that colour. Open Doodles keeps its built-in `#ff5678`.
- f89e220: Add a Look control (None, Black & white, Duotone, Darken) to the top bar for the selected image. Duotone takes its colours from the page's colour world and follows it.
- 5807f36: Initial import of the document schema, core and canvas editor packages.
- e79e3e3: Undo and Redo walk the pages' element histories and the page-level history (page ops, a replaced
  deck) in the order the steps were taken, from one clock (`utils/historyStamp`, a new export). Undo
  used to prefer the active page's element history whenever it held any step, so a deck replacement
  (a Vorlage for all slides) only reverted the active page and the next Undo took an older edit.
  Breaking for hosts that call the hooks themselves: `usePageUndoRedoShortcuts` takes
  `activePageStamps` and `pageOpStamps` instead of `activePageCanUndo`, `activePageCanRedo`,
  `canUndoPageOp` and `canRedoPageOp`; `useToolbarHandlers` takes `pageOpStamps` instead of
  `toolbarState`, `canUndoPageOp` and `canRedoPageOp`. `YjsPagesApi` and `usePageManager` gain
  `pageOpStamps` (`canUndoPageOp` and `canRedoPageOp` stay, for the buttons), `GenericCanvasRef`
  gains `historyStamps`, and `useCanvasUndoRedo` and `useCanvasHistorySetup` return
  `flushPendingSaves`. The `timestamp` of a history entry now comes from that clock: strictly
  increasing, roughly `Date.now()`.
- bd901ad: Add an optional `emojiOffered(code, group)` hook to the asset catalogue, so a host that ships a subset of the Noto Emoji set offers only the emoji it serves.
- 6e580f2: Page groups: elements listed in the page's `groups` are selected together on click (a second click picks the member), "Ungroup" (Ctrl/Cmd+Shift+G) dissolves a group, and deleting members prunes the group in the same history step.

  `PagePreview`: draws one page read-only through the editor's own canvas and reports a PNG once images and fonts have settled, for template previews.

  `Messages` gained required keys `commands.ungroup` and `announce.ungrouped`, so hosts that supply their own message table must add them.

  `LiftedBlock` can carry `blockRef` (which library block it is) and `brandScheme` (the colour world its bindings were resolved in); `GenericCanvasRef.insertBlock` hands the page's `brandScheme` to the block's `make` callback (`BlockPageSurface.brandScheme`), so a host can cut a block in the page's world.

- e2e72c3: An empty photo slot, or one whose photo fails to load, shows a calm placeholder in the editor and in previews. Every export (PNG, JPEG, WebP, PDF, PPTX, share, print) leaves it out; `ExportOptions.keepPlaceholders` is for previews only.
- 3534ffa: Replace the bundled fonts PT Sans and Vollkorn with the open Instrument Sans and Fraunces. `brandDefault.fonts` now names Raleway, Instrument Sans and Fraunces. Saved designs and brand packs that still name "PT Sans" or "Vollkorn" keep rendering: the editor maps the old families to the new ones when loading, painting, measuring and exporting to PPTX (`FONT_FAMILY_ALIASES`); stored data is not rewritten.
- 92df26a: Shade shapes: a shape with `shade: 'bottom' | 'top'` paints its `fill` as a photo gradient (transparent to opaque from one edge). The field is stored, so its name is fixed.
- 34d01bb: New optional host service `slotBudgets`: while a text of a template page is selected, the editor warns when it is over its slot's budget (words, characters, lines, legible size). It warns only and clamps nothing; without the service the editor behaves as before.
- 10cce2c: `instantiateTemplatePage` places a template on a page: fractions of the brand grid become pixels, bound fields take the values of the chosen colour world, the logo goes to a free corner, and the page records its template and groups. `offeredSchemes` lists the template worlds a brand keeps.

  The editor declares per element kind how its numbers scale when a template is placed (`TEMPLATE_GEOMETRY`, `UNSCALED_FIELDS`), with a guard test per kind, and the adapter the render gate reads elements through.

  `checkTemplate` is stage 1 of the render gate: it places a template on each brand, colour world, format and logo corner and checks bounds, logo overlap, contrast, slot budgets, unbound colours, asset licences, marker roles, world coverage and logo corners (`GATE_RULES`).

  The gate fails closed: a text whose ground it cannot prove opaque and flat (a photo, a translucent or gradient shape, a badge) is a `contrast` failure. It sweeps the layout extremes (margin 0.04 and 0.12, logo box 0.3 × 0.12 and 0.05 × 0.03) for every logo corner a template declares. The gate adapter lists image fields (`assetFields`) and nested colours (`nestedColors`) and describes grounds through `cover`, which replaces `fill`.

  The logo box of a brand layout is bounded to 30 % of the canvas width and 12 % of its height (`BRAND_LAYOUT_BOUNDS`, was 40 % and 20 %); `clampBrandLayout` pulls a stored layout into the bounds.

- 3711f1b: One click on a text now shows the whole text toolbar: the format buttons (bold, italic, underline,
  accent, marker, bullet and numbered list) no longer wait for the edit session. On a text that is
  selected and not edited they act on the whole text: a button is pressed when the whole text carries
  the format and the next click takes it off; bold and italic only where the font has the cuts. In the
  edit session (double click) the same buttons act on the selection, as before.

  `@ggraphic/schema` adds `setWholeTextMark`, `setWholeTextList`, `wholeTextFormat` and
  `wholeTextCanOrderedList`, pure functions on the stored markdown-lite text. In the editor, the
  buttons are split from tiptap into `TextFormatButtons`; the host handler `handleTextFormatChange`
  (`ContextControls` handlers, `GenericCanvasRef`) writes the formatted text of a free text through
  `updateAdditionalText`, so the page refits and re-hugs it like a typed edit, and of an editable
  template text under its state key. `FloatingModuleState.data` of an editable text carries `text`,
  `hasAccent` and `hasMarker`.

### Patch Changes

- 9f91a24: `boundsOf` measures pill badges as the box they draw instead of a point, so a block made only of
  boxed lines no longer has zero width when it is placed on a page.
- 2c6031f: The element data types now come from `@ggraphic/core`. Every module that defined one (`utils/shapes`,
  `utils/userImageUtils`, `configs/types`, `configs/factory/baseTypes`, `utils/canvasAssets`,
  `utils/chartTypes`, `utils/frameUtils`, `utils/gradientFill`, `utils/illustrations/types`,
  `utils/pillBadgeUtils`, `primitives/CircleBadge`, `utils/textUtils`, `utils/textAlign`,
  `utils/cornerRadius`, `utils/shapeDevices`, `utils/externalIcons`, `sidebar/tabTypes`) still exports
  the same names, so no import path changes.
- 11295d8: Break a word that is wider than its text box at syllable boundaries with a hyphen instead of in the middle of a syllable, and add `fitFontSizeToSlot` to shrink a headline until it fits the room above the next text. The editor draws such text with the shared layout, so the canvas and the export wrap alike.
- Updated dependencies [f1886fc]
- Updated dependencies [abbea93]
- Updated dependencies [74008f0]
- Updated dependencies [6c342cb]
- Updated dependencies [7c31154]
- Updated dependencies [d9847b8]
- Updated dependencies [591386d]
- Updated dependencies [811b5f5]
- Updated dependencies [cd4897e]
- Updated dependencies [b9037ee]
- Updated dependencies [c7e390f]
- Updated dependencies [d44dc48]
- Updated dependencies [f371673]
- Updated dependencies [cc5ee96]
- Updated dependencies [2761974]
- Updated dependencies [11295d8]
- Updated dependencies [5807f36]
- Updated dependencies [3534ffa]
- Updated dependencies [45d469b]
- Updated dependencies [2956336]
- Updated dependencies [10cce2c]
- Updated dependencies [3711f1b]
  - @ggraphic/core@0.1.0-alpha.0
  - @ggraphic/schema@0.1.0-alpha.0
