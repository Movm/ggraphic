---
'@ggraphic/editor': patch
---

Undo after „Die Größe dieses Designs anpassen“ brings the old format back. A document without `meta.format` now gets the format it has stamped first, outside the undo step (new optional `ReplaceDeckOps.previousFormat`). Before, undo removed the key, the host's stored format took over, and since the host had already stored the new size, the page stayed resized while its elements went back to the old layout.
