---
'@ggraphic/editor': minor
---

Board camera, gestures and culling. New `board/` modules: pure camera math (`screenToWorld`, `zoomAt`, `panBy`, `fitBounds`, `visibleWorldRect`), `useBoardCamera` (wheel pan, ctrl/cmd + wheel and pinch zoom, space + drag pan) and `itemsInRect`, which `CanvasScene` now uses for culling.
