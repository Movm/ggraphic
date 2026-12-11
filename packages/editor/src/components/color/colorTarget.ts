// SPDX-License-Identifier: AGPL-3.0-only
import type { ColorOption } from '../../utils/colorOptions.js';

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
