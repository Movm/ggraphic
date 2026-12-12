// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';

import { type CanvasImageUrlService } from '../hostServices.js';
import { pagePhotoSources } from './pagePhotoSources.js';

const urls: CanvasImageUrlService = {
  previewWidth: 800,
  previewUrl: (u: string) => `https://cdn/preview/${u}`,
  originalUrl: (u: string) => `https://cdn/original/${u}`,
  placementUrl: (u: string) => u,
} as unknown as CanvasImageUrlService;

const image = (id: string, extra: Record<string, unknown>) => ({
  id,
  type: 'image',
  width: 100,
  height: 100,
  ...extra,
});

describe('pagePhotoSources', () => {
  it('resolves srcKey, static and function src, then user images, mapped to the small variant', () => {
    const elements = [
      image('bg', { srcKey: 'cover' }),
      { id: 'g', type: 'group', children: [image('s', { src: 'upload:static' })] },
      image('f', { src: (s: Record<string, unknown>) => String(s.dyn) }),
    ];
    const state = {
      cover: 'upload:cover',
      dyn: 'upload:dyn',
      userImageInstances: [{ src: 'upload:mine' }],
    };
    expect(pagePhotoSources(elements as never, state, urls)).toEqual([
      'https://cdn/preview/upload:cover',
      'https://cdn/preview/upload:static',
      'https://cdn/preview/upload:dyn',
    ]);
  });

  it('puts user images after elements, dedupes and skips empty srcs', () => {
    const elements = [image('bg', { srcKey: 'cover' }), image('x', { srcKey: 'missing' })];
    const state = {
      cover: 'a',
      userImageInstances: [{ src: 'a' }, { src: '' }, { src: 'b' }],
    };
    expect(pagePhotoSources(elements as never, state, urls)).toEqual([
      'https://cdn/preview/a',
      'https://cdn/preview/b',
    ]);
  });
});
