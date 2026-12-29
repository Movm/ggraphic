// SPDX-License-Identifier: AGPL-3.0-only
/**
 * LOGIN_REQUIRED=false: Studio for one person on their own computer. Every visitor is that
 * person, so only requests addressed to localhost are answered. Checking the Host header also
 * stops a website that points its own domain at 127.0.0.1 (DNS rebinding).
 */
import { asc, count, eq, ne } from 'drizzle-orm';
import type { Request, RequestHandler } from 'express';
import type { Db } from '../db/client.ts';
import { accounts, DEFAULT_ORGANISATION_ID, sessions } from '../db/schema.ts';
import { HttpError } from '../http.ts';
import { addMember, type Tx } from '../orgs.ts';

/** Matches no password. An account with it was made without a login and can still be set up. */
export const NO_PASSWORD = '';

const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;
const PROXY_HEADERS = ['forwarded', 'x-forwarded-for', 'x-forwarded-host', 'x-real-ip'];

function isLocalRequest(req: Request): boolean {
  return (
    LOCAL_HOST.test(req.headers.host ?? '') &&
    PROXY_HEADERS.every((name) => req.headers[name] === undefined)
  );
}

export const localOnlyGuard: RequestHandler = (req, _res, next) => {
  if (!isLocalRequest(req)) {
    throw new HttpError(403, {
      error: 'local_only',
      message:
        'This Studio runs without a login (LOGIN_REQUIRED=false) and answers only on localhost.',
    });
  }
  next();
};

/** True until somebody chose a password: the first-run setup is still open. */
export async function setupPending(db: Db | Tx): Promise<boolean> {
  const [row] = await db
    .select({ n: count() })
    .from(accounts)
    .where(ne(accounts.passwordHash, NO_PASSWORD));
  return (row?.n ?? 0) === 0;
}

/** The account made without a login, if there is one. */
export async function passwordlessAccount(db: Db | Tx): Promise<string | null> {
  const [row] = await db
    .select({ id: accounts.id })
    .from(accounts)
    .where(eq(accounts.passwordHash, NO_PASSWORD));
  return row?.id ?? null;
}

/** The account every local visitor uses: the oldest instance admin, created when missing. */
export async function ensureLocalAccount(tx: Tx): Promise<{ id: string; displayName: string }> {
  const [existing] = await tx
    .select({ id: accounts.id, displayName: accounts.displayName })
    .from(accounts)
    .where(eq(accounts.isInstanceAdmin, true))
    .orderBy(asc(accounts.createdAt))
    .limit(1);
  if (existing) return existing;
  const [created] = await tx
    .insert(accounts)
    .values({
      email: 'local@localhost',
      displayName: 'Local user',
      passwordHash: NO_PASSWORD,
      isInstanceAdmin: true,
    })
    .returning({ id: accounts.id, displayName: accounts.displayName });
  await addMember(tx, DEFAULT_ORGANISATION_ID, created!.id, 'owner');
  return created!;
}

/** Ends the sessions handed out without a login, once a login is required again. */
export async function endPasswordlessSessions(db: Db): Promise<void> {
  const id = await passwordlessAccount(db);
  if (id) await db.delete(sessions).where(eq(sessions.accountId, id));
}
