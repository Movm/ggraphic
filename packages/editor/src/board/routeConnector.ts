// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The route of a connector: a polyline in world units from one end to the other. Pure and
 * derived: it is computed at every render from the current rectangles of the bound elements and
 * never stored (a moved element writes only itself).
 */

import type { Point, Rect } from './camera.js';

export type ConnectorSide = 'top' | 'right' | 'bottom' | 'left';

/** How far an elbow leaves a side that faces away from the other end (world units). */
const ELBOW_GAP = 24;

const isRect = (end: Rect | Point): end is Rect => 'width' in end;
const centreOf = (end: Rect | Point): Point =>
  isRect(end) ? { x: end.x + end.width / 2, y: end.y + end.height / 2 } : end;

/** The side of `end` that faces `towards` (the dominant axis of the offset between them). */
function facing(end: Rect | Point, towards: Point): ConnectorSide {
  const c = centreOf(end);
  const dx = towards.x - c.x;
  const dy = towards.y - c.y;
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? 'right' : 'left';
  return dy >= 0 ? 'bottom' : 'top';
}

function anchor(end: Rect | Point, side: ConnectorSide): Point {
  if (!isRect(end)) return end;
  switch (side) {
    case 'right':
      return { x: end.x + end.width, y: end.y + end.height / 2 };
    case 'left':
      return { x: end.x, y: end.y + end.height / 2 };
    case 'top':
      return { x: end.x + end.width / 2, y: end.y };
    default:
      return { x: end.x + end.width / 2, y: end.y + end.height };
  }
}

const horizontal = (side: ConnectorSide) => side === 'left' || side === 'right';

/** The coordinate on the shared axis where an elbow turns, for two sides on the same axis. */
function turn(a: number, b: number, fromSide: ConnectorSide, toSide: ConnectorSide): number {
  if (fromSide === toSide) {
    return fromSide === 'right' || fromSide === 'bottom'
      ? Math.max(a, b) + ELBOW_GAP
      : Math.min(a, b) - ELBOW_GAP;
  }
  return (a + b) / 2;
}

/**
 * The polyline from `from` to `to` as flat `[x0, y0, x1, y1, …]`. A rectangle end is left through
 * the given side (`null`: the side facing the other end) at the middle of that side; a point end
 * is the point itself. `elbow` uses right angles only.
 */
export function routeConnector(
  from: Rect | Point,
  to: Rect | Point,
  ends: { fromSide: ConnectorSide | null; toSide: ConnectorSide | null },
  routing: 'straight' | 'elbow'
): number[] {
  const fromSide = ends.fromSide ?? facing(from, centreOf(to));
  const toSide = ends.toSide ?? facing(to, centreOf(from));
  const a = anchor(from, fromSide);
  const b = anchor(to, toSide);
  if (routing === 'straight') return [a.x, a.y, b.x, b.y];

  if (horizontal(fromSide) && horizontal(toSide)) {
    const x = turn(a.x, b.x, fromSide, toSide);
    return [a.x, a.y, x, a.y, x, b.y, b.x, b.y];
  }
  if (!horizontal(fromSide) && !horizontal(toSide)) {
    const y = turn(a.y, b.y, fromSide, toSide);
    return [a.x, a.y, a.x, y, b.x, y, b.x, b.y];
  }
  // One horizontal and one vertical side: a single corner.
  return horizontal(fromSide) ? [a.x, a.y, b.x, a.y, b.x, b.y] : [a.x, a.y, a.x, b.y, b.x, b.y];
}

/** The box of a flat polyline grown by `margin` on every side; a zero box at the origin if empty. */
export function polylineBounds(points: readonly number[], margin: number): Rect {
  if (points.length < 2) return { x: 0, y: 0, width: 0, height: 0 };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < points.length; i += 2) {
    minX = Math.min(minX, points[i]!);
    maxX = Math.max(maxX, points[i]!);
    minY = Math.min(minY, points[i + 1]!);
    maxY = Math.max(maxY, points[i + 1]!);
  }
  return {
    x: minX - margin,
    y: minY - margin,
    width: maxX - minX + 2 * margin,
    height: maxY - minY + 2 * margin,
  };
}
