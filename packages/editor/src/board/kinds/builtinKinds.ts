// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The type side of the board kinds the editor ships, as the two interfaces `HostElementKinds`
 * (`utils/canvasItem.ts`) and `HostCanvasActions` (`hooks/useCanvasElementHandlers.ts`) extend.
 *
 * Why they are declared here and not by `declare module '../../utils/canvasItem.js'` in each kind
 * (they were, in alpha.20): that augmentation lands in the emitted `dist/board/kinds/*.d.ts`, and a
 * host that augments the same interface through a re-exporting entry (`@ggraphic/editor/host`,
 * `@ggraphic/editor/kinds`) then merges only if its augmentation is processed AFTER those d.ts
 * files. TypeScript clones the re-exported symbol for the entry and a later augmentation of the
 * declaring file replaces the clone, so the host's kind vanished from `HostElementKindName` and
 * its actions from `HostActionName`, depending on file order. Keep every `declare module` out of
 * the package's own files; `examples/vite-react/src/hostKinds/` (augment.ts before use.ts) guards it.
 *
 * Type-only: nothing here is emitted.
 */
import type { BoardSection } from './boardSection.js';
import type { Connector } from './connector.js';
import type { PenStroke } from './penStroke.js';
import type { StickyColorId, StickyNote } from './stickyNote.js';

/** The built-in board kinds: state key (F0), one instance, and the tile payload. */
export interface BuiltinBoardKinds {
  stickyNote: { stateKey: 'stickyNotes'; data: StickyNote; payload: { color: StickyColorId } };
  penStroke: {
    stateKey: 'penStrokes';
    data: PenStroke;
    payload: { color: string; width: number };
  };
  connector: {
    stateKey: 'connectors';
    data: Connector;
    payload: { routing: 'straight' | 'elbow' };
  };
  boardSection: {
    stateKey: 'boardSections';
    data: BoardSection;
    payload: Record<string, never>;
  };
}

/** The page actions of the built-in board kinds. */
export interface BuiltinBoardActions {
  addStickyNote?(color?: StickyColorId, placement?: { center?: { x: number; y: number } }): void;
  updateStickyNote?(id: string, patch: Partial<StickyNote>): void;
  removeStickyNote?(id: string): void;
  updatePenStroke?(id: string, patch: Partial<PenStroke>): void;
  removePenStroke?(id: string): void;
  updateConnector?(id: string, patch: Partial<Connector>): void;
  removeConnector?(id: string): void;
  updateBoardSection?(id: string, patch: Partial<BoardSection>): void;
  removeBoardSection?(id: string): void;
}
