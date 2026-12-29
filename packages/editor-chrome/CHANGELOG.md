# @ggraphic/editor-chrome

## 0.1.0-alpha.3

### Patch Changes

- a53754b: The homepage of the packages is https://ggraphic.eu.

## 0.1.0-alpha.2

### Patch Changes

- d94f8ed: The npm page of every package now has a description, keywords and links to the website and the issue tracker.

## 0.1.0-alpha.1

### Patch Changes

- a247b6e: Dependency updates (minor and patch). `@ggraphic/brand-default` keeps the `unicode-range` of its font faces per family: @fontsource 5.3.2 extends latin-ext of Bricolage Grotesque and Fraunces to U+20C4, while Anton and Instrument Sans still end at U+20C0.

## 0.1.0-alpha.0

### Minor Changes

- e4fe77b: Add `@ggraphic/editor-chrome`: the sidebar shell (`SidebarTabBar`, `SidebarPanel`, `SubsectionTabBar`, `useIsCanvasMobile`, `EditorBoxProvider`, the mobile sheet) with its tokens, rules and Tailwind entry, without konva, tiptap, yjs or the editor store. `@ggraphic/editor` builds its sidebar from it and keeps exporting the same names from `./sidebar` and `./shell`. New for hosts of the chrome: `SidebarTabBar` takes `footer` and `ariaLabel`, `SidebarPanel` takes `closeLabel` and `collapseLabel`, `SubsectionTabBar` takes `viewLabel`; the panel finds its layout root by `data-editor-chrome-root` (the editor's layout sets it) instead of `.canvas-editor-layout`. `SidebarTabBarProps` no longer has `onExport`; it was never read.
