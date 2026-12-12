// SPDX-License-Identifier: AGPL-3.0-only
import { ContextControls } from './ContextControls.js';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { FloatingModuleState } from '../../hooks/useFloatingModuleState.js';

const text: FloatingModuleState = { type: 'text', data: { id: 't1', fill: '#1B5E20' } };
const asset = { type: 'asset', data: { id: 'a1' } } as unknown as FloatingModuleState;

const HANDLERS = {
  handleMoveLayer: () => {},
  handleDuplicate: () => {},
  handleColorSelect: () => {},
  handleOpacityChange: () => {},
  handleFontSizeChange: () => {},
};

function renderBar(module: FloatingModuleState, onOpenColor = vi.fn()) {
  render(
    <ContextControls
      selectedElement={module.data.id}
      activeFloatingModule={module}
      canMoveUp={false}
      canMoveDown={false}
      canDuplicate
      handlers={{ ...HANDLERS, onOpenColor }}
    />
  );
  return onOpenColor;
}

describe('colour button', () => {
  it('opens the colour panel and no swatch row appears', async () => {
    const onOpenColor = renderBar(text);
    await userEvent.click(screen.getByRole('button', { name: 'Textfarbe ändern' }));
    expect(onOpenColor).toHaveBeenCalledOnce();
    expect(screen.queryByRole('group', { name: 'Farbpalette' })).toBeNull();
  });

  it('is absent where there is nothing to colour', () => {
    renderBar(asset);
    expect(screen.queryByRole('button', { name: 'Farbe ändern' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Textfarbe ändern' })).toBeNull();
  });
});
