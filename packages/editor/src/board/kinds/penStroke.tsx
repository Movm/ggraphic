// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The pen stroke: a freehand line on a board. A host element kind (`registerElementKind`) the
 * editor ships, brand-neutral, with the `pen` tool that draws it. `registerPenStrokeKind` puts the
 * kind, its renderer and the tool in their registries; the `whiteboard` page config
 * (`../whiteboardConfig.ts`) carries the list under `penStrokes` and supplies the actions.
 *
 * Geometry: `x` / `y` are the top-left corner of the bounding box of the points, and `points`
 * (flat `[x0, y0, x1, y1, …]`) are relative to it, so the smallest x and y of the points are 0.
 * The selection box, the transformer and the culling bounds (`penStrokeBounds`, which grows the
 * box by half the line width) all derive from that. Width and colour belong to each stroke.
 *
 * While dragging, the points only go to the tool's preview (ephemeral); the document gets exactly
 * one write on pointer up, after simplifying (`simplifyPoints`) and capping at `PEN_MAX_POINTS`.
 */

import { createElement, useEffect, useRef } from 'react';
import { Line, Transformer } from 'react-konva';
import { PiPencilSimple } from 'react-icons/pi';
import { v4 as uuid } from 'uuid';

import { BOARD_COLORS } from '../boardColors.js';
import { PEN_MAX_POINTS, capPoints, collectPoint, simplifyPoints } from '../simplifyPoints.js';
import { registerBoardTool, type BoardTool } from '../tools.js';
import { withoutLayer } from '../../configs/factory/actionFactories.js';
import { LOCKED_TRANSFORMER, useIsItemLocked } from '../../components/canvasItemLock.js';
import {
  createSelectableWrapper,
  registerKindRenderers,
  type RenderCtx,
} from '../../components/kindRenderers.js';
import { messages } from '../../i18n/messages.js';
import { hostElementKind, registerElementKind } from '../../utils/elementKinds.js';
import { ELEMENT_TRANSFORMER } from '../../utils/orientation.js';

import type Konva from 'konva';
import type { Point } from '../camera.js';
import type { BoardPointerEvent, BoardToolContext } from '../tools.js';

/** Where the strokes of a page are stored (F0). */
export const PEN_STATE_KEY = 'penStrokes';

/** One stroke; `x` / `y` are the top-left of its points' bounds, `points` are relative to it. */
export interface PenStroke {
  id: string;
  x: number;
  y: number;
  points: number[];
  color: string;
  width: number;
}

declare module '../../utils/canvasItem.js' {
  interface HostElementKinds {
    penStroke: {
      stateKey: 'penStrokes';
      data: PenStroke;
      payload: { color: string; width: number };
    };
  }
}

declare module '../../hooks/useCanvasElementHandlers.js' {
  interface HostCanvasActions {
    updatePenStroke?(id: string, patch: Partial<PenStroke>): void;
    removePenStroke?(id: string): void;
  }
}

/** The line width a new stroke has (world units). */
const PEN_WIDTH = 4;
/** Simplification tolerance in screen px; divided by the zoom it is world units. */
const TOLERANCE_PX = 0.75;
/** A stroke is never scaled below this factor on an axis. */
const MIN_SCALE = 0.01;

/**
 * Re-bases points at their own top-left: returns the stroke position and the points relative to
 * it. `origin` is where the points' (0, 0) currently sits in world space.
 */
export function normalizeStroke(
  origin: Point,
  points: number[]
): { x: number; y: number; points: number[] } {
  let minX = Infinity;
  let minY = Infinity;
  for (let i = 0; i < points.length; i += 2) {
    minX = Math.min(minX, points[i]!);
    minY = Math.min(minY, points[i + 1]!);
  }
  if (!Number.isFinite(minX)) return { x: origin.x, y: origin.y, points: [] };
  const out = points.map((v, i) => v - (i % 2 === 0 ? minX : minY));
  return { x: origin.x + minX, y: origin.y + minY, points: out };
}

