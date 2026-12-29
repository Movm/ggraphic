---
'@ggraphic/editor': patch
---

Three fixes that bring the editor in line with Konva 10.9 and later:

- Letter spacing is measured per grapheme, as Konva draws it. A flag, a joined emoji or a letter with a combining accent counted as several characters, so spaced text with them was measured too wide (or too narrow with negative spacing) and could wrap at the wrong place.
- Rotating with Shift uses Konva's own 15° steps. The rotation no longer snaps to a 15° step once more after Shift is released.
- Deleting an icon while it is being dragged no longer leaves its position behind in the document.
