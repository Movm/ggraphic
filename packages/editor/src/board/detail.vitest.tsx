// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Reduced detail: below BOARD_DETAIL_ZOOM sticky notes are drawn without text. Crossing the
 * threshold re-renders the items once; zooming within a side does not (Task 1's slots hold).
 */
import { act, render } from '@testing-library/react';
import Konva from 'konva';
import { createElement } from 'react';
import { Rect } from 'react-konva';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';

import { BoardSurface, WHITEBOARD_CONFIG_ID, type BoardChromeApi } from './BoardSurface.js';
import { BOARD_DETAIL_ZOOM, useBoardDetail } from './detail.js';
import { registerStickyNoteKind } from './kinds/stickyNote.js';
import { registerWhiteboardConfig } from './whiteboardConfig.js';
import { appendPage } from '../collab/pagesDoc.js';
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
const seenDetail: string[] = [];

function CountCardView({ card }: { card: CountCard }) {
  const detail = useBoardDetail();
  renders.set(card.id, (renders.get(card.id) ?? 0) + 1);
  seenDetail.push(detail);
  return createElement(Rect, {
    id: card.id,
    x: card.x,
    y: card.y,
    width: card.width,
    height: card.height,
    fill: '#ff0000',
  });
}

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
    countCard: (item) => createElement(CountCardView, { key: item.id, card: item.data }),
  });
  registerStickyNoteKind();
  registerWhiteboardConfig();
}, 120_000);
afterAll(() => restoreBridge());
afterEach(() => {
  Konva.stages.slice().forEach((stage) => stage.destroy());
  renders.clear();
  seenDetail.length = 0;
});

const cards: CountCard[] = Array.from({ length: 20 }, (_, i) => ({
  id: `c${i}`,
  x: (i % 5) * 20 + 10,
  y: Math.floor(i / 5) * 20 + 10,
  width: 10,
  height: 10,
  label: 'a',
}));
const notes = [0, 1, 2].map((i) => ({
  id: `n${i}`,
  x: 100 + i * 200,
  y: 300,
  width: 120,
  height: 120,
  text: `note ${i}`,
  color: 'yellow',
}));

const settle = () => act(async () => {});
const noteRects = () =>
  Konva.stages[0]!.find('Group')
    .filter((g) => g.id().startsWith('n'))
    .map((g) => (g as Konva.Group).findOne<Konva.Rect>('Rect')!);
const textNodes = () => Konva.stages[0]!.find('Text').filter((t) => t.isVisible());

async function mountBoard() {
  const ydoc = new Y.Doc();
  appendPage(ydoc, {
    id: 'p-detail',
    configId: WHITEBOARD_CONFIG_ID,
    state: { countCards: cards, stickyNotes: notes },
  });
  let api!: BoardChromeApi;
  render(
    <BoardSurface
      ydoc={ydoc}
      provider={null}
      readOnly={false}
      isSynced
      label="Whiteboard"
      renderChrome={(a: BoardChromeApi) => {
        api = a;
        return null;
      }}
    />
  );
  await settle();
  await settle();
  const zoom = async (z: number) => {
    act(() => api.zoomTo(z));
    await settle();
  };
  return { zoom, api: () => api };
}

describe('board detail', () => {
  it('has a threshold of 0.3', () => {
    expect(BOARD_DETAIL_ZOOM).toBe(0.3);
  });

  it('re-renders nothing while zooming within one side of the threshold', async () => {
    const { zoom } = await mountBoard();
    await zoom(0.5);
    const c = total();
    expect(textNodes().length).toBe(3);
    await zoom(0.35);
    await zoom(0.31);
    expect(total()).toBe(c);
    expect(textNodes().length).toBe(3);
  });

  it('draws notes without text once below the threshold, and renders each item once', async () => {
    const { zoom } = await mountBoard();
    await zoom(0.31);
    const before = new Map(renders);
    await zoom(0.29);
    for (const c of cards) expect((renders.get(c.id) ?? 0) - (before.get(c.id) ?? 0)).toBe(1);
    expect(textNodes().length).toBe(0);
    expect(noteRects().map((r) => r.shadowEnabled())).toEqual([false, false, false]);
    const after = total();
    await zoom(0.2);
    expect(total()).toBe(after);
    expect(textNodes().length).toBe(0);
    await zoom(0.5);
    expect(textNodes().length).toBe(3);
  });

  it('draws full detail while exporting, whatever the zoom', async () => {
    const { zoom, api } = await mountBoard();
    await zoom(0.2);
    expect(textNodes().length).toBe(0);
    seenDetail.length = 0;
    const done = api().exportPng();
    await act(async () => {
      await done;
    });
    expect(seenDetail).toContain('full');
    await settle();
    expect(textNodes().length).toBe(0);
  });

  it('keeps the shadow at the threshold', async () => {
    const { zoom } = await mountBoard();
    await zoom(0.3);
    expect(noteRects().map((r) => r.shadowEnabled())).toEqual([true, true, true]);
  });

  it('keeps text and shadow on a note whose editor is open, whatever the zoom', async () => {
    const { zoom } = await mountBoard();
    await zoom(0.2);
    const group = Konva.stages[0]!.findOne('#n0')!;
    act(() => {
      group.fire('dblclick', { evt: new MouseEvent('dblclick') }, true);
    });
    await settle();
    const own = (group as Konva.Group).find('Text');
    expect(own.length).toBe(1);
    expect((group as Konva.Group).findOne<Konva.Rect>('Rect')!.shadowEnabled()).toBe(true);
    // the other notes stay reduced
    expect((Konva.stages[0]!.find('#n1')[0] as Konva.Group).findOne('Text')).toBeUndefined();
    document.querySelectorAll('textarea').forEach((t) => t.remove());
  });
});
