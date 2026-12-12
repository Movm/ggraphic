// SPDX-License-Identifier: AGPL-3.0-only
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { axe } from '../../test-utils';
import { SwatchGrid } from './SwatchGrid.js';

import type { ColorOption } from '../../utils/colorOptions.js';

const OPTIONS: ColorOption[] = [
  { id: 'g', name: 'Grün', value: '#43a047', ref: 'brand.primary' as ColorOption['ref'] },
  { id: 'b', name: 'Blau', value: '#0BA1DD' },
  { id: 'r', name: 'Rot', value: '#E53935' },
];

describe('SwatchGrid', () => {
  it('markiert die gewählte Farbe trotz anderer Schreibweise', () => {
    render(<SwatchGrid options={OPTIONS} value="#43A047" onPick={() => {}} label="Farben" />);
    expect(screen.getByRole('button', { name: 'Grün' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Blau' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('ruft onPick mit Wert und ref', async () => {
    const onPick = vi.fn();
    render(<SwatchGrid options={OPTIONS} value={null} onPick={onPick} label="Farben" />);
    await userEvent.click(screen.getByRole('button', { name: 'Grün' }));
    expect(onPick).toHaveBeenCalledWith('#43a047', 'brand.primary');
  });

  it('Pfeil rechts fokussiert den nächsten Swatch', async () => {
    render(<SwatchGrid options={OPTIONS} value="#43A047" onPick={() => {}} label="Farben" />);
    screen.getByRole('button', { name: 'Grün' }).focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('button', { name: 'Blau' })).toHaveFocus();
  });

  it('genau ein Swatch hat tabIndex 0', () => {
    render(<SwatchGrid options={OPTIONS} value="#0BA1DD" onPick={() => {}} label="Farben" />);
    const tabbable = screen.getAllByRole('button').filter((b) => b.tabIndex === 0);
    expect(tabbable).toHaveLength(1);
    expect(tabbable[0]).toHaveAccessibleName('Blau');
  });

  it('hat keine axe-Verstöße', async () => {
    const { container } = render(
      <SwatchGrid options={OPTIONS} value="#43A047" onPick={() => {}} label="Farben" />
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
