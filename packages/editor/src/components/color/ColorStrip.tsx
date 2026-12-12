// SPDX-License-Identifier: AGPL-3.0-only
import { type BindingRef, type BrandPack } from '@ggraphic/core';
import React from 'react';
import { PiArrowUpBold } from 'react-icons/pi';

import { useMessages } from '../../i18n/messages.js';
import { cn } from '../../utils/cn.js';
import { colorName } from '../../utils/colorNames.js';
import { type ColorOption } from '../../utils/colorOptions.js';
import { sameColor } from '../../utils/colorParse.js';
import { HIDDEN_SCROLLBAR } from '../../sidebar/sidebarStyles.js';
import { CustomColorSwatch } from '../CustomColorSwatch.js';
import { type ColorTarget } from './colorTarget.js';
import { SwatchGrid } from './SwatchGrid.js';

const MAX_LEAD = 8;

/**
 * The swatches of the phone strip: what was used last and what the design uses (`lead`, at most
 * 8), then the brand's (`rest`). A palette entry stands for its colour, so a brand pick keeps its
 * binding; a target that only takes its palette drops every other colour.
 */
export function stripOptions(
  target: ColorTarget,
  recent: readonly string[],
  inDocument: readonly { color: string }[],
  brand: BrandPack
): { lead: ColorOption[]; rest: ColorOption[] } {
  const first = target.kind === 'text' ? (target.textFirst ?? []) : [];
  const palette = [...first, ...target.palette];

  const lead: ColorOption[] = [];
  for (const hex of [...recent, ...inDocument.map((c) => c.color)]) {
    if (lead.length >= MAX_LEAD) break;
    if (lead.some((o) => sameColor(o.value, hex))) continue;
    const own = palette.find((o) => sameColor(o.value, hex));
    if (own) lead.push(own);
    else if (!target.paletteOnly) {
      lead.push({ id: `strip-${hex.toLowerCase()}`, name: colorName(hex, brand), value: hex });
    }
  }

  const rest: ColorOption[] = [];
  for (const option of palette) {
    if (lead.some((o) => sameColor(o.value, option.value))) continue;
    if (rest.some((o) => sameColor(o.value, option.value))) continue;
    rest.push(option);
  }
  return { lead, rest };
}

/** An element carrying this attribute opens the strip: a tap on it is not "outside". */
export const COLOR_STRIP_TOGGLE = 'data-color-strip-toggle';

interface ColorStripProps {
  target: ColorTarget;
  lead: readonly ColorOption[];
  rest: readonly ColorOption[];
  /** Called for every adoption; the strip stays open for the next try. */
  onPick: (color: string, ref?: BindingRef) => void;
  /** A colour that is settled: a swatch tap, or the end of a drag in the native picker. */
  onCommit?: (color: string) => void;
  /** The ↑ button: the person wants the full panel. */
  onExpand: () => void;
  onClose: () => void;
}

/**
 * The quick colour strip of the phone: a floating pill above the selection bar with one row of
 * swatches that scrolls sideways, and ↑ fixed at its end to open the whole panel.
 */
export function ColorStrip({
  target,
  lead,
  rest,
  onPick,
  onCommit,
  onExpand,
  onClose,
}: ColorStripProps) {
  const t = useMessages().colorPanel;
  const root = React.useRef<HTMLDivElement>(null);
  const scroller = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    const onDown = (event: PointerEvent) => {
      const node = event.target;
      if (!(node instanceof Element)) return;
      if (root.current?.contains(node) || node.closest(`[${COLOR_STRIP_TOGGLE}]`)) return;
      onClose();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [onClose]);

  // The chosen colour may sit far along the row: bring it into view once, on opening.
  React.useEffect(() => {
    scroller.current
      ?.querySelector<HTMLElement>('[aria-pressed="true"]')
      ?.scrollIntoView?.({ inline: 'nearest', block: 'nearest' });
  }, []);

  const pickSwatch = (color: string, ref?: BindingRef) => {
    onPick(color, ref);
    onCommit?.(color);
  };
  const presets = [...lead, ...rest].map((o) => o.value);

  return (
    <div
      ref={root}
      className="flex items-center h-16 rounded-full border border-[var(--editor-border)] bg-[var(--editor-surface)] shadow-lg pl-3 pr-1"
    >
      <div
        ref={scroller}
        className={cn(
          'canvas-scroll-fade-x flex flex-1 min-w-0 items-center gap-2 overflow-x-auto py-2 px-1',
          HIDDEN_SCROLLBAR
        )}
      >
        {!target.paletteOnly && (
          <CustomColorSwatch
            value={target.value}
            presets={presets}
            onPick={(color) => onPick(color)}
            onCommit={onCommit}
            className="size-11 shrink-0"
          />
        )}
        {lead.length > 0 && (
          <SwatchGrid
            options={lead}
            value={target.value}
            onPick={pickSwatch}
            label={t.recent}
            size="lg"
            nowrap
          />
        )}
        {lead.length > 0 && rest.length > 0 && (
          <span
            aria-hidden
            className="h-8 w-px shrink-0 bg-[var(--editor-border)]"
            data-testid="strip-divider"
          />
        )}
        {rest.length > 0 && (
          <SwatchGrid
            options={rest}
            value={target.value}
            onPick={pickSwatch}
            label={t.brand}
            size="lg"
            nowrap
          />
        )}
      </div>
      <button
        type="button"
        onClick={onExpand}
        aria-label={t.expand}
        title={t.expand}
        className="flex-none inline-flex items-center justify-center size-11 rounded-full border-none cursor-pointer bg-transparent text-[var(--editor-text)] hover:bg-[var(--editor-surface-hover)]"
      >
        <PiArrowUpBold size={20} aria-hidden />
      </button>
    </div>
  );
}
