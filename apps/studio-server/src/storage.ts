// SPDX-License-Identifier: AGPL-3.0-only
import { eq, sum } from 'drizzle-orm';
import type { Db } from './db/client.ts';
import { brandAssets, organisations, uploads } from './db/schema.ts';
import { HttpError } from './http.ts';
import type { Tx } from './orgs.ts';

/**
 * Runs `store` (the row and the file of one upload) in a transaction, unless the organisation's
 * files would take more than `maxBytes` with it: 507 `storage_full` then, and nothing is kept.
 *
 * Uploads, logos and fonts count together. The row lock on the organisation makes concurrent
 * uploads wait for each other, so they cannot all pass on the same remaining space.
 */
export async function storeWithinLimit<T>(
  db: Db,
  { orgId, size, maxBytes }: { orgId: string; size: number; maxBytes: number | null },
  store: (tx: Tx) => Promise<T>
): Promise<T> {
  return db.transaction(async (tx) => {
    if (maxBytes !== null) {
      await tx
        .select({ id: organisations.id })
        .from(organisations)
        .where(eq(organisations.id, orgId))
        .for('no key update');
      let used = 0;
      for (const table of [uploads, brandAssets]) {
        const [row] = await tx
          .select({ bytes: sum(table.size) })
          .from(table)
          .where(eq(table.organisationId, orgId));
        used += Number(row?.bytes ?? 0);
      }
      if (used + size > maxBytes) {
        throw new HttpError(507, {
          error: 'storage_full',
          message: "The organisation's storage is full.",
        });
      }
    }
    return store(tx);
  });
}
