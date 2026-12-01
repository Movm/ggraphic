// SPDX-License-Identifier: AGPL-3.0-only
/** The board surface: an unbounded collaborative whiteboard, its tool registry and its camera. */
export {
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
