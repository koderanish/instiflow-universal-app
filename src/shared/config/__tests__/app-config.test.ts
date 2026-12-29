/* eslint-disable import/first */
/**
 * app.config.ts Firebase guard: a missing google-services.json must fail a
 * production EAS native build loudly instead of silently shipping an
 * inbox-only APK, while development/preview and OTA/config loads only warn.
 * The Firebase files are mocked as missing so this stays true even after
 * the real google-services.json is committed.
 */
jest.mock('node:fs', () => {
  // No @types/node in this project (see app.config.ts), so no typed import.
  const actual = jest.requireActual('node:fs') as {
    existsSync: (path: string) => boolean;
    readFileSync: (path: string, encoding: string) => string;
  };
  // GS_MOCK env selects the fake google-services.json: 'missing' (default),
  // 'prod-only' (client for com.instiflow.dmps only) or 'all' (production +
  // .preview + .dev clients, as one Firebase file covering every variant).
  const gsPackages = (): string[] | null => {
    switch (process.env.GS_MOCK) {
      case 'prod-only':
        return ['com.instiflow.dmps'];
      case 'all':
        return ['com.instiflow.dmps', 'com.instiflow.dmps.preview', 'com.instiflow.dmps.dev'];
      default:
        return null;
    }
  };
  return {
    ...actual,
    existsSync: (path: unknown) =>
      String(path).includes('google-services.json')
        ? gsPackages() !== null
        : String(path).includes('GoogleService-Info.plist')
          ? false
          : actual.existsSync(path as string),
    readFileSync: (path: unknown, encoding: string) => {
      const packages = String(path).includes('google-services.json') ? gsPackages() : null;
      if (packages) {
        return JSON.stringify({
          client: packages.map((package_name) => ({
            client_info: { android_client_info: { package_name } },
          })),
        });
      }
      return actual.readFileSync(path as string, encoding);
    },
  };
});

const ENV_KEYS = [
  'SCHOOL_ID',
  'EXPO_PUBLIC_SCHOOL_ID',
  'APP_ENV',
  'EXPO_PUBLIC_APP_ENV',
  'EAS_BUILD',
  'EAS_BUILD_PROFILE',
  'EAS_BUILD_PLATFORM',
  'GOOGLE_SERVICES_JSON',
  'GOOGLE_SERVICE_INFO_PLIST',
  'GS_MOCK',
] as const;

function loadConfig(env: Record<string, string>) {
  jest.resetModules();
  for (const key of ENV_KEYS) delete process.env[key];
  Object.assign(process.env, { SCHOOL_ID: 'delhi-model' }, env);
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('../../../../app.config').default as (ctx: { config: object }) => {
    android?: { package?: string; googleServicesFile?: string };
    extra?: { appEnv?: string };
  };
}

describe('app.config Firebase guard', () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  afterAll(() => warn.mockRestore());
  beforeEach(() => warn.mockClear());

  it('fails a production EAS Android build when google-services.json is missing', () => {
    expect(() =>
      loadConfig({
        APP_ENV: 'production',
        EXPO_PUBLIC_APP_ENV: 'production',
        EAS_BUILD: 'true',
        EAS_BUILD_PROFILE: 'delhi-model-internal',
        EAS_BUILD_PLATFORM: 'android',
      }),
    ).toThrow(/google-services\.json does not exist/);
  });

  it('detects production from the EAS profile name alone (internal = production)', () => {
    expect(() =>
      loadConfig({
        EAS_BUILD: 'true',
        EAS_BUILD_PROFILE: 'delhi-model-internal',
        EAS_BUILD_PLATFORM: 'android',
      }),
    ).toThrow(/Refusing to make a production android build/);
  });

  it('an empty EXPO_PUBLIC_APP_ENV cannot downgrade a production build to dev', () => {
    expect(() =>
      loadConfig({
        EXPO_PUBLIC_APP_ENV: '',
        APP_ENV: 'production',
        EAS_BUILD_PROFILE: 'delhi-model-internal',
        EAS_BUILD_PLATFORM: 'android',
      }),
    ).toThrow(/google-services\.json does not exist/);
  });

  it('preview EAS build warns but still loads, inbox-only', () => {
    const config = loadConfig({
      APP_ENV: 'preview',
      EXPO_PUBLIC_APP_ENV: 'staging',
      EAS_BUILD: 'true',
      EAS_BUILD_PROFILE: 'delhi-model-preview',
      EAS_BUILD_PLATFORM: 'android',
    })({ config: {} });
    expect(config.android?.package).toBe('com.instiflow.dmps.preview');
    expect(config.android?.googleServicesFile).toBeUndefined();
    expect(warn.mock.calls.flat().join(' ')).toContain('MISSING');
  });

  it('production OTA/config load warns but does not fail', () => {
    const config = loadConfig({
      APP_ENV: 'production',
      EXPO_PUBLIC_APP_ENV: 'production',
    })({ config: {} });
    expect(config.android?.package).toBe('com.instiflow.dmps');
    expect(config.extra?.appEnv).toBe('production');
    expect(warn.mock.calls.flat().join(' ')).toContain('will FAIL');
  });

  it('preview build with production-only google-services.json warns and omits it', () => {
    // Variant package mismatch must never silently break push: the file is
    // dropped with a loud warning naming the variant package to register.
    const config = loadConfig({
      GS_MOCK: 'prod-only',
      APP_ENV: 'preview',
      EXPO_PUBLIC_APP_ENV: 'staging',
      EAS_BUILD: 'true',
      EAS_BUILD_PROFILE: 'delhi-model-preview',
      EAS_BUILD_PLATFORM: 'android',
    })({ config: {} });
    expect(config.android?.package).toBe('com.instiflow.dmps.preview');
    expect(config.android?.googleServicesFile).toBeUndefined();
    const warnings = warn.mock.calls.flat().join(' ');
    expect(warnings).toContain('com.instiflow.dmps.preview');
    expect(warnings).toContain('push will NOT work in this variant');
  });

  it('preview build includes google-services.json when the variant is registered', () => {
    const config = loadConfig({
      GS_MOCK: 'all',
      APP_ENV: 'preview',
      EXPO_PUBLIC_APP_ENV: 'staging',
      EAS_BUILD: 'true',
      EAS_BUILD_PROFILE: 'delhi-model-preview',
      EAS_BUILD_PLATFORM: 'android',
    })({ config: {} });
    expect(config.android?.googleServicesFile).toContain('google-services.json');
  });

  it('production EAS build fails when google-services.json is for another package', () => {
    expect(() =>
      loadConfig({
        GS_MOCK: 'all',
        SCHOOL_ID: 'greenfield',
        APP_ENV: 'production',
        EXPO_PUBLIC_APP_ENV: 'production',
        EAS_BUILD: 'true',
        EAS_BUILD_PROFILE: 'greenfield-production',
        EAS_BUILD_PLATFORM: 'android',
      }),
    ).toThrow(/no Android client for package com\.instiflow\.greenfield/);
  });

  it('development load warns but still loads', () => {
    const config = loadConfig({ APP_ENV: 'development' })({ config: {} });
    expect(config.android?.package).toBe('com.instiflow.dmps.dev');
    expect(warn.mock.calls.flat().join(' ')).toContain('MISSING');
  });
});
