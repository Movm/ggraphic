---
'@ggraphic/core': patch
'@ggraphic/editor': patch
---

Tagged PDF: a picture with alt text is now a `/Figure` structure element with `/Alt` and its own marked content, so a screen reader reads it out; a picture without alt text stays an artifact (decoration). Alt text comes from the new optional `UserImageInstance.alt` (own images) or from the state key named by the new optional `ImageElementConfig.altKey` (template pictures). The export passes it as the new optional `SceneItem.alt` (`RecordPageOptions.alts`). A PDF with a title also gets an XMP metadata stream with `pdfuaid:part` 1 and `dc:title`, so validators recognise it as PDF/UA-1. All new fields are optional: stored documents load unchanged.
