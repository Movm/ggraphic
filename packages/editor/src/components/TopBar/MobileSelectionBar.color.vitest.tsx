// SPDX-License-Identifier: AGPL-3.0-only
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { CanvasStoreProvider } from '../../entries/store.js';
import { messages } from '../../i18n/catalogue.js';
import { MobileSelectionBar } from './MobileSelectionBar.js';

const HANDLERS = {
  handleMoveLayer: () => {},
  handleDuplicate: () => {},
  handleColorSelect: () => {},
  handleOpacityChange: () => {},
  handleFontSizeChange: () => {},
};

function renderBar(onOpenColor = vi.fn(), handleColorSelect = vi.fn()) {
  render(
    <CanvasStoreProvider>
      <MobileSelectionBar
        selectedElement="text-1"
        activeFloatingModule={{
          type: 'text',
          data: { id: 'text-1', text: 'Hallo', fill: '#111111' },
        }}
        canMoveUp
        canMoveDown={false}
        canDuplicate
        handlers={{ ...HANDLERS, handleColorSelect, onOpenColor }}
        onDeletePage={() => {}}
        onDeselect={() => {}}
        onDone={() => {}}
      />
    </CanvasStoreProvider>
  );
  return { onOpenColor, handleColorSelect };
}

describe('MobileSelectionBar: colour strip', () => {
  it('die Kachel „Farbe“ zeigt den Streifen statt des Tabs, ↑ öffnet den Tab', async () => {
    const { onOpenColor } = renderBar();
    const tile = screen.getByRole('button', { name: 'Farbe' });
    expect(tile).toHaveAttribute('aria-expanded', 'false');
    const expand = messages().colorPanel.expand;
    expect(screen.queryByRole('button', { name: expand })).toBeNull();

    await userEvent.click(tile);
    expect(tile).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: expand })).toBeInTheDocument();
    expect(onOpenColor).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: expand }));
    expect(onOpenColor).toHaveBeenCalledOnce();
    expect(screen.queryByRole('button', { name: expand })).toBeNull();
  });

  it('ein zweiter Tipp auf die Kachel schließt den Streifen', async () => {
    renderBar();
    const tile = screen.getByRole('button', { name: 'Farbe' });
    await userEvent.click(tile);
    await userEvent.click(tile);
    expect(tile).toHaveAttribute('aria-expanded', 'false');
  });

  it('ein Swatch färbt, der Streifen bleibt offen', async () => {
    const { handleColorSelect } = renderBar();
    await userEvent.click(screen.getByRole('button', { name: 'Farbe' }));
    const swatches = screen.getAllByRole('button', { pressed: false });
    await userEvent.click(swatches[0]!);
    expect(handleColorSelect).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: messages().colorPanel.expand })).toBeInTheDocument();
  });
});
