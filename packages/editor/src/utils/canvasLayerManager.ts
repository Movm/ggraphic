// SPDX-License-Identifier: AGPL-3.0-only
import { ELEMENT_KINDS, hostElementKinds, isBackKind, kindItem, kindList } from './elementKinds.js';

import type { AssetInstance } from './canvasAssets.js';
import type { CanvasItem } from './canvasItem.js';
import type { AdditionalText, CanvasElementConfig, FullCanvasConfig } from '../configs/types.js';
import type { ChartInstance } from './chartTypes.js';
import type { CircleBadgeInstance } from './circleBadgeUtils.js';
import type { FrameInstance } from './frameUtils.js';
import type { IllustrationInstance } from './illustrations/types.js';
import type { PillBadgeInstance } from './pillBadgeUtils.js';
import type { ShapeInstance } from './shapes.js';
import type { UserImageInstance } from './userImageUtils.js';

/**
 * Canvas Layer Manager - Utilities for managing layer ordering
 *
 * Handles the construction and manipulation of canvas element layers.
 * Elements are rendered in order: config elements, then the kinds of `ELEMENT_KINDS`.
 */

export type { CanvasItem };

interface StateWithFeatures {
  selectedIcons?: string[];
  shapeInstances?: ShapeInstance[];
  additionalTexts?: AdditionalText[];
  illustrationInstances?: IllustrationInstance[];
  assetInstances?: AssetInstance[];
  frameInstances?: FrameInstance[];
  circleBadgeInstances?: CircleBadgeInstance[];
  pillBadgeInstances?: PillBadgeInstance[];
  userImageInstances?: UserImageInstance[];
  chartInstances?: ChartInstance[];
}

/**
 * Build flat list of all canvas items in default order
 *
 * Default order: the config elements (sorted by their `order` property), then
 * the host's kinds (`registerElementKind`), then every kind in the order of
 * `ELEMENT_KINDS`.
 */
export function buildCanvasItems<
  TState extends StateWithFeatures = StateWithFeatures,
  TActions = Record<string, unknown>,
>(config: FullCanvasConfig<TState, TActions>, state: TState): CanvasItem[] {
  const items: CanvasItem[] = [];

  // 1. Config Elements (sorted by order property)
  const sortedConfigElements = [...config.elements].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  // Widen TState parameter for the union: CanvasElementConfig<TState> is invariant
  // in TState, but the consumer (memo'd GenericCanvasElement) re-infers TState from
  // the state prop, so widening here is safe.
  sortedConfigElements.forEach((el) =>
    items.push({ id: el.id, type: 'element', data: el as CanvasElementConfig })
  );

  // 2. The host's kinds in registration order, then every core kind in the
  // order `ELEMENT_KINDS` lists them.
  for (const { kind, stateKey } of [...hostElementKinds(), ...ELEMENT_KINDS]) {
    for (const entry of kindList(state, stateKey)) items.push(kindItem(kind, entry));
  }

  return items;
}

/**
 * A config element that declares a negative `order` is a background plane: the
 * solid colour, the photo over it, the contrast scrim. It says "behind
 * everything" in the only vocabulary the config has.
 */
function isBackgroundPlane(item: CanvasItem): boolean {
  return item.type === 'element' && (item.data.order ?? 0) < 0;
}

/**
 * Sort items by layerOrder array
 *
 * Items in layerOrder are rendered in that order.
 * Items not in layerOrder keep their default position: user-added ones are
 * appended on top, background planes go to the back.
 */
export function buildSortedRenderList(items: CanvasItem[], layerOrder: string[]): CanvasItem[] {
  const pendingItems = [...items];
  const result: CanvasItem[] = [];

  // 1. Add items that are in layerOrder, in that order
  layerOrder.forEach((id) => {
    const idx = pendingItems.findIndex((item) => item.id === id);
    if (idx !== -1) {
      result.push(pendingItems[idx]);
      pendingItems.splice(idx, 1);
    }
  });

  // 2. What is left is untracked, and there are two reasons for that. A shape
  //    the user just added belongs on top — appending is right. A background
  //    plane the template gained AFTER this layerOrder was saved does not:
  //    appending would paint a full-bleed rect over the finished sharepic and
  //    the document would open as a solid colour. So those go to the front, in
  //    their declared order, and everything else keeps appending.
  const behind = pendingItems.filter(isBackgroundPlane);
  behind.sort((a, b) => {
    const ao = a.type === 'element' ? (a.data.order ?? 0) : 0;
    const bo = b.type === 'element' ? (b.data.order ?? 0) : 0;
    return ao - bo;
  });
  // A new item of a `layer: 'back'` kind goes above the ones of such kinds already at the back.
  const isBack = (item: CanvasItem) => item.type !== 'element' && isBackKind(item.type);
  const fresh = pendingItems.filter((item) => !isBackgroundPlane(item));
  const newBack = fresh.filter(isBack);
  const onTop = fresh.filter((item) => !isBack(item));
  let run = 0;
  while (run < result.length && isBack(result[run]!)) run++;
  result.splice(run, 0, ...newBack);

  return [...behind, ...result, ...onTop];
}

