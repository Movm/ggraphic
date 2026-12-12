// SPDX-License-Identifier: AGPL-3.0-only
import { type BindingRef, type Bindings, withBinding, withoutBinding } from '@ggraphic/core';
import { BINDABLE_FIELDS } from '../brand/bindableFields.js';
import { normalizeHex, sameColor } from './colorParse.js';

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

type Fields = Record<string, unknown>;

/** `fields` of `holder` set to `to` where they hold `from`; null when none did. */
function replaceIn(
  holder: Fields,
  fields: readonly string[],
  from: string,
  to: string,
  ref?: BindingRef
): Fields | null {
  let next: Fields | null = null;
  for (const field of fields) {
    const value = holder[field];
    if (typeof value !== 'string' || !sameColor(value, from)) continue;
    next ??= { ...holder };
    next[field] = to;
    if (ref) {
      // A brand swatch was picked: the field follows its role, as after a normal pick.
      next.bind = withBinding(next.bind as Bindings | undefined, field, { ref, value: to });
    } else if (next.bind) {
      // A hand change, like `Binding.value` in `@ggraphic/core` describes: the field no longer
      // follows its brand role.
      const bind = withoutBinding(next.bind as Bindings, field);
      if (bind) next.bind = bind;
      else delete next.bind;
    }
  }
  return next;
}

/**
 * A page state with every colour field equal to `from` set to `to`; null when the page has none,
 * so a page that stays as it is stays out of the deck step. Fields that follow a brand role let go
 * of it.
 */
export function replaceColorInState(
  state: Fields,
  from: string,
  to: string,
  ref?: BindingRef
): Fields | null {
  if (sameColor(from, to)) return null;
  let next: Fields | null = null;
  const own = replaceIn(state, BINDABLE_FIELDS.page ?? [], from, to, ref);
  if (own) next = own;

  for (const key of Object.keys(BINDABLE_FIELDS)) {
    if (key === 'page') continue;
    const instances = (next ?? state)[key];
    if (!Array.isArray(instances)) continue;
    let changed = false;
    const replaced = instances.map((instance: unknown) => {
      if (!instance || typeof instance !== 'object') return instance;
      const out = replaceIn(instance as Fields, BINDABLE_FIELDS[key] ?? [], from, to, ref);
      if (!out) return instance;
      changed = true;
      return out;
    });
    if (changed) next = { ...(next ?? state), [key]: replaced };
  }
  return next;
}
