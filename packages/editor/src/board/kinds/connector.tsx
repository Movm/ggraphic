// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The connector: an arrow between two ends on a board, each bound to an element or free. A host
 * element kind (`registerElementKind`) the editor ships, brand-neutral, with the `connector` tool
 * that draws it. `registerConnectorKind` puts the kind, its renderer and the tool in their
 * registries; the `whiteboard` page config (`../whiteboardConfig.ts`) carries the list under
 * `connectors` and supplies the actions.
 *
 * Derived is not stored: the route is computed at every render (`routeConnector`) from the
 * current boxes of the bound elements, so moving an element writes only that element.
 * `lastPoint` of a bound end is written when the connector is made (and when an end is bound
 * again), and is where the end is drawn once its element is gone. A connector is never itself a
 * valid end, nor is a pen stroke. Deleting an element deletes the connectors bound to it in the
 * same history step (`dependents`).
 */

import { createElement, useEffect, type ReactElement } from 'react';
import { Circle, Group, Line, Rect as KonvaRect, Text } from 'react-konva';
import { PiArrowUpRight } from 'react-icons/pi';

import { BOARD_COLORS } from '../boardColors.js';
import { useBoardFontFamily } from '../boardFont.js';
import { stateItemBounds } from '../contentBounds.js';
import { polylineBounds, routeConnector, type ConnectorSide } from '../routeConnector.js';
import { kindActionArgs } from '../kindActions.js';
import { registerBoardTool, type BoardTool } from '../tools.js';
import { withoutLayer } from '../../configs/factory/actionFactories.js';
import { useIsItemLocked } from '../../components/canvasItemLock.js';
import {
  createSelectableWrapper,
  registerKindRenderers,
  type RenderCtx,
} from '../../components/kindRenderers.js';
import { useCanvasStoreSelector } from '../../stores/CanvasStoreProvider.js';
import { messages } from '../../i18n/messages.js';
import { findKindItem, hostElementKind, registerElementKind } from '../../utils/elementKinds.js';

import type { Point, Rect } from '../camera.js';
import type { BoardPointerEvent, BoardToolContext } from '../tools.js';

export type { ConnectorSide };

/** Where the connectors of a page are stored (F0). */
export const CONNECTOR_STATE_KEY = 'connectors';

/**
 * One end: bound to an element (`side` null: the side facing the other end; `lastPoint`: where
 * the end was when it was bound, drawn if the element is gone) or a free point (F0).
 */
export type ConnectorEnd =
  | { elementId: string; side: ConnectorSide | null; lastPoint: [number, number] }
  | { point: [number, number] };

export type ConnectorHead = 'none' | 'arrow' | 'circle';

export interface Connector {
  id: string;
  from: ConnectorEnd;
  to: ConnectorEnd;
  routing: 'straight' | 'elbow';
  heads: [ConnectorHead, ConnectorHead];
  color: string;
  width: number;
  dash: boolean;
  label: string;
}

const CONNECTOR_WIDTH = 3;
/** A press that moves less than this many screen px, and starts and ends on free ground, adds nothing. */
const MIN_DRAG_PX = 4;
const HEAD_MIN = 10;
const LABEL_BOX = 160;
const LABEL_SIZE = 16;

/** The kinds a connector can never be bound to. */
const NOT_A_TARGET = new Set(['connector', 'penStroke', 'boardSection']);

const bound = (end: ConnectorEnd): end is Extract<ConnectorEnd, { elementId: string }> =>
  'elementId' in end;

/** The ids of the elements a connector is bound to. */
function boundIds(c: Connector): string[] {
  return [c.from, c.to].flatMap((end) => (bound(end) ? [end.elementId] : []));
}

/**
 * The route of `c` now. `rectOf` gives the current box of a bound element, or null when it is
 * gone (or not drawn yet): that end is then drawn at its `lastPoint`. Never throws.
 */
