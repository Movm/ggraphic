---
'@ggraphic/editor': minor
---

A picture's alt text is now page state the editor keeps on its own (#258):

- Every `altKey` a page's image elements name is persisted and synced like the page's other keys: the page emits it, the shell mints its writer from the page's config (`pagePersistedStateKeysOf` / `hostEmittedStateKeysOf` in `collab/pageElementStateKeys`), and the editor reads it back after `createInitialState` when the config leaves it out (`carryPictureAlts`). A host no longer needs to carry it in `createInitialState` or exempt it from its writer checks.
- A local edit that changes the value under an element's `srcKey` blanks its `altKey` value, and one that changes an own image's `src` drops its `alt`, unless the same edit sets the text too. A `blob:` preview turning into its uploaded URL keeps the text. This covers every edit on the page (host actions, AI ops, drag and drop), so a host need not clear the text in each photo action.
- The context toolbar shows „Bildbeschreibung“ for an own image with a source and for a template picture whose element names an `altKey` and shows a photo: a labelled field with the hint that empty means decoration. It writes through the new page door `handleImageAltChange(id, alt)` (`GenericCanvasRef`, the toolbar handlers). With text, the tagged PDF writes the picture as a `/Figure` with that `/Alt`.

Additive: documents without alt text load unchanged.
