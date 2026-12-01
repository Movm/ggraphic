// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Point reduction for pen strokes: Ramer–Douglas–Peucker, then a hard cap. Points are flat,
 * `[x0, y0, x1, y1, …]`.
 */

/** The most points (pairs, not numbers) a stored stroke has. */
export const PEN_MAX_POINTS = 4000;

/** Distance of (px, py) from the segment (ax, ay)–(bx, by). */
function segmentDistance(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/**
 * Ramer–Douglas–Peucker: drops every point that lies within `tolerance` of the line its
 * neighbours span; the first and the last point always stay. Iterative, so a very long scribble
 * cannot overflow the stack. The result is never longer than the input.
 */
export function simplifyPoints(points: number[], tolerance: number): number[] {
  const n = Math.floor(points.length / 2);
  if (n <= 2) return points.slice();
  const keep = new Uint8Array(n);
  keep[0] = 1;
  keep[n - 1] = 1;
  const stack: [number, number][] = [[0, n - 1]];
  while (stack.length > 0) {
    const [first, last] = stack.pop()!;
    let worst = -1;
    let at = -1;
    for (let i = first + 1; i < last; i++) {
      const d = segmentDistance(
        points[i * 2]!,
        points[i * 2 + 1]!,
        points[first * 2]!,
        points[first * 2 + 1]!,
        points[last * 2]!,
        points[last * 2 + 1]!
      );
      if (d > worst) {
        worst = d;
        at = i;
      }
    }
    if (at !== -1 && worst > tolerance) {
      keep[at] = 1;
      stack.push([first, at], [at, last]);
    }
  }
  const out: number[] = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(points[i * 2]!, points[i * 2 + 1]!);
  return out;
}

/**
 * At most `max` points: when more remain after simplifying, every k-th point is kept (evenly
 * spaced by index), the first and the last always.
 */
export function capPoints(points: number[], max: number): number[] {
  const n = Math.floor(points.length / 2);
  if (n <= max) return points.slice();
  const out: number[] = [];
  for (let k = 0; k < max; k++) {
    const i = Math.round((k * (n - 1)) / (max - 1));
    out.push(points[i * 2]!, points[i * 2 + 1]!);
  }
  return out;
}
