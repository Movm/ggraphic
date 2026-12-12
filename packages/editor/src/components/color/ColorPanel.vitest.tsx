// SPDX-License-Identifier: AGPL-3.0-only
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { axe } from '../../test-utils';
import { CanvasEditorProvider } from '../../CanvasEditorProvider.js';
import { pushRecentColor, type CanvasRecentColorsState } from '../../hostServices.js';
import { messages } from '../../i18n/catalogue.js';
import { ColorPanel } from './ColorPanel.js';

import type { ColorOption } from '../../utils/colorOptions.js';
import type { ColorTarget } from './colorTarget.js';

const t = () => messages().colorPanel;

const PALETTE: ColorOption[] = [
  { id: 'g', name: 'Forest', value: '#1B5E20' },
  { id: 'b', name: 'Sky', value: '#0BA1DD' },
  { id: 'y', name: 'Sand', value: '#F5F1E9' },
];
const TEXT_FIRST: ColorOption[] = [
  { id: 't', name: 'Textschwarz', value: '#111111' },
  { id: 'g2', name: 'Forest Text', value: '#1B5E20' },
];

function target(overrides: Partial<ColorTarget> = {}): ColorTarget {
  return { kind: 'fill', value: '#1B5E20', palette: PALETTE, paletteOnly: false, ...overrides };
}

/** A recent-colours service of its own per test; it outlives unmount/remount within one test. */
function createRecentService() {
  let state: CanvasRecentColorsState = { colors: [], push };
  const listeners = new Set<() => void>();
  function push(color: string) {
    state = { colors: pushRecentColor(state.colors, color), push };
    listeners.forEach((l) => l());
  }
  return {
    push,
    useRecentColors: () =>
      React.useSyncExternalStore(
        (l) => {
          listeners.add(l);
          return () => listeners.delete(l);
        },
        () => state,
        () => state
      ),
  };
}

let recentService = createRecentService();
beforeEach(() => {
  recentService = createRecentService();
});
afterEach(() => {
  delete (window as { EyeDropper?: unknown }).EyeDropper;
});

function renderPanel(
  t0: ColorTarget,
  props: Partial<React.ComponentProps<typeof ColorPanel>> = {}
) {
  const onPick = vi.fn();
  const view = render(
    <CanvasEditorProvider services={{ recentColors: recentService }}>
      <ColorPanel target={t0} documentColors={[]} onPick={onPick} {...props} />
    </CanvasEditorProvider>
  );
  return { onPick, ...view };
}

