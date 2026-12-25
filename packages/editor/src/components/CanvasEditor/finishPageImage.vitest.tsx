// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `finishPageImage` against the real editor shell: every page image that leaves the editor went
 * through the host with the page it shows, and what the host answers is what goes out.
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import Konva from 'konva';
import React, { createRef } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CanvasEditorProvider, type CanvasEditorServices } from '../../CanvasEditorProvider.js';
import { browserFileDelivery } from '../../hostServices.js';
import { CanvasEditorShell } from './CanvasEditorShell.js';

import '../../testing/fixtureTemplates';

import type { CanvasEditorExportApi } from './types.js';

Object.defineProperty(document, 'fonts', {
  configurable: true,
  value: { check: () => true, load: async () => [], ready: Promise.resolve(), add() {} },
});
vi.stubGlobal(
  'matchMedia',
  vi.fn((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  }))
);
Element.prototype.scrollIntoView ??= () => {};

const RAW = 'data:image/png;base64,UkFX';
vi.spyOn(Konva.Stage.prototype, 'toDataURL').mockReturnValue(RAW);
// jsdom cannot rasterise a stage.
vi.spyOn(Konva.Stage.prototype, 'toCanvas').mockImplementation(() =>
  document.createElement('canvas')
);
vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) =>
  callback(new Blob(['RAW'], { type: 'image/png' }))
);

/** What the host answers: the page's own text as the image bytes. */
const finishedFor = (text: string) => `data:image/png;base64,${btoa(text)}`;
const finishPageImage = vi.fn(async (_dataUrl: string, page: { state: Record<string, unknown> }) =>
  finishedFor(String(page.state.primary))
);
const downloadDataUrl = vi.fn();

const pages = ['Eins', 'Zwei'].map((primary, i) => ({
  id: `p${i}`,
  configId: 'fixture-note',
  state: { primary },
}));

async function mountEditor(services: CanvasEditorServices) {
  const api = createRef<CanvasEditorExportApi>();
  await act(async () => {
    render(
      <CanvasEditorProvider
        services={{
          fileDelivery: { ...browserFileDelivery, downloadDataUrl },
          ...services,
        }}
      >
        <CanvasEditorShell
          initialConfigId="fixture-note"
          initialProps={{}}
          initialPages={pages}
          onExport={() => {}}
          onCancel={() => {}}
          exportApiRef={api}
        />
      </CanvasEditorProvider>
    );
  });
  await waitFor(() => expect(api.current).not.toBeNull(), { timeout: 5000 });
  await waitFor(async () => expect(await api.current!.capturePages()).toHaveLength(2), {
    timeout: 5000,
  });
  finishPageImage.mockClear();
  return api.current!;
}

async function openDownloads() {
  fireEvent.click(await screen.findByRole('button', { name: 'Teilen' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Download' }));
}

describe('finishPageImage', { timeout: 20_000 }, () => {
  beforeEach(() => {
    downloadDataUrl.mockClear();
  });

  // ZIP and „Alle Seiten teilen“ take their pages from the same export as `capturePages`.
  it('finishes the captures a host asks for, each with its own page', async () => {
    const api = await mountEditor({ finishPageImage });
    expect(await api.capturePages()).toEqual([finishedFor('Eins'), finishedFor('Zwei')]);
    expect(await api.captureActivePage()).toBe(finishedFor('Eins'));
    expect(finishPageImage.mock.calls[0]).toEqual([
      expect.stringMatching(/^data:image\/png;base64,/),
      { configId: 'fixture-note', state: expect.objectContaining({ primary: 'Eins' }) },
    ]);
  });

  it('finishes the single download', async () => {
    await mountEditor({ finishPageImage });
    await openDownloads();
    fireEvent.click(await screen.findByRole('button', { name: 'Herunterladen' }));
    await waitFor(() => expect(downloadDataUrl).toHaveBeenCalled());
    expect(downloadDataUrl.mock.calls[0]![0]).toBe(finishedFor('Eins'));
  });

  it('leaves the images alone without the service', async () => {
    const api = await mountEditor({});
    expect(await api.capturePages()).toEqual([RAW, RAW]);
  });
});
