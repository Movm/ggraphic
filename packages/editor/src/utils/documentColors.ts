// SPDX-License-Identifier: AGPL-3.0-only
import { BINDABLE_FIELDS } from '../brand/bindableFields.js';
import { normalizeHex } from './colorParse.js';

export interface DocumentColor {
  color: string;
  count: number;
}

/**
 * The colours a document uses: every bindable field of every element, plus the
 * page's own fields. Fonts and image sources drop out because they are no hex
 * value. Most used first, ties by first occurrence.
 */
export function documentColors(
  pages: readonly { state: Record<string, unknown> }[]
): DocumentColor[] {
  const counts = new Map<string, number>();
  const add = (value: unknown) => {
    const hex = typeof value === 'string' ? normalizeHex(value) : null;
    if (hex) counts.set(hex, (counts.get(hex) ?? 0) + 1);
  };

  const elementKeys = Object.keys(BINDABLE_FIELDS).filter((key) => key !== 'page');
  for (const page of pages) {
    for (const key of elementKeys) {
      const instances = page.state[key];
      if (!Array.isArray(instances)) continue;
      for (const instance of instances) {
        if (!instance || typeof instance !== 'object') continue;
        for (const field of BINDABLE_FIELDS[key] ?? []) {
          add((instance as Record<string, unknown>)[field]);
        }
      }
    }
  }
  for (const page of pages) {
    for (const field of BINDABLE_FIELDS.page ?? []) add(page.state[field]);
  }

  return [...counts].map(([color, count]) => ({ color, count })).sort((a, b) => b.count - a.count);
}
