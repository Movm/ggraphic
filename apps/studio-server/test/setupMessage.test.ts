// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import { randomToken } from '../src/auth/tokens.ts';
import { setupMessage } from '../src/setupMessage.ts';

describe('setupMessage', () => {
  it('prints a link whose fragment carries the token unchanged', () => {
    const token = randomToken();
    const link = /http:\S+#setup=\S+/.exec(setupMessage(token, 9090))![0];
    const url = new URL(link);
    expect(url.host).toBe('localhost:9090');
    expect(url.search).toBe('');
    expect(new URLSearchParams(url.hash.slice(1)).get('setup')).toBe(token);
  });
});
