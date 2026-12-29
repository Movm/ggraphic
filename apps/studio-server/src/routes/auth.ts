// SPDX-License-Identifier: AGPL-3.0-only
import { eq, sql } from 'drizzle-orm';
import { type Request, type Response, Router } from 'express';
import { clientKey } from '../auth/clientKey.ts';
import type { SessionCookie } from '../auth/cookies.ts';
import { ensureLocalAccount, passwordlessAccount, setupPending } from '../auth/localUser.ts';
import { requireSession, sessionOf } from '../auth/middleware.ts';
import { hashPassword, verifyAgainstDummy, verifyPassword } from '../auth/passwords.ts';
import { FixedWindowLimiter } from '../auth/rateLimit.ts';
import {
  createSession,
  deleteExpiredSessions,
  deleteSession,
  type LoadedSession,
  loadSession,
} from '../auth/sessions.ts';
import { safeEqual } from '../auth/tokens.ts';
import type { Config } from '../config.ts';
import { loginBody, type SessionState, setupBody, signupBody } from '../contract.ts';
import type { Db } from '../db/client.ts';
import { accounts, DEFAULT_ORGANISATION_ID } from '../db/schema.ts';
import { HttpError, parseOr400 } from '../http.ts';
import {
  addMember,
  createOrganisation,
  ensurePersonalOrganisation,
  organisationsOf,
  type Tx,
} from '../orgs.ts';

const WINDOW_MS = 15 * 60 * 1000;
// Arbitrary constant: serialises concurrent first-run setups.
const SETUP_LOCK_KEY = 7_401_553;

export interface AuthLimiters {
  /** Failed logins per email. */
  email: FixedWindowLimiter;
  /** Every attempt at login, setup and registration per client IP. */
  ip: FixedWindowLimiter;
  /** AI drafts per account: each one spends the instance's provider budget. */
  ai: FixedWindowLimiter;
  removeBackground: FixedWindowLimiter;
  /** Icon searches and icon fetches (one search shows up to 64 previews) per account. */
  iconifySearch: FixedWindowLimiter;
  iconifySvg: FixedWindowLimiter;
}

export function createAuthLimiters(): AuthLimiters {
  return {
    email: new FixedWindowLimiter({ limit: 10, windowMs: WINDOW_MS }),
    ip: new FixedWindowLimiter({ limit: 30, windowMs: WINDOW_MS }),
    ai: new FixedWindowLimiter({ limit: 30, windowMs: WINDOW_MS }),
    removeBackground: new FixedWindowLimiter({ limit: 30, windowMs: WINDOW_MS }),
    iconifySearch: new FixedWindowLimiter({ limit: 120, windowMs: WINDOW_MS }),
    iconifySvg: new FixedWindowLimiter({ limit: 3000, windowMs: WINDOW_MS }),
  };
}

export function tooMany(retryAfter: number, res: Response): HttpError {
  res.set('Retry-After', String(retryAfter));
  return new HttpError(429, {
    error: 'rate_limited',
    message: 'Too many attempts. Try again later.',
  });
}

const alreadySetUp = () =>
  new HttpError(409, { error: 'already_set_up', message: 'This instance is set up.' });

const emailTaken = () =>
  new HttpError(409, {
    error: 'email_taken',
    message: 'An account with this email exists. Log in to continue.',
  });

function isUniqueViolation(err: unknown): boolean {
  const cause = (err as { cause?: { code?: unknown }; code?: unknown }) ?? {};
  return cause.code === '23505' || cause.cause?.code === '23505';
}

