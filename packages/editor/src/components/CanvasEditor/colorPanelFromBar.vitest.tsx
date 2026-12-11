// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The colour button of the context bar against the real editor shell: it opens the colour panel
 * in the sidebar, a pick recolours the selection, and the panel closes when nothing is left to
 * colour.
 */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import Konva from 'konva';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { CanvasEditorProvider, type CanvasEditorServices } from '../../CanvasEditorProvider.js';
import { CanvasEditorShell } from './CanvasEditorShell.js';

import '../../testing/fixtureTemplates';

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

vi.spyOn(Konva.Stage.prototype, 'toDataURL').mockReturnValue('data:,');
Element.prototype.scrollIntoView ??= () => {};

const services: CanvasEditorServices = {};

const shape = (id: string, type: string, y: number) => ({
  id,
  type,
  x: 540,
  y,
  width: 200,
  height: 200,
  fill: '#336699',
  rotation: 0,
  scaleX: 1,
  scaleY: 1,
  opacity: 1,
});

// Drawn back to front: the star at the top first, the heart at the bottom on top of it.
// The Ebenen list the heart first (front-most); reading order starts with the star.
const page = {
  id: 'p1',
  configId: 'fixture-note',
  state: {
    primary: 'Klimaschutz',
    shapeInstances: [shape('stern', 'star', 150), shape('herz', 'heart', 1150)],
  },
};

const STAR = 'Form: Stern, oben Mitte';

async function mountEditor() {
  await act(async () => {
    render(
      <CanvasEditorProvider services={services}>
        <CanvasEditorShell
          initialConfigId="fixture-note"
          initialProps={{}}
          initialPages={[page]}
          onExport={() => {}}
          onCancel={() => {}}
          showPageElements
        />
      </CanvasEditorProvider>
    );
  });
  const tab = await screen.findByRole('button', { name: /^Seitenelemente/ }, { timeout: 3000 });
  fireEvent.click(tab);
  return screen.findByRole('listbox', { name: 'Seitenelemente' });
}

describe('colour panel from the context bar', () => {
  it('opens for a shape, recolours it and closes when the selection ends', async () => {
    const list = await mountEditor();
    const star = await within(list).findByRole('option', { name: STAR });
    fireEvent.click(star);

    const button = await screen.findByRole('button', { name: 'Farbe ändern' }, { timeout: 3000 });
    fireEvent.click(button);
    expect(await screen.findAllByRole('region', { name: 'Farbe' })).not.toHaveLength(0);
    const region = screen.getByRole('searchbox').closest('[role="region"]') as HTMLElement;

    fireEvent.change(within(region).getByRole('searchbox'), { target: { value: '#00FF00' } });
    fireEvent.click(await within(region).findByRole('button', { name: /00FF00/i }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Farbe ändern' })).toHaveStyle({
        backgroundColor: 'rgb(0, 255, 0)',
      })
    );

    fireEvent.keyDown(document.body, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('searchbox')).toBeNull());
  });

  it('is titled "Textfarbe" for a text', async () => {
    const list = await mountEditor();
    fireEvent.click(await within(list).findByRole('option', { name: /^Text: Klimaschutz/ }));
    fireEvent.click(
      await screen.findByRole('button', { name: 'Textfarbe ändern' }, { timeout: 3000 })
    );
    expect(await screen.findAllByRole('region', { name: 'Textfarbe' })).not.toHaveLength(0);
  });
});
