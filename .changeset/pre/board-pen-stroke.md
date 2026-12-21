---
'@ggraphic/editor': minor
---

Pen strokes on boards: `registerPenStrokeKind()` from `@ggraphic/editor/board` registers the built-in `penStroke` element kind (state key `penStrokes`; `x` / `y` are the top-left of the points' bounds, `points` are flat and relative to it), its renderer and the `pen` tool (shortcut `p`). Points are simplified (`simplifyPoints`, Ramer–Douglas–Peucker) and capped at `PEN_MAX_POINTS`; one document write per stroke. The `whiteboard` page config carries the list.
