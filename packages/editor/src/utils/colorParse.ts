// SPDX-License-Identifier: AGPL-3.0-only
import { parseColor } from '@ggraphic/core';

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** A valid `#rgb` or `#rrggbb` as `#RRGGBB`; null otherwise. */
export function normalizeHex(value: string): string | null {
  const match = HEX.exec(value);
  if (!match) return null;
  let digits = match[1] ?? '';
  if (digits.length === 3) {
    digits = digits
      .split('')
      .map((c) => c + c)
      .join('');
  }
  return `#${digits.toUpperCase()}`;
}

/** Hex with or without `#`, or `rgb(r, g, b)`, as `#RRGGBB`; null otherwise. */
export function parseColorInput(input: string): string | null {
  const text = input.trim();
  const hex = normalizeHex(text) ?? normalizeHex(`#${text}`);
  if (hex) return hex;
  if (!/^rgb\(/i.test(text)) return null;
  const rgb = parseColor(text);
  if (!rgb) return null;
  const channel = (v: number) => v.toString(16).padStart(2, '0');
  return `#${channel(rgb.r)}${channel(rgb.g)}${channel(rgb.b)}`.toUpperCase();
}

/** Compares two colours ignoring letter case. */
export function sameColor(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  return a.trim().toUpperCase() === b.trim().toUpperCase();
}
