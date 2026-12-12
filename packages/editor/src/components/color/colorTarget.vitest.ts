// SPDX-License-Identifier: AGPL-3.0-only
import { brandDefault } from '@ggraphic/core';
import { describe, expect, it, vi } from 'vitest';

import { backgroundPick, colorTargetOf } from './colorTarget.js';

import type { FloatingModuleState } from '../../hooks/useFloatingModuleState.js';

const BACKGROUND = {
  colors: [{ id: 'a', label: 'Eigen', color: '#112233' }],
  currentColor: '#112233',
  onColorChange: () => {},
};

describe('colorTargetOf', () => {
  it('shows the accent over the whole text as the text colour', () => {
    const text = {
      type: 'text',
      data: { id: 't', fill: '#000000', text: '=={#ff0000}Hallo==' },
    } as unknown as FloatingModuleState;
    const target = colorTargetOf(text, null, brandDefault);
    expect(target?.kind).toBe('text');
    expect(target?.value.toLowerCase()).toBe('#ff0000');
    expect(target?.textFirst?.length).toBeGreaterThan(0);
  });

  it('plain text shows its fill', () => {
    const text = { type: 'text', data: { id: 't', fill: '#00ff00' } } as FloatingModuleState;
    expect(colorTargetOf(text, null, brandDefault)).toMatchObject({
      kind: 'text',
      value: '#00ff00',
    });
  });

  it('a palette-only background offers just the template colours', () => {
    const plane = { type: 'background', data: { id: 'bg' } } as FloatingModuleState;
    const target = colorTargetOf(plane, { ...BACKGROUND, paletteOnly: true }, brandDefault);
    expect(target?.kind).toBe('background');
    expect(target?.paletteOnly).toBe(true);
    expect(target?.palette.map((c) => c.value)).toEqual(['#112233']);
  });

  it('an open background adds the brand colours', () => {
    const plane = { type: 'background', data: { id: 'bg' } } as FloatingModuleState;
    const target = colorTargetOf(plane, BACKGROUND, brandDefault);
    expect(target?.paletteOnly).toBe(false);
    expect(target?.palette.length).toBeGreaterThan(1);
  });

  it('a shape is a fill', () => {
    const shape = { type: 'shape', data: { id: 's', fill: '#abcdef' } } as FloatingModuleState;
    expect(colorTargetOf(shape, null, brandDefault)).toMatchObject({
      kind: 'fill',
      value: '#abcdef',
    });
  });

  it('an asset has nothing to colour', () => {
    const asset = { type: 'asset', data: { id: 'a' } } as unknown as FloatingModuleState;
    expect(colorTargetOf(asset, null, brandDefault)).toBeNull();
    expect(colorTargetOf(null, null, brandDefault)).toBeNull();
  });
});

describe('backgroundPick', () => {
  it('removes the photo and the selection when the colour lies under it', () => {
    const onColorChange = vi.fn();
    const onImageChange = vi.fn();
    const onDeselect = vi.fn();
    const photo = { type: 'image', data: { id: 'p', isPhoto: true } } as FloatingModuleState;
    backgroundPick(photo, { onColorChange, onImageChange }, onDeselect)('#112233', 'brand.primary');
    expect(onImageChange).toHaveBeenCalledWith(null, undefined, null);
    expect(onColorChange).toHaveBeenCalledWith('#112233', 'brand.primary');
    expect(onDeselect).toHaveBeenCalledOnce();
  });

  it('on the plane it is the plain colour change', () => {
    const onColorChange = vi.fn();
    const plane = { type: 'background', data: { id: 'bg' } } as FloatingModuleState;
    expect(backgroundPick(plane, { onColorChange })).toBe(onColorChange);
  });
});
