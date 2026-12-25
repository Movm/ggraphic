---
'@ggraphic/editor': minor
---

New optional host service `finishPageImage(dataUrl, page)`: the last step of every page image that leaves the editor (download, ZIP entries, share sheet, gallery autosave, `captureActivePage` and `capturePages`). It gets the page's `configId` and `state`, so a host can write metadata that depends on the content, such as an AI provenance marker. PDF, PPTX and SVG files do not pass through it. Without the service nothing changes.
