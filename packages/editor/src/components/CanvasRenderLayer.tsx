// SPDX-License-Identifier: AGPL-3.0-only
import React, { memo, type ComponentProps } from 'react';
import { Group } from 'react-konva';

import { CanvasItemLockContext } from './canvasItemLock.js';
import { MultiSelectionTransformer } from './MultiSelectionTransformer.js';
import { RemoteSelectionOverlay, type RemoteSelector } from './RemoteSelectionOverlay.js';
import { type GeometryReporter } from '../hooks/useGeometryReporter.js';
import { useCanvasStoreSelector } from '../stores/CanvasStoreProvider.js';
import { CANVAS_ITEM_NAME } from '../utils/deepSelect.js';

import { useIconSetsFor } from '../hooks/useIconSetsFor.js';
import { lockedIdsOf } from '../utils/layerLock.js';

import { GenericCanvasElement } from './GenericCanvasElement.js';
import {
  renderKindItem,
  type CanvasRenderHandlers,
  type RenderCtx,
  type OptionalCanvasStateProperties,
} from './kindRenderers.js';

import type { CanvasElementConfig, FullCanvasConfig, LayoutResult } from '../configs/types.js';
import type { CanvasItem } from '../utils/canvasLayerManager.js';
import type { SnapLine, SnapTarget } from '../utils/snapping.js';

/**
 * CanvasRenderLayer - Renders all canvas elements in layer order
 *
 * Maps over sortedRenderList and renders the appropriate component
 * for each item type (element, icon, shape, illustration, text, host kinds).
 */

interface CanvasRenderLayerProps<
  TState extends Record<string, unknown> = Record<string, unknown>,
  TActions = Record<string, unknown>,
> {
  sortedRenderList: CanvasItem[];
  /** Lässt sich die ganze Auswahl drehen? Siehe `MultiSelectionTransformer`. */
  canRotateSelection: () => boolean;
  config: FullCanvasConfig<TState, TActions>;
  state: TState;
  layout: LayoutResult;
  handlers: CanvasRenderHandlers;
  getSnapTargets: (id: string) => SnapTarget[];
  /** Traegt gerenderte Geometrie in die Snap-Ziel-Liste ein. */
  registerGeometry: GeometryReporter;
  handleSnapChange: (h: boolean, v: boolean) => void;
  setSnapLines: (lines: SnapLine[]) => void;
  stageWidth: number;
  stageHeight: number;
  isFontAvailable?: boolean;
  /** elementId → remote collaborator currently selecting it (collab mode only). */
  remoteSelections?: ReadonlyMap<string, RemoteSelector>;
  /** The page being drawn, from 1; see `RenderCtx.pageNumber`. */
  pageNumber?: number;
}

interface CanvasItemSlotProps {
  item: CanvasItem;
  locked: boolean;
  remote: RemoteSelector | null;
  state: Record<string, unknown>;
  layout: LayoutResult;
  handlers: CanvasRenderHandlers;
  getSnapTargets: (id: string) => SnapTarget[];
  registerGeometry: GeometryReporter;
  handleSnapChange: (h: boolean, v: boolean) => void;
  setSnapLines: (lines: SnapLine[]) => void;
  stageWidth: number;
  stageHeight: number;
  isFontAvailable: boolean | undefined;
  croppingElement: RenderCtx['croppingElement'];
  setCroppingElement: RenderCtx['setCroppingElement'];
  cropAspect: RenderCtx['cropAspect'];
  pageNumber: number | undefined;
}

/**
 * One item of the layer. Memoized on everything it draws from, so a re-render of the layer that
 * changes none of these (a camera move) does not draw the item again.
 */
