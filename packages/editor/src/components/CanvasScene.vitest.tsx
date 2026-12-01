// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `CanvasScene` against `GenericCanvas`: the same page through the page frame and through the scene
 * model draws the same items in the same order, and `visibleRect` leaves out what lies outside it.
 */
import { act, render } from '@testing-library/react';
import Konva from 'konva';
import { useCallback, useRef, useState } from 'react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { CanvasScene } from './CanvasScene.js';
import { GenericCanvas } from './GenericCanvas.js';
import { useCanvasSceneModel } from './useCanvasSceneModel.js';
import { loadCanvasConfig } from '../configs/configLoader.js';
import { CanvasStage, type CanvasStageRef } from '../primitives/CanvasStage.js';
import { AutoSaveStoreProvider } from '../stores/AutoSaveStoreProvider.js';
import { CanvasStoreProvider, useCanvasStore } from '../stores/CanvasStoreProvider.js';
import { installNapiStageBridge } from '../testing/napiStageBridge.js';
import { CANVAS_ITEM_NAME } from '../utils/deepSelect.js';

import type { Rect } from '../utils/coverFit.js';

import '../testing/fixtureTemplates.js';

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

type Config = Awaited<ReturnType<typeof loadCanvasConfig>>;
let config: Config;
let restoreBridge: () => void;

const INITIAL = {
  line1: 'Klimaschutz jetzt',
  line2: 'Gemeinsam handeln',
  line3: 'Zukunft sichern',
};

beforeAll(async () => {
  restoreBridge = installNapiStageBridge();
  config = await loadCanvasConfig('fixture-poster');
}, 120_000);
afterAll(() => restoreBridge());

const itemIds = (stage: Konva.Stage) =>
  stage.find(`.${CANVAS_ITEM_NAME}`).map((node) => node.getAttr('canvasItemId') as string);

/** The scene the way a surface other than the page frame draws it. */
function SceneHarness({
  visibleRect,
  onStage,
}: {
  visibleRect: Rect | null;
  onStage: (stage: Konva.Stage | null, positions: ReturnType<typeof useCanvasStore>) => void;
}) {
  const cfg = config as never as Parameters<typeof useCanvasSceneModel>[0]['config'];
  const [state] = useState(() => cfg.createInitialState(INITIAL));
  const stageRef = useRef<CanvasStageRef>(null);
  const store = useCanvasStore();
  const noop = useCallback(() => {}, []);
  const getState = useCallback(() => state, [state]);
  const actions = cfg.createActions(getState, noop, noop, noop, {}, undefined as never);
  const model = useCanvasSceneModel({
    config: cfg,
    state,
    textPreview: null,
    setTextPreview: noop,
    actions,
    callbacks: {},
    setState: noop,
    getCommittedState: getState,
    saveToHistory: noop,
    debouncedSaveToHistory: noop,
    runHistoryBatch: (fn) => fn(),
    stageRef,
    interactive: false,
    isFontAvailable: true,
    stageWidth: cfg.canvas.width,
    referenceWidth: cfg.canvas.width,
    referenceHeight: cfg.canvas.height,
    provider: null,
    pageId: null,
    publishSelection: false,
  });
  return (
    <CanvasStage
      ref={(handle) => {
        (stageRef as { current: CanvasStageRef | null }).current = handle;
        onStage(handle?.getStage() ?? null, store);
      }}
      width={cfg.canvas.width}
      height={cfg.canvas.height}
      listening={false}
    >
      <CanvasScene model={model} visibleRect={visibleRect} />
    </CanvasStage>
  );
}

async function sceneIds(visibleRect: Rect | null, cull = false) {
  let stage: Konva.Stage | null = null;
  let store: ReturnType<typeof useCanvasStore> | null = null;
  const onStage = (s: Konva.Stage | null, st: ReturnType<typeof useCanvasStore>) => {
    stage = s ?? stage;
    store = st;
  };
  const view = render(
    <CanvasStoreProvider>
      <SceneHarness visibleRect={null} onStage={onStage} />
    </CanvasStoreProvider>
  );
  await act(async () => {});
  const all = itemIds(stage!);
  if (cull) {
    for (const id of all) store!.getState().updateElementPosition(id, 0, 0, 10, 10);
    store!.getState().updateElementPosition(all[0]!, 5000, 5000, 10, 10);
    view.rerender(
      <CanvasStoreProvider>
        <SceneHarness visibleRect={visibleRect} onStage={onStage} />
      </CanvasStoreProvider>
    );
    await act(async () => {});
  }
  const ids = itemIds(stage!);
  view.unmount();
  return { all, ids };
}

describe('CanvasScene', () => {
  it('renders the same items as GenericCanvas for the fixture, in the same order', async () => {
    const page = render(
      <AutoSaveStoreProvider>
        <GenericCanvas
          config={config as never}
          initialProps={INITIAL}
          onExport={() => {}}
          onCancel={() => {}}
          callbacks={{}}
          preview
        />
      </AutoSaveStoreProvider>
    );
    await act(async () => {});
    const pageIds = itemIds(Konva.stages[Konva.stages.length - 1]!);
    page.unmount();

    const { all } = await sceneIds(null);

    expect(pageIds.length).toBeGreaterThan(0);
    expect(all).toEqual(pageIds);
  });

  it('leaves out items whose drawn geometry lies outside visibleRect', async () => {
    const rect: Rect = { x: 0, y: 0, width: 100, height: 100 };
    const { all, ids } = await sceneIds(rect, true);

    expect(all.length).toBeGreaterThan(1);
    expect(ids).toEqual(all.slice(1));
  });

  it('culls again when an element position changes, with no new props', async () => {
    let stage: Konva.Stage | null = null;
    let store: ReturnType<typeof useCanvasStore> | null = null;
    const onStage = (s: Konva.Stage | null, st: ReturnType<typeof useCanvasStore>) => {
      stage = s ?? stage;
      store = st;
    };
    const everywhere: Rect = { x: -1e6, y: -1e6, width: 2e6, height: 2e6 };
    const view = render(
      <CanvasStoreProvider>
        <SceneHarness visibleRect={everywhere} onStage={onStage} />
      </CanvasStoreProvider>
    );
    await act(async () => {});
    const all = itemIds(stage!);
    expect(all.length).toBeGreaterThan(1);

    act(() => {
      store!.getState().updateElementPosition(all[0]!, 2e6, 2e6, 10, 10);
    });
    await act(async () => {});

    expect(itemIds(stage!)).toEqual(all.slice(1));
    view.unmount();
  });
});