export type LayerStep = 'front' | 'forward' | 'backward' | 'back';

/**
 * Wohin `id` mit diesem Schritt in der Zeichenfolge rückt (hinten → vorn).
 * Unter die Hintergrund-Ebenen am Anfang der Liste geht es nicht: dort
 * verschwand ein Element bisher hinter der vollflächigen Farbe.
 */
function layerTarget(ids: readonly string[], id: string, step: LayerStep, floor: number) {
  const from = ids.indexOf(id);
  if (from === -1) return null;
  const min = Math.min(floor, from);
  const max = ids.length - 1;
  const to =
    step === 'front'
      ? max
      : step === 'back'
        ? min
        : step === 'forward'
          ? Math.min(from + 1, max)
          : Math.max(from - 1, min);
  return { from, to };
}

/** Wie viele Hintergrund-Ebenen zuunterst liegen. */
export function backgroundFloor(items: readonly CanvasItem[]): number {
  let floor = 0;
  while (floor < items.length && isBackgroundPlane(items[floor]!)) floor++;
  return floor;
}

/** Die Zeichenfolge nach dem Schritt; unverändert, wenn er nichts bewegt. */
export function moveLayerTo(items: readonly CanvasItem[], id: string, step: LayerStep): string[] {
  const ids = items.map((item) => item.id);
  const target = layerTarget(ids, id, step, backgroundFloor(items));
  if (!target || target.from === target.to) return ids;
  ids.splice(target.from, 1);
  ids.splice(target.to, 0, id);
  return ids;
}

export function canMoveLayer(items: readonly CanvasItem[], id: string, step: LayerStep): boolean {
  const target = layerTarget(
    items.map((item) => item.id),
    id,
    step,
    backgroundFloor(items)
  );
  return target !== null && target.from !== target.to;
}

/**
 * An action that inserts an element writes only its own list, never `layerOrder`, so the new item
 * stays untracked and `buildSortedRenderList` draws it among the other untracked ones in per-kind
 * order: a new icon (first kind) landed under an older chart (last kind). Wrapped around an
 * action's state update, this puts every item that update introduces on top of the page: the new
 * `layerOrder` is the render order of `prev` (materialized when it was empty, as `moveLayerTo`
 * does) followed by the new ids.
 *
 * Template elements are not inserts and stay where the config puts them. An update that already
 * wrote a different `layerOrder` (a duplicate placed above its original) is left alone.
 */
export function withInsertsOnTop<
  TState extends StateWithFeatures & { layerOrder?: string[] },
  TActions = Record<string, unknown>,
>(config: FullCanvasConfig<TState, TActions>, prev: TState, next: TState): TState {
  if (next === prev || next.layerOrder !== prev.layerOrder) return next;
  const added = insertedItemIds(config, prev, next);
  if (added.length === 0) return next;
  const order = buildSortedRenderList(buildCanvasItems(config, prev), prev.layerOrder ?? []).map(
    (item) => item.id
  );
  // What the update inserted is placed by `buildSortedRenderList`: on top, a back kind at the back.
  const items = buildCanvasItems(config, next);
  const kinds = new Map(items.map((item) => [item.id, item]));
  const onTop = added.filter((id) => {
    const item = kinds.get(id);
    return !(item && item.type !== 'element' && isBackKind(item.type));
  });
  const layerOrder = buildSortedRenderList(items, [...order, ...onTop]).map((item) => item.id);
  return { ...next, layerOrder };
}

/** The items `next` has and `prev` has not, template elements aside: what an update inserted. */
export function insertedItemIds<
  TState extends StateWithFeatures & { layerOrder?: string[] },
  TActions = Record<string, unknown>,
>(config: FullCanvasConfig<TState, TActions>, prev: TState, next: TState): string[] {
  if (next === prev) return [];
  const known = new Set(buildCanvasItems(config, prev).map((item) => item.id));
  return buildCanvasItems(config, next)
    .filter((item) => item.type !== 'element' && !known.has(item.id))
    .map((item) => item.id);
}
