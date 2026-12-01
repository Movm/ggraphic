---
'@ggraphic/editor': minor
---

Sticky notes on boards: `registerStickyNoteKind()` from `@ggraphic/editor/board` registers the built-in `stickyNote` element kind (state key `stickyNotes`, colour ids `yellow`, `peach`, `pink`, `green`, `blue`, `purple`, `white`), its renderer and the `sticky` tool. The `whiteboard` page config carries the list and brings the actions to add, update and remove a note. Theme a colour with `--editor-board-sticky-<id>`.

`registerKindRenderers` is now additive: it merges into the installed renderers (the same kind registered again wins) instead of replacing them all. A host that relied on replace-all, for example passing `{}` to clear, must adapt.
