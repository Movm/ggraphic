---
'@ggraphic/editor': minor
---

Built-in board tools and whiteboard page config. `@ggraphic/editor/board` now exports `registerBuiltinBoardTools` (select, hand, text and shape tools, `setShapeToolKind` for the shape kind) and `registerWhiteboardConfig`, which registers the brand-neutral `whiteboard` page config the board surface opens its page with. `BoardToolContext` gains `editText(id)`.
