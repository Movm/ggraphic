// SPDX-License-Identifier: AGPL-3.0-only
import { type BindingRef } from '@ggraphic/core';
import React from 'react';
import { PiCheckBold, PiSlidersHorizontal } from 'react-icons/pi';

import { useDocumentBrand } from '../../brand/documentBrand.js';
import { useRecentColors } from '../../hostServices.js';
import { type DocumentColor } from '../../utils/documentColors.js';
import { ColorStrip, stripOptions } from '../color/ColorStrip.js';
import { colorTargetOf } from '../color/colorTarget.js';
import { BarTilesProvider } from './barTiles.js';
import { ContextControls, showsCropModeBar, type ContextControlsProps } from './ContextControls.js';
import { TOOLBAR_ITEMS_WITH_INPUTS, useRovingToolbar } from '../../hooks/useRovingToolbar.js';
import { useMessages } from '../../i18n/messages.js';
import { HIDDEN_SCROLLBAR } from '../../sidebar/sidebarStyles.js';
import { useCanvasStoreSelector } from '../../stores/CanvasStoreProvider.js';
import { cn } from '../../utils/cn.js';

interface MobileSelectionBarProps extends ContextControlsProps {
  /** Öffnet den Bereich der Auswahl als Sheet; fehlt, wenn es keinen gibt. */
  onOpenArea?: () => void;
  onDone: () => void;
  /** The colours the design uses, for the colour strip. */
  documentColors?: readonly DocumentColor[];
  /** How the strip's pick lands; defaults to `handlers.handleColorSelect`. */
  onColorPick?: (color: string, ref?: BindingRef) => void;
}

/**
 * MobileSelectionBar — mobil die untere Leiste, solange etwas ausgewählt ist
 * und kein Sheet offen ist. Sie steht im Slot der Bereichs-Leiste (gleiche
 * Höhe, `order-2`), die Fläche behält also ihre Größe. Formatierung liegt hier,
 * Duplizieren, Löschen und das Menü „…“ in der Pille am Objekt (`SelectionPill`).
 * Die Werkzeuge stehen als beschriftete Kacheln (`barTiles`).
 */
export function MobileSelectionBar({
  onOpenArea,
  onDone,
  documentColors = [],
  onColorPick,
  ...rest
}: MobileSelectionBarProps) {
  const t = useMessages();
  const brand = useDocumentBrand();
  const recent = useRecentColors();
  const [stripOpen, setStripOpen] = React.useState(false);
  const colorTarget = colorTargetOf(rest.activeFloatingModule, rest.background ?? null, brand);
  const openColorPanel = rest.handlers.onOpenColor;
  const showStrip = stripOpen && colorTarget !== null && !!openColorPanel;
  // Another selection (or none) ends the strip: it belongs to the colour of one thing.
  React.useEffect(() => setStripOpen(false), [rest.selectedElement]);
  // Without a colour target there is nothing to show; it must not come back with the next one.
  const hasColorTarget = colorTarget !== null;
  React.useEffect(() => {
    if (!hasColorTarget) setStripOpen(false);
  }, [hasColorTarget]);
  const closeStrip = React.useCallback(() => setStripOpen(false), []);
  const controls: ContextControlsProps = {
    ...rest,
    colorExpanded: showStrip,
    handlers: {
      ...rest.handlers,
      ...(openColorPanel && { onOpenColor: () => setStripOpen((open) => !open) }),
    },
  };
  const strip = showStrip ? stripOptions(colorTarget, recent.colors, documentColors, brand) : null;
  const pick = onColorPick ?? rest.handlers.handleColorSelect;
  const hasPendingAiSuggestion = useCanvasStoreSelector((s) => s.pendingAiSuggestion !== null);
  // Im Zuschneide-Modus hat die Leiste ihre eigenen Ausgänge (Abbrechen, Fertig).
  const cropping = showsCropModeBar(controls) && !hasPendingAiSuggestion;
  const roving = useRovingToolbar<HTMLDivElement>(TOOLBAR_ITEMS_WITH_INPUTS);

  return (
    <div className="order-2 flex-none relative">
      {showStrip && strip && colorTarget && openColorPanel && (
        <div className="absolute inset-x-2 bottom-full mb-2 z-10">
          <ColorStrip
            target={colorTarget}
            lead={strip.lead}
            rest={strip.rest}
            onPick={(color, ref) => {
              if (ref) pick(color, ref);
              else pick(color);
            }}
            onCommit={(color) => recent.push(color)}
            onExpand={() => {
              setStripOpen(false);
              openColorPanel();
            }}
            onClose={closeStrip}
          />
        </div>
      )}
      <div
        {...roving}
        role="toolbar"
        aria-label={t.topBar.editSelection}
        data-suppress-feedback-launcher=""
        className={cn(
          'flex gap-1 pl-3 pr-2 bg-[var(--editor-surface)] border-t border-[var(--editor-border)]',
          cropping
            ? 'flex-col py-2 pb-[calc(8px+env(safe-area-inset-bottom))]'
            : 'items-center h-[calc(64px+env(safe-area-inset-bottom))] pb-[env(safe-area-inset-bottom)]'
        )}
      >
        {cropping ? (
          // Die Zuschneide-Leiste ordnet sich selbst: Ausgänge fest, nur die Werkzeuge scrollen.
          <ContextControls {...controls} hideObjectActions cropLayout="mobile" />
        ) : (
          <div
            className={cn(
              'canvas-scroll-fade-x flex flex-1 min-w-0 items-center gap-1.5 overflow-x-auto',
              HIDDEN_SCROLLBAR
            )}
          >
            {!hasPendingAiSuggestion && (
              <BarTilesProvider>
                <ContextControls {...controls} hideObjectActions />
              </BarTilesProvider>
            )}
          </div>
        )}
        {onOpenArea && !cropping && (
          <button
            type="button"
            onClick={onOpenArea}
            className="flex-none inline-flex flex-col items-center justify-center gap-0.5 min-w-11 h-11 px-1 rounded-lg border-none bg-transparent cursor-pointer text-[var(--editor-text-secondary)] hover:bg-[var(--editor-surface-hover)]"
          >
            <PiSlidersHorizontal size={20} aria-hidden />
            <span className="text-[11px] font-bold">{t.shell.more}</span>
          </button>
        )}
        {!cropping && (
          <button
            type="button"
            onClick={onDone}
            aria-label={t.topBar.done}
            title={t.topBar.done}
            className="flex-none inline-flex items-center justify-center size-11 rounded-full border-none cursor-pointer bg-[var(--editor-active-bg)] text-[var(--editor-active-fg)]"
          >
            <PiCheckBold size={20} aria-hidden />
          </button>
        )}
      </div>
    </div>
  );
}
