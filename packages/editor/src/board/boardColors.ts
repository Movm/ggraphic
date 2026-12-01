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
  previewStroke: '#2563eb',
  previewFill: 'rgba(37, 99, 235, 0.08)',
} as const;
