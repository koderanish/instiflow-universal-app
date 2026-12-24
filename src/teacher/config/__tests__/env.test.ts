describe('env config', () => {
  const ORIGINAL_ENV = process.env;
  /* eslint-disable @typescript-eslint/no-require-imports */

  beforeEach(() => {
    jest.resetModules();
    process.env = { ...ORIGINAL_ENV };
  });

  afterAll(() => {
    process.env = ORIGINAL_ENV;
  });

  it('parses a valid configuration, strips trailing slashes and appends /api', () => {
    process.env.EXPO_PUBLIC_API_URL = 'https://api.instiflow.com/';
    const { env } = require('@teacher/config/env');
    expect(env.apiUrl).toBe('https://api.instiflow.com/api');
    expect(env.appEnv).toBe('development');
  });

  it('throws a descriptive error when the API URL is missing', () => {
    process.env.EXPO_PUBLIC_API_URL = '';
    expect(() => require('@teacher/config/env')).toThrow(/Invalid environment configuration/);
  });

  it('throws when the API URL is not a URL', () => {
    process.env.EXPO_PUBLIC_API_URL = 'not-a-url';
    expect(() => require('@teacher/config/env')).toThrow(/valid URL/);
  });

  it('rejects unknown app environments', () => {
    process.env.EXPO_PUBLIC_API_URL = 'https://api.instiflow.com';
    process.env.EXPO_PUBLIC_APP_ENV = 'qa';
    expect(() => require('@teacher/config/env')).toThrow();
  });

  it.each([
    ['http://localhost:3000'],
    ['http://127.0.0.1:3000'],
    ['http://10.0.2.2:3000'],
    ['http://192.168.1.20:3000'],
  ])('allows cleartext %s in development', (url) => {
    process.env.EXPO_PUBLIC_API_URL = url;
    process.env.EXPO_PUBLIC_APP_ENV = 'development';
    expect(require('@teacher/config/env').env.apiUrl).toBe(`${url}/api`);
  });

  it('rejects cleartext http for a public host even in development', () => {
    process.env.EXPO_PUBLIC_API_URL = 'http://api.instiflow.com';
    process.env.EXPO_PUBLIC_APP_ENV = 'development';
    expect(() => require('@teacher/config/env')).toThrow(/must use https/);
  });

  it.each(['staging', 'production'])('rejects cleartext http in %s, even for local hosts', (appEnv) => {
    process.env.EXPO_PUBLIC_API_URL = 'http://localhost:3000';
    process.env.EXPO_PUBLIC_APP_ENV = appEnv;
    expect(() => require('@teacher/config/env')).toThrow(/must use https/);
  });

  it('accepts https in production and rejects other protocols', () => {
    process.env.EXPO_PUBLIC_API_URL = 'https://insti-flow-backend.vercel.app';
    process.env.EXPO_PUBLIC_APP_ENV = 'production';
    expect(require('@teacher/config/env').env.appEnv).toBe('production');
    jest.resetModules();
    process.env.EXPO_PUBLIC_API_URL = 'ftp://example.com';
    expect(() => require('@teacher/config/env')).toThrow(/must use https/);
  });
  /* eslint-enable @typescript-eslint/no-require-imports */
});
