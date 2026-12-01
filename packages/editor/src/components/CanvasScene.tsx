// SPDX-License-Identifier: AGPL-3.0-only
/**
 * CanvasScene - the element scene of a page as Konva layer content.
 *
 * Renders the items of a `CanvasSceneModel` (the render layer). Snap guidelines and print guides
 * are the surface's: where they sit in the layer is part of its draw order. It never creates a
 * `<Stage>`: the surface around it (the page frame, an unbounded board) owns the stage, the
 * camera and everything that is not an element.
 */

import { useCanvasStore } from '../stores/CanvasStoreProvider.js';

import { CanvasRenderLayer } from './CanvasRenderLayer.js';

import type { BaseCanvasState } from '../configs/factory/baseTypes.js';
import type { CanvasSceneModel } from './useCanvasSceneModel.js';
import type { OptionalCanvasActions } from '../hooks/useCanvasElementHandlers.js';
import type { CanvasItem } from '../utils/canvasLayerManager.js';
import type { SnapTarget } from '../utils/snapping.js';

export interface SceneRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CanvasSceneProps<
  TState extends Record<string, unknown> & Partial<BaseCanvasState>,
  TActions extends OptionalCanvasActions,
> {
  model: CanvasSceneModel<TState, TActions>;
  /** The world rect that is drawn; null draws everything (page mode). */
  visibleRect: SceneRect | null;
  /** The page being drawn, from 1; see `RenderCtx.pageNumber`. */
  pageNumber?: number;
}

function intersects(a: SceneRect, b: SnapTarget): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

/**
 * The items that meet `rect`. An item whose geometry is not registered yet (it has not been drawn)
 * is kept: it has to render once for its position to be known.
 */
export function itemsInRect(
  items: CanvasItem[],
  rect: SceneRect | null,
  positions: Record<string, SnapTarget>
): CanvasItem[] {
  if (rect === null) return items;
  return items.filter((item) => {
    const box = positions[item.id];
    return !box || intersects(rect, box);
  });
}

export function CanvasScene<
  TState extends Record<string, unknown> & Partial<BaseCanvasState>,
  TActions extends OptionalCanvasActions,
>({ model, visibleRect, pageNumber }: CanvasSceneProps<TState, TActions>) {
  const store = useCanvasStore();
  const { setSnapLines, updateElementPosition } = store.getState();
  const renderList = itemsInRect(
    model.sortedRenderList,
    visibleRect,
    visibleRect === null ? {} : store.getState().elementPositions
  );
  const { handleSnapChange, getSnapTargets } = model.interactions;

  return (
    <CanvasRenderLayer
      sortedRenderList={renderList}
      canRotateSelection={model.canRotateSelection}
      config={model.config}
      state={model.drawnState}
      layout={model.layout}
      handlers={model.elementHandlers}
      getSnapTargets={getSnapTargets}
      registerGeometry={updateElementPosition}
      handleSnapChange={handleSnapChange}
      setSnapLines={setSnapLines}
      stageWidth={model.referenceWidth}
      stageHeight={model.referenceHeight}
      isFontAvailable={model.isFontAvailable}
      remoteSelections={model.remoteSelections}
      {...(pageNumber === undefined ? {} : { pageNumber })}
    />
  );
}
