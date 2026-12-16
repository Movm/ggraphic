// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Page previews on demand, one offscreen render at a time.
 *
 * A host asks for a preview with `requestPreview`; requests queue up and the one `PreviewHost` on
 * the screen renders them one after the other through the editor's own canvas (`PagePreview`), so
 * a preview is exactly what the page will look like and a long gallery never holds more than one
 * extra stage. The PNG is cached under the key the host gave, least recently used first: a key
 * that carries the brand's fingerprint asks again for a changed brand and never for an unchanged
 * one. `GgraphicPreview` and the Studio's template gallery are two hosts of this one queue.
 */
import { Component, type ReactNode, useEffect, useId, useState, useSyncExternalStore } from 'react';

import { type FullCanvasConfig } from '../configs/types.js';

import { PagePreview } from './PagePreview.js';

const CACHE_LIMIT = 200;
/** A job that has not reported by then is given up on, so the next one runs. */
const JOB_TIMEOUT_MS = 15_000;
/** How long a queued job waits for an idle moment before it starts anyway. */
const IDLE_TIMEOUT_MS = 1000;

export interface PreviewJob {
  /** The cache key; jobs with one key are drawn once. */
  key: string;
  formatId: string;
  /** Width of the image in px. */
  width: number;
  /**
   * What `loadConfig` produces, as a key: the page config can depend on module-level state (the
   * active brand's type face), so one is kept per key and a config built under another brand
   * never serves this one.
   */
  configKey: string;
  loadConfig: () => Promise<FullCanvasConfig>;
  /** The page state to draw, read during render so a throw reaches the job's boundary; null: nothing to draw. */
  state: () => Record<string, unknown> | null;
}

// Least recently used: a Map keeps insertion order, a read re-inserts.
const cache = new Map<string, string>();
const queue: PreviewJob[] = [];
const waiting = new Map<string, Set<(src: string | null) => void>>();
const hostListeners = new Set<() => void>();
let current: PreviewJob | null = null;
let idleStart: (() => void) | null = null;

export function cachedPreview(key: string): string | null {
  const src = cache.get(key);
  if (src === undefined) return null;
  cache.delete(key);
  cache.set(key, src);
  return src;
}

function remember(key: string, src: string): void {
  cache.delete(key);
  cache.set(key, src);
  while (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value!);
}

function emit(): void {
  hostListeners.forEach((listener) => listener());
}

/**
 * Mounting a page and drawing it takes tens of milliseconds; started at once, it lands in
 * the frames of a scrolling gallery. The next job starts when the browser is idle instead.
 */
function whenIdle(run: () => void): () => void {
  if (typeof requestIdleCallback === 'function') {
    const id = requestIdleCallback(run, { timeout: IDLE_TIMEOUT_MS });
    return () => cancelIdleCallback(id);
  }
  const id = setTimeout(run, 0);
  return () => clearTimeout(id);
}

function pump(): void {
  if (current || idleStart || queue.length === 0) return;
  idleStart = whenIdle(() => {
    idleStart = null;
    if (current || queue.length === 0) return;
    current = queue.shift()!;
    emit();
  });
}

function finish(key: string, src: string | null): void {
  if (src) remember(key, src);
  const callbacks = waiting.get(key);
  waiting.delete(key);
  if (current?.key === key) current = null;
  callbacks?.forEach((callback) => callback(src));
  emit();
  pump();
}

/** Asks for a preview; `onDone` gets the image, or null when the page cannot be drawn. Returns the cancel. */
export function requestPreview(job: PreviewJob, onDone: (src: string | null) => void): () => void {
  const cached = cachedPreview(job.key);
  if (cached) {
    onDone(cached);
    return () => {};
  }
  let callbacks = waiting.get(job.key);
  if (!callbacks) {
    callbacks = new Set();
    waiting.set(job.key, callbacks);
    queue.push(job);
  }
  callbacks.add(onDone);
  pump();
  return () => {
    const rest = waiting.get(job.key);
    rest?.delete(onDone);
    // A queued job nobody waits for any more is dropped; a running one finishes into the cache.
    if (rest?.size === 0 && current?.key !== job.key) {
      waiting.delete(job.key);
      const at = queue.findIndex((queued) => queued.key === job.key);
      if (at >= 0) queue.splice(at, 1);
    }
  };
}

