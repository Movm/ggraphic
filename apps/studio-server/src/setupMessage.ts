// SPDX-License-Identifier: AGPL-3.0-only
/**
 * What the log says on an empty instance. The token sits in the fragment of the link, which
 * browsers never send, so it stays out of the access logs of any proxy in front of Studio.
 */
export function setupMessage(token: string, port: number): string {
  return [
    '',
    '  First run: open this link to create your account:',
    '',
    `    http://localhost:${port}/#setup=${token}`,
    '',
    `  It works once. If Studio has its own address, put that in place of http://localhost:${port}.`,
    '',
  ].join('\n');
}