/** The bounds a stroke occupies: its points' box grown by half the line width (culling). Overshoot of the tension-0.5 spline past the points is not included, as Konva's own bounds use the control polygon. */
export function penStrokeBounds(stroke: PenStroke): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  let maxX = 0;
  let maxY = 0;
  for (let i = 0; i < stroke.points.length; i += 2) {
    maxX = Math.max(maxX, stroke.points[i]!);
    maxY = Math.max(maxY, stroke.points[i + 1]!);
  }
  const half = stroke.width / 2;
  return {
    x: stroke.x - half,
    y: stroke.y - half,
    width: maxX + stroke.width,
    height: maxY + stroke.width,
  };
}

type Setter<S> = (partial: Partial<S> | ((prev: S) => S)) => void;

/** The page actions of the kind: update by id and remove (strokes are added by the tool). */
export function createPenStrokeActions<S extends { penStrokes: PenStroke[] }>(
  getState: () => S,
  setState: Setter<S>,
  saveToHistory: (state: S) => void,
  debouncedSaveToHistory: (state: S) => void
) {
  return {
    updatePenStroke: (id: string, patch: Partial<PenStroke>) => {
      setState((prev) => ({
        ...prev,
        penStrokes: prev.penStrokes.map((s) => (s.id === id ? { ...s, ...patch } : s)),
      }));
      debouncedSaveToHistory(getState());
    },
    removePenStroke: (id: string) => {
      setState((prev) =>
        withoutLayer({ ...prev, penStrokes: prev.penStrokes.filter((s) => s.id !== id) }, id)
      );
      saveToHistory(getState());
    },
  };
}

interface NodeProps {
  stroke: PenStroke;
  selected: boolean;
  onSelect: () => void;
  onChange: (patch: Partial<PenStroke>) => void;
  onGeometry: (id: string, x: number, y: number, w: number, h: number) => void;
}

function PenStrokeNode({ stroke, selected, onSelect, onChange, onGeometry }: NodeProps) {
  const locked = useIsItemLocked();
  const lineRef = useRef<Konva.Line>(null);
  const transformerRef = useRef<Konva.Transformer>(null);
  const bounds = penStrokeBounds(stroke);

  useEffect(() => {
    onGeometry(stroke.id, bounds.x, bounds.y, bounds.width, bounds.height);
  }, [onGeometry, stroke.id, bounds.x, bounds.y, bounds.width, bounds.height]);
  useEffect(() => {
    if (selected && lineRef.current && transformerRef.current) {
      transformerRef.current.nodes([lineRef.current]);
      transformerRef.current.getLayer()?.batchDraw();
    }
  }, [selected]);

  // Resizing scales the points and resets the scale; the width of the line stays.
  const commitTransform = () => {
    const node = lineRef.current;
    if (!node) return;
    const sx = Math.max(Math.abs(node.scaleX()), MIN_SCALE);
    const sy = Math.max(Math.abs(node.scaleY()), MIN_SCALE);
    node.scale({ x: 1, y: 1 });
    const scaled = stroke.points.map((v, i) => v * (i % 2 === 0 ? sx : sy));
    onChange(normalizeStroke({ x: node.x(), y: node.y() }, scaled));
  };

  return (
    <>
      <Line
        ref={lineRef}
        id={stroke.id}
        x={stroke.x}
        y={stroke.y}
        points={stroke.points}
        stroke={stroke.color}
        strokeWidth={stroke.width}
        tension={0.5}
        lineCap="round"
        lineJoin="round"
        hitStrokeWidth={Math.max(stroke.width, 16)}
        draggable={!locked}
        onMouseDown={onSelect}
        onTouchStart={onSelect}
        onDragEnd={(e) => onChange({ x: e.target.x(), y: e.target.y() })}
        onTransformEnd={commitTransform}
      />
      {selected && (
        <Transformer
          ref={transformerRef}
          rotateEnabled={false}
          {...ELEMENT_TRANSFORMER}
          {...(locked ? LOCKED_TRANSFORMER : {})}
        />
      )}
    </>
  );
}

const SelectablePenStroke = createSelectableWrapper(PenStrokeNode);

