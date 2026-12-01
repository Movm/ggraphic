// SPDX-License-Identifier: MIT
/**
 * A host element kind, added the documented way: by augmenting the public entries. Part of the
 * type guard for the published package (`tsconfig.hostkinds.json`, run by `npm run build`).
 */
import type { ElementKindRegistration } from '@ggraphic/editor/host';

export interface Balken {
  id: string;
  x: number;
  y: number;
  value: number;
}

// `HostElementKinds` through the data entry, `HostCanvasActions` through the host entry: both
// documented, both must merge whatever the editor's own d.ts files augment.
declare module '@ggraphic/editor/kinds' {
  interface HostElementKinds {
    balken: { stateKey: 'balkenInstances'; data: Balken; payload: { value: number } };
  }
}

declare module '@ggraphic/editor/host' {
  interface HostCanvasActions {
    updateBalken?(id: string, patch: Partial<Balken>): void;
    removeBalken?(id: string): void;
  }
}

export type BalkenRegistration = ElementKindRegistration<'balken'>;
