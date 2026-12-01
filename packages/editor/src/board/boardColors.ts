// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The neutral colours of a board, declared once. The ground and the grid are the fallbacks of the
 * `--editor-board-ground` / `--editor-board-grid` tokens (`styles/tokens.css`); the rest are what a
 * new element and the drag preview start with, before anyone styles them.
 */
export const BOARD_COLORS = {
  ground: '#fafaf9',
  grid: 'rgba(0, 0, 0, 0.18)',
  shapeFill: '#6b7280',
  ink: '#1f2937',
  /** The pen's default colour; a stroke stores its own. */
  pen: '#1f2937',
  previewStroke: '#2563eb',
  previewFill: 'rgba(37, 99, 235, 0.08)',
  /** Sticky note fills by colour id (`STICKY_COLORS`); a host overrides one with `--editor-board-sticky-<id>`. */
  sticky: {
    yellow: '#fff3a0',
    peach: '#ffd5b5',
    pink: '#ffc9de',
    green: '#cdf0c4',
    blue: '#c2e0fb',
    purple: '#dccbfb',
    white: '#ffffff',
  },
  stickyText: '#1f2937',
  /** A section is its sticky colour at this opacity, with this outline. */
  sectionFillOpacity: 0.4,
  sectionStroke: 'rgba(31, 41, 55, 0.3)',
} as const;
