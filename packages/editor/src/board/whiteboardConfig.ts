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
import { hostKindActions } from './kindActions.js';

import type { FullCanvasConfig } from '../configs/types.js';

/** Where the element actions place a new element by default; a board has no centre of its own. */
const REFERENCE_SIZE = { width: 1920, height: 1080 } as const;

/** The host kinds' lists ride in the state (`carryInstanceState`), under their `stateKey`. */
type WhiteboardState = BaseCanvasState;
type WhiteboardActions = ReturnType<typeof createElementActions<WhiteboardState>> &
  ReturnType<typeof hostKindActions>;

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
    // Every registered host kind brings its own actions, or gets plain update and remove.
    // Boundary: kind lists ride in the page state beyond `BaseCanvasState`; kinds take it untyped.
    ...hostKindActions(
      ...([getState, setState, saveToHistory, debouncedSaveToHistory] as unknown as Parameters<
        typeof hostKindActions
      >)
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
 * `registerBoardSectionKind`, and any kind of your own) before the first document load, or their
 * lists are not persisted. The template needs nothing from a kind but its registration: the lists
 * are carried by `stateKey` and the actions come from the kinds. A host that brings its own
 * under the same id registers it first (a registered id is never replaced), and this then
 * leaves it alone.
 */
export function registerWhiteboardConfig(): void {
  if (getTemplate(WHITEBOARD_CONFIG_ID)) return;
  registerTemplates(whiteboardTemplate);
}
