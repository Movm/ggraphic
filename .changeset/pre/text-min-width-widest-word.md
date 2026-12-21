---
'@ggraphic/editor': patch
---

A side handle cannot make a text box narrower than its widest word any more. Konva broke such a word between two letters without a hyphen ("Übers" / "chrift"), and the export kept it. The limit is the widest word as the text renders it, bold runs measured in bold, plus padding and a list's indent. Widening stays free, also for a box that is already narrower than its word, and a corner drag, which scales the font with the box, is not limited.
