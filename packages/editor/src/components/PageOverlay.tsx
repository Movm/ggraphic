// SPDX-License-Identifier: AGPL-3.0-only
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

import { itemBodyRect } from '../utils/deepSelect.js';
import { pageElementEntries, type ElementBox } from '../utils/pageElements.js';

import type { CanvasItem } from '../utils/canvasLayerManager.js';
import type Konva from 'konva';
import type { CSSProperties, ReactNode } from 'react';

/** An element of the page as `renderPageOverlay` sees it. */
export interface PageOverlayElement {
  /** Unique on its page only: a duplicated page keeps its elements' ids. */
  id: string;
  /** Kind, content and rough place, as the „Seitenelemente“ list names it. */
  label: string;
  /** Its drawn box in px of the overlay; null while it is not drawn. */
  rect: ElementBox | null;
  /** Paint order on the page: the higher one covers the lower. */
  layer: number;
}

/** One page, as `CanvasEditorProps.renderPageOverlay` gets it. */
export interface PageOverlayApi {
  pageId: string;
  /** From 1. */
  pageNumber: number;
  /** The page's elements in reading order, backgrounds last; follows edits, drags and resizing. */
  elements: readonly PageOverlayElement[];
}

export type PageOverlayContent = Pick<PageOverlayApi, 'elements'>;

const tenth = (n: number) => Math.round(n * 10) / 10;

const sameRect = (a: ElementBox | null, b: ElementBox | null) =>
  a === b ||
  (a !== null &&
    b !== null &&
    a.x === b.x &&
    a.y === b.y &&
    a.width === b.width &&
    a.height === b.height);

const sameElements = (a: readonly PageOverlayElement[], b: readonly PageOverlayElement[]) =>
  a.length === b.length &&
  a.every((el, i) => {
    const other = b[i]!;
    return (
      el.id === other.id &&
      el.label === other.label &&
      el.layer === other.layer &&
      sameRect(el.rect, other.rect)
    );
  });

/** What the stage shows right now, in reading order. */
function measure(
  stage: Konva.Stage,
  renderList: readonly CanvasItem[],
  state: Record<string, unknown>
): PageOverlayElement[] {
  const rects = new Map<string, ElementBox | null>();
  const layers = new Map(renderList.map(({ id }, index) => [id, index]));
  for (const { id } of renderList) {
    const rect = itemBodyRect(stage, id);
    rects.set(
      id,
      rect && {
        x: tenth(rect.x),
        y: tenth(rect.y),
        width: tenth(rect.width),
        height: tenth(rect.height),
      }
    );
  }
  const rectOf = (id: string) => rects.get(id) ?? null;
  return pageElementEntries(renderList, state, (item) => rectOf(item.id), {
    width: stage.width(),
    height: stage.height(),
  }).map((entry) => ({ ...entry, rect: rectOf(entry.id), layer: layers.get(entry.id) ?? 0 }));
}

// The pages are zoomed by a CSS transform, which would scale the host's controls with them.
const LAYER_STYLE = {
  '--page-overlay-unscale': 'calc(1 / var(--canvas-total-scale, var(--canvas-zoom, 1)))',
} as CSSProperties;

/**
 * The host's DOM over a page. It sits beside the stage, not in it: the stage is one image to a
 * screen reader (`role="img"`), which hides everything inside, and no export ever draws the DOM.
 * The layer lets the pointer through; a control in it opts in with `pointer-events: auto`.
 */
export function PageOverlay({
  getStage,
  renderList,
  state,
  render,
}: {
  getStage: () => Konva.Stage | null;
  renderList: readonly CanvasItem[];
  state: Record<string, unknown>;
  render: (page: PageOverlayContent) => ReactNode;
}) {
  const [elements, setElements] = useState<readonly PageOverlayElement[]>([]);

  const latest = useRef({ renderList, state });
  const frame = useRef(0);
  const schedule = useCallback(() => {
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      const stage = getStage();
      if (!stage) return;
      const next = measure(stage, latest.current.renderList, latest.current.state);
      setElements((prev) => (sameElements(prev, next) ? prev : next));
    });
  }, [getStage]);

  useLayoutEffect(() => {
    latest.current = { renderList, state };
    schedule();
  }, [renderList, state, schedule]);

  // Every change of what is on the page ends in a draw: an edit, a drag, a loaded picture or font,
  // another stage size.
  useEffect(() => {
    const layer = getStage()?.getLayers()[0];
    layer?.on('draw', schedule);
    return () => {
      layer?.off('draw', schedule);
      cancelAnimationFrame(frame.current);
      frame.current = 0;
    };
  }, [getStage, schedule]);

  return (
    <div
      data-page-overlay
      className="pointer-events-none absolute inset-0 select-text"
      style={LAYER_STYLE}
    >
      {render({ elements })}
    </div>
  );
}
