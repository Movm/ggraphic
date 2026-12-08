// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';

import { carryPictureAlts, clearReplacedPictureAlts, pictureAltKeys } from './pictureAltState.js';

import type { CanvasElementConfig } from '../configs/types.js';

const photo = {
  id: 'photo',
  type: 'image',
  x: 0,
  y: 0,
  width: 10,
  height: 10,
  srcKey: 'photoSrc',
  altKey: 'photoAlt',
} as CanvasElementConfig;
const logo = { id: 'logo', type: 'image', x: 0, y: 0, width: 10, height: 10, src: 'l.svg' };
const ELEMENTS = [photo, logo as CanvasElementConfig, { ...photo, id: 'again' }];

describe('pictureAltKeys', () => {
  it('names each altKey of the pictures once, as the same array for the same elements', () => {
    expect(pictureAltKeys(ELEMENTS)).toEqual(['photoAlt']);
    expect(pictureAltKeys(ELEMENTS)).toBe(pictureAltKeys(ELEMENTS));
    expect(pictureAltKeys([logo as CanvasElementConfig])).toEqual([]);
  });
});

describe('carryPictureAlts', () => {
  it('fills an alt text the config dropped, and leaves one it read back', () => {
    expect(carryPictureAlts(ELEMENTS, { photoAlt: 'Wald' }, { photoSrc: 'a' })).toEqual({
      photoSrc: 'a',
      photoAlt: 'Wald',
    });
    expect(carryPictureAlts(ELEMENTS, { photoAlt: 'Wald' }, { photoAlt: 'Feld' })).toEqual({
      photoAlt: 'Feld',
    });
    const built = { photoSrc: 'a' };
    expect(carryPictureAlts(ELEMENTS, {}, built)).toBe(built);
  });
});

describe('clearReplacedPictureAlts', () => {
  const clear = (prev: Record<string, unknown>, next: Record<string, unknown>) =>
    clearReplacedPictureAlts(ELEMENTS, prev, next);

  it('blanks the alt text of a template picture whose source changed', () => {
    expect(clear({ photoSrc: 'a', photoAlt: 'Wald' }, { photoSrc: 'b', photoAlt: 'Wald' })).toEqual(
      { photoSrc: 'b', photoAlt: '' }
    );
    // Removed photo: the text goes with it.
    expect(clear({ photoSrc: 'a', photoAlt: 'Wald' }, { photoSrc: '', photoAlt: 'Wald' })).toEqual({
      photoSrc: '',
      photoAlt: '',
    });
  });

  it('keeps a text set in the same step, and a text when the source stays', () => {
    const both = { photoSrc: 'b', photoAlt: 'Feld' };
    expect(clear({ photoSrc: 'a', photoAlt: 'Wald' }, both)).toBe(both);
    const same = { photoSrc: 'a', photoAlt: 'Wald', other: 1 };
    expect(clear({ photoSrc: 'a', photoAlt: 'Wald' }, same)).toBe(same);
  });

  it('keeps the text when a blob preview becomes its uploaded URL', () => {
    const next = { photoSrc: 'https://cdn/a.jpg', photoAlt: 'Wald' };
    expect(clear({ photoSrc: 'blob:x', photoAlt: 'Wald' }, next)).toBe(next);
  });

  it('drops the alt of an own image whose src changed, and only that one', () => {
    const prev = {
      userImageInstances: [
        { id: 'u1', src: 'a', alt: 'Eins' },
        { id: 'u2', src: 'c', alt: 'Zwei' },
      ],
    };
    const next = {
      userImageInstances: [
        { id: 'u1', src: 'b', alt: 'Eins' },
        { id: 'u2', src: 'c', alt: 'Zwei' },
      ],
    };
    expect(clear(prev, next)).toEqual({
      userImageInstances: [
        { id: 'u1', src: 'b' },
        { id: 'u2', src: 'c', alt: 'Zwei' },
      ],
    });
    const upload = { userImageInstances: [{ id: 'u1', src: 'https://cdn/a', alt: 'Eins' }] };
    expect(clear({ userImageInstances: [{ id: 'u1', src: 'blob:a', alt: 'Eins' }] }, upload)).toBe(
      upload
    );
  });
});
