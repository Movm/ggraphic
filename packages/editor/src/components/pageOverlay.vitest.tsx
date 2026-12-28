// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `renderPageOverlay`: the host's DOM over a page gets the page's elements with the place they are
 * drawn at, follows an element that moves, and stays reachable for a screen reader.
 */
import { act, render, screen, waitFor } from '@testing-library/react';
import Konva from 'konva';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { GenericCanvas } from './GenericCanvas.js';
import { loadCanvasConfig } from '../configs/configLoader.js';
import { installNapiStageBridge } from '../testing/napiStageBridge.js';
import { CANVAS_ITEM_ID_ATTR } from '../utils/deepSelect.js';

import '../testing/fixtureTemplates.js';

import type { PageOverlayContent } from './PageOverlay.js';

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

let config: Awaited<ReturnType<typeof loadCanvasConfig>>;
let restoreBridge: () => void;

beforeAll(async () => {
  restoreBridge = installNapiStageBridge();
  config = await loadCanvasConfig('fixture-poster');
}, 120_000);
afterAll(() => restoreBridge());

async function renderPage(readOnly = false) {
  const seen: { content: PageOverlayContent } = {
    content: { elements: [] },
  };
  const view = render(
    <GenericCanvas
      config={config as never}
      initialProps={{ line1: 'Klimaschutz jetzt' }}
      onExport={() => {}}
      onCancel={() => {}}
      callbacks={{}}
      autoSave={false}
      readOnly={readOnly}
      renderOverlay={(content) => {
        seen.content = content;
        return <button type="button">Kommentar</button>;
      }}
    />
  );
  await waitFor(() => expect(seen.content.elements.length).toBeGreaterThan(0));
  return { seen, ...view };
}

const textOf = (content: PageOverlayContent) =>
  content.elements.find((el) => el.label.includes('Klimaschutz jetzt'))!;

describe('page overlay', () => {
  it('names the elements and says where they are drawn', async () => {
    const { seen } = await renderPage();
    const text = textOf(seen.content);
    expect(text.rect!.width).toBeGreaterThan(0);
    expect(text.rect!.height).toBeGreaterThan(0);
    // Backgrounds come last in reading order and lie at the bottom.
    expect(seen.content.elements.at(-1)!.layer).toBeLessThan(text.layer);
  });

  it('follows an element that moves on the stage', async () => {
    const { seen } = await renderPage();
    const before = textOf(seen.content);
    const stage = Konva.stages.at(-1)!;
    const item = stage.findOne(
      (node: Konva.Node) => node.getAttr(CANVAS_ITEM_ID_ATTR) === before.id
    );
    act(() => {
      item!.x(item!.x() + 100);
      stage.draw();
    });
    await waitFor(() => expect(textOf(seen.content).rect!.x).toBeGreaterThan(before.rect!.x));
  });

  it('serves a viewer too, outside the stage image', async () => {
    await renderPage(true);
    const control = screen.getByRole('button', { name: 'Kommentar' });
    expect(control.closest('[role="img"]')).toBeNull();
    expect(control.closest('[data-page-overlay]')).toHaveClass('pointer-events-none');
  });
});
