// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Panning must not re-render board items whose inputs did not change: a camera move re-renders
 * the surface, but an item that stays visible is not drawn again.
 */
import { act, render } from '@testing-library/react';
import Konva from 'konva';
import { createElement } from 'react';
import { Rect } from 'react-konva';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';

import { BoardSurface, WHITEBOARD_CONFIG_ID, type BoardChromeApi } from './BoardSurface.js';
import { registerWhiteboardConfig } from './whiteboardConfig.js';
import { appendPage, updatePageStateById } from '../collab/pagesDoc.js';
import { registerKindRenderers } from '../components/kindRenderers.js';
import { installNapiStageBridge } from '../testing/napiStageBridge.js';
import { registerElementKind } from '../utils/elementKinds.js';

interface CountCard {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  label: string;
}

declare module '../utils/canvasItem.js' {
  interface HostElementKinds {
    countCard: { stateKey: 'countCards'; data: CountCard; payload: Record<string, never> };
  }
}
declare module '../hooks/useCanvasElementHandlers.js' {
  interface HostCanvasActions {
    updateCountCard?(id: string, patch: Partial<CountCard>): void;
    removeCountCard?(id: string): void;
  }
}

vi.mock('use-image', async () => {
  const { Image, createCanvas } = await import('@napi-rs/canvas');
  const bitmap = new Image();
  bitmap.src = createCanvas(4, 4).toBuffer('image/png');
  return { default: (url: string) => (url ? [bitmap, 'loaded'] : [undefined, 'loading']) };
});
Object.defineProperty(document, 'fonts', {
  configurable: true,
  value: { check: () => true, load: async () => [], ready: Promise.resolve(), add() {} },
});

const renders = new Map<string, number>();
const total = () => [...renders.values()].reduce((a, b) => a + b, 0);

let restoreBridge: () => void;
beforeAll(() => {
  restoreBridge = installNapiStageBridge();
  registerElementKind({
    kind: 'countCard',
    stateKey: 'countCards',
    actions: { update: 'updateCountCard', remove: 'removeCountCard' },
    name: () => 'Count',
    bounds: (d) => ({ x: d.x, y: d.y, width: d.width, height: d.height }),
  });
  registerKindRenderers({
    countCard: (item) => {
      renders.set(item.id, (renders.get(item.id) ?? 0) + 1);
      return createElement(Rect, {
        key: item.id,
        id: item.id,
        x: item.data.x,
        y: item.data.y,
        width: item.data.width,
        height: item.data.height,
        fill: '#ff0000',
      });
    },
  });
  registerWhiteboardConfig();
}, 120_000);
afterAll(() => restoreBridge());
afterEach(() => {
  Konva.stages.slice().forEach((stage) => stage.destroy());
  renders.clear();
});

// 20 columns x 10 rows, 100 apart, offset 20 so nothing sits on the 800x600 viewport edge.
const cards: CountCard[] = Array.from({ length: 200 }, (_, i) => ({
  id: `c${i}`,
  x: (i % 20) * 100 + 20,
  y: Math.floor(i / 20) * 100 + 20,
  width: 50,
  height: 50,
  label: 'a',
}));

const settle = () => act(async () => {});

async function mountBoard() {
  const ydoc = new Y.Doc();
  appendPage(ydoc, {
    id: 'p-count',
    configId: WHITEBOARD_CONFIG_ID,
    state: { countCards: cards },
  });
  const view = render(
    <BoardSurface
      ydoc={ydoc}
      provider={null}
      readOnly={false}
      isSynced
      label="Whiteboard"
      renderChrome={(_a: BoardChromeApi) => null}
    />
  );
  await settle();
  await settle();
  const wheel = (deltaX: number) =>
    act(() => {
      view
        .getByTestId('board-surface')
        .dispatchEvent(
          new WheelEvent('wheel', { deltaX, deltaY: 0, bubbles: true, cancelable: true })
        );
    });
  return { ydoc, wheel };
}

describe('panning a board', () => {
  it('renders no visible item again while the visible set is unchanged', async () => {
    const { wheel } = await mountBoard();
    const c0 = total();
    expect(c0).toBeGreaterThan(0);
    expect(c0).toBeLessThan(200);
    for (let i = 0; i < 3; i++) await wheel(5);
    expect(total()).toBe(c0);
  });

  it('renders exactly the entering items when a column comes into view', async () => {
    const { wheel } = await mountBoard();
    const before = new Map(renders);
    // camera.x 0 -> 100: column 0 (x 20..70) leaves, column 8 (x 820) enters; 6 rows.
    await wheel(100);
    const grown = [...renders].filter(([id, n]) => n !== (before.get(id) ?? 0));
    const entered = grown.map(([id]) => id).sort();
    expect(entered).toEqual(
      cards
        .filter((c) => c.x === 820 && c.y < 600)
        .map((c) => c.id)
        .sort()
    );
    for (const [id, n] of grown) expect(n - (before.get(id) ?? 0)).toBe(1);
  });

  it('renders the edited item again when one note changes', async () => {
    const { ydoc } = await mountBoard();
    const c0 = new Map(renders);
    act(() => {
      updatePageStateById(ydoc, 'p-count', {
        countCards: cards.map((c) => (c.id === 'c3' ? { ...c, label: 'b' } : c)),
      });
    });
    await settle();
    const changed = [...renders].filter(([id, n]) => n !== (c0.get(id) ?? 0)).map(([id]) => id);
    // The slots take the whole page state, so an edit may wake the other visible items too.
    expect(changed).toContain('c3');
  });
});
