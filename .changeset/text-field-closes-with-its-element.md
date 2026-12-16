---
'@ggraphic/editor': patch
---

An open text field closes when its element leaves the document. Undoing a new sticky note while its text was open, or another client deleting it, left an empty, focused field on the page; typing into it changed nothing. Sticky notes, section titles, pill badges and circle badges now open their field through one hook, `useOverlayField`, which commits on blur and discards the field, without writing, when the element unmounts.
