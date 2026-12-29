// SPDX-License-Identifier: AGPL-3.0-only
/** The token in a setup link (`…/#setup=<token>`, printed by the server at the first start). */
export function setupTokenIn(link: string): string | null {
  const hash = link.indexOf('#');
  return hash < 0 ? null : new URLSearchParams(link.slice(hash + 1)).get('setup') || null;
}