const CanvasItemSlot = memo(function CanvasItemSlot({
  item,
  locked,
  remote,
  state,
  layout,
  handlers,
  getSnapTargets,
  registerGeometry,
  handleSnapChange,
  setSnapLines,
  stageWidth,
  stageHeight,
  isFontAvailable,
  croppingElement,
  setCroppingElement,
  cropAspect,
  pageNumber,
}: CanvasItemSlotProps) {
  let rendered: React.ReactNode;
  if (item.type === 'element') {
    const elementConfig = item.data;
    rendered = (
      <GenericCanvasElement
        key={elementConfig.id}
        config={elementConfig}
        state={state}
        layout={layout}
        onSelect={handlers.handleElementSelect}
        onTextChange={handlers.handleTextChange}
        onFontSizeChange={handlers.handleFontSizeChange}
        onPositionChange={handlers.handleElementPositionChange}
        onGeometryChange={registerGeometry}
        onImageDragEnd={handlers.handleImageDragEnd}
        onImageTransformEnd={handlers.handleImageTransformEnd}
        onTemplateTransformEnd={handlers.handleTemplateTransformEnd}
        onSnapChange={handleSnapChange}
        onSnapLinesChange={setSnapLines}
        stageWidth={stageWidth}
        stageHeight={stageHeight}
        getSnapTargets={getSnapTargets}
      />
    );
  } else {
    rendered = renderKindItem(item, {
      state,
      handlers,
      getSnapTargets,
      registerGeometry,
      handleSnapChange,
      setSnapLines,
      stageWidth,
      stageHeight,
      isFontAvailable,
      croppingElement,
      setCroppingElement,
      cropAspect,
      ...(pageNumber === undefined ? {} : { pageNumber }),
    });
  }
  if (!rendered) return null;
  // Names the item for a ctrl/⌘-click that picks what lies beneath (useDeepSelect).
  return (
    <Group name={CANVAS_ITEM_NAME} canvasItemId={item.id}>
      <CanvasItemLockContext.Provider value={locked}>
        {remote ? (
          <RemoteSelectionOverlay selector={remote}>{rendered}</RemoteSelectionOverlay>
        ) : (
          rendered
        )}
      </CanvasItemLockContext.Provider>
    </Group>
  );
});

function CanvasRenderLayerInner<
  TState extends Record<string, unknown> = Record<string, unknown>,
  TActions = Record<string, unknown>,
>({
  sortedRenderList,
  canRotateSelection,
  config: _config,
  state,
  layout,
  handlers,
  getSnapTargets,
  registerGeometry,
  handleSnapChange,
  setSnapLines,
  stageWidth,
  stageHeight,
  isFontAvailable,
  remoteSelections,
  pageNumber,
}: CanvasRenderLayerProps<TState, TActions>) {
  const croppingElement = useCanvasStoreSelector((s) => s.croppingElement);
  const setCroppingElement = useCanvasStoreSelector((s) => s.setCroppingElement);
  const cropAspect = useCanvasStoreSelector((s) => s.cropAspect);
  const iconCarrier = state as TState & Partial<OptionalCanvasStateProperties>;
  useIconSetsFor(iconCarrier.selectedIcons, iconCarrier.iconStates);

  const lockedIds = new Set(lockedIdsOf(state));

  return (
    <>
      {sortedRenderList.map((item) => (
        <CanvasItemSlot
          key={item.id}
          item={item}
          locked={lockedIds.has(item.id)}
          remote={remoteSelections?.get(item.id) ?? null}
          state={state}
          layout={layout}
          handlers={handlers}
          getSnapTargets={getSnapTargets}
          registerGeometry={registerGeometry}
          handleSnapChange={handleSnapChange}
          setSnapLines={setSnapLines}
          stageWidth={stageWidth}
          stageHeight={stageHeight}
          isFontAvailable={isFontAvailable}
          croppingElement={croppingElement}
          setCroppingElement={setCroppingElement}
          cropAspect={cropAspect}
          pageNumber={pageNumber}
        />
      ))}
      <MultiSelectionTransformer
        renderKey={sortedRenderList}
        canRotate={canRotateSelection}
        stageWidth={stageWidth}
        stageHeight={stageHeight}
      />
    </>
  );
}

const MemoizedCanvasRenderLayer = memo(CanvasRenderLayerInner) as React.MemoExoticComponent<
  typeof CanvasRenderLayerInner
> & { displayName?: string };
MemoizedCanvasRenderLayer.displayName = 'CanvasRenderLayer';

export const CanvasRenderLayer = MemoizedCanvasRenderLayer as typeof CanvasRenderLayerInner;
