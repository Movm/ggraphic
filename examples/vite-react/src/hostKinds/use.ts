// SPDX-License-Identifier: MIT
/**
 * Uses the kind `augment.ts` adds, next to the editor's board entry, whose d.ts files hold the
 * built-in kinds. `tsconfig.hostkinds.json` lists `augment.ts` first on purpose: the
 * augmentation that comes before the editor's own is the order that broke in alpha.20.
 */
import { registerStickyNoteKind } from '@ggraphic/editor/board';
import { registerElementKind } from '@ggraphic/editor/host';
import { type HostElementData, type HostElementKindName } from '@ggraphic/editor/kinds';

import type { Balken } from './augment';

registerStickyNoteKind();

export function registerBalken(): void {
  registerElementKind({
    kind: 'balken',
    stateKey: 'balkenInstances',
    actions: { update: 'updateBalken', remove: 'removeBalken' },
    name: () => 'Balken',
  });
}

/** The host's kind is in the name union next to the built-in ones, and its data type is typed. */
export const kinds: HostElementKindName[] = ['balken', 'stickyNote'];
export const first: HostElementData<'balken'> = { id: 'b1', x: 0, y: 0, value: 1 } satisfies Balken;
