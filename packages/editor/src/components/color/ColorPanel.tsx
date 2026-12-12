// SPDX-License-Identifier: AGPL-3.0-only
import { type BindingRef } from '@ggraphic/core';
import React from 'react';

import { useDocumentBrand } from '../../brand/documentBrand.js';
import { useRecentColors } from '../../hostServices.js';
import { useMessages } from '../../i18n/messages.js';
import { hueFamily } from '../../utils/colorFamily.js';
import { colorName } from '../../utils/colorNames.js';
import { type ColorOption } from '../../utils/colorOptions.js';
import { normalizeHex, parseColorInput, sameColor } from '../../utils/colorParse.js';
import { type DocumentColor } from '../../utils/documentColors.js';
import { STANDARD_COLORS } from '../../utils/standardColors.js';
import { cn } from '../../utils/cn.js';
import { CustomColorSwatch } from '../CustomColorSwatch.js';
import { type ColorTarget } from './colorTarget.js';
import { HIT_44, SwatchGrid } from './SwatchGrid.js';

interface ColorPanelProps {
  target: ColorTarget;
  documentColors: readonly DocumentColor[];
  /** Called for every adoption; `ref` is set when a brand role was picked. */
  onPick: (color: string, ref?: BindingRef) => void;
  /** Live preview from the native picker; never lands in "recent". */
  onPreview?: (color: string) => void;
  /** Focus the search field on opening. Off on phones: the keyboard would push the sheet. */
  autoFocusSearch?: boolean;
  /** Replace a colour of the design with another: each colour in the design gets a "…" button. */
  onReplaceAll?: (from: string, to: string, ref?: BindingRef) => void;
  /** Dominant colours of the photos on the page; the section is left out when there are none. */
  photoColors?: readonly string[];
}

declare global {
  interface Window {
    EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> };
  }
}

const HEADING = 'mb-1.5 text-xs font-medium text-[var(--editor-text-muted)]';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col">
      <h3 className={HEADING}>{title}</h3>
      {children}
    </section>
  );
}

