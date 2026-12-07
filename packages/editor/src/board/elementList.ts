// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The element list of a board: every element as one named entry, for keyboard and screen-reader
 * users who cannot pick elements with a pointer. Pure: no React, no store.
 *
 * Order is reading order (top left to bottom right of where an element is, in rows of
 * `ROW_HEIGHT` world units), not z-order: on an unbounded board "what is in front" says little
 * about where to look, while "what is next to it" is how a sighted person scans. An element with
 * no known box sorts last, in z-order. Names are the canvas layer list's (`layerLabel`), except a
 * connector, which is named by its two ends ("Verbinder: Notiz A → Notiz B").
 */

import { messages } from '../i18n/catalogue.js';
import { findKindItem, hostElementKind } from '../utils/elementKinds.js';
import { isListedLayer, layerLabel, type LayerEntry } from '../utils/layerLabels.js';

import type { Rect } from './camera.js';
import type { CanvasItem } from '../utils/canvasLayerManager.js';

/** Elements whose tops are within this distance (world units) read as one row, left to right. */
export const ROW_HEIGHT = 80;

type State = Record<string, unknown>;

/** An entry of the list: the layer list's, plus the kind it names (the keyboard path filters on it). */
export interface BoardElementEntry extends LayerEntry {
  type: string;
}

/**
 * Where an element is, for ordering only, without a lookup by id (that would make the list
 * quadratic): a host kind's own bounds, else the instance's `x` / `y`, else the drawn box.
 */
function boxOf(item: CanvasItem, state: State, drawn: Readonly<Record<string, Rect>>): Rect | null {
  // An icon is a bare id: no data, no box.
  if (item.type === 'icon') return drawn[item.id] ?? null;
  const own = hostElementKind(item.type)?.bounds?.(item.data as never, state) ?? null;
  if (own && Number.isFinite(own.x) && Number.isFinite(own.y)) return own;
  const at = item.data as { x?: unknown; y?: unknown };
  if (typeof at.x === 'number' && typeof at.y === 'number') {
    return { x: at.x, y: at.y, width: 0, height: 0 };
  }
  return drawn[item.id] ?? null;
}

/** The name of the element `id` as the layer list gives it, or null if it is not in `state`. */
export function boardElementLabel(state: State, id: string): string | null {
  const item = findKindItem(state, id);
  return item ? layerLabel(item as CanvasItem, state) : null;
}

type ConnectorData = {
  from: { elementId?: string };
  to: { elementId?: string };
  label?: string;
};

function connectorLabel(data: ConnectorData, state: State): string {
  const t = messages().board.access;
  const end = (e: { elementId?: string }) =>
    (e.elementId ? boardElementLabel(state, e.elementId) : null) ?? t.connectorFreeEnd;
  const named = t.connectorBetween(end(data.from), end(data.to));
  return data.label?.trim() ? `${named} (${data.label.trim()})` : named;
}

/**
 * The entries of `renderList` (the stage's draw order, back to front) in reading order. `drawn`
 * supplies the box of an element the document cannot place (the canvas store's `elementPositions`).
 */
export function boardElementEntries(
  renderList: readonly CanvasItem[],
  state: State,
  drawn: Readonly<Record<string, Rect>> = {}
): BoardElementEntry[] {
  const rows = renderList
    .filter((item) => isListedLayer(item, state))
    .map((item, z) => {
      const box = boxOf(item, state, drawn);
      const label =
        item.type === 'connector'
          ? connectorLabel(item.data as unknown as ConnectorData, state)
          : layerLabel(item, state);
      return { id: item.id, label, type: item.type, z, box };
    });
  rows.sort((a, b) => {
    if (a.box && b.box) {
      const rowA = Math.floor(a.box.y / ROW_HEIGHT);
      const rowB = Math.floor(b.box.y / ROW_HEIGHT);
      return rowA - rowB || a.box.x - b.box.x || a.z - b.z;
    }
    if (a.box) return -1;
    if (b.box) return 1;
    return a.z - b.z;
  });
  return rows.map(({ id, label, type }) => ({ id, label, type }));
}
