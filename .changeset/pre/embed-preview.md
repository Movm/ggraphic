---
'@ggraphic/editor': minor
'@ggraphic/studio': patch
---

`GgraphicPreview` in `@ggraphic/editor/embed` draws a template of a pack (`templateId`) or a stored page (`page`) as an image, without mounting an editor: `<GgraphicPreview brand templates templateId />`. It takes the same `brand`, `templates` and `locale` as `GgraphicEditor` and fills the same registers, now in one shared function. Pages are drawn through the editor's own canvas, one at a time offscreen, and cached per template, format, scheme, size and brand. `schemeId` picks a colour scheme of the template.

The queue that renders previews moved from the Studio into the package and is exported from `@ggraphic/editor/shell` (`requestPreview`, `PreviewHost`, `cachedPreview`, `resetPreviews`, `PreviewJob`); the Studio's template gallery uses it.
