// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The page surface reaches a screen reader as a short layer summary (`role="img"` + label). When
 * the person has written the page's alt text in the share panel, that text describes the page as
 * a whole and is the page's accessible description (#6415 in the host). The suggestion built from
 * the page's own text is not repeated: it is already in the label.
 */
import { act, render, screen } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { GenericCanvas } from './GenericCanvas.js';
import { loadCanvasConfig } from '../configs/configLoader.js';
import { defaultAutoSaveStore } from '../stores/createAutoSaveStore.js';
import { installNapiStageBridge } from '../testing/napiStageBridge.js';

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

beforeAll(async () => {
  restoreBridge = installNapiStageBridge();
  config = await loadCanvasConfig('fixture-poster');
}, 120_000);
afterAll(() => restoreBridge());
afterEach(() => defaultAutoSaveStore.setState({ shareAltTexts: {} }));

async function renderPage() {
  render(
    <GenericCanvas
      config={config as never}
      initialProps={{ line1: 'Klimaschutz jetzt' }}
      onExport={() => {}}
      onCancel={() => {}}
      callbacks={{}}
      preview
    />
  );
  await act(async () => {});
  return screen.getByRole('img', { name: /Klimaschutz jetzt/ });
}

describe('page surface description', () => {
  it('carries the alt text the person wrote', async () => {
    defaultAutoSaveStore.setState({
      shareAltTexts: { page: 'Grünes Plakat mit drei Zeilen zum Klimaschutz.' },
    });
    const stage = await renderPage();
    expect(stage).toHaveAccessibleDescription('Grünes Plakat mit drei Zeilen zum Klimaschutz.');
  });

  it('has no description without one', async () => {
    const stage = await renderPage();
    expect(stage).not.toHaveAttribute('aria-describedby');
  });
});
