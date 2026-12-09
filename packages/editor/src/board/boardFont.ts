// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The family the board's own texts are drawn in: sticky notes, section titles, connector labels
 * and new texts of the text tool. The host chooses it (`BoardSurfaceProps.fontFamily`) and the
 * surface provides it through context, read by each kind inside its own renderer.
 *
 * The default is the generic `sans-serif`, which looks right on any screen but has no file a PDF
 * could embed: with it the board's PDF stays a picture of the board. A host that wants a vector,
 * tagged PDF names a family its `exportFonts` service (or a page `@font-face`) has a file for.
 */
import { createContext, useContext } from 'react';

/** The family of the board's texts when the host names none. */
export const BOARD_DEFAULT_FONT_FAMILY = 'sans-serif';

export const BoardFontContext = createContext<string>(BOARD_DEFAULT_FONT_FAMILY);

/** The family the enclosing board draws its texts in (`BOARD_DEFAULT_FONT_FAMILY` outside one). */
export function useBoardFontFamily(): string {
  return useContext(BoardFontContext);
}
