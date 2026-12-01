// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';

import { getBoardTools, registerBoardTool, type BoardTool } from './tools.js';

const tool = (id: string, label: string): BoardTool => ({
  id,
  label: () => label,
  icon: () => null,
  shortcut: null,
  cursor: 'default',
  writes: false,
});

describe('board tool registry', () => {
  it('keeps one entry per id, the later registration winning', () => {
    registerBoardTool(tool('reg-a', 'first'));
    registerBoardTool(tool('reg-b', 'other'));
    registerBoardTool(tool('reg-a', 'second'));

    const ours = getBoardTools().filter((t) => t.id.startsWith('reg-'));
    expect(ours.map((t) => t.id)).toEqual(['reg-a', 'reg-b']);
    expect(ours[0]!.label()).toBe('second');
  });

  it('hands out the same array until something is registered', () => {
    const before = getBoardTools();
    expect(getBoardTools()).toBe(before);
    registerBoardTool(tool('reg-c', 'c'));
    expect(getBoardTools()).not.toBe(before);
  });
});
