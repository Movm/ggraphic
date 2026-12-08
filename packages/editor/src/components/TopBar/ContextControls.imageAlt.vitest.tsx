// SPDX-License-Identifier: AGPL-3.0-only
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { ContextControls } from './ContextControls.js';
import { axe } from '../../test-utils';

import type { FloatingModuleState } from '../../hooks/useFloatingModuleState.js';

/**
 * #258: „Bildbeschreibung“ for the selected picture — an own image (`UserImageInstance.alt`) and a
 * template picture that names an `altKey`. A real label, a hint that empty means decoration, and
 * the keyboard alone gets there.
 */

const HANDLERS = {
  handleMoveLayer: () => {},
  handleDuplicate: () => {},
  handleColorSelect: () => {},
  handleOpacityChange: () => {},
  handleFontSizeChange: () => {},
};

const templatePicture: FloatingModuleState = {
  type: 'image',
  data: { id: 'background-image', isPhoto: true, alt: '', altEditable: true },
};
const ownImage: FloatingModuleState = {
  type: 'user-image',
  data: { id: 'u1', src: 'https://example.org/feld.jpg', alt: 'Ein Feld' },
};

function renderBar(module: FloatingModuleState, handleImageAltChange = vi.fn()) {
  const view = render(
    <ContextControls
      selectedElement={module.data.id}
      activeFloatingModule={module}
      canMoveUp={false}
      canMoveDown={false}
      canDuplicate={false}
      handlers={{ ...HANDLERS, handleImageAltChange }}
    />
  );
  return { ...view, handleImageAltChange };
}

describe('Bildbeschreibung', () => {
  it('a template picture: typed by keyboard alone, each change reaches the page', async () => {
    const user = userEvent.setup();
    const { handleImageAltChange } = renderBar(templatePicture);

    const trigger = screen.getByRole('button', { name: 'Bildbeschreibung' });
    trigger.focus();
    await user.keyboard('{Enter}');

    const field = screen.getByRole('textbox', { name: 'Bildbeschreibung' });
    expect(field).toHaveAccessibleDescription('Leer lassen, wenn das Bild nur schmückt.');
    await user.click(field);
    await user.keyboard('Wald');
    expect(handleImageAltChange).toHaveBeenLastCalledWith('background-image', 'Wald');

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(trigger).toHaveFocus();
  });

  it('an own image: shows its text and can be emptied (decoration)', async () => {
    const user = userEvent.setup();
    const { handleImageAltChange, baseElement } = renderBar(ownImage);

    await user.click(screen.getByRole('button', { name: 'Bildbeschreibung' }));
    const field = screen.getByRole('textbox', { name: 'Bildbeschreibung' });
    expect(field).toHaveValue('Ein Feld');
    await user.clear(field);
    expect(handleImageAltChange).toHaveBeenLastCalledWith('u1', '');
    expect(await axe(baseElement)).toHaveNoViolations();
  });

  it('is not offered for a picture without an altKey or without a source', () => {
    renderBar({ type: 'image', data: { id: 'logo' } });
    expect(screen.queryByRole('button', { name: 'Bildbeschreibung' })).toBeNull();
  });
});
