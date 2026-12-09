---
'@ggraphic/editor': minor
---

Add "Seitenelemente" / "Page elements": a sidebar list of every element on the active page in reading order — the order the tagged PDF uses (`export/pdf/readingOrder.ts`), not the stacking order of "Ebenen". Each entry names the kind with its text or alt text, its rough position on the page ("oben links" / "top left") and whether it is a background or locked; a picture that can carry alt text and has none says so. It is the same listbox as the layer list, so selection runs both ways with the canvas, the arrow keys move within it, Enter/F2 edit a text, and Delete and undo go through the page keyboard and its live-region announcements. Open it from its sidebar tab (desktop) or with Alt+Shift+E from anywhere outside a text field; focus moves into the list. `ToolbarStateReport` gains `pageElements`, `CoreSidebarTabId` gains `'page-elements'`.
