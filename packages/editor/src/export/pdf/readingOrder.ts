// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The order a page is read in, from where its parts stand: a recursive XY cut. A set of boxes that
 * a vertical gap splits into columns is read column by column, left to right; a set that only a
 * horizontal gap splits is read band by band, top to bottom; each part is ordered the same way.
 * The column cut is tried first. A headline over both columns spans the gap, so it leaves no
 * column cut and is read first, in a band of its own; the bands below it that are all columns
 * side by side (lines of two columns level with each other) are joined again before they are
 * cut, so the columns are still read one after the other. A layout of rows side by side (a label
 * next to its value) is therefore read column by column too. What no gap splits is read by its
 * top edge, then its left edge. Boxes touching at an edge count as apart.
 *
 * Deterministic: ties go to the drawing order. A part without a box (it drew nothing that can be
 * measured) is read after everything else, in drawing order.
 */
import type { Rect } from './pdfGeometry.js';

/** The indices of `boxes` (one per part, in drawing order) in reading order. */
export function readingOrder(boxes: readonly (Rect | null)[]): number[] {
  const placed: number[] = [];
  const unplaced: number[] = [];
  boxes.forEach((box, index) => (box ? placed : unplaced).push(index));
  const at = (index: number): Rect => boxes[index]!;
  return [...order(placed, at), ...unplaced];
}

function order(indices: number[], at: (index: number) => Rect): number[] {
  if (indices.length <= 1) return indices;
  const columns = split(indices, at, 'x');
  if (columns.length > 1) return columns.flatMap((column) => order(column, at));
  const bands = split(indices, at, 'y');
  if (bands.length > 1) return joinColumnBands(bands, at).flatMap((band) => order(band, at));
  return [...indices].sort((a, b) => at(a).y0 - at(b).y0 || at(a).x0 - at(b).x0 || a - b);
}

/**
 * Neighbouring bands that are columns side by side, and stay so together, as one: the lines of
 * two columns that are level with each other are bands of their own, and read band by band they
 * would be read across the columns.
 */
function joinColumnBands(bands: number[][], at: (index: number) => Rect): number[][] {
  const columned = (part: number[]) => split(part, at, 'x').length > 1;
  const joined: number[][] = [];
  for (const band of bands) {
    const last = joined[joined.length - 1];
    if (last && columned(last) && columned(band) && columned([...last, ...band])) {
      last.push(...band);
    } else {
      joined.push([...band]);
    }
  }
  return joined;
}

/** `indices` in runs along `axis` that no box bridges, each run in drawing order. */
function split(indices: number[], at: (index: number) => Rect, axis: 'x' | 'y'): number[][] {
  const start = (index: number) => (axis === 'x' ? at(index).x0 : at(index).y0);
  const end = (index: number) => (axis === 'x' ? at(index).x1 : at(index).y1);
  const sorted = [...indices].sort((a, b) => start(a) - start(b) || a - b);
  const parts: number[][] = [];
  let reach = -Infinity;
  for (const index of sorted) {
    if (parts.length === 0 || start(index) >= reach) parts.push([]);
    parts[parts.length - 1]!.push(index);
    reach = Math.max(reach, end(index));
  }
  return parts.map((part) => part.sort((a, b) => a - b));
}
