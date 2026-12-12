// SPDX-License-Identifier: AGPL-3.0-only
import { type BindingRef, type BrandPack } from '@ggraphic/core';
import React from 'react';

import { cn } from '../../utils/cn.js';
import { colorName } from '../../utils/colorNames.js';
import { sameColor } from '../../utils/colorParse.js';

import type { ColorOption } from '../../utils/colorOptions.js';

/** Recently used colours as picker entries, named like the brand names them. */
export function recentAsOptions(colors: readonly string[], brand: BrandPack): ColorOption[] {
  return colors.map((value) => ({
    id: `recent-${value.toLowerCase()}`,
    name: colorName(value, brand),
    value,
  }));
}

/** `options` with the recent colours in front (or after `lead`), no duplicates. */
export function withRecentColors(
  options: readonly ColorOption[],
  colors: readonly string[],
  brand: BrandPack,
  lead = 0
): ColorOption[] {
  const recent = recentAsOptions(colors, brand).filter(
    (r) => !options.some((o) => sameColor(o.value, r.value))
  );
  return [...options.slice(0, lead), ...recent, ...options.slice(lead)];
}

interface SwatchGridProps {
  options: readonly ColorOption[];
  value: string | null | undefined;
  onPick: (color: string, ref?: BindingRef) => void;
  /** Accessible name of the group. */
  label: string;
  /** `sm` is 24 px (effects, tools, popover), `md` 32 px (panel), `lg` 44 px (phone strip). */
  size?: 'sm' | 'md' | 'lg';
  /** One line, no wrapping: for a row that scrolls sideways. */
  nowrap?: boolean;
  /** Appended after the swatches, e.g. a `CustomColorSwatch`. */
  trailing?: React.ReactNode;
  /** Rendered inside the option's unit with its swatch (position it absolutely), outside the roving focus. */
  renderAfter?: (option: ColorOption) => React.ReactNode;
  /** Right click on an option's swatch; the browser's own menu is suppressed. */
  onOptionContextMenu?: (option: ColorOption) => void;
}

/* ::after gehört dem Auswahlring in anderen Reihen; hier ist der Ring ein outline,
   ::before bleibt die 44px-Trefferfläche. 26px + 2 x 9px = 44px: die Reihe braucht
   mobil gap >= 18px, sonst liegt die Fläche über dem Nachbarn. */
export const HIT_44 =
  "max-canvas-mobile:before:content-[''] max-canvas-mobile:before:absolute max-canvas-mobile:before:inset-[-9px]";

const SIZES = {
  sm: 'size-6 max-canvas-mobile:size-[26px]',
  md: 'size-8 max-canvas-mobile:size-[26px]',
  lg: 'size-11',
} as const;

/** A swatch and what hangs on it (a badge) as one unit that wraps together; else no wrapper. */
function Unit({ wrap, children }: { wrap: boolean; children: React.ReactNode }) {
  return wrap ? <span className="relative inline-flex shrink-0">{children}</span> : <>{children}</>;
}

/** A row of colour swatches with roving focus and a pressed state for the chosen one. */
export function SwatchGrid({
  options,
  value,
  onPick,
  label,
  size = 'md',
  nowrap = false,
  trailing,
  renderAfter,
  onOptionContextMenu,
}: SwatchGridProps) {
  const selected = options.findIndex((o) => sameColor(o.value, value));
  const [focusIndex, setFocusIndex] = React.useState(selected >= 0 ? selected : 0);
  const buttons = React.useRef<(HTMLButtonElement | null)[]>([]);
  const tabbable = selected >= 0 ? selected : Math.min(focusIndex, options.length - 1);

  const move = (to: number) => {
    const next = Math.max(0, Math.min(options.length - 1, to));
    setFocusIndex(next);
    buttons.current[next]?.focus();
  };

  const onKeyDown = (event: React.KeyboardEvent, index: number) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') move(index + 1);
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') move(index - 1);
    else return;
    event.preventDefault();
  };

  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        'flex items-center gap-2',
        size !== 'lg' && 'max-canvas-mobile:gap-[18px]',
        nowrap ? 'flex-nowrap shrink-0' : 'flex-wrap'
      )}
    >
      {options.map((option, index) => {
        const pressed = index === selected;
        return (
          <Unit key={option.id} wrap={!!renderAfter}>
            <button
              ref={(el) => {
                buttons.current[index] = el;
              }}
              type="button"
              title={option.name}
              aria-label={option.name}
              aria-pressed={pressed}
              tabIndex={index === tabbable ? 0 : -1}
              className={cn(
                'rounded-full border border-black/10 cursor-pointer p-0 relative shrink-0 transition-transform duration-150 hover:-translate-y-0.5 active:scale-90',
                SIZES[size],
                size !== 'lg' && HIT_44,
                pressed && 'outline outline-2 outline-offset-2 outline-[var(--editor-accent)]'
              )}
              style={{ backgroundColor: option.value }}
              onFocus={() => setFocusIndex(index)}
              onClick={(event) => {
                event.stopPropagation();
                onPick(option.value, option.ref);
              }}
              onKeyDown={(event) => onKeyDown(event, index)}
              onContextMenu={
                onOptionContextMenu
                  ? (event) => {
                      event.preventDefault();
                      onOptionContextMenu(option);
                    }
                  : undefined
              }
            />
            {renderAfter?.(option)}
          </Unit>
        );
      })}
      {trailing}
    </div>
  );
}
