---
'@ggraphic/editor': patch
---

PPTX: a picture that stands in for text or has alt text is described for screen readers instead of being an unnamed picture. A text with a gradient fill, drawn as a picture, carries its words as the picture's `descr` (paragraphs and lines joined by a space, soft hyphens and markup dropped). A photo with alt text (`UserImageInstance.alt`, or a template picture's `altKey` such as the background photo) carries it as `descr`, native or rastered; a photo without stays declared decorative. Any other raster (an asset, a chart, a host kind) gets the words the stage draws in it, else its alt text, from the same recording the SVG pictures come from; without either, shape-like rasters stay decorative and the rest unmarked. New: `PptxImageItem.alt` and `PptxRasterRequest.alt` (optional), `WritePptxDeps.describe`, `BuildPptxModelOptions.alts` and `ExportPptxDeckOptions.alts`. The `descr` value is XML-escaped and keeps line breaks.
