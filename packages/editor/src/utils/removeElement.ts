// SPDX-License-Identifier: AGPL-3.0-only
import { ELEMENT_KINDS, hostElementKinds, kindAction, kindList } from './elementKinds.js';
import { isLayerLocked } from './layerLock.js';

import type { CanvasItem } from './canvasItem.js';
import type { BaseCanvasState } from '../configs/factory/baseTypes.js';
import type { OptionalCanvasActions } from '../hooks/useCanvasElementHandlers.js';

type WithId = { id: string };

/**
 * Löschen eines Canvas-Elements — eine Tür für die Entf-Taste und den
 * Löschen-Knopf der mobilen Auswahl. Liefert die Löschung als Funktion, oder
 * `null`, wenn die Auswahl nicht löschbar ist (Vorlagen-Elemente liegen in
 * keiner Sammlung oder meldet die Vorlage über `isTemplateBound`, gesperrte
 * bleiben stehen, oder der Config fehlt die passende Aktion). So kann der Knopf seinen Zustand aus derselben Frage ableiten, die
 * das Löschen stellt.
 */
export function findElementRemover(
  state: Partial<BaseCanvasState>,
  actions: OptionalCanvasActions,
  id: string | null
): (() => void) | null {
  if (!id || isLayerLocked(state, id) || actions.isTemplateBound?.(id)) return null;
  const has = (list: readonly WithId[] | undefined) => !!list?.some((item) => item.id === id);
  const bind = (remove: ((id: string) => void) | undefined) => (remove ? () => remove(id) : null);

  for (const kind of hostElementKinds()) {
    if (!has(kindList(state, kind.stateKey) as readonly WithId[])) continue;
    const remove = kindAction(actions, kind.actions.remove) as ((id: string) => void) | null;
    return remove ? () => remove(id) : null;
  }
  for (const { stateKey, remove } of ELEMENT_KINDS) {
    const list = kindList(state, stateKey);
    if (remove === null) {
      // Icons: the id itself is listed; deleting one switches it off.
      if (!list.includes(id)) continue;
      const { toggleIcon } = actions;
      return toggleIcon ? () => toggleIcon(id, false) : null;
    }
    if (has(list as readonly WithId[])) return bind(actions[remove]);
  }
  return null;
}

/**
 * The removals of everything that cannot outlive `ids` (`ElementKindRegistration.dependents`),
 * for the delete door to run in the same history step as the removal itself. Locked or
 * template-bound dependents stay (`findElementRemover`).
 */
export function findDependentRemovers(
  state: Partial<BaseCanvasState>,
  actions: OptionalCanvasActions,
  ids: readonly string[]
): { id: string; remove: () => void }[] {
  const removed = new Set(ids);
  const out = new Map<string, () => void>();
  for (const kind of hostElementKinds()) {
    for (const id of kind.dependents?.(state, removed) ?? []) {
      if (removed.has(id) || out.has(id)) continue;
      const remove = findElementRemover(state, actions, id);
      if (remove) out.set(id, remove);
    }
  }
  return [...out].map(([id, remove]) => ({ id, remove }));
}

/**
 * The one door for removing `ids`: what `findElementRemover` can remove of them, plus everything
 * that cannot outlive them. Run both lists in one history batch (the Entf key, cut, the AI).
 */
export function findRemovals(
  state: Partial<BaseCanvasState>,
  actions: OptionalCanvasActions,
  ids: readonly string[]
): {
  removable: { id: string; remove: () => void }[];
  dependents: { id: string; remove: () => void }[];
} {
  const removable = ids.flatMap((id) => {
    const remove = findElementRemover(state, actions, id);
    return remove ? [{ id, remove }] : [];
  });
  return {
    removable,
    dependents: findDependentRemovers(
      state,
      actions,
      removable.map((entry) => entry.id)
    ),
  };
}

/**
 * Bleibt `id` stehen, weil es zur Vorlage gehört — ein Element der Config oder
 * eins, das die Vorlage selbst aus ihren Textfeldern ableitet (`isTemplateBound`)? Gesperrte zählen nicht: sie bleiben wegen des Schlosses stehen.
 */
export function isTemplateBound(
  state: Partial<BaseCanvasState>,
  actions: OptionalCanvasActions,
  renderList: readonly CanvasItem[],
  id: string
): boolean {
  if (isLayerLocked(state, id)) return false;
  if (actions.isTemplateBound?.(id)) return true;
  return renderList.some((item) => item.id === id && item.type === 'element');
}
