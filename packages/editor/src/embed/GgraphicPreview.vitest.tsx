// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `GgraphicPreview` without an editor: a template of a pack becomes an image, and the registers
 * are filled the way `GgraphicEditor` fills them, once per brand.
 */
import { brandDefault } from '@ggraphic/core';
import { CANVAS_DOCUMENT_VERSION } from '@ggraphic/schema';
import { act, render, screen } from '@testing-library/react';
import React, { useEffect } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { activeBrand, registerBrandPacks } from '../brand/brandRegistry.js';
import { resetPreviews } from '../components/PreviewQueue.js';
import { getTemplate } from '../templates/registry.js';

import { GgraphicPreview, loadTemplatePack, templatePackFromJson } from './index.js';

const drawn = vi.hoisted(() => ({ states: [] as Record<string, unknown>[] }));

vi.mock('../brand/brandRegistry.js', async (importOriginal) => {
  const actual = await importOriginal<{ registerBrandPacks: typeof registerBrandPacks }>();
  return { ...actual, registerBrandPacks: vi.fn(actual.registerBrandPacks) };
});

// The queue is what is under test; the canvas itself is `PagePreview`'s own business.
vi.mock('../components/PagePreview.js', () => ({
  PagePreview: ({
    onRendered,
    state,
  }: {
    onRendered: (dataUrl: string) => void;
    state: Record<string, unknown>;
  }) => {
    useEffect(() => {
      drawn.states.push(state);
      onRendered('data:image/png;base64,AAAA');
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    return <div data-testid="stage" />;
  },
}));

const template = {
  formatVersion: 1,
  id: 'preview-headline',
  version: 1,
  kind: 'template',
  family: 'headline',
  title: { en: 'Headline' },
  description: { en: 'A plain headline.' },
  tags: { occasions: [], topics: [] },
  formats: ['4:5'],
  schemes: ['primary'],
  schemaVersion: CANVAS_DOCUMENT_VERSION,
  pages: [{ state: { additionalTexts: [] } }],
  provenance: { author: 'test', reviewed: '2026-11-01', licence: 'CC0-1.0' },
};
const pack = templatePackFromJson([template]);
// One promise for every render: `use` needs the same one each time.
const loading = loadTemplatePack([template]);

afterEach(() => {
  resetPreviews();
  drawn.states.length = 0;
  vi.mocked(registerBrandPacks).mockClear();
});

// The first mount loads the lazy chunk and its module graph, slow on a cold run (see GgraphicEditor.vitest).
describe('GgraphicPreview', { timeout: 30_000 }, () => {
  it("draws a pack's template as an image and registers what the editor would, once", async () => {
    render(
      <>
        <GgraphicPreview
          brand={brandDefault}
          templates={pack}
          templateId="preview-headline"
          alt="one"
        />
        <GgraphicPreview
          brand={brandDefault}
          templates={pack}
          templateId="preview-headline"
          alt="two"
        />
      </>
    );

    const one = await screen.findByRole('img', { name: 'one' }, { timeout: 20_000 });
    await screen.findByRole('img', { name: 'two' });
    expect(one).toHaveAttribute('src', 'data:image/png;base64,AAAA');
    expect(getTemplate('preview-headline')).toBeDefined();
    expect(activeBrand()).toBe(brandDefault);
    // Two previews, one brand: registered once. One key: drawn once, the image shared.
    expect(registerBrandPacks).toHaveBeenCalledTimes(1);
    expect(drawn.states).toHaveLength(1);
  });

  it('keeps two packs apart that use the same template id', async () => {
    const other = templatePackFromJson([
      { ...template, pages: [{ state: { additionalTexts: [{ id: 'other-pack' }] } }] },
    ]);
    const { unmount } = render(
      <GgraphicPreview
        brand={brandDefault}
        templates={pack}
        templateId="preview-headline"
        alt="a"
      />
    );
    await screen.findByRole('img', { name: 'a' }, { timeout: 20_000 });
    unmount();
    render(
      <GgraphicPreview
        brand={brandDefault}
        templates={other}
        templateId="preview-headline"
        alt="b"
      />
    );
    await screen.findByRole('img', { name: 'b' }, { timeout: 20_000 });
    // A shared cache key would hand the second pack the first pack's image without drawing it.
    expect(drawn.states).toHaveLength(2);
  });

  it('draws a stored page and accepts a pack that is still loading', async () => {
    // Awaited: the pack's promise suspends inside the act scope.
    await act(async () => {
      render(
        <GgraphicPreview
          brand={brandDefault}
          templates={loading}
          page={{ configId: 'preview-headline', state: { additionalTexts: [{ id: 'x' }] } }}
          alt="stored"
        />
      );
    });
    await screen.findByRole('img', { name: 'stored' }, { timeout: 20_000 });
    expect(drawn.states[0]).toEqual({ additionalTexts: [{ id: 'x' }] });
  });
});

// Keeps `React` referenced for the JSX transform of older configs.
void React;