export function connectorRoute(c: Connector, rectOf: (id: string) => Rect | null): number[] {
  const end = (e: ConnectorEnd): { at: Rect | Point; side: ConnectorSide | null } => {
    if (!bound(e)) return { at: { x: e.point[0], y: e.point[1] }, side: null };
    const rect = rectOf(e.elementId);
    return rect
      ? { at: rect, side: e.side }
      : { at: { x: e.lastPoint[0], y: e.lastPoint[1] }, side: null };
  };
  const from = end(c.from);
  const to = end(c.to);
  return routeConnector(from.at, to.at, { fromSide: from.side, toSide: to.side }, c.routing);
}

/**
 * How far the drawn connector reaches past its route: half the stroke, or the size of a head if
 * it has one, so culling never clips a head.
 */
function reach(c: Connector): number {
  return Math.max(c.width / 2, c.heads.some((h) => h !== 'none') ? headSize(c.width) : 0);
}

/** The bounds of the route of `c` now plus its reach: the selection and culling box. */
export function connectorBounds(c: Connector, rectOf: (id: string) => Rect | null): Rect {
  return polylineBounds(connectorRoute(c, rectOf), reach(c));
}

type Setter<S> = (partial: Partial<S> | ((prev: S) => S)) => void;

/** The page actions of the kind: update by id and remove (connectors are added by the tool). */
export function createConnectorActions<S extends { connectors: Connector[] }>(
  getState: () => S,
  setState: Setter<S>,
  saveToHistory: (state: S) => void,
  debouncedSaveToHistory: (state: S) => void
) {
  return {
    updateConnector: (id: string, patch: Partial<Connector>) => {
      setState((prev) => ({
        ...prev,
        connectors: prev.connectors.map((c) => (c.id === id ? { ...c, ...patch } : c)),
      }));
      debouncedSaveToHistory(getState());
    },
    removeConnector: (id: string) => {
      setState((prev) =>
        withoutLayer({ ...prev, connectors: prev.connectors.filter((c) => c.id !== id) }, id)
      );
      saveToHistory(getState());
    },
  };
}

/** Is `id` an element a connector may bind to (it exists, and is no connector or pen stroke)? */
function validTarget(state: object, id: string): boolean {
  const item = findKindItem(state, id);
  return item !== null && !NOT_A_TARGET.has(item.type);
}

const headSize = (width: number) => Math.max(HEAD_MIN, width * 4);

/** The head at `tip`, the line arriving from `from`. */
function Head({
  kind,
  tip,
  from,
  color,
  width,
}: {
  kind: ConnectorHead;
  tip: Point;
  from: Point;
  color: string;
  width: number;
}) {
  if (kind === 'none') return null;
  if (kind === 'circle') {
    return <Circle x={tip.x} y={tip.y} radius={Math.max(4, width * 1.5)} fill={color} />;
  }
  const dx = tip.x - from.x;
  const dy = tip.y - from.y;
  const len = Math.hypot(dx, dy);
  if (len === 0) return null;
  const size = headSize(width);
  const ux = dx / len;
  const uy = dy / len;
  const bx = tip.x - ux * size;
  const by = tip.y - uy * size;
  return (
    <Line
      points={[
        tip.x,
        tip.y,
        bx - uy * size * 0.5,
        by + ux * size * 0.5,
        bx + uy * size * 0.5,
        by - ux * size * 0.5,
      ]}
      closed
      fill={color}
      stroke={color}
      strokeWidth={1}
      lineJoin="round"
    />
  );
}

/** The point halfway along a flat polyline. */
function halfway(points: readonly number[]): Point {
  let total = 0;
  for (let i = 2; i < points.length; i += 2) {
    total += Math.hypot(points[i]! - points[i - 2]!, points[i + 1]! - points[i - 1]!);
  }
  let left = total / 2;
  for (let i = 2; i < points.length; i += 2) {
    const seg = Math.hypot(points[i]! - points[i - 2]!, points[i + 1]! - points[i - 1]!);
    if (left <= seg && seg > 0) {
      const t = left / seg;
      return {
        x: points[i - 2]! + (points[i]! - points[i - 2]!) * t,
        y: points[i - 1]! + (points[i + 1]! - points[i - 1]!) * t,
      };
    }
    left -= seg;
  }
  return { x: points[0] ?? 0, y: points[1] ?? 0 };
}

