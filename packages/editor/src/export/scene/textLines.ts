// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The lines of text a list of ops shows, for an island that draws them as pixels: the raster op
 * keeps them as `text`, and a tagged PDF gives them back as `/ActualText`. `spokenText` makes one
 * string of them, as a PPTX picture's `descr` and an SVG export's `aria-label` carry it.
 */
import type { SceneOp } from './types.js';

type TextOp = Extract<SceneOp, { kind: 'text' }>;
type ImageOp = Extract<SceneOp, { kind: 'image' }>;

/** Nothing to read in a line of these. */
export const BLANK = /^[\p{Cc}\p{Cf}\p{Zs}]*$/u;

/**
 * Whether `op` paints the same line as `previous` in the other mode: the outline of a filled text
 * (Konva draws an outlined text twice, fill and stroke, either first). It is not a second line.
 */
export function repeatsLine(op: TextOp, previous: TextOp | undefined): boolean {
  return (
    previous !== undefined &&
    op.mode !== previous.mode &&
    op.text === previous.text &&
    op.y === previous.y &&
    op.matrix.every((value, at) => value === previous.matrix[at])
  );
}

/**
 * The lines of text `ops` draw, in draw order. `imageText` gives the text of a picture that shows
 * some (an SVG with `<text>` in it), which no op of its own carries.
 */
export function textLines(
  ops: readonly SceneOp[],
  imageText: (op: ImageOp) => readonly string[] | undefined = () => undefined
): string[] {
  const lines: string[] = [];
  let last: TextOp | undefined;
  const visit = (list: readonly SceneOp[]) => {
    for (const op of list) {
      if (op.kind === 'group') visit(op.ops);
      else if (op.kind === 'raster') {
        if (op.text) lines.push(...op.text);
        else if (op.source) visit(op.source);
      } else if (op.kind === 'image') {
        lines.push(...(imageText(op) ?? []));
      } else if (op.kind === 'text' && !BLANK.test(op.text)) {
        // A pair is one line; what follows a pair starts a new one.
        if (repeatsLine(op, last)) last = undefined;
        else {
          lines.push(op.text);
          last = op;
        }
      }
    }
  };
  visit(ops);
  return lines;
}

/**
 * Lines as a reader speaks them: soft hyphens dropped (they are not drawn), lines a space apart,
 * white space collapsed. Empty when there is nothing to read.
 */
export function spokenText(lines: readonly string[]): string {
  return lines
    .map((line) => line.replaceAll('\u00ad', ''))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}
