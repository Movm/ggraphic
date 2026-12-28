---
'@ggraphic/editor': minor
---

`renderPageOverlay` on `CanvasEditorShell`: the host draws its own DOM over each page, e.g. comment pins. It gets the page's elements in reading order with their label, place and paint order, and follows edits, drags and zoom. It works for viewers too and is never part of an export.
