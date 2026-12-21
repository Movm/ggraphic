---
'@ggraphic/editor': patch
---

Host kinds augmented through `@ggraphic/editor/kinds` or `@ggraphic/editor/host` merge again (regressed in alpha.20). The built-in board kinds no longer augment `HostElementKinds` and `HostCanvasActions` by relative path in the emitted d.ts; the two interfaces extend `BuiltinBoardKinds` and `BuiltinBoardActions` instead, so a host's augmentation no longer depends on the order TypeScript reads the files.
