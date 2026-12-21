---
'@ggraphic/editor': minor
---

`CanvasEditorProps.resizeControl` (optional): the host opens „Größe ändern“ itself, for example from a title menu, while the editor keeps drawing its own bar. The bar then shows no Resize button, and the popover hangs under the middle of the bar. `ResizePopover`'s `hostControl` takes `anchor: 'top-right' | 'bar'` for this; without it nothing changes. Ignored together with `hostChrome`.
