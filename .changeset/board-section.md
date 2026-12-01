---
'@ggraphic/editor': minor
---

Board sections: the `boardSection` kind (state key `boardSections`) and its `section` tool (shortcut `f`), with `registerBoardSectionKind` and the pure `elementsInside` exported from `@ggraphic/editor/board`. A section is a titled, tinted area drawn behind the other elements; dragging it carries the elements fully inside it, worked out when the drag starts and never stored, in one history step (locked elements stay). A host element kind can declare `layer: 'back'`: every insert (action, duplicate, paste) draws it above the back kinds already there and below everything else.