const pageConfigs = new Map<string, Promise<FullCanvasConfig>>();

/** Empties the cache and the queue; for tests. */
export function resetPreviews(): void {
  idleStart?.();
  idleStart = null;
  cache.clear();
  queue.length = 0;
  waiting.clear();
  current = null;
  pageConfigs.clear();
  emit();
}

/** Gives up on the running job and every queued one; none of them is cached. */
function failAll(): void {
  while (current || queue.length > 0) finish(current ? current.key : queue.shift()!.key, null);
}

function subscribeHost(listener: () => void): () => void {
  hostListeners.add(listener);
  return () => hostListeners.delete(listener);
}
const currentJob = () => current;

/** The hosts that are mounted, oldest first: only the first one draws, so two never run the same job. */
const hosts: string[] = [];
const firstHost = () => hosts[0];

function useIsDrawingHost(): boolean {
  const id = useId();
  useEffect(() => {
    hosts.push(id);
    emit();
    return () => {
      hosts.splice(hosts.indexOf(id), 1);
      emit();
    };
  }, [id]);
  const first = useSyncExternalStore(subscribeHost, firstHost, firstHost);
  return first === id;
}

function loadPageConfig(job: PreviewJob): Promise<FullCanvasConfig> {
  let loading = pageConfigs.get(job.configKey);
  if (!loading) {
    loading = job.loadConfig();
    pageConfigs.set(job.configKey, loading);
  }
  return loading;
}

/**
 * Mount once per screen (a second one stays quiet): renders the queued previews one at a time,
 * where nobody sees them. `GgraphicPreview` mounts it itself.
 */
export function PreviewHost() {
  const drawing = useIsDrawingHost();
  const job = useSyncExternalStore(subscribeHost, currentJob, currentJob);
  const [loaded, setLoaded] = useState<{ key: string; config: FullCanvasConfig } | null>(null);
  const active = drawing ? job : null;
  const configKey = active?.configKey ?? null;
  const config = loaded && loaded.key === configKey ? loaded.config : null;
  // Loaded when the first job needs it; a failed load gives up on the waiting jobs
  // (a later request tries again) instead of leaving the queue stuck behind them.
  useEffect(() => {
    if (!active || !configKey || config) return;
    let live = true;
    loadPageConfig(active).then(
      (done) => live && setLoaded({ key: configKey, config: done }),
      () => {
        pageConfigs.delete(configKey);
        if (live) failAll();
      }
    );
    return () => {
      live = false;
    };
    // The job is identified by its config key here: a new job under the same key reuses the load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [configKey, config]);

  const jobKey = active?.key ?? null;

  // A job that never reports must not hold the queue.
  useEffect(() => {
    if (!jobKey) return;
    const timer = setTimeout(() => finish(jobKey, null), JOB_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [jobKey]);

  if (!active || !config) return null;
  return (
    // Offscreen and out of every tree a person or a screen reader walks.
    <div
      aria-hidden="true"
      inert
      style={{
        position: 'fixed',
        left: -10000,
        top: 0,
        visibility: 'hidden',
        pointerEvents: 'none',
      }}
    >
      <PreviewBoundary key={active.key} onError={() => finish(active.key, null)}>
        <PreviewJobView job={active} config={config} />
      </PreviewBoundary>
    </div>
  );
}

/** A broken template must not unmount the screen: its job ends empty and the queue moves on. */
class PreviewBoundary extends Component<{ onError: () => void; children: ReactNode }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override componentDidCatch() {
    this.props.onError();
  }
  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

function PreviewJobView({ job, config }: { job: PreviewJob; config: FullCanvasConfig }) {
  const state = job.state();
  const key = job.key;
  const unplaceable = state === null;
  useEffect(() => {
    if (unplaceable) finish(key, null);
  }, [unplaceable, key]);
  if (!state) return null;
  return (
    <PagePreview
      config={config}
      state={state}
      formatId={job.formatId}
      width={job.width}
      onRendered={(dataUrl) => finish(key, dataUrl)}
      onFailed={() => finish(key, null)}
    />
  );
}
