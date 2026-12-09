---
'@ggraphic/editor': minor
'@ggraphic/core': minor
---

Größe ändern (Resize): a design can be laid out for another canvas size.

- `resizePageState(state, from, to)` (`@ggraphic/editor/page`) scales one page state with a uniform factor `min(wTo / wFrom, hTo / hFrom)` and centres the content; a full-bleed photo fills the new canvas again (cover). Every core kind has a rule in a table typed over `ELEMENT_KINDS`. A host kind brings its own with the new optional `scale(data, scale)` of `registerElementKind`, or gets `scaleHostInstance` (x, y, width, height, fontSize, strokeWidth, cornerRadius).
- The Y.Doc carries its format in a new additive `meta.format` key (`YDOC_KEYS.format` in `@ggraphic/core/ydoc`, no document version). When present it wins over the format the host opens the document with, and every peer follows it live: `readDocumentFormat`, `setDocumentFormat`, `observeDocumentFormat`, `useDocumentFormat` (`@ggraphic/editor/collab`). The page manager returns the effective `formatId`; mounted canvases and the loaded configs follow a change.
- `ReplaceDeckOps.format` sets the format in the same transaction as the replaced pages, so one Undo reverts both.
- New host service `CanvasEditorServices.resize` (`CanvasResizeService`: `copy`, optional `persistFormat`, `recompose`, `canResizeTo`). Without it the editor offers no Resize button. With it, a „Größe ändern“ popover (`ResizePopover`, `@ggraphic/editor/shell`) sits in the top bar after `chromeLeft`: search, recommended formats, grouped formats, page selection, „Kopieren & Größe ändern“ and „Die Größe dieses Designs anpassen“. A host that draws its own bar passes `hostChrome.resizeOpen` / `onResizeOpenChange` and gets the popover anchored at the top right.