/** The colour panel: search, recent, document and brand colours, standard colours. */
export function ColorPanel({
  target,
  documentColors,
  onPick,
  onPreview,
  autoFocusSearch = true,
  onReplaceAll,
  photoColors = [],
}: ColorPanelProps) {
  const t = useMessages().colorPanel;
  const brand = useDocumentBrand();
  const recent = useRecentColors();
  const [query, setQuery] = React.useState('');

  const brandOptions = React.useMemo(() => {
    const first = target.kind === 'text' ? (target.textFirst ?? []) : [];
    const rest = target.palette.filter((o) => !first.some((f) => sameColor(f.value, o.value)));
    return [...first, ...rest];
  }, [target.kind, target.textFirst, target.palette]);

  const standardOptions = React.useMemo<ColorOption[]>(
    () =>
      STANDARD_COLORS.map(({ id, value }) => ({
        id: `std-${id}`,
        name: t.standardNames[id] ?? colorName(value, brand),
        value,
      })),
    [t, brand]
  );

  /** A colour as a swatch: the palette entry when there is one, otherwise a named hex. */
  const asOption = React.useCallback(
    (hex: string, prefix: string): ColorOption | null => {
      const inPalette = brandOptions.find((o) => sameColor(o.value, hex));
      if (inPalette) return inPalette;
      if (target.paletteOnly) return null;
      return { id: `${prefix}-${hex}`, name: colorName(hex, brand), value: hex };
    },
    [brandOptions, target.paletteOnly, brand]
  );

  const recentOptions = React.useMemo(
    () => recent.colors.flatMap((hex) => asOption(hex, 'recent') ?? []),
    [recent.colors, asOption]
  );
  const documentOptions = React.useMemo(
    () => documentColors.flatMap(({ color }) => asOption(color, 'doc') ?? []),
    [documentColors, asOption]
  );

  const photoOptions = React.useMemo(
    () => (target.paletteOnly ? [] : photoColors.flatMap((hex) => asOption(hex, 'photo') ?? [])),
    [photoColors, target.paletteOnly, asOption]
  );

  /** The design colour that waits for its replacement; the next pick becomes it. */
  const [replacing, setReplacing] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (!replacing) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      setReplacing(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [replacing]);

  const pick = (color: string, ref?: BindingRef) => {
    if (replacing && onReplaceAll) {
      const to = normalizeHex(color) ?? color;
      if (ref) onReplaceAll(replacing, to, ref);
      else onReplaceAll(replacing, to);
      setReplacing(null);
      recent.push(color);
      return;
    }
    if (ref) onPick(color, ref);
    else onPick(color);
    recent.push(color);
  };

  // The native picker fires while it is dragged: that applies live, and only its end is a pick
  // to remember (or, while a colour waits for its replacement, to replace with).
  const dragPick = (color: string) => {
    if (!replacing) onPick(color);
  };
  const settleCustom = (color: string) => {
    if (replacing && onReplaceAll) pick(color);
    else recent.push(color);
  };

  const text = query.trim();
  const hexHit = target.paletteOnly || !text ? null : parseColorInput(text);

  const results = React.useMemo(() => {
    if (!text) return [];
    const needle = text.toLowerCase();
    const pool = target.paletteOnly
      ? brandOptions
      : [...recentOptions, ...documentOptions, ...brandOptions, ...standardOptions];
    const seen = new Set<string>();
    return pool.filter((option) => {
      const key = option.value.toUpperCase();
      if (seen.has(key)) return false;
      const words = t.families[hueFamily(option.value)] ?? [];
      const hit =
        option.name.toLowerCase().includes(needle) ||
        words.some((word) => word.toLowerCase().includes(needle));
      if (hit) seen.add(key);
      return hit;
    });
  }, [text, target.paletteOnly, brandOptions, recentOptions, documentOptions, standardOptions, t]);

  const hasEyeDropper = typeof window !== 'undefined' && 'EyeDropper' in window;

  const pipette = async () => {
    try {
      const result = await new window.EyeDropper!().open();
      const hex = normalizeHex(result.sRGBHex);
      if (hex) pick(hex);
    } catch {
      // The person cancelled (AbortError) or the browser refused: nothing to change.
    }
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' && hexHit) {
      event.preventDefault();
      pick(hexHit);
    }
  };

  const startReplace = (option: ColorOption) => setReplacing(normalizeHex(option.value));

  const searching = text.length > 0;
  const presets = brandOptions.map((o) => o.value);
  const title = t.title[target.kind];

  return (
    <div className="flex flex-col gap-4" role="region" aria-label={title}>
      <input
        type="search"
        // eslint-disable-next-line jsx-a11y/no-autofocus -- the panel opens for exactly this
        autoFocus={autoFocusSearch}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={onKeyDown}
        aria-label={t.search}
        placeholder={t.searchHint}
        className="h-9 w-full rounded-md border border-black/10 bg-transparent px-2 text-sm"
      />

      {replacing && (
        <div className="flex items-center gap-2 text-sm text-[var(--editor-text-muted)]">
          <p role="status" className="m-0 grow">
            {t.replaceHint(replacing)}
          </p>
          <button
            type="button"
            onClick={() => setReplacing(null)}
            className="shrink-0 cursor-pointer rounded-md border border-black/10 bg-transparent px-2 py-1 text-[var(--editor-text)] max-canvas-mobile:min-h-11"
          >
            {t.replaceCancel}
          </button>
        </div>
      )}

      {searching ? (
        <div className="flex flex-col gap-3">
          {hexHit && (
            <button
              type="button"
              aria-label={t.hexHit(hexHit)}
              className="flex items-center gap-2 text-sm cursor-pointer"
              onClick={() => pick(hexHit)}
            >
              <span
                className="size-8 rounded-full border border-black/10"
                style={{ backgroundColor: hexHit }}
                aria-hidden
              />
              {t.hexHit(hexHit)}
            </button>
          )}
          {results.length > 0 && (
            <SwatchGrid options={results} value={target.value} onPick={pick} label={t.search} />
          )}
          {!hexHit && results.length === 0 && (
            <p role="status" className="text-sm text-[var(--editor-text-muted)]">
              {t.noResults}
            </p>
          )}
        </div>
      ) : (
        <>
          {(!target.paletteOnly || recentOptions.length > 0) && (
            <Section title={t.recent}>
              <div className="flex flex-wrap items-center gap-2 max-canvas-mobile:gap-[18px]">
                {!target.paletteOnly && (
                  <CustomColorSwatch
                    value={target.value}
                    presets={presets}
                    onPick={dragPick}
                    onCommit={settleCustom}
                    onPreview={replacing ? undefined : onPreview}
                    className={cn('size-8 max-canvas-mobile:size-[26px]', HIT_44)}
                  />
                )}
                {!target.paletteOnly && hasEyeDropper && (
                  <button
                    type="button"
                    aria-label={t.eyedropper}
                    title={t.eyedropper}
                    onClick={() => void pipette()}
                    className="flex size-8 max-canvas-mobile:size-[26px] items-center justify-center rounded-full border border-black/10 cursor-pointer"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      className="size-4"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      aria-hidden
                    >
                      <path d="m2 22 1-1h3l9-9M3 21v-3l9-9" />
                      <path d="m15 6 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3l.4.4Z" />
                    </svg>
                  </button>
                )}
                {recentOptions.length > 0 && (
                  <SwatchGrid
                    options={recentOptions}
                    value={target.value}
                    onPick={pick}
                    label={t.recent}
                  />
                )}
              </div>
            </Section>
          )}
          {documentOptions.length > 0 && (
            <Section title={t.inDocument}>
              <SwatchGrid
                options={documentOptions}
                value={target.value}
                onPick={pick}
                label={t.inDocument}
                onOptionContextMenu={onReplaceAll ? startReplace : undefined}
                renderAfter={
                  onReplaceAll
                    ? (option) => (
                        <button
                          type="button"
                          aria-label={t.replaceAll(normalizeHex(option.value) ?? option.value)}
                          title={t.replaceAll(normalizeHex(option.value) ?? option.value)}
                          aria-pressed={replacing !== null && sameColor(replacing, option.value)}
                          onClick={() => startReplace(option)}
                          className="absolute -bottom-1 -right-1 z-10 flex size-4 before:absolute before:inset-[-4px] before:content-[''] max-canvas-mobile:before:inset-[-8px] cursor-pointer items-center justify-center rounded-full border border-black/10 bg-[var(--editor-surface)] p-0 text-[10px] leading-none text-[var(--editor-text)] hover:bg-[var(--editor-surface-hover)] aria-pressed:outline aria-pressed:outline-2 aria-pressed:outline-[var(--editor-accent)]"
                        >
                          <span aria-hidden>…</span>
                        </button>
                      )
                    : undefined
                }
              />
            </Section>
          )}
          {photoOptions.length > 0 && (
            <Section title={t.photo}>
              <SwatchGrid
                options={photoOptions}
                value={target.value}
                onPick={pick}
                label={t.photo}
              />
            </Section>
          )}
          {brandOptions.length > 0 && (
            <Section title={t.brand}>
              <SwatchGrid
                options={brandOptions}
                value={target.value}
                onPick={pick}
                label={t.brand}
              />
            </Section>
          )}
          {!target.paletteOnly && (
            <Section title={t.standard}>
              <SwatchGrid
                options={standardOptions}
                value={target.value}
                onPick={pick}
                label={t.standard}
              />
            </Section>
          )}
        </>
      )}
    </div>
  );
}
