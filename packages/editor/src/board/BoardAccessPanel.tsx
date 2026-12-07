// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The board's way in without a pointer (WCAG 2.1.1, 2.5.7, 4.1.2): the element list, the position
 * and size fields of the selected element, and "connect to ...". It is always in the DOM, and
 * visually hidden until focus is inside it, so a pointer user sees nothing of it and a keyboard
 * user sees what they are operating. The list is the canvas editor's own `LayersSection`, so
 * selection follows focus and the keys are the ones people know from the layer list.
 */

import { useState, type ReactNode } from 'react';

import { useMessages } from '../i18n/messages.js';
import { LayersSection } from '../sidebar/sections/LayersSection.js';

import type { LayerEntry } from '../utils/layerLabels.js';
import type { LayerSelectionChange } from '../utils/layerSelection.js';
import type { SelectionGeometry } from '../utils/canvasCommands.js';

export interface BoardAccessPanelProps {
  /** Id of the paragraph the board surface points `aria-describedby` at. */
  hintId: string;
  entries: readonly LayerEntry[];
  selectedIds: readonly string[];
  onSelect(change: LayerSelectionChange): void;
  /** Enter on an entry. */
  onActivate(id: string): void;
  /** The selected element's box; null unless exactly one movable element is selected. */
  geometry: SelectionGeometry | null;
  onPosition(patch: { x?: number; y?: number }): void;
  onSize(patch: { width?: number; height?: number }): void;
  /** The elements the selected one may be connected to; empty when it may not be (or is read-only). */
  connectTargets: readonly LayerEntry[];
  onConnect(toId: string): void;
}

const HIDDEN = {
  position: 'absolute',
  width: 1,
  height: 1,
  margin: -1,
  padding: 0,
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
  border: 0,
} as const;

const SHOWN = {
  position: 'absolute',
  left: 8,
  bottom: 8,
  zIndex: 5,
  width: 300,
  maxWidth: 'calc(100% - 16px)',
  maxHeight: '60%',
  overflow: 'auto',
  background: 'var(--editor-surface, #ffffff)',
  color: 'var(--editor-text, #1a1a1a)',
  border: '1px solid var(--editor-border-soft, #c8c8c8)',
  borderRadius: 8,
  boxShadow: '0 2px 12px rgba(0, 0, 0, 0.2)',
  fontSize: 13,
} as const;

const FIELD = {
  width: '100%',
  minWidth: 0,
  boxSizing: 'border-box',
  height: 28,
  padding: '0 8px',
  font: 'inherit',
  color: 'inherit',
  background: 'var(--editor-surface, #ffffff)',
  border: '1px solid var(--editor-border-soft, #c8c8c8)',
  borderRadius: 6,
} as const;

const show = (n: number) => String(Math.round(n));

/** A number field that writes on Enter or blur, so typing changes only its own draft. */
function NumberField({
  label,
  value,
  disabled,
  onCommit,
}: {
  label: string;
  value: number;
  disabled: boolean;
  onCommit(n: number): void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    setDraft(null);
    const text = draft.trim();
    const n = Number(text.replace(',', '.'));
    if (text !== '' && Number.isFinite(n) && text !== show(value)) onCommit(n);
  };
  return (
    <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <span style={{ width: 56 }}>{label}</span>
      <input
        type="text"
        inputMode="decimal"
        disabled={disabled}
        value={draft ?? show(value)}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            commit();
          }
        }}
        style={FIELD}
      />
    </label>
  );
}

export function BoardAccessPanel({
  hintId,
  entries,
  selectedIds,
  onSelect,
  onActivate,
  geometry,
  onPosition,
  onSize,
  connectTargets,
  onConnect,
}: BoardAccessPanelProps) {
  const t = useMessages().board.access;
  const [revealed, setRevealed] = useState(false);
  const [target, setTarget] = useState('');
  const chosen = connectTargets.some((e) => e.id === target) ? target : '';

  const section = (title: string, children: ReactNode) => (
    <fieldset style={{ margin: 0, padding: 8, border: 0 }}>
      <legend style={{ padding: 0, fontWeight: 600 }}>{title}</legend>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>{children}</div>
    </fieldset>
  );

  return (
    <div
      role="region"
      aria-label={t.title}
      data-testid="board-access"
      style={revealed ? SHOWN : HIDDEN}
      onFocus={() => setRevealed(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setRevealed(false);
      }}
    >
      <p id={hintId} style={{ margin: 0, padding: '8px 8px 0' }}>
        {t.surfaceHint}
      </p>
      <LayersSection
        layers={entries}
        selectedIds={selectedIds}
        onSelect={onSelect}
        onActivate={onActivate}
        title={t.elementsTitle}
        hint={t.elementsHint}
        empty={t.elementsEmpty}
      />
      {geometry &&
        section(
          t.geometryTitle,
          <>
            <NumberField
              label={t.x}
              value={geometry.x}
              disabled={false}
              onCommit={(x) => onPosition({ x })}
            />
            <NumberField
              label={t.y}
              value={geometry.y}
              disabled={false}
              onCommit={(y) => onPosition({ y })}
            />
            <NumberField
              label={t.width}
              value={geometry.width}
              disabled={geometry.resize === null}
              onCommit={(width) => onSize({ width })}
            />
            <NumberField
              label={t.height}
              value={geometry.height}
              disabled={geometry.resize === null || geometry.resize === 'width'}
              onCommit={(height) => onSize({ height })}
            />
          </>
        )}
      {connectTargets.length > 0 &&
        section(
          t.connectLabel,
          <>
            <select
              aria-label={t.connectLabel}
              value={chosen}
              onChange={(e) => setTarget(e.target.value)}
              style={FIELD}
            >
              <option value="">{t.connectPlaceholder}</option>
              {connectTargets.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={chosen === ''}
              onClick={() => {
                onConnect(chosen);
                setTarget('');
              }}
              style={{ ...FIELD, cursor: 'pointer' }}
            >
              {t.connectAction}
            </button>
          </>
        )}
    </div>
  );
}
