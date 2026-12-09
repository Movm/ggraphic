---
'@ggraphic/editor': patch
---

Pin that undo and redo of a photo swap keep each alt text on its own photo: a history entry is the committed state, never the snapshot an action hands `saveToHistory`, so a host's hand-built snapshot needs no alt handling (#266).
