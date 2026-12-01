// SPDX-License-Identifier: AGPL-3.0-only
/**
 * CanvasScene - the element scene of a page as Konva layer content.
 *
 * Renders the items of a `CanvasSceneModel` (the render layer). Snap guidelines and print guides
 * are the surface's: where they sit in the layer is part of its draw order. It never creates a
 * `<Stage>`: the surface around it (the page frame, an unbounded board) owns the stage, the
 * camera and everything that is not an element.
 */

import { useEffect, useMemo, useRef } from 'react';

import { useCanvasStore, useCanvasStoreSelector } from '../stores/CanvasStoreProvider.js';

import { stateItemBounds } from '../board/contentBounds.js';
import { cullItems } from '../board/cull.js';

import { CanvasRenderLayer } from './CanvasRenderLayer.js';

import type { BaseCanvasState } from '../configs/factory/baseTypes.js';
import type { CanvasSceneModel } from './useCanvasSceneModel.js';
import type { OptionalCanvasActions } from '../hooks/useCanvasElementHandlers.js';
import type { Rect } from '../utils/coverFit.js';

/**
 * The previous array while its items are the same objects in the same order: a camera move that
 * leaves the visible set unchanged culls into a new array, which must not wake the layer.
 */
function useStableList<T extends { id: string }>(list: T[]): T[] {
  const previous = useRef(list);
  const last = previous.current;
  if (last !== list) {
    const same = last.length === list.length && last.every((item, i) => item === list[i]);
    if (!same) previous.current = list;
  }
  return previous.current;
}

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
  const { setSnapLines, updateElementPosition, removeElementPosition } = store.getState();
  // Culling reads where items were last drawn, falling back to the document for an item that was
  // never drawn (a fresh client): only a truly unknown one is kept. So a culling scene follows the
  // positions; a page (no `visibleRect`) draws everything and must not re-render on every drag step.
  const positions = useCanvasStoreSelector((s) =>
    visibleRect === null ? null : s.elementPositions
  );
  // The document's answer per item, worked out once per state (an item is asked for until it is drawn).
  const documentBounds = useMemo(() => {
    const cache = new Map<string, Rect | null>();
    return (id: string): Rect | null => {
      if (!cache.has(id)) cache.set(id, stateItemBounds(model.drawnState, id));
      return cache.get(id) ?? null;
    };
  }, [model.drawnState]);
  const culled =
    visibleRect === null
      ? model.sortedRenderList
      : cullItems(
          model.sortedRenderList,
          (item) => positions?.[item.id] ?? documentBounds(item.id),
          visibleRect,
          0
        );
  const renderList = useStableList(culled);
  // A removed element leaves no drawn position behind (a culled one keeps its own: it is still in the list).
  useEffect(() => {
    if (positions === null) return;
    const present = new Set(model.sortedRenderList.map((item) => item.id));
    for (const id of Object.keys(positions)) if (!present.has(id)) removeElementPosition(id);
  }, [positions, model.sortedRenderList, removeElementPosition]);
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
