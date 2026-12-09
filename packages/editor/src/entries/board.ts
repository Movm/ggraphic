// SPDX-License-Identifier: AGPL-3.0-only
/** The board surface: an unbounded collaborative whiteboard, its tool registry and its camera. */
export {
  BOARD_SOFT_LIMIT,
  BoardSurface,
  WHITEBOARD_CONFIG_ID,
  type BoardChromeApi,
  type BoardSurfaceProps,
} from '../board/BoardSurface.js';
export {
  BOARD_SELECT_TOOL_ID,
  getBoardTools,
  registerBoardTool,
  type BoardPointerEvent,
  type BoardTool,
  type BoardToolContext,
} from '../board/tools.js';
export { BOARD_DETAIL_ZOOM, useBoardDetail, type BoardDetail } from '../board/detail.js';
export { BOARD_DEFAULT_FONT_FAMILY, useBoardFontFamily } from '../board/boardFont.js';
export type { Camera, Point } from '../board/camera.js';
export { registerBuiltinBoardTools, setShapeToolKind } from '../board/builtinTools.js';
export { registerWhiteboardConfig } from '../board/whiteboardConfig.js';
export {
  STICKY_COLORS,
  registerStickyNoteKind,
  type StickyColorId,
  type StickyNote,
} from '../board/kinds/stickyNote.js';
export { PEN_MAX_POINTS, simplifyPoints } from '../board/simplifyPoints.js';
export { registerPenStrokeKind, type PenStroke } from '../board/kinds/penStroke.js';
export {
  registerConnectorKind,
  type Connector,
  type ConnectorEnd,
  type ConnectorHead,
  type ConnectorSide,
} from '../board/kinds/connector.js';
export { routeConnector } from '../board/routeConnector.js';
export {
  elementsInside,
  registerBoardSectionKind,
  type BoardSection,
} from '../board/kinds/boardSection.js';
export { contentBounds, stateItemBounds, type DrawnBoxes } from '../board/contentBounds.js';
export {
  exportBoardPdf,
  exportBoardPng,
  type BoardExportOptions,
  type BoardPdfOptions,
  type BoardPngOptions,
} from '../board/exportBoard.js';
export {
  BOARD_CURSOR_FIELD,
  CURSOR_THROTTLE_MS,
  useBoardPresence,
  type RemoteCursor,
} from '../board/presence.js';
export { RemoteCursorsLayer } from '../board/RemoteCursorsLayer.js';