function renderPenStroke(item: { id: string; data: PenStroke }, ctx: RenderCtx) {
  const { handlers } = ctx;
  return (
    <SelectablePenStroke
      key={item.id}
      elementId={item.id}
      stroke={item.data}
      onSelect={() => handlers.handleElementSelect(item.id)}
      onChange={(patch) => handlers.actions.updatePenStroke?.(item.id, patch)}
      onGeometry={ctx.registerGeometry}
    />
  );
}

/** The world points of the stroke being drawn; null when no gesture runs. */
let drawing: number[] | null = null;

function preview(ctx: BoardToolContext, points: number[]): void {
  ctx.setPreview(
    createElement(Line, {
      points,
      stroke: BOARD_COLORS.pen,
      strokeWidth: PEN_WIDTH,
      tension: 0.5,
      lineCap: 'round',
      lineJoin: 'round',
      listening: false,
    })
  );
}

/** The `pen` tool: drag to draw; one stroke is written when the pointer is released. */
export const penStrokeTool: BoardTool = {
  id: 'pen',
  label: () => messages().board.tools.pen,
  icon: PiPencilSimple,
  shortcut: 'p',
  cursor: 'crosshair',
  writes: true,
  onPointerDown(e: BoardPointerEvent) {
    drawing = [e.world.x, e.world.y];
  },
  onPointerMove(e: BoardPointerEvent, ctx: BoardToolContext) {
    if (!drawing) return;
    if (!collectPoint(drawing, e.world.x, e.world.y, TOLERANCE_PX / ctx.camera.zoom)) return;
    // A fresh array each time: react-konva compares props by reference.
    preview(ctx, drawing.slice());
  },
  onPointerUp(e: BoardPointerEvent, ctx: BoardToolContext) {
    const raw = drawing;
    drawing = null;
    ctx.setPreview(null);
    if (!raw) return;
    // The release point always counts (one past the collection cap at most).
    const n = raw.length;
    if (n < 2 || raw[n - 2] !== e.world.x || raw[n - 1] !== e.world.y)
      raw.push(e.world.x, e.world.y);
    let points = capPoints(simplifyPoints(raw, TOLERANCE_PX / ctx.camera.zoom), PEN_MAX_POINTS);
    // A click: two equal points, which the round caps draw as a dot.
    if (points.length < 4) points = [points[0]!, points[1]!, points[0]!, points[1]!];
    const { id: _id, ...stroke } = {
      id: uuid(),
      ...normalizeStroke({ x: 0, y: 0 }, points),
      color: BOARD_COLORS.pen,
      width: PEN_WIDTH,
    };
    // The pen stays armed: the next drag draws the next stroke.
    ctx.addElement('penStroke', stroke);
  },
  onPointerCancel(_e: BoardPointerEvent, ctx: BoardToolContext) {
    drawing = null;
    ctx.setPreview(null);
  },
};

/**
 * Registers the kind, its renderer and the `pen` tool; calling it again changes nothing. Run it
 * before the first document load: a kind registered later has its list neither lifted nor
 * persisted by pages opened before.
 */
export function registerPenStrokeKind(): void {
  if (hostElementKind('penStroke')) return;
  registerElementKind({
    kind: 'penStroke',
    stateKey: PEN_STATE_KEY,
    actions: { update: 'updatePenStroke', remove: 'removePenStroke' },
    createActions: (getState, setState, save, debounced) =>
      createPenStrokeActions(
        getState as never,
        setState as never,
        save as never,
        debounced as never
      ),
    bounds: penStrokeBounds,
    name: () => messages().board.penStroke,
    duplicate: (stroke, id, offset) => ({
      ...stroke,
      id,
      x: stroke.x + offset.x,
      y: stroke.y + offset.y,
    }),
    orient: (patch, stroke) =>
      patch.translate ? { x: stroke.x + patch.translate.x, y: stroke.y + patch.translate.y } : {},
    nudge: (stroke, delta) => ({ x: stroke.x + delta.x, y: stroke.y + delta.y }),
    describe: (stroke) => `pen stroke of ${stroke.points.length / 2} points`,
  });
  registerKindRenderers({ penStroke: renderPenStroke });
  registerBoardTool(penStrokeTool);
}
