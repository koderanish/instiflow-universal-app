import { z } from 'zod';

/**
 * Environment configuration for the Teacher app.
 *
 * Values are injected by Expo from `.env` files (EXPO_PUBLIC_* prefix).
 * The app fails fast at startup when configuration is missing or invalid,
 * instead of silently pointing requests at the wrong backend.
 */
const APP_ENVS = ['development', 'staging', 'production'] as const;

/** Hosts where plain http is acceptable during development (loopback, Android emulator, LAN). */
const LOCAL_DEV_HOST = /^(localhost|127\.0\.0\.1|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3})$/;

/** True when the URL may be used over plain http (development build against a local host). */
export function isCleartextAllowed(hostname: string, appEnv: (typeof APP_ENVS)[number]): boolean {
  return appEnv === 'development' && LOCAL_DEV_HOST.test(hostname);
}

const envSchema = z
  .object({
    EXPO_PUBLIC_API_URL: z.string().min(1, 'EXPO_PUBLIC_API_URL is required'),
    EXPO_PUBLIC_APP_ENV: z.enum(APP_ENVS).default('development'),
    /** Optional support mailbox for Help. Without it Help falls back to the school's own contact details. */
    EXPO_PUBLIC_SUPPORT_EMAIL: z.string().trim().optional(),
  })
  .superRefine((value, ctx) => {
    if (!value.EXPO_PUBLIC_API_URL) return;
    let url: URL;
    try {
      url = new URL(value.EXPO_PUBLIC_API_URL);
    } catch {
      ctx.addIssue({
        code: 'custom',
        path: ['EXPO_PUBLIC_API_URL'],
        message: 'EXPO_PUBLIC_API_URL must be a valid URL (e.g. https://api.instiflow.com)',
      });
      return;
    }
    if (url.protocol === 'https:') return;
    if (url.protocol === 'http:' && isCleartextAllowed(url.hostname, value.EXPO_PUBLIC_APP_ENV)) return;
    ctx.addIssue({
      code: 'custom',
      path: ['EXPO_PUBLIC_API_URL'],
      message:
        'EXPO_PUBLIC_API_URL must use https (plain http is only allowed for localhost, 127.0.0.1, 10.x and 192.168.x in development)',
    });
  });

const parsed = envSchema.safeParse({
  EXPO_PUBLIC_API_URL: process.env.EXPO_PUBLIC_API_URL,
  EXPO_PUBLIC_APP_ENV: process.env.EXPO_PUBLIC_APP_ENV,
  EXPO_PUBLIC_SUPPORT_EMAIL: process.env.EXPO_PUBLIC_SUPPORT_EMAIL,
});

if (!parsed.success) {
  const issues = parsed.error.issues
    .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
    .join('; ');
  throw new Error(
    `Invalid environment configuration. Copy .env.example to .env and fill in the values. (${issues})`,
  );
}

export const env = {
  /**
   * Root URL of the InstiFlow backend, without a trailing slash and WITHOUT
   * the `/api` prefix (e.g. https://api.instiflow.com). All routes on the
   * backend are mounted under `/api`, so the API client appends it once here.
   */
  apiUrl: `${parsed.data.EXPO_PUBLIC_API_URL.replace(/\/+$/, '')}/api`,
  appEnv: parsed.data.EXPO_PUBLIC_APP_ENV,
  supportEmail: parsed.data.EXPO_PUBLIC_SUPPORT_EMAIL || null,
} as const;

export type AppEnv = (typeof env)['appEnv'];