describe('ColorPanel', () => {
  it('fokussiert das Suchfeld beim Öffnen, außer mit autoFocusSearch={false}', () => {
    const first = renderPanel(target());
    expect(screen.getByRole('searchbox')).toHaveFocus();
    first.unmount();
    renderPanel(target(), { autoFocusSearch: false });
    expect(screen.getByRole('searchbox')).not.toHaveFocus();
  });

  it('Text: textFirst steht vor der Palette, doppelte Farben nur einmal', () => {
    renderPanel(target({ kind: 'text', textFirst: TEXT_FIRST }));
    const group = screen.getByRole('group', { name: t().brand });
    const names = within(group)
      .getAllByRole('button')
      .map((b) => b.getAttribute('aria-label'));
    expect(names).toEqual(['Textschwarz', 'Forest Text', 'Sky', 'Sand']);
  });

  it('Hex-Eingabe ergibt einen Treffer, Enter übernimmt ihn', async () => {
    const { onPick } = renderPanel(target());
    await userEvent.type(screen.getByRole('searchbox'), '#26c6da{Enter}');
    expect(screen.getByRole('button', { name: t().hexHit('#26C6DA') })).toBeInTheDocument();
    expect(onPick).toHaveBeenCalledWith('#26C6DA');
  });

  it('„blau“ findet Sky über die Farbfamilie', async () => {
    renderPanel(target());
    await userEvent.type(screen.getByRole('searchbox'), 'blau');
    expect(screen.getByRole('button', { name: 'Sky' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Forest' })).not.toBeInTheDocument();
  });

  it('ohne Treffer erscheint der Hinweis', async () => {
    renderPanel(target());
    await userEvent.type(screen.getByRole('searchbox'), 'xyz');
    expect(screen.getByText(t().noResults)).toBeInTheDocument();
  });

  it('paletteOnly: kein Wähler, kein Hex-Treffer, nur Palette in Recent', async () => {
    const { container } = renderPanel(target({ paletteOnly: true }), {
      documentColors: [
        { color: '#0BA1DD', count: 2 },
        { color: '#ABCDEF', count: 1 },
      ],
    });
    expect(container.querySelector('input[type=color]')).toBeNull();
    expect(screen.queryByRole('button', { name: t().eyedropper })).toBeNull();
    const group = screen.getByRole('group', { name: t().inDocument });
    expect(within(group).getAllByRole('button')).toHaveLength(1);
    await userEvent.type(screen.getByRole('searchbox'), '#26c6da');
    expect(screen.queryByRole('button', { name: t().hexHit('#26C6DA') })).toBeNull();
    expect(screen.getByText(t().noResults)).toBeInTheDocument();
  });

  it('paletteOnly: ein Recent-Wert außerhalb der Palette erscheint nicht', () => {
    act(() => {
      recentService.push('#ABCDEF');
      recentService.push('#1B5E20');
    });
    renderPanel(target({ paletteOnly: true, palette: [PALETTE[0]!] }));
    const group = screen.getByRole('group', { name: t().recent });
    expect(within(group).getAllByRole('button')).toHaveLength(1);
  });

  it('übernimmt per Klick und merkt sich die Farbe', async () => {
    const { onPick, unmount } = renderPanel(target());
    await userEvent.click(screen.getByRole('button', { name: 'Sand' }));
    expect(onPick).toHaveBeenCalledWith('#F5F1E9');
    unmount();
    renderPanel(target());
    const recent = screen.getByRole('group', { name: t().recent });
    expect(within(recent).getAllByRole('button')[0]).toHaveStyle({ backgroundColor: '#F5F1E9' });
  });

  it('Vorschau legt keinen Recent-Eintrag an', () => {
    const onPreview = vi.fn();
    const { container, unmount } = renderPanel(target(), { onPreview });
    const input = container.querySelector('input[type=color]') as HTMLInputElement;
    fireEvent.input(input, { target: { value: '#123abc' } });
    expect(onPreview).toHaveBeenCalledWith('#123ABC');
    unmount();
    renderPanel(target());
    const recent = screen.queryByRole('group', { name: t().recent });
    const buttons = recent ? within(recent).queryAllByRole('button') : [];
    expect(buttons.some((b) => b.style.backgroundColor === 'rgb(18, 58, 188)')).toBe(false);
  });

  it('Pipette: ohne window.EyeDropper kein Knopf', () => {
    renderPanel(target());
    expect(screen.queryByRole('button', { name: t().eyedropper })).toBeNull();
  });

  it('Pipette: übernimmt die gewählte Farbe', async () => {
    const open = vi.fn().mockResolvedValue({ sRGBHex: '#26c6da' });
    window.EyeDropper = class {
      open = open;
    };
    const { onPick } = renderPanel(target());
    await userEvent.click(screen.getByRole('button', { name: t().eyedropper }));
    expect(onPick).toHaveBeenCalledWith('#26C6DA');
  });

  it('Pipette: Abbruch ändert nichts und wirft nicht', async () => {
    const open = vi.fn().mockRejectedValue(new DOMException('abort', 'AbortError'));
    window.EyeDropper = class {
      open = open;
    };
    const { onPick } = renderPanel(target());
    await userEvent.click(screen.getByRole('button', { name: t().eyedropper }));
    expect(open).toHaveBeenCalled();
    expect(onPick).not.toHaveBeenCalled();
  });

  it('hat keine axe-Verstöße', async () => {
    const { container } = renderPanel(target());
    expect(await axe(container)).toHaveNoViolations();
  });

  describe('Überall ersetzen', () => {
    const DOC = [
      { color: '#1B5E20', count: 3 },
      { color: '#ABCDEF', count: 1 },
    ];

    it('Knopf „…“, dann ein Standard-Swatch: ersetzt statt zu färben', async () => {
      const onReplaceAll = vi.fn();
      const { onPick } = renderPanel(target(), { documentColors: DOC, onReplaceAll });
      await userEvent.click(screen.getByRole('button', { name: t().replaceAll('#1B5E20') }));
      await userEvent.click(screen.getByRole('button', { name: t().standardNames.red }));
      expect(onReplaceAll).toHaveBeenCalledWith('#1B5E20', '#E53935');
      expect(onPick).not.toHaveBeenCalled();

      await userEvent.click(screen.getByRole('button', { name: t().standardNames.red }));
      expect(onReplaceAll).toHaveBeenCalledTimes(1);
      expect(onPick).toHaveBeenCalledWith('#E53935');
    });

    it('trägt die Rolle der Markenfarbe in den Ersatz mit', async () => {
      const onReplaceAll = vi.fn();
      const branded: ColorOption = {
        id: 'p',
        name: 'Brand',
        value: '#0BA1DD',
        ref: 'brand.primary',
      };
      renderPanel(target({ palette: [branded] }), { documentColors: DOC, onReplaceAll });
      await userEvent.click(screen.getByRole('button', { name: t().replaceAll('#1B5E20') }));
      const brand = screen.getByRole('group', { name: t().brand });
      await userEvent.click(within(brand).getByRole('button', { name: 'Brand' }));
      expect(onReplaceAll).toHaveBeenCalledWith('#1B5E20', '#0BA1DD', 'brand.primary');
    });

    it('der Hinweis verspricht nicht nur Esc und hat einen Abbrechen-Knopf', async () => {
      const onReplaceAll = vi.fn();
      const { onPick } = renderPanel(target(), { documentColors: DOC, onReplaceAll });
      await userEvent.click(screen.getByRole('button', { name: t().replaceAll('#1B5E20') }));
      expect(screen.getByRole('status')).not.toHaveTextContent(/Esc/);
      await userEvent.click(screen.getByRole('button', { name: t().replaceCancel }));
      expect(screen.queryByRole('status')).toBeNull();
      await userEvent.click(screen.getByRole('button', { name: t().standardNames.red }));
      expect(onReplaceAll).not.toHaveBeenCalled();
      expect(onPick).toHaveBeenCalledWith('#E53935');
    });

    it('der Knopf „…“ sitzt in der Einheit seines Swatches und bricht nicht allein um', () => {
      renderPanel(target(), { documentColors: DOC, onReplaceAll: vi.fn() });
      const hex = DOC[0]!.color.toUpperCase();
      const more = screen.getByRole('button', { name: t().replaceAll(hex) });
      const unit = more.parentElement!;
      expect(unit.children).toHaveLength(2);
      expect(unit.className).toMatch(/\brelative\b/);
      expect(more.className).toMatch(/\babsolute\b/);
      // 16 px badge + 4 px on each side = 24 px target (2.5.8); 32 px on phones.
      expect(more.className).toContain('before:inset-[-4px]');
      expect(more.className).toContain('max-canvas-mobile:before:inset-[-8px]');
      expect(unit.firstElementChild).toHaveStyle({ backgroundColor: hex });
    });

    it('Rechtsklick auf den Swatch stellt ebenfalls nach', async () => {
      const onReplaceAll = vi.fn();
      renderPanel(target(), { documentColors: DOC, onReplaceAll });
      const group = screen.getByRole('group', { name: t().inDocument });
      fireEvent.contextMenu(within(group).getAllByRole('button', { name: /Forest|#ABCDEF/ })[0]!);
      await userEvent.click(screen.getByRole('button', { name: t().standardNames.red }));
      expect(onReplaceAll).toHaveBeenCalledWith('#1B5E20', '#E53935');
    });

    it('Escape bricht ab', async () => {
      const onReplaceAll = vi.fn();
      const { onPick } = renderPanel(target(), { documentColors: DOC, onReplaceAll });
      await userEvent.click(screen.getByRole('button', { name: t().replaceAll('#1B5E20') }));
      await userEvent.keyboard('{Escape}');
      await userEvent.click(screen.getByRole('button', { name: t().standardNames.red }));
      expect(onReplaceAll).not.toHaveBeenCalled();
      expect(onPick).toHaveBeenCalledWith('#E53935');
    });

    it('ohne onReplaceAll gibt es keinen Knopf', () => {
      renderPanel(target(), { documentColors: DOC });
      expect(screen.queryByRole('button', { name: t().replaceAll('#1B5E20') })).toBeNull();
    });

    it('ist ohne Hover erreichbar: im Tab-Lauf, per Enter, nicht versteckt', async () => {
      const onReplaceAll = vi.fn();
      renderPanel(target(), { documentColors: DOC, onReplaceAll });
      const more = screen.getByRole('button', { name: t().replaceAll('#1B5E20') });
      expect(more).not.toHaveAttribute('tabindex', '-1');
      expect(more.className).not.toMatch(/hidden|opacity-0|invisible|group-hover/);
      more.focus();
      await userEvent.keyboard('{Enter}');
      await userEvent.click(screen.getByRole('button', { name: t().standardNames.red }));
      expect(onReplaceAll).toHaveBeenCalledWith('#1B5E20', '#E53935');
    });
  });

  it('der Wähler in „Zuletzt“ hat mobil eine 44-px-Trefferfläche', () => {
    const { container } = renderPanel(target());
    const label = container.querySelector('input[type=color]')!.closest('label')!;
    expect(label.className).toContain('max-canvas-mobile:before:inset-[-9px]');
  });

  describe('eigene Farbe', () => {
    afterEach(() => vi.useRealTimers());
    const drag = (input: HTMLInputElement, values: string[]) => {
      for (const value of values) {
        fireEvent.input(input, { target: { value } });
        vi.advanceTimersByTime(300);
      }
    };

    it('Ziehen merkt die Farbe nicht, erst der Abschluss einmal', () => {
      vi.useFakeTimers();
      const { container, unmount } = renderPanel(target());
      const input = container.querySelector('input[type=color]') as HTMLInputElement;
      drag(input, ['#112233', '#223344', '#334455']);
      fireEvent.change(input, { target: { value: '#445566' } });
      unmount();
      renderPanel(target());
      const recent = screen.getByRole('group', { name: t().recent });
      expect(within(recent).getAllByRole('button')).toHaveLength(1);
    });

    it('beim Ersetzen zeigt der Wähler keine Vorschau und ersetzt erst beim Abschluss', async () => {
      vi.useFakeTimers();
      const onPreview = vi.fn();
      const onReplaceAll = vi.fn();
      const { container, onPick } = renderPanel(target(), {
        documentColors: [{ color: '#1B5E20', count: 1 }],
        onReplaceAll,
        onPreview,
      });
      fireEvent.click(screen.getByRole('button', { name: t().replaceAll('#1B5E20') }));
      const input = container.querySelector('input[type=color]') as HTMLInputElement;
      drag(input, ['#112233', '#223344']);
      expect(onPreview).not.toHaveBeenCalled();
      expect(onPick).not.toHaveBeenCalled();
      expect(onReplaceAll).not.toHaveBeenCalled();
      fireEvent.change(input, { target: { value: '#334455' } });
      expect(onReplaceAll).toHaveBeenCalledTimes(1);
      expect(onReplaceAll).toHaveBeenCalledWith('#1B5E20', '#334455');
    });
  });

  describe('Fotofarben', () => {
    it('zeigt den Abschnitt mit den Farben des Fotos und übernimmt einen Klick', async () => {
      const { onPick } = renderPanel(target(), { photoColors: ['#C0FFEE'] });
      const group = screen.getByRole('group', { name: t().photo });
      await userEvent.click(within(group).getAllByRole('button')[0]!);
      expect(onPick).toHaveBeenCalledWith('#C0FFEE');
    });

    it('fehlt ohne Foto und bei paletteOnly', () => {
      const { unmount } = renderPanel(target());
      expect(screen.queryByRole('group', { name: t().photo })).toBeNull();
      unmount();
      renderPanel(target({ paletteOnly: true }), { photoColors: ['#C0FFEE'] });
      expect(screen.queryByRole('group', { name: t().photo })).toBeNull();
    });
  });
});
