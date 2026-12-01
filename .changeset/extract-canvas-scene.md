---
'@ggraphic/editor': patch
---

Extract CanvasScene from GenericCanvas. The element scene of a page (layout, render list, element handlers, selection, commands) is now `useCanvasSceneModel`, drawn by the presentational `CanvasScene`; `GenericCanvas` calls the hook once and renders the page frame around the scene. No behaviour change.
