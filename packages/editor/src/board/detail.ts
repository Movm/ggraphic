// SPDX-License-Identifier: AGPL-3.0-only
/**
 * How much a board element draws. Zoomed far out, text is a smear of pixels that still costs a
 * text layout per element and frame, so below `BOARD_DETAIL_ZOOM` an element kind may leave it out.
 * The surface provides the level through context; the value changes only when the threshold is
 * crossed (not with every zoom step), and a consumer reads it inside its own renderer component,
 * which is why a camera move that crosses nothing re-renders no element.
 */
import { createContext, useContext } from 'react';

/** Camera zoom below which the board draws `'reduced'` detail; at or above it, `'full'`. */
export const BOARD_DETAIL_ZOOM = 0.3;

export type BoardDetail = 'full' | 'reduced';

export const BoardDetailContext = createContext<BoardDetail>('full');

/** The detail level the enclosing board draws at (`'full'` outside a board and while exporting). */
export function useBoardDetail(): BoardDetail {
  return useContext(BoardDetailContext);
}
