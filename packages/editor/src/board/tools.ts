// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Board tool registry: the one place tools of a board (select, hand, text, shape, ...) are
 * declared. A tool is plain data plus pointer handlers; `BoardSurface` owns the camera, the
 * document and the dispatch, so a tool never touches either directly.
 */

import type { ComponentType, ReactNode } from 'react';

import type { HostElementData, HostElementKindName } from '../utils/canvasItem.js';
import type { AdditionalText } from '../configs/types.js';
import type { CoreElementKindName } from '../utils/elementKinds.js';
import type { AssetInstance } from '../utils/canvasAssets.js';
import type { ChartInstance } from '../utils/chartTypes.js';
import type { CircleBadgeInstance } from '../utils/circleBadgeUtils.js';
import type { FrameInstance } from '../utils/frameUtils.js';
import type { IllustrationInstance } from '../utils/illustrations/types.js';
import type { PillBadgeInstance } from '../utils/pillBadgeUtils.js';
import type { ShapeInstance } from '../utils/shapes.js';
import type { UserImageInstance } from '../utils/userImageUtils.js';
import type { Camera, Point, Rect } from './camera.js';

/** The id of the tool the board starts with, and the one that lets elements be picked and dragged. */
export const BOARD_SELECT_TOOL_ID = 'select';

/** One instance of each core kind a tool can add (an icon has no instance of its own). */
export interface BoardCoreElementData {
  shape: ShapeInstance;
  frame: FrameInstance;
  'additional-text': AdditionalText;
  illustration: IllustrationInstance;
  asset: AssetInstance;
  'circle-badge': CircleBadgeInstance;
  'pill-badge': PillBadgeInstance;
  'user-image': UserImageInstance;
  chart: ChartInstance;
}

// Every core kind but the icon has an entry above, or this stops compiling.
type _CoreKindsCovered =
  Exclude<CoreElementKindName, 'icon' | keyof BoardCoreElementData> extends never ? true : never;
export const _coreKindsCovered: _CoreKindsCovered = true;

/** The kinds a tool can add, with the instance each one holds: the core's and the host's. */
export type BoardElementData = BoardCoreElementData & {
  [K in HostElementKindName]: HostElementData<K>;
};

export interface BoardPointerEvent {
  /** Pointer position in world units. */
  world: Point;
  /** Pointer position in px relative to the board's top-left corner. */
  screen: Point;
  shift: boolean;
  alt: boolean;
  /** Ctrl or Cmd. */
  mod: boolean;
  pressure: number;
  /** The element under the pointer, or null (empty board, or nothing known to be hit). */
  targetId: string | null;
}

export interface BoardToolContext {
  camera: Camera;
  readOnly: boolean;
  /** The family the board draws its texts in (`BoardSurfaceProps.fontFamily`); a new text takes it. */
  fontFamily: string;
  /** Adds an element of a registered kind; returns its new id. A no-op returning '' when read-only. */
  addElement<K extends keyof BoardElementData>(
    kind: K,
    data: Omit<BoardElementData[K], 'id'>
  ): string;
  updateElement(id: string, patch: Record<string, unknown>): void;
  select(ids: string[]): void;
  /** The element kind of `id` as the document holds it now, or null if there is no such element. */
  elementKind(id: string): string | null;
  /** Where `id` was last drawn, in world units; null if it is gone or has not been drawn yet. */
  elementBounds(id: string): Rect | null;
  /** Opens the text editor of an element once it is on the board (no-op for a reader). */
  editText(id: string): void;
  setActiveTool(id: string): void;
  /** Moves the camera with the pointer, as dragging the board does (px). */
  panBy(dxScreen: number, dyScreen: number): void;
  /** A transient preview while dragging, drawn in world space and never written to the document. */
  setPreview(node: ReactNode | null): void;
}

export interface BoardTool {
  id: string;
  label: () => string;
  icon: ComponentType<{ size?: number }>;
  /** A single key, matched case-insensitively without modifiers; null for none. */
  shortcut: string | null;
  cursor: string;
  /** False: available to readers as well (select, hand). */
  writes: boolean;
  /**
   * True for a tool that draws a free path (the pen). Enter on the board (the keyboard's click at
   * the viewport centre) does nothing for it: a path has no default size, and the shape tool's
   * line shapes are the way to make a line without dragging.
   */
  freehand?: boolean;
  onPointerDown?(e: BoardPointerEvent, ctx: BoardToolContext): void;
  onPointerMove?(e: BoardPointerEvent, ctx: BoardToolContext): void;
  onPointerUp?(e: BoardPointerEvent, ctx: BoardToolContext): void;
  /** The gesture was interrupted (system cancel, lost capture): drop what it started; write nothing. */
  onPointerCancel?(e: BoardPointerEvent, ctx: BoardToolContext): void;
}

const tools = new Map<string, BoardTool>();
let snapshot: readonly BoardTool[] = [];

/** Registers a tool; the same id replaces the earlier one and keeps its place in the order. */
export function registerBoardTool(tool: BoardTool): void {
  tools.set(tool.id, tool);
  snapshot = [...tools.values()];
}

/** The registered tools in registration order; the same array until the next registration. */
export function getBoardTools(): readonly BoardTool[] {
  return snapshot;
}
