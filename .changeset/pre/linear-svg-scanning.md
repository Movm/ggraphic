---
'@ggraphic/schema': patch
'@ggraphic/editor': patch
---

A crafted SVG or font list can no longer freeze the export: the SVG type check, the CSS scoping of inlined SVGs and the font family parser now take linear time. `@ggraphic/schema` exports `startsWithSvgRoot`.
