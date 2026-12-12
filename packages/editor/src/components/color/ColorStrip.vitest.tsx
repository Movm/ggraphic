// SPDX-License-Identifier: AGPL-3.0-only
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { messages } from '../../i18n/catalogue.js';
import { ColorStrip, stripOptions } from './ColorStrip.js';

import type { BrandPack } from '@ggraphic/core';
import type { ColorOption } from '../../utils/colorOptions.js';
import type { ColorTarget } from './colorTarget.js';

const PALETTE: ColorOption[] = [
  { id: 'g', name: 'Forest', value: '#1B5E20' },
  { id: 'b', name: 'Sky', value: '#0BA1DD' },
];
const TEXT_FIRST: ColorOption[] = [
  { id: 't', name: 'Textschwarz', value: '#111111' },
  { id: 'g2', name: 'Forest Text', value: '#1B5E20' },
];
const BRAND = { id: 'test', name: 'Test', palette: [], textPalette: [] } as unknown as BrandPack;

function target(overrides: Partial<ColorTarget> = {}): ColorTarget {
  return { kind: 'text', value: '#111111', palette: PALETTE, paletteOnly: false, ...overrides };
}

describe('stripOptions', () => {
  it('Text: Zuletzt verwendet, dann im Design, ohne Dubletten; der Rest ohne lead-Werte', () => {
    const { lead, rest } = stripOptions(
      target({ textFirst: TEXT_FIRST }),
      ['#8ABD24'],
      [{ color: '#1B5E20' }, { color: '#8abd24' }],
      BRAND
    );
    expect(lead.map((o) => o.value)).toEqual(['#8ABD24', '#1B5E20']);
    expect(rest[0]?.value).toBe('#111111');
    const values = rest.map((o) => o.value.toUpperCase());
    expect(values).not.toContain('#8ABD24');
    expect(values).not.toContain('#1B5E20');
  });

  it('höchstens 8 in lead', () => {
    const recent = Array.from({ length: 6 }, (_, i) => `#00000${i}`);
    const doc = Array.from({ length: 6 }, (_, i) => ({ color: `#11111${i}` }));
    expect(stripOptions(target(), recent, doc, BRAND).lead).toHaveLength(8);
  });

  it('paletteOnly: ein Wert außerhalb der Palette fehlt in lead', () => {
    const { lead, rest } = stripOptions(
      target({ paletteOnly: true }),
      ['#ABCDEF', '#0ba1dd'],
      [],
      BRAND
    );
    expect(lead.map((o) => o.value.toUpperCase())).toEqual(['#0BA1DD']);
    expect(rest.map((o) => o.value)).toEqual(['#1B5E20']);
  });

  it('paletteOnly ohne Treffer: rest ist die Palette', () => {
    const { lead, rest } = stripOptions(target({ paletteOnly: true }), ['#ABCDEF'], [], BRAND);
    expect(lead).toEqual([]);
    expect(rest).toEqual(PALETTE);
  });
});

function renderStrip(t0: ColorTarget = target()) {
  const onPick = vi.fn();
  const onExpand = vi.fn();
  const onClose = vi.fn();
  const { container } = render(
    <div>
      <button type="button">Leinwand</button>
      <ColorStrip
        target={t0}
        lead={[]}
        rest={PALETTE}
        onPick={onPick}
        onExpand={onExpand}
        onClose={onClose}
      />
    </div>
  );
  return { onPick, onExpand, onClose, container };
}

describe('ColorStrip', () => {
  it('ein Tipp auf einen Swatch übernimmt und lässt den Streifen offen', async () => {
    const { onPick, onClose } = renderStrip();
    await userEvent.click(screen.getByRole('button', { name: 'Sky' }));
    expect(onPick).toHaveBeenCalledWith('#0BA1DD', undefined);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('↑ ruft onExpand', async () => {
    const { onExpand } = renderStrip();
    await userEvent.click(screen.getByRole('button', { name: messages().colorPanel.expand }));
    expect(onExpand).toHaveBeenCalledOnce();
  });

  it('Escape und ein Tipp außerhalb schließen', async () => {
    const { onClose } = renderStrip();
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole('button', { name: 'Leinwand' }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('paletteOnly: kein Farbwähler', () => {
    const { container } = renderStrip(target({ paletteOnly: true }));
    expect(container.querySelector('input[type=color]')).toBeNull();
  });

  it('sonst gibt es den Farbwähler', () => {
    const { container } = renderStrip();
    expect(container.querySelector('input[type=color]')).not.toBeNull();
  });
});

describe('ColorStrip: eigene Farbe', () => {
  afterEach(() => vi.useRealTimers());

  it('Ziehen färbt live, gemerkt wird die Farbe einmal beim Abschluss', () => {
    vi.useFakeTimers();
    const onPick = vi.fn();
    const onCommit = vi.fn();
    render(
      <ColorStrip
        target={target()}
        lead={[]}
        rest={PALETTE}
        onPick={onPick}
        onCommit={onCommit}
        onExpand={() => {}}
        onClose={() => {}}
      />
    );
    const input = screen.getByLabelText(messages().common.ownColor);
    for (const value of ['#112233', '#223344', '#334455']) {
      fireEvent.input(input, { target: { value } });
      vi.advanceTimersByTime(300);
    }
    expect(onPick).toHaveBeenCalled();
    expect(onCommit).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: '#445566' } });
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit).toHaveBeenCalledWith('#445566');
  });
});
