---
'@ggraphic/editor': patch
---

Tagged PDF export puts the structure elements of a page in reading order instead of drawing order: top to bottom, and column by column where a vertical gap splits the page into columns (a headline over the columns is read first, in its own band). The content stream, the MCIDs and the artifacts are unchanged; only the order of the `/P` and `/Figure` elements under each `/Sect` follows the layout, so a screen reader no longer reads text in stacking order.
