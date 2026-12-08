// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The alt text of a page's pictures, as page state.
 *
 * A template picture keeps its text under the state key its element names as `altKey`; an own
 * image keeps it in `UserImageInstance.alt`. The text describes one picture, so it goes when the
 * picture does: a source that changes while the text stays as it was leaves the text blank. A
 * change that sets source and text together (a host that brings a description with the photo)
 * keeps the new text.
 *
 * An `altKey` is the host's name, so no fixed key list can carry it. The page reads the names
 * from its config: `pictureAltKeys` adds them to what the page persists and emits, and
 * `carryPictureAlts` reads them back where a config's `createInitialState` drops what it does not
 * know.
 */
import { type CanvasElementConfig } from '../configs/types.js';
import { type UserImageInstance } from './userImageUtils.js';

type State = Record<string, unknown>;

const keyCache = new WeakMap<readonly CanvasElementConfig[], readonly string[]>();

/** The `altKey`s the page's pictures name, each once. The same array for the same elements. */
export function pictureAltKeys(elements: readonly CanvasElementConfig[]): readonly string[] {
  const cached = keyCache.get(elements);
  if (cached) return cached;
  const keys = [
    ...new Set(
      elements.flatMap((element) =>
        element.type === 'image' && element.altKey ? [element.altKey] : []
      )
    ),
  ];
  keyCache.set(elements, keys);
  return keys;
}

/**
 * `built` with the alt texts of `props` it lacks. A config that reads them back itself wins; this
 * only fills a key the config left out.
 */
export function carryPictureAlts<T>(
  elements: readonly CanvasElementConfig[],
  props: State,
  built: T
): T {
  let next: State | null = null;
  for (const key of pictureAltKeys(elements)) {
    const alt = props[key];
    if (typeof alt !== 'string' || (built as State)[key] !== undefined) continue;
    next ??= { ...(built as State) };
    next[key] = alt;
  }
  return (next ?? built) as T;
}

/**
 * A blob preview swapped for its uploaded URL is the same picture (`placeUserImageFromFile`,
 * the optimistic background path); its text stays.
 */
const replacesPicture = (prevSrc: unknown, nextSrc: unknown): boolean =>
  prevSrc !== nextSrc &&
  !(
    typeof prevSrc === 'string' &&
    prevSrc.startsWith('blob:') &&
    typeof nextSrc === 'string' &&
    nextSrc !== '' &&
    !nextSrc.startsWith('blob:')
  );

const hasText = (alt: unknown): boolean => typeof alt === 'string' && alt !== '';

/**
 * `next` without the alt texts of pictures it replaced: a template picture whose `srcKey` value
 * changed gets an empty `altKey` value, an own image whose `src` changed loses `alt`. A text
 * changed in the same step stays.
 */
export function clearReplacedPictureAlts<T>(
  elements: readonly CanvasElementConfig[],
  prev: T,
  next: T
): T {
  if (prev === next) return next;
  const before = prev as State;
  let out = next as State;
  const edit = () => (out === next ? (out = { ...(next as State) }) : out);

  for (const element of elements) {
    if (element.type !== 'image' || !element.srcKey || !element.altKey) continue;
    const { srcKey, altKey } = element;
    if (!replacesPicture(before[srcKey], out[srcKey])) continue;
    if (!hasText(out[altKey]) || out[altKey] !== before[altKey]) continue;
    edit()[altKey] = '';
  }

  const prevImages = before.userImageInstances as UserImageInstance[] | undefined;
  const nextImages = out.userImageInstances as UserImageInstance[] | undefined;
  if (prevImages && nextImages && prevImages !== nextImages) {
    const prevById = new Map(prevImages.map((image) => [image.id, image]));
    let changed = false;
    const images = nextImages.map((image) => {
      const old = prevById.get(image.id);
      if (!old || !hasText(image.alt) || image.alt !== old.alt) return image;
      if (!replacesPicture(old.src, image.src)) return image;
      changed = true;
      const { alt: _replaced, ...rest } = image;
      return rest;
    });
    if (changed) edit().userImageInstances = images;
  }

  return out as T;
}
