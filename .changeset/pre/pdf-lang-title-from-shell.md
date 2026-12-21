---
'@ggraphic/editor': patch
---

The editor's PDF export now names the document's language and title. `lang` is the document's audience (`documentAudience` of `registerEditorShell`), else the host's `userLocale`, else the language of the editor's texts; `title` is the document title when there is one. Until now only direct callers of `exportPagesPdf` could set them.
