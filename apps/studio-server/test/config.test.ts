// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config.ts';

const base = { DATABASE_URL: 'postgres://x@localhost/x' };

describe('loadConfig', () => {
  it('uses defaults for empty values', () => {
    const config = loadConfig({ ...base, UPLOAD_MAX_BYTES: '', PORT: '', OPENAI_API_KEY: '' });
    expect(config.uploadMaxBytes).toBe(10 * 1024 * 1024);
    expect(config.port).toBe(8080);
    expect(config.host).toBe('127.0.0.1');
    expect(config.ai).toBeNull();
  });

  it('has no storage limit unless ORG_STORAGE_MAX_BYTES is a positive number', () => {
    expect(loadConfig(base).orgStorageMaxBytes).toBeNull();
    expect(loadConfig({ ...base, ORG_STORAGE_MAX_BYTES: '' }).orgStorageMaxBytes).toBeNull();
    expect(loadConfig({ ...base, ORG_STORAGE_MAX_BYTES: '1073741824' }).orgStorageMaxBytes).toBe(
      1024 ** 3
    );
    for (const value of ['0', '-1', '1GB']) {
      expect(() => loadConfig({ ...base, ORG_STORAGE_MAX_BYTES: value })).toThrow(
        /ORG_STORAGE_MAX_BYTES/
      );
    }
  });

  it('turns AI on only with base URL, key and model', () => {
    const ai = {
      OPENAI_BASE_URL: 'https://api.mistral.ai/v1/',
      OPENAI_API_KEY: 'k',
      OPENAI_MODEL: 'm',
    };
    expect(loadConfig({ ...base, ...ai })?.ai).toMatchObject({
      baseUrl: 'https://api.mistral.ai/v1',
      model: 'm',
    });
    expect(loadConfig({ ...base, ...ai, OPENAI_MODEL: '' }).ai).toBeNull();
  });

  describe('tool switches', () => {
    const ai = {
      OPENAI_BASE_URL: 'https://api.mistral.ai/v1',
      OPENAI_API_KEY: 'k',
      OPENAI_MODEL: 'm',
    };

    it('leaves every tool off when nothing is set', () => {
      const config = loadConfig(base);
      expect(config.ai).toBeNull();
      expect(config.features).toEqual({ removeBackground: null, iconify: null });
    });

    it('turns a tool on when its URL is present', () => {
      expect(loadConfig({ ...base, REMBG_URL: 'http://rembg:7000/' }).features).toEqual({
        removeBackground: { url: 'http://rembg:7000', model: 'u2net', timeoutMs: 60_000 },
        iconify: null,
      });
      expect(
        loadConfig({ ...base, REMBG_URL: 'http://rembg:7000', REMBG_TIMEOUT_MS: '5000' }).features
          .removeBackground?.timeoutMs
      ).toBe(5000);
    });

    it('asks rembg for REMBG_MODEL and refuses a model name that is no plain id', () => {
      expect(
        loadConfig({ ...base, REMBG_URL: 'http://rembg:7000', REMBG_MODEL: 'isnet-general-use' })
          .features.removeBackground?.model
      ).toBe('isnet-general-use');
      expect(() =>
        loadConfig({ ...base, REMBG_URL: 'http://rembg:7000', REMBG_MODEL: 'u2net&a=1' })
      ).toThrow(/REMBG_MODEL/);
    });

    it('lets <TOOL>_ENABLED=false switch a configured tool off', () => {
      expect(
        loadConfig({ ...base, REMBG_URL: 'http://rembg:7000', REMBG_ENABLED: 'false' }).features
      ).toEqual({ removeBackground: null, iconify: null });
      expect(loadConfig({ ...base, ...ai, AI_ENABLED: 'false' }).ai).toBeNull();
    });

    it('accepts <TOOL>_ENABLED=true when the tool is configured', () => {
      expect(loadConfig({ ...base, ...ai, AI_ENABLED: 'true' }).ai).not.toBeNull();
      expect(
        loadConfig({ ...base, REMBG_URL: 'http://rembg:7000', REMBG_ENABLED: 'true' }).features
          .removeBackground
      ).not.toBeNull();
    });

    it('refuses <TOOL>_ENABLED=true without its key or URL', () => {
      expect(() => loadConfig({ ...base, REMBG_ENABLED: 'true' })).toThrow(/REMBG_ENABLED=true/);
      expect(() => loadConfig({ ...base, AI_ENABLED: 'true' })).toThrow(/AI_ENABLED=true/);
      expect(() => loadConfig({ ...base, ...ai, OPENAI_MODEL: '', AI_ENABLED: 'true' })).toThrow(
        /OPENAI_MODEL/
      );
    });

    it('refuses an unknown switch value and a REMBG_URL that is no http(s) URL', () => {
      expect(() => loadConfig({ ...base, REMBG_ENABLED: 'yes' })).toThrow(
        /REMBG_ENABLED must be "true" or "false"/
      );
      expect(() => loadConfig({ ...base, REMBG_URL: 'file:///etc/passwd' })).toThrow(/REMBG_URL/);
    });
  });

  describe('iconify', () => {
    it('is off by default, even though it needs no key', () => {
      expect(loadConfig(base).features.iconify).toBeNull();
      expect(
        loadConfig({ ...base, ICONIFY_API_URL: 'https://icons.example.org' }).features.iconify
      ).toBeNull();
      expect(loadConfig({ ...base, ICONIFY_ENABLED: 'false' }).features.iconify).toBeNull();
    });

    it('is on with ICONIFY_ENABLED=true and defaults to the public API and a licence allowlist', () => {
      const iconify = loadConfig({ ...base, ICONIFY_ENABLED: 'true' }).features.iconify;
      expect(iconify).toEqual({
        url: 'https://api.iconify.design',
        licences: ['MIT', 'Apache-2.0', 'ISC', 'CC0-1.0', 'OFL-1.1', 'CC-BY-4.0', 'CC-BY-3.0'],
        timeoutMs: 10_000,
      });
    });

    it('takes an operator URL (trailing slash dropped), licences and timeout', () => {
      const iconify = loadConfig({
        ...base,
        ICONIFY_ENABLED: 'true',
        ICONIFY_API_URL: 'http://iconify.internal:3000/',
        ICONIFY_LICENCES: 'MIT, CC0-1.0',
        ICONIFY_TIMEOUT_MS: '2500',
      }).features.iconify;
      expect(iconify).toEqual({
        url: 'http://iconify.internal:3000',
        licences: ['MIT', 'CC0-1.0'],
        timeoutMs: 2500,
      });
    });

    it('keeps the public API as the default URL, also for an empty value', () => {
      expect(
        loadConfig({ ...base, ICONIFY_ENABLED: 'true', ICONIFY_API_URL: '' }).features.iconify?.url
      ).toBe('https://api.iconify.design');
    });

    it('refuses a URL that is no http(s) URL', () => {
      for (const url of [
        'file:///etc/passwd',
        'ftp://icons.example.org',
        'icons.example.org',
        'http://',
      ]) {
        expect(() =>
          loadConfig({ ...base, ICONIFY_ENABLED: 'true', ICONIFY_API_URL: url })
        ).toThrow(/ICONIFY_API_URL/);
      }
    });

    it('refuses NC, ND, SA and GPL licences in the allowlist', () => {
      for (const licence of ['CC-BY-NC-4.0', 'CC-BY-ND-4.0', 'CC-BY-SA-4.0', 'GPL-3.0-only']) {
        expect(() =>
          loadConfig({ ...base, ICONIFY_ENABLED: 'true', ICONIFY_LICENCES: `MIT,${licence}` })
        ).toThrow(/ICONIFY_LICENCES/);
      }
    });

    it('refuses an unknown switch value', () => {
      expect(() => loadConfig({ ...base, ICONIFY_ENABLED: 'yes' })).toThrow(
        /ICONIFY_ENABLED must be "true" or "false"/
      );
    });
  });

  it('defaults to secure cookies, closed registration and no proxy trust', () => {
    const config = loadConfig(base);
    expect(config.cookieSecure).toBe(true);
    expect(config.allowRegistration).toBe(false);
    expect(config.trustProxy).toBe(false);
    expect(config.fontMaxBytes).toBe(5 * 1024 * 1024);
  });

  it('purges the trash unless TRASH_PURGE_ENABLED is false', () => {
    expect(loadConfig(base).trashPurgeEnabled).toBe(true);
    expect(loadConfig({ ...base, TRASH_PURGE_ENABLED: '' }).trashPurgeEnabled).toBe(true);
    expect(loadConfig({ ...base, TRASH_PURGE_ENABLED: 'false' }).trashPurgeEnabled).toBe(false);
    expect(() => loadConfig({ ...base, TRASH_PURGE_ENABLED: 'off' })).toThrow(
      /TRASH_PURGE_ENABLED/
    );
  });

  it('reads the account switches', () => {
    const config = loadConfig({
      ...base,
      COOKIE_SECURE: 'false',
      ALLOW_REGISTRATION: 'true',
      TRUST_PROXY: '1',
      FONT_MAX_BYTES: '1000',
    });
    expect(config).toMatchObject({
      cookieSecure: false,
      allowRegistration: true,
      trustProxy: 1,
      fontMaxBytes: 1000,
    });
    expect(loadConfig({ ...base, TRUST_PROXY: 'loopback' }).trustProxy).toEqual(['loopback']);
    expect(
      loadConfig({ ...base, TRUST_PROXY: '10.0.0.0/8, 192.168.1.5,fd00::/8' }).trustProxy
    ).toEqual(['10.0.0.0/8', '192.168.1.5', 'fd00::/8']);
    expect(() => loadConfig({ ...base, COOKIE_SECURE: 'yes' })).toThrow(/COOKIE_SECURE/);
  });

  it.each(['true', 'yes', '10.0.0.0/33', 'example.org', '1.2.3', '-1', '10.0.0.0/8,'])(
    'rejects TRUST_PROXY=%s: trusting every hop lets clients pick their address',
    (value) => {
      expect(() => loadConfig({ ...base, TRUST_PROXY: value })).toThrow(/TRUST_PROXY/);
    }
  );

  it('refuses insecure cookies on a non-loopback host unless explicitly allowed', () => {
    expect(loadConfig({ ...base, COOKIE_SECURE: 'false' }).cookieSecure).toBe(false);
    expect(loadConfig({ ...base, COOKIE_SECURE: 'false', HOST: '::1' }).cookieSecure).toBe(false);
    expect(() => loadConfig({ ...base, COOKIE_SECURE: 'false', HOST: '0.0.0.0' })).toThrow(
      /COOKIE_SECURE/
    );
    expect(() => loadConfig({ ...base, COOKIE_SECURE: 'false', HOST: '192.168.1.2' })).toThrow(
      /ALLOW_INSECURE_COOKIE/
    );
    const allowed = loadConfig({
      ...base,
      COOKIE_SECURE: 'false',
      HOST: '0.0.0.0',
      ALLOW_INSECURE_COOKIE: '1',
    });
    expect(allowed).toMatchObject({ cookieSecure: false, allowInsecureCookie: true });
    expect(loadConfig({ ...base, HOST: '0.0.0.0' }).cookieSecure).toBe(true);
  });

  it('reads a setup token of at least 16 characters', () => {
    expect(loadConfig(base).setupToken).toBeNull();
    expect(loadConfig({ ...base, SETUP_TOKEN: 'a'.repeat(16) }).setupToken).toBe('a'.repeat(16));
    expect(() => loadConfig({ ...base, SETUP_TOKEN: 'short' })).toThrow(/SETUP_TOKEN/);
  });

  it('takes the port of the setup link from STUDIO_PORT, else from PORT', () => {
    expect(loadConfig({ ...base, PORT: '8081' }).setupLinkPort).toBe(8081);
    expect(loadConfig({ ...base, PORT: '8080', STUDIO_PORT: '9090' })).toMatchObject({
      port: 8080,
      setupLinkPort: 9090,
    });
  });

  it('runs without a login only for one local person', () => {
    expect(loadConfig(base)).toMatchObject({ loginRequired: true, cookieSecure: true });
    const local = { ...base, LOGIN_REQUIRED: 'false', HOST: '0.0.0.0' };
    expect(loadConfig(local)).toMatchObject({ loginRequired: false, cookieSecure: false });
    expect(() => loadConfig({ ...local, ALLOW_REGISTRATION: 'true' })).toThrow(/LOGIN_REQUIRED/);
    expect(() => loadConfig({ ...local, TRUST_PROXY: '1' })).toThrow(/LOGIN_REQUIRED/);
  });

  it('names invalid fields without echoing values', () => {
    expect(() => loadConfig({ PORT: 'abc', OPENAI_API_KEY: 'sk-secret' })).toThrow(
      /DATABASE_URL, PORT$/
    );
  });
});
