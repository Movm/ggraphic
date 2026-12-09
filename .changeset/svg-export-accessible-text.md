---
'@ggraphic/editor': patch
---

SVG export carries its text for assistive technology: the root is a `graphics-document` named by the document title (`<title>`, new `title` option on `writeSvg` and `exportPagesSvg`), an element whose text is drawn as glyph outlines or as a raster island with `text` is `role="img"` with its words as `aria-label`, a picture with alt text is `role="img"` with the alt text, live `<text>` is left as it is, and decoration (shapes, pictures without alt text) is `aria-hidden`. The drawing does not change.
