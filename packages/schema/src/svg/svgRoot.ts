// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Whether a text is an SVG document by how it starts: optional BOM, XML declaration, comments and
 * one doctype, then the `<svg>` root.
 *
 * A scanner and not one regular expression: with repeated comments in a pattern, a few dozen
 * `<!---->` without a root kept the engine busy for longer than anyone waits. Every step here
 * only moves forward.
 */
export function startsWithSvgRoot(text: string): boolean {
  let at = skipSpace(text, 0);
  if (text.startsWith('<?xml', at)) {
    const end = text.indexOf('?>', at);
    if (end < 0) return false;
    at = skipSpace(text, end + 2);
  }
  let doctypeSeen = false;
  for (;;) {
    if (text.startsWith('<!--', at)) {
      const end = text.indexOf('-->', at + 4);
      if (end < 0) return false;
      at = skipSpace(text, end + 3);
    } else if (!doctypeSeen && /^<!doctype$/i.test(text.slice(at, at + 9))) {
      doctypeSeen = true;
      const end = doctypeEnd(text, at + 9);
      if (end < 0) return false;
      at = skipSpace(text, end);
    } else {
      return /^<svg[\s>/]/i.test(text.slice(at, at + 5));
    }
  }
}

/** The position after the doctype's `>`, or -1. A `>` inside the `[…]` subset does not end it. */
function doctypeEnd(text: string, from: number): number {
  let at = from;
  while (at < text.length && text[at] !== '>' && text[at] !== '[') at++;
  if (text[at] === '>') return at + 1;
  // The subset ends at the `]` that `>` follows; one inside an entity value does not.
  for (let close = text.indexOf(']', at); close >= 0; close = text.indexOf(']', at)) {
    at = skipSpace(text, close + 1);
    if (text[at] === '>') return at + 1;
  }
  return -1;
}

/** `\s` includes the BOM. */
function skipSpace(text: string, from: number): number {
  let at = from;
  while (at < text.length && /\s/.test(text[at]!)) at++;
  return at;
}
