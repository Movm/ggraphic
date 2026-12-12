// SPDX-License-Identifier: AGPL-3.0-only
import { type BindingRef, type BrandPack } from '@ggraphic/core';
import { wholeTextFormat } from '@ggraphic/schema';

import { type BackgroundControls } from '../../configs/types.js';
import { type FloatingModuleState } from '../../hooks/useFloatingModuleState.js';
import { brandColors, fontColors, type ColorOption } from '../../utils/colorOptions.js';

/** What the colour panel colours, and which swatches it may offer for it. */
export type ColorTarget = {
  kind: 'text' | 'fill' | 'background';
  value: string;
  /** Offered before `palette` (text colours first for a text). */
  textFirst?: readonly ColorOption[];
  palette: readonly ColorOption[];
  /** Only the palette may be picked: no custom colour, hex or eyedropper. */
  paletteOnly: boolean;
};

/**
 * What the colour button of the context bar colours for the selection, or null when there is
 * nothing to colour (assets are fixed brand graphics). The colour plane and the photo over it
 * take the template's own swatches; everything else the brand's.
 */
export function colorTargetOf(
  module: FloatingModuleState | null,
  background: BackgroundControls | null,
  brand: BrandPack
): ColorTarget | null {
  if (!module) return null;
  const isPlane = module.type === 'background';
  const isPhoto = module.type === 'image' && !!module.data.isPhoto;

  if ((isPlane || isPhoto) && background?.colors?.length && background.onColorChange) {
    const own = background.colors.map((c) => ({
      id: c.id,
      name: c.label,
      value: c.color,
      ...(c.ref && { ref: c.ref }),
    }));
    const paletteOnly = !!background.paletteOnly;
    const known = new Set(own.map((c) => c.value.toLowerCase()));
    return {
      kind: 'background',
      value: (isPhoto ? '' : background.currentColor) || '#FFFFFF',
      palette: paletteOnly
        ? own
        : [...own, ...brandColors(brand).filter((c) => !known.has(c.value.toLowerCase()))],
      paletteOnly,
    };
  }

  if (module.type === 'text') {
    // An accent in its own colour over the whole text is the colour the text shows; `fill` is
    // hidden beneath it, and a pick recolours both.
    const text = module.data.text;
    const shown = typeof text === 'string' ? wholeTextFormat(text).accentColor : null;
    return {
      kind: 'text',
      value: shown ?? (module.data.fill || '#000000'),
      textFirst: fontColors(brand),
      palette: brandColors(brand),
      paletteOnly: false,
    };
  }
  const fill = (value: string): ColorTarget => ({
    kind: 'fill',
    value,
    palette: brandColors(brand),
    paletteOnly: false,
  });
  if (module.type === 'image') {
    return module.data.fill !== undefined ? fill(module.data.fill || '#FFFFFF') : null;
  }
  if (module.type === 'shape' || module.type === 'pill-badge' || module.type === 'circle-badge') {
    return fill(module.data.fill ?? '#000000');
  }
  if (module.type === 'icon' || module.type === 'illustration') {
    return fill(module.data.color ?? '#000000');
  }
  return null;
}

/**
 * How a pick on the colour plane lands. A photo covers the plane: unless the colour itself hides
 * it, a pick removes the photo, and the selection on the photo ends either way.
 */
export function backgroundPick(
  module: FloatingModuleState | null,
  background: BackgroundControls,
  onDeselect?: () => void
): (color: string, ref?: BindingRef) => void {
  const { onColorChange, onImageChange, colorReplacesImage } = background;
  const isPhoto = module?.type === 'image' && !!module.data.isPhoto;
  const change = onColorChange ?? (() => {});
  if (isPhoto && !colorReplacesImage && onImageChange) {
    return (color, ref) => {
      onImageChange(null, undefined, null);
      change(color, ref);
      onDeselect?.();
    };
  }
  if (isPhoto) {
    return (color, ref) => {
      change(color, ref);
      onDeselect?.();
    };
  }
  return change;
}