interface NodeProps {
  connector: Connector;
  /** Which bound ends still have their element in the document. */
  live: [boolean, boolean];
  selected: boolean;
  onSelect: () => void;
  onGeometry: (id: string, x: number, y: number, w: number, h: number) => void;
}

function ConnectorNode({ connector, live, selected, onSelect, onGeometry }: NodeProps) {
  const locked = useIsItemLocked();
  const fontFamily = useBoardFontFamily();
  // Known gap: these boxes are where the elements were last DRAWN. An element a peer moves while
  // this connector is culled leaves the connector's own box stale until it is drawn again, so a
  // connector whose ends both moved into view from off-screen can stay culled. Accepted.
  // Not switched to document bounds (`bounds` below): the drawn box follows a drag live, the
  // document only changes on drop. The content bounds, fit and export read the document.
  // The boxes the elements were last drawn at: a moved element re-draws the connector, and
  // nothing about the connector is written.
  const fromBox = useCanvasStoreSelector((s) =>
    bound(connector.from) && live[0] ? s.elementPositions[connector.from.elementId] : undefined
  );
  const toBox = useCanvasStoreSelector((s) =>
    bound(connector.to) && live[1] ? s.elementPositions[connector.to.elementId] : undefined
  );
  const route = connectorRoute(connector, (id) =>
    bound(connector.from) && connector.from.elementId === id
      ? (fromBox ?? null)
      : bound(connector.to) && connector.to.elementId === id
        ? (toBox ?? null)
        : null
  );
  const box = polylineBounds(route, reach(connector));

  useEffect(() => {
    onGeometry(connector.id, box.x, box.y, box.width, box.height);
  }, [onGeometry, connector.id, box.x, box.y, box.width, box.height]);

  const n = route.length;
  const mid = halfway(route);
  return (
    <Group id={connector.id} onMouseDown={locked ? undefined : onSelect} onTouchStart={onSelect}>
      {selected && (
        <Line
          points={route}
          stroke={BOARD_COLORS.previewStroke}
          strokeWidth={connector.width + 6}
          opacity={0.35}
          lineCap="round"
          lineJoin="round"
          listening={false}
        />
      )}
      <Line
        points={route}
        stroke={connector.color}
        strokeWidth={connector.width}
        dash={connector.dash ? [connector.width * 3, connector.width * 2] : []}
        lineCap="round"
        lineJoin="round"
        hitStrokeWidth={Math.max(connector.width, 16)}
      />
      {n >= 4 && (
        <>
          <Head
            kind={connector.heads[0]}
            tip={{ x: route[0]!, y: route[1]! }}
            from={{ x: route[2]!, y: route[3]! }}
            color={connector.color}
            width={connector.width}
          />
          <Head
            kind={connector.heads[1]}
            tip={{ x: route[n - 2]!, y: route[n - 1]! }}
            from={{ x: route[n - 4]!, y: route[n - 3]! }}
            color={connector.color}
            width={connector.width}
          />
        </>
      )}
      {connector.label !== '' && (
        <Text
          x={mid.x - LABEL_BOX / 2}
          y={mid.y - LABEL_SIZE * 1.5}
          width={LABEL_BOX}
          align="center"
          text={connector.label}
          fontSize={LABEL_SIZE}
          fontFamily={fontFamily}
          fill={BOARD_COLORS.ink}
          listening={false}
        />
      )}
    </Group>
  );
}

const SelectableConnector = createSelectableWrapper(ConnectorNode);

function renderConnector(item: { id: string; data: Connector }, ctx: RenderCtx) {
  const { handlers } = ctx;
  const c = item.data;
  const live: [boolean, boolean] = [
    bound(c.from) && validTarget(ctx.state, c.from.elementId),
    bound(c.to) && validTarget(ctx.state, c.to.elementId),
  ];
  return (
    <SelectableConnector
      key={item.id}
      elementId={item.id}
      connector={c}
      live={live}
      onSelect={() => handlers.handleElementSelect(item.id)}
      onGeometry={ctx.registerGeometry}
    />
  );
}

