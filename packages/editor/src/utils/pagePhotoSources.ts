// SPDX-License-Identifier: AGPL-3.0-only
import { type ImageElementConfig, type CanvasElementConfig } from '../configs/types.js';
import { type CanvasImageUrlService } from '../hostServices.js';
import { canvasImageSourceUrl } from './canvasImageSource.js';
import { getOptionalStateValue } from './stateTypeAssertions.js';

/** The source an image element draws from: its `srcKey` in the state, else its static `src`. */
export function imageElementSrc<TState extends Record<string, unknown>>(
  config: ImageElementConfig<TState>,
  state: TState
): string | undefined {
  if (config.srcKey) return getOptionalStateValue<string>(state, config.srcKey);
  if (config.src) return typeof config.src === 'function' ? config.src(state) : config.src;
  return undefined;
}

/** Width at which the colour reading wants a picture: it samples a 48 px canvas. */
const SAMPLE_WIDTH = 48;

/**
 * The photos of a page as the canvas would load them: the config's image elements in order
 * (the background first), then the user images, without duplicates, at most `max`, each mapped
 * to the host's small variant.
 */
export function pagePhotoSources(
  elements: readonly CanvasElementConfig<Record<string, unknown>>[],
  state: Record<string, unknown>,
  imageUrls: CanvasImageUrlService,
  max = 3
): string[] {
  const sources: string[] = [];
  const collect = (list: readonly CanvasElementConfig<Record<string, unknown>>[]) => {
    for (const element of list) {
      if (element.type === 'image') {
        const src = imageElementSrc(element, state);
        if (src) sources.push(src);
      } else if (element.type === 'group') {
        collect(element.children);
      }
    }
  };
  collect(elements);
  const users = state.userImageInstances;
  if (Array.isArray(users)) {
    for (const image of users as { src?: unknown }[]) {
      if (typeof image?.src === 'string' && image.src) sources.push(image.src);
    }
  }
  return [...new Set(sources)]
    .slice(0, max)
    .flatMap((src) => canvasImageSourceUrl(src, SAMPLE_WIDTH, imageUrls) ?? []);
}