export function authRouter(
  db: Db,
  config: Config,
  cookie: SessionCookie,
  limiters: AuthLimiters
): Router {
  const router = Router();
  // Single use: cleared in the transaction that creates the first account.
  let setupToken = config.setupToken;
  const maxAge = (expiresAt: Date) => Math.floor((expiresAt.getTime() - Date.now()) / 1000);

  async function state(session: LoadedSession | null): Promise<SessionState> {
    return {
      setupRequired: session ? false : await setupPending(db),
      registrationOpen: config.allowRegistration,
      loginRequired: config.loginRequired,
      account: session?.account ?? null,
      csrfToken: session?.csrfToken ?? null,
      organisations: session ? await organisationsOf(db, session.account.id) : [],
      // One organisation per person: nothing creates more. Kept in the answer for SPA tabs
      // that still parse it; to be dropped in a later release.
      canCreateOrganisations: false,
    };
  }

  /** The new session's state; the cookie is set on `res`, not yet seen by the request. */
  async function stateFor(res: Response, accountId: string): Promise<SessionState> {
    const { token, expiresAt } = await createSession(db, accountId);
    res.append('Set-Cookie', cookie.serialize(token, maxAge(expiresAt)));
    return state(await loadSession(db, token));
  }

  function limitIp(req: Request, res: Response): void {
    const key = clientKey(req.ip);
    const wait = limiters.ip.check(key);
    if (wait !== null) throw tooMany(wait, res);
    limiters.ip.hit(key);
  }

  router.get('/session', async (_req, res) => {
    const session = sessionOf(res);
    if (!session && !config.loginRequired) {
      await deleteExpiredSessions(db);
      const account = await db.transaction(async (tx) => {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(${SETUP_LOCK_KEY})`);
        return ensureLocalAccount(tx);
      });
      await ensurePersonalOrganisation(db, account);
      res.set('Cache-Control', 'no-store').json(await stateFor(res, account.id));
      return;
    }
    // An account that lost its last membership gets an organisation back.
    if (session) await ensurePersonalOrganisation(db, session.account);
    res.set('Cache-Control', 'no-store').json(await state(session));
  });

  router.post('/setup', async (req, res) => {
    limitIp(req, res);
    const { setupToken: sent, ...body } = parseOr400(setupBody, req.body);
    // Cheap checks first: nothing is hashed for a request that cannot succeed.
    if (!(await setupPending(db))) throw alreadySetUp();
    if (!setupToken || !safeEqual(sent, setupToken)) {
      throw new HttpError(403, {
        error: 'setup_token_invalid',
        message: 'Open the setup link from the server log (or enter your SETUP_TOKEN).',
      });
    }
    const passwordHash = await hashPassword(body.password);
    const accountId = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(${SETUP_LOCK_KEY})`);
      if (!(await setupPending(tx)) || !setupToken) return null;
      // Used without a login so far: that account, with all its projects, gets the password.
      const local = await passwordlessAccount(tx);
      if (local) {
        await tx
          .update(accounts)
          .set({ ...body, passwordHash })
          .where(eq(accounts.id, local));
        setupToken = null;
        return local;
      }
      const [account] = await tx
        .insert(accounts)
        .values({ ...body, passwordHash, isInstanceAdmin: true })
        .returning({ id: accounts.id });
      // Everything that existed before accounts belongs to the default organisation.
      await addMember(tx, DEFAULT_ORGANISATION_ID, account!.id, 'owner');
      setupToken = null;
      return account!.id;
    });
    if (!accountId) throw alreadySetUp();
    res.status(201).json(await stateFor(res, accountId));
  });

  router.post('/login', async (req, res) => {
    limitIp(req, res);
    const body = parseOr400(loginBody, req.body);
    const wait = limiters.email.check(body.email);
    if (wait !== null) throw tooMany(wait, res);
    const [account] = await db
      .select({
        id: accounts.id,
        displayName: accounts.displayName,
        passwordHash: accounts.passwordHash,
      })
      .from(accounts)
      .where(eq(sql`lower(${accounts.email})`, body.email));
    const ok = account
      ? await verifyPassword(account.passwordHash, body.password)
      : (await verifyAgainstDummy(body.password), false);
    if (!account || !ok) {
      limiters.email.hit(body.email);
      throw new HttpError(401, {
        error: 'invalid_credentials',
        message: 'Email or password is wrong.',
      });
    }
    limiters.email.reset(body.email);
    await deleteExpiredSessions(db);
    await ensurePersonalOrganisation(db, account);
    res.json(await stateFor(res, account.id));
  });

  router.post('/logout', async (_req, res) => {
    const session = requireSession(res);
    await deleteSession(db, session.tokenHash);
    res.append('Set-Cookie', cookie.clear()).status(204).end();
  });

  router.post('/register', async (req, res) => {
    limitIp(req, res);
    if (!config.allowRegistration) {
      throw new HttpError(403, {
        error: 'registration_closed',
        message: 'Registration is closed on this instance.',
      });
    }
    const body = parseOr400(signupBody, req.body);
    const passwordHash = await hashPassword(body.password);
    let accountId: string;
    try {
      accountId = await db.transaction(async (tx) => {
        const [account] = await tx
          .insert(accounts)
          .values({ ...body, passwordHash })
          .returning({ id: accounts.id });
        await createOrganisation(tx, body.displayName, account!.id);
        return account!.id;
      });
    } catch (err) {
      if (isUniqueViolation(err)) throw emailTaken();
      throw err;
    }
    res.status(201).json(await stateFor(res, accountId));
  });

  return router;
}
