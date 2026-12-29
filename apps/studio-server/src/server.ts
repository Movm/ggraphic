// SPDX-License-Identifier: AGPL-3.0-only
import { createApp } from './app.ts';
import { endPasswordlessSessions, setupPending } from './auth/localUser.ts';
import { randomToken } from './auth/tokens.ts';
import { loadConfig } from './config.ts';
import { createDb } from './db/client.ts';
import { runMigrations } from './db/migrate.ts';
import { adoptLegacyUploads } from './legacyUploads.ts';
import { setupMessage } from './setupMessage.ts';
import { startTrashPurge } from './trashPurge.ts';

const config = loadConfig();
if (config.allowInsecureCookie) {
  console.warn(
    '\n  WARNING: COOKIE_SECURE=false on a non-loopback HOST (ALLOW_INSECURE_COOKIE=1).\n  Session cookies travel over plain HTTP and can be stolen on the network.\n  Use HTTPS and COOKIE_SECURE=true for anything but a closed test setup.\n'
  );
}
if (config.allowRegistration && config.orgStorageMaxBytes === null) {
  console.warn(
    'Registration is open and ORG_STORAGE_MAX_BYTES is not set: an account can fill the disk with uploads.'
  );
}
const { pool, db } = createDb(config.databaseUrl);

const applied = await runMigrations(pool);
if (applied.length > 0) console.log(`Applied migrations: ${applied.join(', ')}`);
const adopted = await adoptLegacyUploads(db, config.uploadDir);
if (adopted > 0) console.log(`Registered ${adopted} existing uploads to the default organisation`);

// First run: whoever presents this token creates the admin account. Printed once, never again.
if (!config.loginRequired) {
  config.setupToken = null;
  console.log(
    `\n  No login (LOGIN_REQUIRED=false). Open http://localhost:${config.setupLinkPort} on this computer.\n  Do not put Studio on a network or behind a proxy like this.\n`
  );
} else if (!(await setupPending(db))) {
  config.setupToken = null;
} else {
  await endPasswordlessSessions(db);
  const generated = config.setupToken === null;
  config.setupToken ??= randomToken();
  console.log(
    generated
      ? setupMessage(config.setupToken, config.setupLinkPort)
      : '\n  First run: open Studio and enter the SETUP_TOKEN from your environment to create your account.\n'
  );
}

const server = createApp({ config, db }).listen(config.port, config.host, () => {
  console.log(`ggraphic Studio listening on http://${config.host}:${config.port}`);
  console.log(`AI drafts: ${config.ai ? `on (${config.ai.model})` : 'off'}`);
  console.log(`Self-registration: ${config.allowRegistration ? 'open' : 'closed'}`);
});

const trashPurge = startTrashPurge({ pool, db, config });

function shutdown() {
  trashPurge?.stop();
  server.close(() => {
    void pool.end().then(() => process.exit(0));
  });
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
