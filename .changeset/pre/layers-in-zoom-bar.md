---
'@ggraphic/editor': minor
---

On desktop the „Ebenen“ are no longer a sidebar tab: a stack button in the zoom bar (`CanvasMetaBar`, new props `layersOpen`/`onToggleLayers`) opens and closes the same panel. On mobile, where there is no zoom bar, they keep the last slot of the bottom bar. The „Seitenelemente“ area and its Alt+Shift+E shortcut are now off by default; a host turns them on with `showPageElements` on `CanvasEditorShell`. `withLayersTab` takes `{ mobile, pageElements }` instead of a boolean.
