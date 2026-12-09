// SPDX-License-Identifier: AGPL-3.0-only
/**
 * „Seitenelemente": jedes Element einer Seite als Eintrag in Lesereihenfolge,
 * für Screenreader und Tastatur neben der Fläche (WCAG 1.3.1, 2.1.1, 4.1.2).
 * Rein — kein React, kein Store.
 *
 * Die Reihenfolge ist die des getaggten PDFs (`export/pdf/readingOrder.ts`):
 * was ein Screenreader in der Liste hört, liest er im PDF in derselben Folge.
 * Hintergründe stehen am Ende, im PDF sind sie Artefakte. Jeder Eintrag nennt
 * Art und Inhalt bzw. Alt-Text (`elementName`), die ungefähre Lage („oben
 * links“) und ob es Hintergrund oder gesperrt ist.
 */

import { readingOrder } from '../export/pdf/readingOrder.js';
import { messages } from '../i18n/catalogue.js';

import { elementName, isListedLayer, type LayerEntry } from './layerLabels.js';
import { isLayerLocked } from './layerLock.js';
import { BACKGROUND_IMAGE_NODE_ID } from './printImageInfo.js';

import type { CanvasItem } from './canvasLayerManager.js';

/** Wo ein Element steht, in Seitenkoordinaten. */
export interface ElementBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

type Row = 'top' | 'middle' | 'bottom';
type Column = 'left' | 'center' | 'right';

function third<T>(at: number, size: number, [low, mid, high]: readonly [T, T, T]): T {
  if (at < size / 3) return low;
  return at > (size * 2) / 3 ? high : mid;
}

/** Die Lage der Box-Mitte in einem Raster von drei mal drei Feldern der Seite. */
export function pagePosition(box: ElementBox, page: { width: number; height: number }): string {
  const row = third<Row>(box.y + box.height / 2, page.height, ['top', 'middle', 'bottom']);
  const column = third<Column>(box.x + box.width / 2, page.width, ['left', 'center', 'right']);
  return messages().layers.position(row, column);
}

function isBackground(item: CanvasItem): boolean {
  return (
    item.type === 'element' &&
    (item.data.type === 'background' || item.id === BACKGROUND_IMAGE_NODE_ID)
  );
}

const usable = (box: ElementBox | null): box is ElementBox =>
  box !== null && [box.x, box.y, box.width, box.height].every(Number.isFinite);

/**
 * Die Einträge einer Seite in Lesereihenfolge. `renderList` ist die
 * Zeichenfolge der Bühne (hinten → vorn); bei Gleichstand gilt sie, wie im
 * PDF. `boxOf` sagt, wo ein Element steht (null: unbekannt — dann ohne Lage
 * und nach allem anderen).
 */
export function pageElementEntries(
  renderList: readonly CanvasItem[],
  state: Record<string, unknown>,
  boxOf: (item: CanvasItem) => ElementBox | null,
  page: { width: number; height: number }
): LayerEntry[] {
  const listed = renderList.filter((item) => isListedLayer(item, state));
  const content = listed.filter((item) => !isBackground(item));
  const backgrounds = listed.filter(isBackground);
  const boxes = content.map((item) => {
    const box = boxOf(item);
    return usable(box) ? box : null;
  });
  const order = readingOrder(
    boxes.map((box) =>
      box ? { x0: box.x, y0: box.y, x1: box.x + box.width, y1: box.y + box.height } : null
    )
  );
  const m = messages().layers;
  const entry = (item: CanvasItem, box: ElementBox | null, background: boolean): LayerEntry => {
    let label = elementName(item, state);
    // Der Hintergrund heisst schon so; ein Hintergrundfoto bekommt den Vermerk.
    if (background && label !== m.background) label = m.backgroundMark(label);
    else if (!background && box) label = m.placed(label, pagePosition(box, page));
    if (isLayerLocked(state, item.id)) label = m.locked(label);
    return { id: item.id, label };
  };
  return [
    ...order.map((at) => entry(content[at]!, boxes[at] ?? null, false)),
    ...backgrounds.map((item) => entry(item, null, true)),
  ];
}
