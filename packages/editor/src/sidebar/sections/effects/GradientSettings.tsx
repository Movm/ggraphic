// SPDX-License-Identifier: AGPL-3.0-only
import { Slider } from 'radix-ui';
import React from 'react';

import { useDocumentBrand } from '../../../brand/documentBrand.js';
import { SwatchGrid, withRecentColors } from '../../../components/color/SwatchGrid.js';
import { CustomColorSwatch } from '../../../components/CustomColorSwatch.js';
import { useRecentColors } from '../../../hostServices.js';
import { useMessages } from '../../../i18n/messages.js';
import { EffectCard } from './EffectCard.js';
import { brandColors } from '../../../utils/colorOptions.js';
import { createDefaultGradient, type GradientFill } from '../../../utils/gradientFill.js';

interface GradientSettingsProps {
  currentColor: string;
  gradient?: GradientFill | null;
  onChange: (gradient: GradientFill | null) => void;
}

function StopSwatches({
  selected,
  onSelect,
}: {
  selected: string;
  onSelect: (color: string) => void;
}) {
  const brand = useDocumentBrand();
  const t = useMessages();
  const recent = useRecentColors();
  const pick = (color: string) => {
    onSelect(color);
    recent.push(color);
  };
  return (
    <SwatchGrid
      size="sm"
      label={t.sidebar.chart.color}
      options={withRecentColors(brandColors(brand), recent.colors, brand)}
      value={selected}
      onPick={pick}
      trailing={
        <CustomColorSwatch
          value={selected}
          presets={brandColors(brand).map((c) => c.value)}
          onPick={onSelect}
          onCommit={(color) => recent.push(color)}
          className="size-5"
          outlineOffset={1}
        />
      }
    />
  );
}

/** Farbverlauf einer Form oder eines freien Textes, im Bereich „Effekte“. */
export function GradientSettings({ currentColor, gradient, onChange }: GradientSettingsProps) {
  const t = useMessages();
  const active = !!gradient;
  const g = gradient ?? createDefaultGradient(currentColor);
  const stop0 = g.stops[0]?.color ?? currentColor;
  const stop1 = g.stops[1]?.color ?? '#ffffff';

  const setStop = (index: 0 | 1, color: string) => {
    const stops = g.stops.map((s, i) => (i === index ? { ...s, color } : s));
    onChange({ ...g, stops });
  };

  return (
    <EffectCard
      title={t.topBar.gradient}
      enabled={active}
      onToggle={() => onChange(active ? null : createDefaultGradient(currentColor))}
    >
      <div
        className="h-6 w-full rounded-md border border-black/10"
        style={{
          background:
            g.type === 'radial'
              ? `radial-gradient(${stop0}, ${stop1})`
              : `linear-gradient(${g.angle}deg, ${stop0}, ${stop1})`,
        }}
      />
      <div className="flex flex-col gap-1.5">
        <span className="text-[11px] text-[var(--editor-text-muted)]">
          {t.sidebar.tools.color1}
        </span>
        <StopSwatches selected={stop0} onSelect={(c) => setStop(0, c)} />
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-[11px] text-[var(--editor-text-muted)]">
          {t.sidebar.tools.color2}
        </span>
        <StopSwatches selected={stop1} onSelect={(c) => setStop(1, c)} />
      </div>
      {g.type === 'linear' && (
        <div className="flex items-center gap-2">
          <span className="text-[11px] w-12 text-[var(--editor-text-muted)]">{t.topBar.angle}</span>
          <Slider.Root
            className="relative flex items-center select-none touch-none grow h-4 max-canvas-mobile:h-11"
            value={[g.angle]}
            onValueChange={(v) => onChange({ ...g, angle: v[0] })}
            min={0}
            max={360}
            step={5}
          >
            <Slider.Track className="relative grow rounded-full h-1 bg-[var(--editor-border-soft)]">
              <Slider.Range className="absolute rounded-full h-full bg-[var(--editor-accent)]" />
            </Slider.Track>
            <Slider.Thumb
              className="block size-3 max-canvas-mobile:size-5 bg-white rounded-full border-2 border-[var(--editor-accent)] shadow-[0_1px_3px_rgba(0,0,0,0.2)] cursor-grab outline-none kbd:focus-visible:outline-2 kbd:focus-visible:outline-solid kbd:focus-visible:outline-offset-2 kbd:focus-visible:outline-[var(--editor-accent)]"
              aria-label={t.topBar.angle}
            />
          </Slider.Root>
          <span className="text-[11px] w-9 text-right tabular-nums text-[var(--editor-text-muted)]">
            {g.angle}°
          </span>
        </div>
      )}
    </EffectCard>
  );
}
