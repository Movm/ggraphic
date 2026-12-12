// SPDX-License-Identifier: AGPL-3.0-only
import { type BrandPack } from '@ggraphic/core';
import { useDocumentBrand } from '../../../brand/documentBrand.js';
import { SwatchGrid, withRecentColors } from '../../../components/color/SwatchGrid.js';
import { CustomColorSwatch } from '../../../components/CustomColorSwatch.js';
import { useRecentColors } from '../../../hostServices.js';
import { useMessages } from '../../../i18n/messages.js';
import { brandColors } from '../../../utils/colorOptions.js';
import { useCallback, useMemo, useRef, useState } from 'react';
import { PiShuffle, PiDropSimpleFill } from 'react-icons/pi';
import { Layer, Line, Stage } from 'react-konva';

import { ToolPanel, type ToolPanelSuccess } from './ToolPanel.js';
import { useToolImagePlacement } from './useToolImagePlacement.js';

import type Konva from 'konva';

export interface BlobCreatorToolProps {
  onJumpToUploads?: () => void;
  onPlaceImageUrl?: (url: string, fileName: string) => void;
}

const STAGE_SIZE = 220;
const CENTER = STAGE_SIZE / 2;
const BASE_RADIUS = STAGE_SIZE * 0.38;
const EXPORT_PIXEL_RATIO = 4; // 220 * 4 = 880px PNG
const MAX_POINTS = 12;
const TENSION = 0.6;

/** The document brand's fourth colour, read when the tool opens. */
const defaultColor = (brand: BrandPack) => () => {
  const palette = brandColors(brand);
  return palette[3]?.value ?? palette[0]?.value ?? '#000000';
};

function randomSeed(): number[] {
  return Array.from({ length: MAX_POINTS }, () => Math.random());
}

/**
 * A "beautiful blob" is a closed Konva.Line with tension (Catmull-Rom spline)
 * over points placed around a circle with per-point radius jitter. See
 * https://konvajs.org/docs/shapes/Line_-_Blob.html
 */
function computeBlobPoints(seed: number[], numPoints: number, irregularity: number): number[] {
  const points: number[] = [];
  for (let i = 0; i < numPoints; i++) {
    const angle = (i / numPoints) * Math.PI * 2;
    const jitter = 1 - irregularity + seed[i % seed.length] * irregularity * 2;
    const r = BASE_RADIUS * jitter;
    points.push(CENTER + r * Math.cos(angle), CENTER + r * Math.sin(angle));
  }
  return points;
}

function ColorRow({
  selected,
  onSelect,
  disabled,
}: {
  selected: string;
  onSelect: (color: string) => void;
  disabled: boolean;
}) {
  const t = useMessages();
  const brand = useDocumentBrand();
  const recent = useRecentColors();
  const pick = (color: string) => {
    onSelect(color);
    recent.push(color);
  };
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs text-foreground-muted">{t.sidebar.chart.color}</span>
      <fieldset disabled={disabled} className="m-0 min-w-0 border-0 p-0">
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
              className="size-6"
            />
          }
        />
      </fieldset>
    </div>
  );
}

function LabeledRange({
  label,
  value,
  min,
  max,
  step,
  onChange,
  disabled,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  disabled: boolean;
}) {
  return (
    <label className="flex flex-col gap-1.5 text-xs">
      <span className="text-foreground-muted">{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        disabled={disabled}
        className="w-full max-canvas-mobile:h-11 accent-primary-600 disabled:opacity-50"
      />
    </label>
  );
}

export function BlobCreatorTool({ onJumpToUploads, onPlaceImageUrl }: BlobCreatorToolProps) {
  const t = useMessages();
  const brand = useDocumentBrand();
  const { finish, isUploading } = useToolImagePlacement({ onPlaceImageUrl, onJumpToUploads });
  const stageRef = useRef<Konva.Stage>(null);

  const [seed, setSeed] = useState<number[]>(randomSeed);
  const [numPoints, setNumPoints] = useState(7);
  const [irregularity, setIrregularity] = useState(0.35);
  const [color, setColor] = useState(defaultColor(brand));
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<ToolPanelSuccess | null>(null);

  const points = useMemo(
    () => computeBlobPoints(seed, numPoints, irregularity),
    [seed, numPoints, irregularity]
  );

  const disabled = isBusy || isUploading;

  const handleAction = useCallback(async () => {
    const stage = stageRef.current;
    if (!stage) {
      setError(t.sidebar.tools.previewFailed);
      return;
    }
    setError(null);
    setSuccess(null);
    setIsBusy(true);

    try {
      const dataUrl = stage.toDataURL({ mimeType: 'image/png', pixelRatio: EXPORT_PIXEL_RATIO });
      const blob = await (await fetch(dataUrl)).blob();
      const file = new File([blob], `blob_${Date.now()}.png`, { type: 'image/png' });
      setSuccess(await finish(file));
    } catch (err) {
      const message = err instanceof Error ? err.message : t.sidebar.tools.blobError;
      setError(message);
    } finally {
      setIsBusy(false);
    }
  }, [t, finish]);

  return (
    <ToolPanel
      body={
        <div className="flex flex-col gap-3">
          <div className="self-center rounded-lg bg-editor-inset p-3">
            <Stage ref={stageRef} width={STAGE_SIZE} height={STAGE_SIZE}>
              <Layer>
                <Line points={points} closed tension={TENSION} fill={color} />
              </Layer>
            </Stage>
          </div>

          <button
            type="button"
            onClick={() => setSeed(randomSeed())}
            disabled={disabled}
            className="inline-flex items-center justify-center gap-2 rounded-md border border-editor-border-strong bg-background px-sm py-xs text-sm text-foreground transition-colors hover:border-primary-500 disabled:opacity-50"
          >
            <PiShuffle size={16} />
            {t.sidebar.tools.reroll}
          </button>

          <ColorRow selected={color} onSelect={setColor} disabled={disabled} />
          <LabeledRange
            label={t.sidebar.tools.points(numPoints)}
            value={numPoints}
            min={4}
            max={MAX_POINTS}
            step={1}
            onChange={setNumPoints}
            disabled={disabled}
          />
          <LabeledRange
            label={t.sidebar.tools.irregularity(Math.round(irregularity * 100))}
            value={irregularity}
            min={0.1}
            max={0.6}
            step={0.05}
            onChange={setIrregularity}
            disabled={disabled}
          />
        </div>
      }
      actionLabel={onPlaceImageUrl ? t.sidebar.tools.blobPlace : t.sidebar.tools.blobAdd}
      actionIcon={PiDropSimpleFill}
      canSubmit={!disabled}
      isBusy={disabled}
      progressMessage={isBusy ? t.sidebar.tools.blobSaving : null}
      error={error}
      success={success}
      onAction={() => void handleAction()}
    />
  );
}
