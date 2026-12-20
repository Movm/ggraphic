// SPDX-License-Identifier: AGPL-3.0-only
import { useId, useMemo, useState, type ReactNode } from 'react';
import { PiArrowsOutSimple, PiCheck } from 'react-icons/pi';

import { useIsCanvasMobile } from '../../hooks/useIsCanvasMobile.js';
import {
  canvasFormatGroupLabel,
  canvasFormatGroupOrder,
  canvasFormats,
  formatDescription,
  formatLabel,
  getCanvasFormatOrDefault,
  isPrintFormat,
  type CanvasFormat,
} from '../../formats/index.js';
import { useMessages } from '../../i18n/messages.js';
import { resizePageState } from '../../resize/resizePageState.js';
import { Button } from '../../ui/button.js';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../../ui/dialog.js';
import { Input } from '../../ui/input.js';
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from '../../ui/popover.js';
import { cn } from '../../utils/cn.js';
import { toast } from '../../utils/editorToast.js';

import type { CanvasResizePage, CanvasResizeService } from '../../hostServices.js';

const RECOMMENDED = 3;

export interface ResizePopoverProps {
  /** The format the pages are laid out on now. */
  formatId: string;
  pages: readonly CanvasResizePage[];
  service: CanvasResizeService;
  /** Lays the whole design out for a format in one undo step (`usePageManager().resizeDesign`). */
  resizeInPlace: (
    formatId: string,
    override?: ReadonlyMap<string, Record<string, unknown>>
  ) => boolean;
  /**
   * The host opens and closes the popover; the editor then draws no button for it. `anchor`
   * `top-right` (default) is for a host that draws the whole bar, `bar` hangs it under the middle
   * of the editor's own bar, for a host that opens it from a menu in that bar.
   */
  hostControl?: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    anchor?: 'top-right' | 'bar';
  };
}

interface Target {
  format: CanvasFormat;
  /** A blocked target: shown, not selectable, with the host's reason. */
  blocked: string | null;
}

/** The formats a design may take: its own category, minus what the host forbids. */
function useTargets(current: CanvasFormat, service: CanvasResizeService): Target[] {
  const t = useMessages();
  return useMemo(() => {
    const print = isPrintFormat(current);
    return canvasFormats()
      .filter((f) => isPrintFormat(f) === print)
      .map((format): Target => {
        const verdict = service.canResizeTo?.(current.id, format.id) ?? true;
        const blocked =
          verdict === true ? null : verdict === false ? t.resize.unavailable : verdict.reason;
        return { format, blocked };
      });
    // The catalogue follows the locale; `t` changes with it.
  }, [current, service, t]);
}

const matches = (f: CanvasFormat, query: string): boolean => {
  const needle = query.trim().toLowerCase();
  if (needle === '') return true;
  return [
    formatLabel(f),
    formatDescription(f),
    canvasFormatGroupLabel(f.group),
    `${f.width}x${f.height}`,
  ]
    .join(' ')
    .toLowerCase()
    .replace(/×/g, 'x')
    .includes(needle.replace(/×/g, 'x').replace(/\s*x\s*/g, 'x'));
};

function FormatTile({
  target,
  name,
  chosen,
  current,
  onChoose,
}: {
  target: Target;
  name: string;
  chosen: boolean;
  current: boolean;
  onChoose: () => void;
}) {
  const t = useMessages();
  const { format, blocked } = target;
  const reasonId = useId();
  return (
    <label
      className={cn(
        'relative flex cursor-pointer items-center gap-3 rounded-lg border border-[var(--editor-border)] px-3 py-2 text-sm',
        'has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50',
        chosen && 'border-[var(--editor-green-deep)] bg-[var(--editor-green-deep)]/10',
        blocked && 'cursor-not-allowed opacity-60'
      )}
    >
      <input
        type="radio"
        name={name}
        className="sr-only"
        checked={chosen}
        disabled={blocked !== null}
        aria-describedby={blocked ? reasonId : undefined}
        onChange={onChoose}
      />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-semibold">{formatLabel(format)}</span>
        <span className="truncate text-xs text-foreground/75">
          {t.resize.pxSize(format.width, format.height)}
        </span>
        {blocked && (
          <span id={reasonId} className="text-xs text-foreground/75">
            {blocked}
          </span>
        )}
      </span>
      {current && (
        <span className="shrink-0 rounded-full bg-[var(--editor-border)] px-2 py-0.5 text-xs font-semibold">
          {t.resize.current}
        </span>
      )}
      {chosen && <PiCheck aria-hidden className="size-4 shrink-0" />}
    </label>
  );
}

