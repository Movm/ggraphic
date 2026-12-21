---
'@ggraphic/editor': minor
---

Colours are picked in a colour panel, as in Canva, instead of the swatch row that expanded inside the context bar. The colour button opens a new sidebar tab `'color'` (`CoreSidebarTabId`). The tab offers:

- search by name or hex
- recent colours
- the colours in this design
- the brand colours (`textPalette` first for text)
- basic colours
- a pipette where the browser has `EyeDropper`
- the colours of the page's photos (read through `services.imageUrls`, so they need CORS-readable images)
- a custom colour

On phones the button opens a quick strip above the bottom bar; its ↑ opens the same panel as a sheet.

- Every colour in the design has a "…" badge that replaces that colour on all pages in one undo step. A brand colour picked as the replacement keeps its binding; a plain colour releases it.
- Recent colours are a host service: `CanvasEditorServices.recentColors` (`CanvasRecentColorsService`, `CanvasRecentColorsState` and `pushRecentColor` from the services entry). Without it the editor keeps the list for the session.
- Every swatch row (text format popover, effects, tools) is drawn by the same grid, shows recent colours first and adds to them once per finished pick, not on every drag tick.
- `handleColorSelect` and the toolbar handler types take `(color, ref?)`, so brand picks keep their binding.
- Removed: the message keys `topBar.palette` and `topBar.openPalette`. The colour button is now called "Textfarbe ändern" or "Farbe ändern"; tests that looked for "Farbpalette öffnen" need the new name. Added: a `colorPanel` message block. A host locale built on the full `Messages` type has to add it.
- A photo with both a fill and background controls offers only the background target.
