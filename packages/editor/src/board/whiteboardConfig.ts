// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The page config of a board: the `whiteboard` template `BoardSurface` opens its one page with.
 *
 * It ships with the editor and is brand-neutral, so no host has to build it. It has no elements of
 * its own and no frame: the page is the unbounded board, and everything on it is an element of
 * the editor's own kinds (shapes, texts, images, icons, ...), placed with the element actions every
 * template has. The ground colour belongs to the surface, which draws the dot grid on it.
 */

import { createElementActions } from '../configs/factory/actionFactories.js';
import { type BaseCanvasState } from '../configs/factory/baseTypes.js';
import { carryInstanceState } from '../configs/factory/carryInstanceState.js';
import { getTemplate, defineTemplate, registerTemplates } from '../templates/registry.js';
import { WHITEBOARD_CONFIG_ID } from './BoardSurface.js';
import { BOARD_COLORS } from './boardColors.js';
import { createBoardSectionActions, type BoardSection } from './kinds/boardSection.js';
import { createConnectorActions, type Connector } from './kinds/connector.js';
import { createPenStrokeActions, type PenStroke } from './kinds/penStroke.js';
import { createStickyNoteActions, type StickyNote } from './kinds/stickyNote.js';

import type { FullCanvasConfig } from '../configs/types.js';

/** Where the element actions place a new element by default; a board has no centre of its own. */
const REFERENCE_SIZE = { width: 1920, height: 1080 } as const;

type WhiteboardState = BaseCanvasState & {
  stickyNotes: StickyNote[];
  penStrokes: PenStroke[];
  connectors: Connector[];
  boardSections: BoardSection[];
};
type WhiteboardActions = ReturnType<typeof createElementActions<WhiteboardState>> &
  ReturnType<typeof createStickyNoteActions<WhiteboardState>> &
  ReturnType<typeof createPenStrokeActions<WhiteboardState>> &
  ReturnType<typeof createConnectorActions<WhiteboardState>> &
  ReturnType<typeof createBoardSectionActions<WhiteboardState>>;

const whiteboardConfig: FullCanvasConfig<WhiteboardState, WhiteboardActions> = {
  id: WHITEBOARD_CONFIG_ID,
  canvas: { ...REFERENCE_SIZE },
  tabs: [],
  sections: {},
  elements: [],
  fonts: { primary: 'sans-serif', fontSize: 48, requireFontLoad: false },
  features: { icons: true, shapes: true, illustrations: true },
  calculateLayout: () => ({}),
  createInitialState: (props) => ({
    isDesktop: true,
    ...carryInstanceState(props),
    stickyNotes: Array.isArray(props.stickyNotes) ? (props.stickyNotes as StickyNote[]) : [],
    penStrokes: Array.isArray(props.penStrokes) ? (props.penStrokes as PenStroke[]) : [],
    connectors: Array.isArray(props.connectors) ? (props.connectors as Connector[]) : [],
    boardSections: Array.isArray(props.boardSections)
      ? (props.boardSections as BoardSection[])
      : [],
  }),
  createActions: (
    getState,
    setState,
    saveToHistory,
    debouncedSaveToHistory,
    _callbacks,
    history
  ) => ({
    ...createElementActions<WhiteboardState>(
      getState,
      setState,
      saveToHistory,
      debouncedSaveToHistory,
      REFERENCE_SIZE.width,
      REFERENCE_SIZE.height,
      BOARD_COLORS.ink,
      undefined,
      1,
      undefined,
      history
    ),
    ...createStickyNoteActions<WhiteboardState>(
      getState,
      setState,
      saveToHistory,
      debouncedSaveToHistory,
      { x: REFERENCE_SIZE.width / 2, y: REFERENCE_SIZE.height / 2 }
    ),
    ...createPenStrokeActions<WhiteboardState>(
      getState,
      setState,
      saveToHistory,
      debouncedSaveToHistory
    ),
    ...createConnectorActions<WhiteboardState>(
      getState,
      setState,
      saveToHistory,
      debouncedSaveToHistory
    ),
    ...createBoardSectionActions<WhiteboardState>(
      getState,
      setState,
      saveToHistory,
      debouncedSaveToHistory
    ),
  }),
};

const whiteboardTemplate = defineTemplate({
  id: WHITEBOARD_CONFIG_ID,
  load: async () => whiteboardConfig,
});

/**
 * Registers the `whiteboard` template; calling it again changes nothing. Register the board's
 * element kinds (`registerStickyNoteKind`, `registerPenStrokeKind`, `registerConnectorKind`,
 * `registerBoardSectionKind`) before it and before the
 * first document load, or their lists are not persisted. A host that brings its
 * own under the same id registers it first (a registered id is never replaced), and this then
 * leaves it alone.
 */
export function registerWhiteboardConfig(): void {
  if (getTemplate(WHITEBOARD_CONFIG_ID)) return;
  registerTemplates(whiteboardTemplate);
}
