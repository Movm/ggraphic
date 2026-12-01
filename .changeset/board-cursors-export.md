---
'@ggraphic/editor': minor
---

Live cursors and board export. `BoardSurface` publishes the pointer in the awareness field `boardCursor` (world coordinates, `null` when it leaves; throttled to `CURSOR_THROTTLE_MS`, also for read-only viewers) and draws the other people's cursors with their awareness name and colour, off-screen ones as an arrow on the viewport edge (`useBoardPresence`, `RemoteCursorsLayer`). `BoardChromeApi` gains `canExport`, `exportPng` and `exportPdf`: the whole content, whatever the camera shows or culls, with the selection chrome hidden and the camera left as it was (`exportBoardPng` / `exportBoardPdf` for a stage in hand; both resolve `null` for an empty board). The content bounds come from the document (`contentBounds`, `stateItemBounds`), and `fitContent` uses them, so culled elements count. A host element kind can declare `bounds(data, state)` to say where an instance draws; the four board kinds do.
