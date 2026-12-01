---
'@ggraphic/editor': minor
---

Board surface with tool registry. `@ggraphic/editor/board` exports `BoardSurface`, an unbounded collaborative whiteboard over a ggraphic document whose one page uses the `whiteboard` template, with a per-person camera (wheel pan, ctrl+wheel zoom, space+drag pan), a tool registry (`registerBoardTool`, `getBoardTools`) and host-drawn chrome through `renderChrome`. `CanvasScene` now follows element positions when it culls.
