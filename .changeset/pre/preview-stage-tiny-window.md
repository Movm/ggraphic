---
'@ggraphic/editor': patch
---

A preview stage (`preview` on `GenericCanvas`, used by `PagePreview` and off-screen renders) is sized by its page format, no longer by the window. In a window lower than the stage chrome — an MCP Apps widget iframe starts at about 100 px — the height cap went negative, the stage took a negative scale and every capture came back rotated by 180°. `CanvasStage` also never lays itself out below 1 px.
