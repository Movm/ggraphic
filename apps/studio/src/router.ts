// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Routes on the History API: `/` (the start page: the prompt and the projects), `/projects`
 * (kept for old links; redirects to `/`), `/trash`, `/p/:id` (the editor), `/brand` (the
 * current organisation's brand) and `/licenses` (open to everyone). The server answers every other path with index.html.
 * All of them sit below the build's base path, which is `/` except in the public demo.
 */
import { useSyncExternalStore } from 'react';

export type Route =
  | { name: 'start' }
  | { name: 'projects' }
  | { name: 'trash' }
  | { name: 'brand' }
  | { name: 'licenses' }
  | { name: 'editor'; projectId: string };

/** Without the slash at the end: '' or, in the demo, '/demo/studio'. */
const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');

const decode = (part: string) => {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
};

/** `path` is below the base path, as `usePathname` returns it. */
export function parseRoute(path: string): Route {
  const editor = /^\/p\/([^/]+)\/?$/.exec(path);
  if (editor) return { name: 'editor', projectId: decode(editor[1]) };
  if (/^\/projects\/?$/.test(path)) return { name: 'projects' };
  if (/^\/trash\/?$/.test(path)) return { name: 'trash' };
  if (/^\/brand\/?$/.test(path)) return { name: 'brand' };
  if (/^\/licenses\/?$/.test(path)) return { name: 'licenses' };
  return { name: 'start' };
}

export const START_PATH = `${BASE}/`;
export const TRASH_PATH = `${BASE}/trash`;
export const BRAND_PATH = `${BASE}/brand`;
export const LICENSES_PATH = `${BASE}/licenses`;

export const editorPath = (projectId: string) => `${BASE}/p/${encodeURIComponent(projectId)}`;

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

/** Like `navigate`, but the current entry is replaced, so Back does not return to the old path. */
export function redirect(path: string): void {
  if (path === window.location.pathname) return;
  window.history.replaceState(null, '', path);
  notify();
}

export function navigate(path: string): void {
  if (path === window.location.pathname) return;
  window.history.pushState(null, '', path);
  notify();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener('popstate', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('popstate', listener);
  };
}

export function usePathname(): string {
  return useSyncExternalStore(subscribe, () => window.location.pathname).slice(BASE.length);
}
