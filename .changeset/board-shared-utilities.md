---
'@ggraphic/editor': minor
---

Shared utilities changed for the board; every host sees these.

- **`registerKindRenderers` is now additive.** It merges into the registered renderers instead of replacing them. A host that passed `{}` to clear the registry must adapt (it no longer clears anything).
- `commands.remove()` returns a boolean (whether anything was removed).
- `isGroupDrag` honours `GROUP_DRAG_ATTR`, so nodes carried along by a drag do not snap on their own.
- Inserts re-sort through `buildSortedRenderList`: a kind with `layer: 'back'` stays behind the other kinds on every insert (tool, Duplizieren, Einfuegen).
- Cut, Entf and AI removal go through `findRemovals` and also remove what cannot outlive the element (`dependents`, e.g. a connector bound to it) in the same history step.
- `ElementKindRegistration` gained `layer`, `dependents`, `bounds` and `createActions`.
- `CanvasScene` culls from the document's bounds for an item that has not been drawn yet, and drops the drawn position of a removed element.
- `@ggraphic/editor/board` exports `BOARD_SOFT_LIMIT` and `BoardChromeApi.elementCount`.
