// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The "Seitenelemente" list against the real editor shell: off unless the host
 * turns it on (`showPageElements`); then a visible tab and Alt+Shift+E open it
 * with focus inside, it reads the page in reading order
 * (not the stacking order the Ebenen show), and selection runs both ways
 * through the page's own store.
 */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import Konva from 'konva';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { CanvasEditorProvider, type CanvasEditorServices } from '../../CanvasEditorProvider.js';
import { axe } from '../../test-utils';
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
const HEART = 'Form: Herz, unten Mitte';

async function mountEditor(showPageElements: boolean) {
  await act(async () => {
    render(
      <CanvasEditorProvider services={services}>
        <CanvasEditorShell
          initialConfigId="fixture-note"
          initialProps={{}}
          initialPages={[page]}
          onExport={() => {}}
          onCancel={() => {}}
          showPageElements={showPageElements}
        />
      </CanvasEditorProvider>
    );
  });
}

async function renderEditor() {
  await mountEditor(true);
  return screen.findByRole('button', { name: /^Seitenelemente/ }, { timeout: 3000 });
}

const pressShortcut = () =>
  fireEvent.keyDown(document.body, { key: 'Ê', code: 'KeyE', altKey: true, shiftKey: true });

async function openWithShortcut() {
  await renderEditor();
  pressShortcut();
  return screen.findByRole('listbox', { name: 'Seitenelemente' });
}

const shapeOptions = (list: HTMLElement) =>
  within(list)
    .getAllByRole('option')
    .filter((o) => o.textContent?.startsWith('Form'));

describe('Seitenelemente', () => {
  it('is off by default: no tab, and the shortcut opens nothing', async () => {
    await mountEditor(false);
    // The Ebenen button in the zoom bar is there; the editor has rendered.
    await screen.findByRole('button', { name: /^Ebenen/ }, { timeout: 3000 });
    expect(screen.queryByRole('button', { name: /^Seitenelemente/ })).toBeNull();
    pressShortcut();
    expect(screen.queryByRole('listbox', { name: 'Seitenelemente' })).toBeNull();
  });

  it('opens and closes the Ebenen from the zoom bar, not from a tab', async () => {
    await mountEditor(false);
    const toggle = await screen.findByRole('button', { name: /^Ebenen/ }, { timeout: 3000 });
    expect(toggle.closest('.canvas-meta-bar')).not.toBeNull();
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(toggle);
    expect(await screen.findByRole('listbox', { name: 'Ebenen' })).toBeInTheDocument();
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(toggle);
    await waitFor(() => expect(screen.queryByRole('listbox', { name: 'Ebenen' })).toBeNull());
  });

  it('has a visible tab that opens the list', async () => {
    const button = await renderEditor();
    fireEvent.click(button);
    expect(await screen.findByRole('listbox', { name: 'Seitenelemente' })).toBeInTheDocument();
  });

  it('opens with Alt+Shift+E and puts focus into the list', async () => {
    const list = await openWithShortcut();
    await waitFor(() => expect(list.contains(document.activeElement)).toBe(true));
  });

  it('reads the page by position, not by stacking order', async () => {
    const list = await openWithShortcut();
    await waitFor(() =>
      expect(shapeOptions(list).map((o) => o.textContent)).toEqual([STAR, HEART])
    );

    fireEvent.click(screen.getByRole('button', { name: /^Ebenen/ }));
    const layers = await screen.findByRole('listbox', { name: 'Ebenen' });
    expect(shapeOptions(layers).map((o) => o.textContent)).toEqual(['Form: Herz', 'Form: Stern']);
  });

  it('selects on the canvas from the list and follows the canvas back', async () => {
    const list = await openWithShortcut();
    const star = await within(list).findByRole('option', { name: STAR });
    fireEvent.click(star);
    // aria-selected comes back from the page's store, through the toolbar report.
    await waitFor(() => expect(star).toHaveAttribute('aria-selected', 'true'));

    fireEvent.keyDown(star, { key: 'ArrowDown' });
    const next = within(list).getAllByRole('option')[1]!;
    expect(next).toHaveFocus();
    await waitFor(() => expect(next).toHaveAttribute('aria-selected', 'true'));
    expect(star).toHaveAttribute('aria-selected', 'false');

    // Escape is the page keyboard's: it clears the canvas selection, and the list follows.
    fireEvent.keyDown(document.body, { key: 'Escape' });
    await waitFor(() => expect(next).toHaveAttribute('aria-selected', 'false'));
  });

  it('deletes with Delete and brings the element back with undo', async () => {
    const list = await openWithShortcut();
    const star = await within(list).findByRole('option', { name: STAR });
    fireEvent.click(star);
    await waitFor(() => expect(star).toHaveAttribute('aria-selected', 'true'));
    star.focus();
    fireEvent.keyDown(star, { key: 'Delete' });
    await waitFor(() => expect(within(list).queryByRole('option', { name: STAR })).toBeNull());
    expect(list.contains(document.activeElement)).toBe(true);
    // The editor's one live region says what happened.
    const live = document.querySelector('[role="status"][aria-live="polite"]')!;
    await waitFor(() => expect(live.textContent).toMatch(/Gelöscht/));

    fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true });
    expect(await within(list).findByRole('option', { name: STAR })).toBeInTheDocument();
    await waitFor(() => expect(live.textContent).toMatch(/Rückgängig gemacht/));
  });

  it('starts editing a text with F2', async () => {
    const list = await openWithShortcut();
    const text = await within(list).findByRole('option', { name: /^Text: Klimaschutz/ });
    text.focus();
    fireEvent.keyDown(text, { key: 'F2' });
    const editor = await screen.findByRole(
      'textbox',
      { name: 'Text bearbeiten' },
      { timeout: 3000 }
    );
    await waitFor(() => expect(editor).toHaveFocus());
  });

  it('has no axe violations', async () => {
    const list = await openWithShortcut();
    await within(list).findByRole('option', { name: STAR });
    expect(await axe(list.parentElement!)).toHaveNoViolations();
  });
});
