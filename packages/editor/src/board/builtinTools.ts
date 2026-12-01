// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The board's built-in tools: select, hand, text and shape. `registerBuiltinBoardTools` puts them
 * in the registry (`./tools.ts`); a host that wants a different set registers its own under the
 * same ids, or not at all.
 *
 * Select has no handlers: while it is active the scene is interactive, and picking, dragging,
 * transforming and the frame selection are the scene's own behaviour.
 */

import { createElement } from 'react';
import { Rect } from 'react-konva';
import { PiCursor, PiHand, PiShapes, PiTextT } from 'react-icons/pi';

import { messages } from '../i18n/catalogue.js';
import { createShape, type ShapeType } from '../utils/shapes.js';
import { BOARD_SELECT_TOOL_ID, registerBoardTool, type BoardTool } from './tools.js';

import type { Point } from './camera.js';
import type { BoardToolContext } from './tools.js';

/** Under this distance (screen px) a press that did not travel is a click. */
const CLICK_DISTANCE = 4;
/** What a click places (world units). */
const CLICK_SHAPE = { width: 160, height: 100 } as const;
/** A dragged shape is never thinner than this (world units). */
const MIN_SHAPE_SIDE = 8;
const SHAPE_FILL = '#6b7280';
const TEXT_INK = '#1f2937';
const TEXT_WIDTH = 400;
const TEXT_FONT_SIZE = 48;
const TEXT_FONT_FAMILY = 'sans-serif';
const PREVIEW_STROKE = '#2563eb';

let shapeKind: ShapeType = 'rect';

/** The kind the next shape of the shape tool has (the shape sub-menu sets it). */
export function setShapeToolKind(type: ShapeType): void {
  shapeKind = type;
}

/** Adds an element of a core kind; the context types its `kind` for the host kinds only. */
function add(ctx: BoardToolContext, kind: string, data: Record<string, unknown>): string {
  return (ctx.addElement as (kind: string, data: Record<string, unknown>) => string)(kind, data);
}

/** The new element becomes the selection and the board goes back to the select tool. */
function finish(ctx: BoardToolContext, id: string): void {
  ctx.setPreview(null);
  ctx.select([id]);
  ctx.setActiveTool(BOARD_SELECT_TOOL_ID);
}

const selectTool: BoardTool = {
  id: BOARD_SELECT_TOOL_ID,
  label: () => messages().board.tools.select,
  icon: PiCursor,
  shortcut: 'v',
  cursor: 'default',
  writes: false,
};

let lastHand: Point | null = null;
const handTool: BoardTool = {
  id: 'hand',
  label: () => messages().board.tools.hand,
  icon: PiHand,
  shortcut: 'h',
  cursor: 'grab',
  writes: false,
  onPointerDown(e) {
    lastHand = e.screen;
  },
  onPointerMove(e, ctx) {
    if (!lastHand) return;
    ctx.panBy(e.screen.x - lastHand.x, e.screen.y - lastHand.y);
    lastHand = e.screen;
  },
  onPointerUp() {
    lastHand = null;
  },
};

let textAt: Point | null = null;
const textTool: BoardTool = {
  id: 'text',
  label: () => messages().board.tools.text,
  icon: PiTextT,
  shortcut: 't',
  cursor: 'text',
  writes: true,
  onPointerDown(e) {
    textAt = e.world;
  },
  onPointerUp(e, ctx) {
    const at = textAt ?? e.world;
    textAt = null;
    const id = add(ctx, 'additional-text', {
      text: messages().common.text,
      type: 'body',
      x: at.x,
      y: at.y,
      width: TEXT_WIDTH,
      fontSize: TEXT_FONT_SIZE,
      fontFamily: TEXT_FONT_FAMILY,
      fill: TEXT_INK,
    });
    if (!id) return;
    finish(ctx, id);
    ctx.editText(id);
  },
};

let shapeFrom: { world: Point; screen: Point } | null = null;

/** The box of a shape dragged from `from` to `to`, as centre and size. */
function dragBox(from: Point, to: Point) {
  const width = Math.max(Math.abs(to.x - from.x), MIN_SHAPE_SIDE);
  const height = Math.max(Math.abs(to.y - from.y), MIN_SHAPE_SIDE);
  return { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2, width, height };
}

const shapeTool: BoardTool = {
  id: 'shape',
  label: () => messages().board.tools.shape,
  icon: PiShapes,
  shortcut: 'r',
  cursor: 'crosshair',
  writes: true,
  onPointerDown(e) {
    shapeFrom = { world: e.world, screen: e.screen };
  },
  onPointerMove(e, ctx) {
    if (!shapeFrom) return;
    const box = dragBox(shapeFrom.world, e.world);
    ctx.setPreview(
      createElement(Rect, {
        x: box.x - box.width / 2,
        y: box.y - box.height / 2,
        width: box.width,
        height: box.height,
        stroke: PREVIEW_STROKE,
        strokeWidth: 1.5 / ctx.camera.zoom,
        dash: [6 / ctx.camera.zoom, 4 / ctx.camera.zoom],
        fill: 'rgba(37, 99, 235, 0.08)',
        listening: false,
      })
    );
  },
  onPointerUp(e, ctx) {
    const from = shapeFrom;
    shapeFrom = null;
    if (!from) return;
    const travelled = Math.hypot(e.screen.x - from.screen.x, e.screen.y - from.screen.y);
    const box =
      travelled < CLICK_DISTANCE
        ? { x: from.world.x, y: from.world.y, ...CLICK_SHAPE }
        : dragBox(from.world, e.world);
    const { id: _id, ...shape } = createShape(shapeKind, box.x, box.y, SHAPE_FILL);
    const id = add(ctx, 'shape', { ...shape, width: box.width, height: box.height });
    if (!id) {
      ctx.setPreview(null);
      return;
    }
    finish(ctx, id);
  },
};

/** Registers select, hand, text and shape; calling it again changes nothing. */
export function registerBuiltinBoardTools(): void {
  for (const tool of [selectTool, handTool, textTool, shapeTool]) registerBoardTool(tool);
}
