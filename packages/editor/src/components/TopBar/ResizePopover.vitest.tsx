// SPDX-License-Identifier: AGPL-3.0-only
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ResizePopover, type ResizePopoverProps } from './ResizePopover.js';
import { registerCanvasFormats, type CanvasFormat } from '../../formats/index.js';
import { registerMessages } from '../../i18n/messages.js';
import { axe } from '../../test-utils.js';

vi.mock('../../utils/editorToast.js', () => {
  const toast = Object.assign(vi.fn(), { error: vi.fn() });
  return { toast };
});

const story: CanvasFormat = {
  id: 'story-9-16',
  label: 'Story',
  description: '1080 × 1920 · 9:16',
  group: 'post',
  category: 'digital',
  width: 1080,
  height: 1920,
  dpi: 72,
  iconKey: 'portrait',
  defaultExport: 'png',
  exportable: ['png', 'jpeg'],
  print: null,
};
const flyer: CanvasFormat = {
  ...story,
  id: 'print-a6',
  label: 'Flyer A6',
  group: 'print',
  category: 'print',
  width: 500,
  height: 700,
  print: {
    trimMm: { w: 105, h: 148 },
    bleedMm: 3,
    safeMm: 4,
    exportDpi: 300,
    pageCount: 1,
    imprint: 'last-page',
  },
};

beforeEach(() => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  registerCanvasFormats([story, flyer]);
});
afterEach(() => {
  registerCanvasFormats([]);
  registerMessages('de');
});

const pages = [
  {
    id: 'p1',
    configId: 'c',
    state: { additionalTexts: [{ id: 't', x: 100, y: 100, width: 200, fontSize: 40 }] },
  },
  { id: 'p2', configId: 'c', state: {} },
];

function setup(props: Partial<ResizePopoverProps> = {}) {
  const service = { copy: vi.fn(async () => true), persistFormat: vi.fn(async () => {}) };
  const resizeInPlace = vi.fn(() => true);
  const view = render(
    <ResizePopover
      formatId="post-portrait"
      pages={pages}
      service={service}
      resizeInPlace={resizeInPlace}
      hostControl={{ open: true, onOpenChange: () => {} }}
      {...props}
    />
  );
  return { service, resizeInPlace, ...view };
}

describe('ResizePopover', () => {
  it('draws no button when the host opens it from its own menu in the bar', () => {
    const { container } = setup({
      hostControl: { open: true, onOpenChange: () => {}, anchor: 'bar' },
    });
    expect(screen.queryByRole('button', { name: 'Größe ändern' })).toBeNull();
    expect(container.querySelector('.left-1\\/2.bottom-0')).toBeTruthy();
  });

  it('is a labelled dialog with a search field, recommended formats and grouped radio lists', () => {
    setup();
    const dialog = screen.getByRole('dialog', { name: 'Größe des Designs ändern' });
    expect(within(dialog).getByRole('searchbox', { name: 'Formate durchsuchen' })).toBeTruthy();
    const recommended = within(dialog).getByRole('radiogroup', { name: 'Empfohlen' });
    expect(within(recommended).getAllByRole('radio')).toHaveLength(3);
    const all = within(dialog).getByRole('radiogroup', { name: 'Formate' });
    // Digital document: no print group, the current format is marked.
    expect(within(all).queryByText('Flyer A6')).toBeNull();
    expect(within(all).getByText('Aktuell')).toBeTruthy();
    expect(within(all).getByText('1080 × 1920 px')).toBeTruthy();
    expect(within(dialog).getByRole('heading', { name: 'Beiträge' })).toBeTruthy();
  });

  it('offers print formats only for a print document', () => {
    setup({ formatId: 'print-a6' });
    expect(screen.queryByText('Quadrat 1:1')).toBeNull();
    expect(screen.getAllByText('Flyer A6').length).toBeGreaterThan(0);
  });

  it('keeps both actions disabled until a different format is chosen', async () => {
    const user = userEvent.setup();
    setup();
    const copy = screen.getByRole('button', { name: 'Kopieren & Größe ändern' });
    const inPlace = screen.getByRole('button', { name: 'Die Größe dieses Designs anpassen' });
    expect(copy).toHaveProperty('disabled', true);
    expect(inPlace).toHaveProperty('disabled', true);
    await user.click(
      within(screen.getByRole('radiogroup', { name: 'Formate' })).getByLabelText(/Quadrat 1:1/)
    );
    expect(copy).toHaveProperty('disabled', false);
    expect(inPlace).toHaveProperty('disabled', false);
  });

  it('search narrows the list, announces the count and hides the recommendations', async () => {
    const user = userEvent.setup();
    setup();
    await user.type(screen.getByRole('searchbox'), '1920');
    expect(screen.getByRole('status').textContent).toBe('2 Formate gefunden');
    expect(screen.queryByRole('radiogroup', { name: 'Empfohlen' })).toBeNull();
    await user.clear(screen.getByRole('searchbox'));
    await user.type(screen.getByRole('searchbox'), 'zzz');
    expect(screen.getByRole('status').textContent).toBe('Kein Format gefunden');
  });

  it('copy: the chosen pages arrive laid out for the target, the host stores them', async () => {
    const user = userEvent.setup();
    const { service } = setup();
    await user.click(screen.getByLabelText(/Story/, { selector: 'input[name="resize-format"]' }));
    await user.click(screen.getByRole('checkbox', { name: 'Seite 2' }));
    await user.click(screen.getByRole('button', { name: 'Kopieren & Größe ändern' }));
    await waitFor(() => expect(service.copy).toHaveBeenCalledTimes(1));
    const [formatId, sent] = service.copy.mock.calls[0] as unknown as [string, typeof pages];
    expect(formatId).toBe('story-9-16');
    expect(sent.map((p) => p.id)).toEqual(['p1']);
    // 1080 × 1350 → 1080 × 1920: the width decides, factor 1, content moved down by 285.
    expect(sent[0]!.state).toMatchObject({ additionalTexts: [{ x: 100, y: 385, fontSize: 40 }] });
  });

  it('in place: resizes the whole design once, then lets the host store the format', async () => {
    const user = userEvent.setup();
    const { service, resizeInPlace } = setup();
    await user.click(screen.getByLabelText(/Story/, { selector: 'input[name="resize-format"]' }));
    await user.click(screen.getByRole('button', { name: 'Die Größe dieses Designs anpassen' }));
    await waitFor(() => expect(service.persistFormat).toHaveBeenCalledWith('story-9-16'));
    expect(resizeInPlace).toHaveBeenCalledWith('story-9-16', undefined);
  });

  it('a host rule blocks a target and says why', () => {
    setup({
      service: {
        copy: async () => true,
        canResizeTo: (_from, to) => (to === 'story-9-16' ? { reason: 'Nur im Entwurf' } : true),
      },
    });
    const radio = screen.getByLabelText(/Story/, { selector: 'input[name="resize-format"]' });
    expect(radio).toHaveProperty('disabled', true);
    expect(radio.getAttribute('aria-describedby')).toBeTruthy();
    expect(screen.getByText('Nur im Entwurf')).toBeTruthy();
  });

  it('speaks English with the English catalogue', () => {
    registerMessages('en');
    setup();
    expect(screen.getByRole('dialog', { name: 'Resize design' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Copy & resize' })).toBeTruthy();
  });

  it('has no accessibility violations', async () => {
    const { baseElement } = setup();
    expect(await axe(baseElement)).toHaveNoViolations();
  });
});