function ResizePanel({
  formatId,
  pages,
  service,
  resizeInPlace,
  close,
}: Omit<ResizePopoverProps, 'hostControl'> & { close: () => void }) {
  const t = useMessages();
  const current = getCanvasFormatOrDefault(formatId);
  const targets = useTargets(current, service);
  const [query, setQuery] = useState('');
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [pageIds, setPageIds] = useState<ReadonlySet<string>>(
    () => new Set(pages.map((p) => p.id))
  );
  const [busy, setBusy] = useState(false);
  const searchId = useId();
  const pagesId = useId();

  const visible = targets.filter((x) => matches(x.format, query));
  const searching = query.trim() !== '';
  const recommended = searching
    ? []
    : targets.filter((x) => x.blocked === null && x.format.id !== current.id).slice(0, RECOMMENDED);
  const groups = [...new Set([...canvasFormatGroupOrder(), ...targets.map((x) => x.format.group)])]
    .map((group) => ({ group, items: visible.filter((x) => x.format.group === group) }))
    .filter((g) => g.items.length > 0);

  const chosen = targets.find((x) => x.format.id === chosenId && x.blocked === null) ?? null;
  const ready = chosen !== null && chosen.format.id !== current.id && !busy;
  const selectedPages = pages.filter((p) => pageIds.has(p.id));

  const lay = (list: readonly CanvasResizePage[], to: CanvasFormat): CanvasResizePage[] =>
    list.map((p) => ({ ...p, state: resizePageState(p.state, current, to) }));

  const run = async (work: (to: CanvasFormat) => Promise<void>) => {
    if (!chosen) return;
    setBusy(true);
    try {
      await work(chosen.format);
      close();
    } catch (err) {
      console.error('[resize] failed', err);
      toast.error(t.resize.failed);
    } finally {
      setBusy(false);
    }
  };

  const copy = () =>
    run(async (to) => {
      const recomposed = (await service.recompose?.(selectedPages, to.id)) ?? null;
      if (await service.copy(to.id, recomposed ?? lay(selectedPages, to))) toast(t.resize.copied);
    });

  const inPlace = () =>
    run(async (to) => {
      const recomposed = (await service.recompose?.(pages, to.id)) ?? null;
      const override = recomposed ? new Map(recomposed.map((p) => [p.id, p.state])) : undefined;
      if (!resizeInPlace(to.id, override)) throw new Error('resize not applied');
      toast(t.resize.resized);
      try {
        await service.persistFormat?.(to.id);
      } catch (err) {
        console.error('[resize] format not saved', err);
        toast.error(t.resize.notSaved);
      }
    });

  const togglePage = (id: string, on: boolean) =>
    setPageIds((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  const allOn = pageIds.size === pages.length;

  return (
    <div className="flex max-h-[min(34rem,80dvh)] flex-col gap-3">
      <h2 className="text-base font-bold">{t.resize.title}</h2>
      <div>
        <label htmlFor={searchId} className="sr-only">
          {t.resize.searchLabel}
        </label>
        <Input
          id={searchId}
          type="search"
          autoComplete="off"
          value={query}
          placeholder={t.resize.searchPlaceholder}
          onChange={(e) => setQuery(e.target.value)}
        />
        <p className="sr-only" role="status" aria-live="polite">
          {searching
            ? visible.length === 0
              ? t.resize.noResults
              : t.resize.results(visible.length)
            : ''}
        </p>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-1">
        {recommended.length > 0 && (
          <Section title={t.resize.recommended}>
            <div
              role="radiogroup"
              aria-label={t.resize.recommended}
              className="grid grid-cols-3 gap-2"
            >
              {recommended.map((x) => (
                <FormatTile
                  key={x.format.id}
                  target={x}
                  name="resize-recommended"
                  chosen={chosenId === x.format.id}
                  current={false}
                  onChoose={() => setChosenId(x.format.id)}
                />
              ))}
            </div>
          </Section>
        )}
        {visible.length === 0 && <p className="text-sm text-foreground/75">{t.resize.noResults}</p>}
        <div role="radiogroup" aria-label={t.resize.formatList} className="flex flex-col gap-3">
          {groups.map(({ group, items }) => (
            <Section key={group} title={canvasFormatGroupLabel(group)}>
              <div className="flex flex-col gap-1.5">
                {items.map((x) => (
                  <FormatTile
                    key={x.format.id}
                    target={x}
                    name="resize-format"
                    chosen={chosenId === x.format.id}
                    current={x.format.id === current.id}
                    onChoose={() => setChosenId(x.format.id)}
                  />
                ))}
              </div>
            </Section>
          ))}
        </div>
      </div>

      {pages.length > 1 && (
        <fieldset aria-labelledby={pagesId} className="flex flex-col gap-1.5 border-0 p-0">
          <legend
            id={pagesId}
            className="mb-1 text-xs font-bold uppercase tracking-wide text-foreground/75"
          >
            {t.resize.pages}
          </legend>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={allOn}
              ref={(el) => {
                if (el) el.indeterminate = !allOn && pageIds.size > 0;
              }}
              onChange={(e) => setPageIds(new Set(e.target.checked ? pages.map((p) => p.id) : []))}
            />
            {t.resize.allPages(pages.length)}
          </label>
          <div className="flex flex-wrap gap-x-4 gap-y-1 pl-6">
            {pages.map((p, i) => (
              <label key={p.id} className="flex items-center gap-1.5 text-sm">
                <input
                  type="checkbox"
                  checked={pageIds.has(p.id)}
                  onChange={(e) => togglePage(p.id, e.target.checked)}
                />
                {t.resize.page(i + 1)}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <div className="flex flex-col gap-2">
        <Button
          variant="brand"
          size="default"
          disabled={!ready || selectedPages.length === 0}
          onClick={() => void copy()}
        >
          {t.resize.copy}
        </Button>
        <Button variant="outline" disabled={!ready} onClick={() => void inPlace()}>
          {t.resize.inPlace}
        </Button>
        <p className="text-xs text-foreground/75">{t.resize.inPlaceHint}</p>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-1.5">
      <h3 id={id} className="text-xs font-bold uppercase tracking-wide text-foreground/75">
        {title}
      </h3>
      {children}
    </section>
  );
}

/**
 * „Größe ändern“: pick a format, then copy the design into it or lay this design out on it. A
 * popover under the bar button; a bottom sheet on a phone. With `hostControl` it has no button and
 * the host opens it (see `hostControl.anchor` for where it hangs).
 */
export function ResizePopover({ hostControl, ...panel }: ResizePopoverProps) {
  const t = useMessages();
  const isMobile = useIsCanvasMobile();
  const [ownOpen, setOwnOpen] = useState(false);
  const open = hostControl ? hostControl.open : ownOpen;
  const setOpen = hostControl ? hostControl.onOpenChange : setOwnOpen;

  const trigger = hostControl ? null : (
    <button
      type="button"
      onClick={isMobile ? () => setOpen(true) : undefined}
      className="flex h-[34px] items-center gap-1.5 rounded-[10px] border-none bg-transparent px-2.5 text-sm font-semibold text-white/90 transition-colors hover:bg-white/15 hover:text-white max-canvas-mobile:h-11"
    >
      <PiArrowsOutSimple className="size-4" aria-hidden />
      <span>{t.resize.title}</span>
    </button>
  );
  const panelEl = <ResizePanel {...panel} close={() => setOpen(false)} />;

  if (isMobile) {
    return (
      <>
        {trigger}
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent
            showCloseButton={false}
            aria-describedby={undefined}
            className="top-auto bottom-0 left-0 max-h-[90dvh] w-full max-w-full translate-x-0 translate-y-0 gap-0 overflow-y-auto rounded-t-2xl rounded-b-none border-x-0 border-b-0 p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:max-w-full"
          >
            <DialogTitle className="sr-only">{t.resize.dialogLabel}</DialogTitle>
            <DialogDescription className="sr-only">{t.resize.dialogLabel}</DialogDescription>
            {panelEl}
          </DialogContent>
        </Dialog>
      </>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      {hostControl ? (
        <PopoverAnchor
          className={
            hostControl.anchor === 'bar'
              ? 'absolute bottom-0 left-1/2 size-0'
              : 'absolute right-3 top-0 size-0'
          }
        />
      ) : (
        <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      )}
      <PopoverContent
        align={hostControl ? (hostControl.anchor === 'bar' ? 'center' : 'end') : 'start'}
        sideOffset={8}
        role="dialog"
        aria-label={t.resize.dialogLabel}
        className="w-[26rem] max-w-[calc(100vw-1rem)] p-5"
      >
        {panelEl}
      </PopoverContent>
    </Popover>
  );
}