// ── the tool ──────────────────────────────────────────────────────────────────────────────────

/** A pointer-down end: an element under the pointer, or a free point. */
type Pending = { elementId: string } | { point: Point };

let start: Pending | null = null;
let startWorld: Point | null = null;

/** The element under the pointer that a connector may bind to, with its box; else null. */
function targetAt(e: BoardPointerEvent, ctx: BoardToolContext): { id: string; rect: Rect } | null {
  const id = e.targetId;
  if (!id) return null;
  const kind = ctx.elementKind(id);
  if (kind === null || NOT_A_TARGET.has(kind)) return null;
  const rect = ctx.elementBounds(id);
  return rect ? { id, rect } : null;
}

/** Where a pending end is now; null for an element whose box is unknown. */
const atOf = (p: Pending, ctx: BoardToolContext): Rect | Point | null =>
  'elementId' in p ? ctx.elementBounds(p.elementId) : p.point;

function endOf(p: Pending, route: number[], isStart: boolean): ConnectorEnd {
  const n = route.length;
  const lastPoint: [number, number] = isStart
    ? [route[0]!, route[1]!]
    : [route[n - 2]!, route[n - 1]!];
  return 'elementId' in p
    ? { elementId: p.elementId, side: null, lastPoint }
    : { point: [p.point.x, p.point.y] };
}

/** The straight route between two pending ends; null if an element's box is not known. */
function pendingRoute(from: Pending, to: Pending, ctx: BoardToolContext): number[] | null {
  const a = atOf(from, ctx);
  const b = atOf(to, ctx);
  return a && b ? routeConnector(a, b, { fromSide: null, toSide: null }, 'straight') : null;
}

function showPreview(ctx: BoardToolContext, from: Pending, to: Pending, hover: Rect | null) {
  const zoom = ctx.camera.zoom;
  const route = pendingRoute(from, to, ctx);
  if (!route) return;
  const children: ReactElement[] = [
    createElement(Line, {
      key: 'line',
      points: route,
      stroke: BOARD_COLORS.previewStroke,
      strokeWidth: CONNECTOR_WIDTH,
      dash: [6 / zoom, 4 / zoom],
      listening: false,
    }),
  ];
  const targets: [string, Rect | null][] = [
    ['hover', hover],
    ['start', 'elementId' in from ? ctx.elementBounds(from.elementId) : null],
  ];
  targets.forEach(([name, rect]) => {
    if (!rect) return;
    children.push(
      createElement(KonvaRect, {
        key: `target-${name}`,
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
        stroke: BOARD_COLORS.previewStroke,
        strokeWidth: 2 / zoom,
        fill: BOARD_COLORS.previewFill,
        listening: false,
      })
    );
  });
  ctx.setPreview(createElement(Group, { listening: false }, children));
}

const pendingAt = (e: BoardPointerEvent, ctx: BoardToolContext): Pending => {
  const hit = targetAt(e, ctx);
  return hit ? { elementId: hit.id } : { point: e.world };
};

/** Is `kind` one a connector may bind to (the keyboard path offers only these)? */
export function isConnectorTarget(kind: string): boolean {
  return !NOT_A_TARGET.has(kind);
}

/**
 * The connector from the element `from` to the element `to`, as `ctx.addElement('connector', …)`
 * takes it: the same one the tool makes, for a caller that has no pointer. The boxes are where the
 * two elements are now; null if the two are the same element.
 */
export function connectorBetween(
  from: { id: string; rect: Rect },
  to: { id: string; rect: Rect }
): Omit<Connector, 'id'> | null {
  if (from.id === to.id) return null;
  const route = routeConnector(from.rect, to.rect, { fromSide: null, toSide: null }, 'straight');
  return {
    from: endOf({ elementId: from.id }, route, true),
    to: endOf({ elementId: to.id }, route, false),
    routing: 'straight',
    heads: ['none', 'arrow'],
    color: BOARD_COLORS.ink,
    width: CONNECTOR_WIDTH,
    dash: false,
    label: '',
  };
}

