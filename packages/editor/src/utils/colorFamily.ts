// SPDX-License-Identifier: AGPL-3.0-only
import { parseColor } from '@ggraphic/core';

export type HueFamily =
  | 'red'
  | 'orange'
  | 'yellow'
  | 'green'
  | 'cyan'
  | 'blue'
  | 'purple'
  | 'pink'
  | 'brown'
  | 'gray'
  | 'black'
  | 'white';

/** The coarse colour family of a hex colour, for grouping and search. */
export function hueFamily(hex: string): HueFamily {
  const rgb = parseColor(hex);
  if (!rgb) return 'gray';
  const r = rgb.r / 255;
  const g = rgb.g / 255;
  const b = rgb.b / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  const l = (max + min) / 2;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));

  if (l < 0.12) return 'black';
  if (l > 0.9 || (s < 0.15 && l > 0.85)) return 'white';
  if (s < 0.18) return 'gray';

  let h: number;
  if (max === r) h = 60 * (((g - b) / d + 6) % 6);
  else if (max === g) h = 60 * ((b - r) / d + 2);
  else h = 60 * ((r - g) / d + 4);

  if (h < 15) return 'red';
  if (h < 40) return l < 0.4 ? 'brown' : 'orange';
  if (h < 65) return l < 0.4 ? 'brown' : 'yellow';
  if (h < 165) return 'green';
  if (h < 190) return 'cyan';
  if (h < 255) return 'blue';
  if (h < 290) return 'purple';
  if (h < 345) return 'pink';
  return 'red';
}
