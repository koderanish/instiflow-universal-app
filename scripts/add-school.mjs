#!/usr/bin/env node
/**
 * Scaffold a new white-label school: config + EAS profiles + OTA scripts.
 *
 *   node scripts/add-school.mjs \
 *     --id sunrise-public \
 *     --name "Sunrise Public School" \
 *     --short-name SPS \
 *     --code SPS \
 *     --app-name "Sunrise Public" \
 *     --bundle-id com.instiflow.sunrisepublic \
 *     --scheme sunrisepublic \
 *     [--accent "#1A73E8"] [--slug instiflow-sunrise-public] [--logo path/to/logo.png]
 *
 * This only scaffolds. The full checklist (logo assets, EAS project,
 * credentials, Firebase, backend school_code, registry import) is in
 * docs/WHITE_LABEL.md — the script prints the remaining steps.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const API_URL = 'https://insti-flow-backend.vercel.app';

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    if (!flag.startsWith('--')) throw new Error(`Unexpected argument: ${flag}`);
    const value = argv[i + 1];
    if (!value || value.startsWith('--')) throw new Error(`Missing value for ${flag}`);
    args[flag.slice(2)] = value;
    i += 1;
  }
  return args;
}

function required(args, key) {
  const value = args[key]?.trim();
  if (!value)
    throw new Error(`--${key} is required. Run with no arguments to see usage in the file header.`);
  return value;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const id = required(args, 'id');
  const name = required(args, 'name');
  const shortName = required(args, 'short-name');
  const code = required(args, 'code');
  const appName = required(args, 'app-name');
  const bundleId = required(args, 'bundle-id');
  const scheme = required(args, 'scheme');
  const accent = args.accent?.trim() || '#FF4F2E';
  const slug = args.slug?.trim() || `instiflow-${id}`;

  if (!/^[a-z0-9][a-z0-9-]*$/.test(id))
    throw new Error('--id must be lowercase letters, digits and dashes.');
  if (!/^[a-z][a-z0-9]*(\.[a-z][a-z0-9]*)+$/.test(bundleId))
    throw new Error('--bundle-id must look like com.instiflow.schoolname.');
  if (!/^[a-z][a-z0-9]*$/.test(scheme))
    throw new Error('--scheme must be lowercase letters/digits, starting with a letter.');
  if (!/^#[0-9a-fA-F]{6}$/.test(accent)) throw new Error('--accent must be a #RRGGBB colour.');

  const configPath = join(ROOT, 'schools', `${id}.config.json`);
  if (existsSync(configPath))
    throw new Error(`${configPath} already exists — refusing to overwrite a school.`);

  let logoBase64File = null;
  let logoDataUri = null;
  if (args.logo) {
    const logoPath = join(ROOT, args.logo);
    if (!existsSync(logoPath)) throw new Error(`Logo not found: ${args.logo}`);
    const ext = args.logo.split('.').pop().toLowerCase();
    const mime = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' }[
      ext
    ];
    if (!mime) throw new Error('--logo must be a .png, .jpg or .webp file.');
    const base64 = readFileSync(logoPath).toString('base64');
    mkdirSync(join(ROOT, 'schools', id), { recursive: true });
    logoBase64File = `schools/${id}/logo.${ext}.b64`;
    const wrapped = base64.match(/.{1,76}/g).join('\n') + '\n';
    writeFileSync(join(ROOT, logoBase64File), wrapped);
    logoDataUri = `data:${mime};base64,${base64}`;
  }

  const config = {
    id,
    name,
    shortName,
    schoolCode: code,
    accent: accent.toUpperCase(),
    appName,
    slug,
    bundleId,
    scheme,
    splashBackgroundColor: '#FAF7F4',
    adaptiveIconBackgroundColor: '#FFFFFF',
    easOwner: 'anishkumar101',
    easProjectId: null,
    logoBase64File,
    logoDataUri,
    assets: {
      icon: `./assets/schools/${id}/icon.png`,
      adaptiveForeground: `./assets/schools/${id}/android-icon-foreground.png`,
      adaptiveBackground: `./assets/schools/${id}/android-icon-background.png`,
      adaptiveMonochrome: `./assets/schools/${id}/android-icon-monochrome.png`,
      notificationIcon: `./assets/schools/${id}/notification-icon.png`,
      splash: `./assets/schools/${id}/splash-icon.png`,
      favicon: `./assets/schools/${id}/favicon.png`,
    },
    firebase: {
      androidGoogleServicesFile: `./schools/${id}/google-services.json`,
      iosGoogleServicesFile: `./schools/${id}/GoogleService-Info.plist`,
    },
  };
  writeFileSync(configPath, JSON.stringify(config, null, 2) + '\n');
  console.log(`Created schools/${id}.config.json${logoBase64File ? ` + ${logoBase64File}` : ''}`);

  // EAS build/submit profiles + channels for this school.
  const easPath = join(ROOT, 'eas.json');
  const eas = JSON.parse(readFileSync(easPath, 'utf8'));
  const env = (appEnv, publicEnv) => ({
    SCHOOL_ID: id,
    EXPO_PUBLIC_SCHOOL_ID: id,
    APP_ENV: appEnv,
    EXPO_PUBLIC_APP_ENV: publicEnv,
    EXPO_PUBLIC_API_URL: API_URL,
  });
  eas.build[`${id}-preview`] = {
    distribution: 'internal',
    credentialsSource: 'remote',
    channel: `${id}-preview`,
    android: { buildType: 'apk' },
    env: env('preview', 'staging'),
  };
  eas.build[`${id}-production`] = {
    autoIncrement: true,
    credentialsSource: 'remote',
    channel: `${id}-production`,
    env: env('production', 'production'),
  };
  eas.submit[`${id}-production`] = {};
  writeFileSync(easPath, JSON.stringify(eas, null, 2) + '\n');
  console.log(`Added EAS profiles ${id}-preview / ${id}-production (channels ${id}-*)`);

  // Per-school OTA scripts.
  const pkgPath = join(ROOT, 'package.json');
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  const ota = (branch, environment, appEnv, publicEnv) =>
    `rm -rf dist && SCHOOL_ID=${id} EXPO_PUBLIC_SCHOOL_ID=${id} APP_ENV=${appEnv} ` +
    `EXPO_PUBLIC_APP_ENV=${publicEnv} EXPO_PUBLIC_API_URL=${API_URL} ` +
    `eas update --branch ${branch} --environment ${environment} --platform all`;
  pkg.scripts[`ota:${id}:preview`] = ota(`${id}-preview`, 'preview', 'preview', 'staging');
  pkg.scripts[`ota:${id}:production`] = ota(
    `${id}-production`,
    'production',
    'production',
    'production',
  );
  writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n');
  console.log(`Added OTA scripts ota:${id}:preview / ota:${id}:production`);

  console.log(`
Remaining steps (docs/WHITE_LABEL.md has the full checklist):
  1. Register the school in src/shared/config/school.ts (static import + SCHOOLS entry).
  2. Generate artwork:  python3 scripts/generate-school-assets.py ${id}
  3. Create its own EAS project (slug ${slug}), put the id in easProjectId.
  4. eas credentials for ${id}-production: separate Android keystore + iOS cert/profile. Never commit keys.
  5. Firebase app for ${bundleId} (+ .preview/.dev variants): drop google-services.json /
     GoogleService-Info.plist into schools/${id}/.
  6. Backend: confirm school_code "${code}" exists and branding returns this school.
  7. Build preview, install, sign in, then OTA to ${id}-preview.`);
}

try {
  main();
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