/**
 * The `connector` tool: drag from an element (or from free ground) to an element (or free
 * ground). An end that lands on an element binds to it, and the elements a drag can bind to are
 * highlighted while it runs; a free end is a point. One connector is written on pointer up.
 */
export const connectorTool: BoardTool = {
  id: 'connector',
  label: () => messages().board.tools.connector,
  icon: PiArrowUpRight,
  shortcut: 'c',
  cursor: 'crosshair',
  writes: true,
  onPointerDown(e: BoardPointerEvent, ctx: BoardToolContext) {
    start = pendingAt(e, ctx);
    startWorld = e.world;
  },
  onPointerMove(e: BoardPointerEvent, ctx: BoardToolContext) {
    if (!start) return;
    const hit = targetAt(e, ctx);
    const to: Pending = hit ? { elementId: hit.id } : { point: e.world };
    showPreview(ctx, start, to, hit?.rect ?? null);
  },
  onPointerUp(e: BoardPointerEvent, ctx: BoardToolContext) {
    const from = start;
    const origin = startWorld;
    start = null;
    startWorld = null;
    ctx.setPreview(null);
    if (!from || !origin) return;
    const to = pendingAt(e, ctx);
    if ('elementId' in from && 'elementId' in to && from.elementId === to.elementId) return;
    if (
      !('elementId' in from) &&
      !('elementId' in to) &&
      Math.hypot(e.world.x - origin.x, e.world.y - origin.y) * ctx.camera.zoom < MIN_DRAG_PX
    )
      return;
    // An element whose box vanished during the drag writes nothing.
    const route = pendingRoute(from, to, ctx);
    if (!route) return;
    // The tool stays armed: the next drag makes the next connector.
    ctx.addElement('connector', {
      from: endOf(from, route, true),
      to: endOf(to, route, false),
      routing: 'straight',
      heads: ['none', 'arrow'],
      color: BOARD_COLORS.ink,
      width: CONNECTOR_WIDTH,
      dash: false,
      label: '',
    });
  },
  onPointerCancel(_e: BoardPointerEvent, ctx: BoardToolContext) {
    start = null;
    startWorld = null;
    ctx.setPreview(null);
  },
};

/** A point end moves with a move of the connector; a bound end stays with its element. */
function movedEnds(c: Connector, delta: Point): Partial<Connector> {
  const move = (e: ConnectorEnd): ConnectorEnd =>
    bound(e) ? e : { point: [e.point[0] + delta.x, e.point[1] + delta.y] };
  const patch: Partial<Connector> = {};
  if (!bound(c.from)) patch.from = move(c.from);
  if (!bound(c.to)) patch.to = move(c.to);
  return patch;
}

/**
 * Registers the kind, its renderer and the `connector` tool; calling it again changes nothing.
 * Run it before the first document load: a kind registered later has its list neither lifted
 * nor persisted by pages opened before.
 */
export function registerConnectorKind(): void {
  if (hostElementKind('connector')) return;
  registerElementKind({
    kind: 'connector',
    stateKey: CONNECTOR_STATE_KEY,
    actions: { update: 'updateConnector', remove: 'removeConnector' },
    createActions: (...args) =>
      createConnectorActions(...kindActionArgs<{ connectors: Connector[] }>(...args)),
    // The route from the bound elements' document bounds, so a culled end still counts.
    bounds: (c, state) => connectorBounds(c, (id) => stateItemBounds(state, id)),
    name: () => messages().board.connector,
    layerContent: (c) => c.label.trim(),
    dependents: (state, removed) =>
      ((state as { connectors?: Connector[] }).connectors ?? [])
        .filter((c) => boundIds(c).some((id) => removed.has(id)))
        .map((c) => c.id),
    duplicate: (c, id, offset) => ({ ...c, ...movedEnds(c, offset), id }),
    orient: (patch, c) => (patch.translate ? movedEnds(c, patch.translate) : {}),
    nudge: (c, delta) => movedEnds(c, delta),
    describe: (c) => `connector${c.label ? ` "${c.label}"` : ''}`,
  });
  registerKindRenderers({ connector: renderConnector });
  registerBoardTool(connectorTool);
}
