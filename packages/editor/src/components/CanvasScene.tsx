// SPDX-License-Identifier: AGPL-3.0-only
/**
 * CanvasScene - the element scene of a page as Konva layer content.
 *
 * Renders the items of a `CanvasSceneModel` (the render layer). Snap guidelines and print guides
 * are the surface's: where they sit in the layer is part of its draw order. It never creates a
 * `<Stage>`: the surface around it (the page frame, an unbounded board) owns the stage, the
 * camera and everything that is not an element.
 */

import { useCanvasStore, useCanvasStoreSelector } from '../stores/CanvasStoreProvider.js';

import { cullItems } from '../board/cull.js';

import { CanvasRenderLayer } from './CanvasRenderLayer.js';

import type { BaseCanvasState } from '../configs/factory/baseTypes.js';
import type { CanvasSceneModel } from './useCanvasSceneModel.js';
import type { OptionalCanvasActions } from '../hooks/useCanvasElementHandlers.js';
import type { Rect } from '../utils/coverFit.js';

export interface CanvasSceneProps<
  TState extends Record<string, unknown> & Partial<BaseCanvasState>,
  TActions extends OptionalCanvasActions,
> {
  model: CanvasSceneModel<TState, TActions>;
  /** The world rect that is drawn; null draws everything (page mode). */
  visibleRect: Rect | null;
  /** The page being drawn, from 1; see `RenderCtx.pageNumber`. */
  pageNumber?: number;
}

export function CanvasScene<
  TState extends Record<string, unknown> & Partial<BaseCanvasState>,
  TActions extends OptionalCanvasActions,
>({ model, visibleRect, pageNumber }: CanvasSceneProps<TState, TActions>) {
  const store = useCanvasStore();
  const { setSnapLines, updateElementPosition } = store.getState();
  // Culling reads where items were last drawn, so a culling scene follows the positions; a page
  // (no `visibleRect`) draws everything and must not re-render on every drag step.
  const positions = useCanvasStoreSelector((s) =>
    visibleRect === null ? null : s.elementPositions
  );
  const renderList =
    visibleRect === null
      ? model.sortedRenderList
      : cullItems(model.sortedRenderList, (item) => positions?.[item.id] ?? null, visibleRect, 0);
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
