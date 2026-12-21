---
'@ggraphic/editor': patch
---

Vector PDF: text that no embedded font can draw (a font that did not load, a bitmap-only font, or one whose licence allows outlines only) keeps its words. The picture or outlines are wrapped in a `/Span` with the run's `/ActualText`, and the item's `/P` structure element carries all of its text as `/ActualText`. Before, such a PDF claimed PDF/UA-1 and passed veraPDF while a screen reader found no text in it.
