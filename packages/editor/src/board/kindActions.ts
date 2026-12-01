// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The page actions of a board's host kinds. A kind brings its own (`createActions` on its
 * registration); one that does not gets `update` and `remove` by id over its `stateKey` list, under
 * the action names its registration declares, so a custom kind needs no page template of its own.
 */

import { withoutLayer } from '../configs/factory/actionFactories.js';
import { hostElementKinds, type ElementKindRegistration } from '../utils/elementKinds.js';

type State = Record<string, unknown>;
type Args = Parameters<NonNullable<ElementKindRegistration['createActions']>>;
type Actions = Record<string, (...args: never[]) => unknown>;

const entries = (state: State, key: string): { id?: unknown }[] =>
  Array.isArray(state[key]) ? (state[key] as { id?: unknown }[]) : [];

function plainActions(
  kind: ElementKindRegistration,
  ...[getState, setState, save, debounced]: Args
) {
  const key = kind.stateKey;
  const update = (id: string, patch: Record<string, unknown>) => {
    setState((prev) => ({
      ...prev,
      [key]: entries(prev, key).map((e) => (e.id === id ? { ...e, ...patch } : e)),
    }));
    debounced(getState());
  };
  const remove = (id: string) => {
    setState((prev) =>
      withoutLayer({ ...prev, [key]: entries(prev, key).filter((e) => e.id !== id) }, id)
    );
    save(getState());
  };
  return { [kind.actions.update]: update, [kind.actions.remove]: remove } as Actions;
}

/** The actions of every registered host kind, to spread into a board's page actions. */
export function hostKindActions(...args: Args): Actions {
  return Object.assign(
    {},
    ...hostElementKinds().map(
      (kind) => kind.createActions?.(...args) ?? plainActions(kind, ...args)
    )
  );
}
