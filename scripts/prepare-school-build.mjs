#!/usr/bin/env node
/**
 * Prepare a white-label school for an automated EAS build (CI).
 *
 * Used by .github/workflows/school-build.yml. Inputs come from environment
 * variables (never shell-interpolated workflow inputs):
 *
 *   SCHOOL_CODE     backend school_code, e.g. DMPS (required)
 *   SCHOOL_NAME     display name, e.g. "Delhi Model Public School" (required)
 *   PACKAGE_NAME    Android package / bundle id, e.g. com.instiflow.dmps (required)
 *   CHANNEL         EAS Update channel (default: <school-id>-production)
 *   PROFILE         internal (APK) | production (AAB) (default: internal)
 *   LOGO_URL        optional https image URL (png/jpg/webp, <= 5 MB)
 *   ACCENT_COLOR    optional #RRGGBB (default: existing config or #FF4F2E)
 *   EAS_PROJECT_ID  optional existing EAS project id to pin into the config
 *
 * What it does, in the runner's checkout only (nothing is committed):
 *   1. Finds the school by school_code or package in schools/*.config.json
 *      (so DMPS resolves to the existing delhi-model school), or creates
 *      schools/<id>.config.json with id/slug/scheme derived from the code.
 *   2. Registers the school in src/shared/config/school.ts (static import —
 *      without this the app crashes at launch with "Unknown SCHOOL_ID").
 *   3. Upserts eas.json profiles <id>-internal (APK) and <id>-production
 *      (AAB). A committed profile is preserved as-is (channel, environment,
 *      credentialsSource, autoIncrement) so CI builds exactly like local;
 *      only missing fields are filled (credentialsSource "remote"). The
 *      reported channel is the profile's real channel.
 *   5. Ensures .easignore un-ignores generated school files
 *      (google-services.json, artwork, config) so they reach the builder.
 *   4. Fetches the logo when LOGO_URL is given; otherwise the build uses
 *      the shared InstiFlow artwork + initials tile as placeholder.
 *
 * Outputs (stdout JSON + $GITHUB_OUTPUT + $SCHOOL_BUILD_STATE merge):
 * school_id, school_slug, profile_name, channel, eas_owner,
 * eas_project_id (may be empty — the workflow then runs `eas init`),
 * has_logo.
 *
 * Second mode, after `eas init`:
 *   SCHOOL_ID=<id> node scripts/prepare-school-build.mjs --set-eas-project-id <uuid>
 */
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const API_URL = 'https://insti-flow-backend.vercel.app';
const DEFAULT_ACCENT = '#FF4F2E';
const MAX_LOGO_BYTES = 5 * 1024 * 1024;

export function deriveSchoolId(schoolCode) {
  const id = schoolCode
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!id) throw new Error(`Cannot derive a school id from school_code "${schoolCode}".`);
  return id;
}

export function deriveScheme(schoolCode) {
  const scheme = schoolCode.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!scheme) throw new Error(`Cannot derive a URL scheme from school_code "${schoolCode}".`);
  return /^[a-z]/.test(scheme) ? scheme : `if${scheme}`;
}

export function validateInputs({ schoolCode, schoolName, packageName, channel, profile, accent }) {
  if (!schoolCode?.trim()) throw new Error('SCHOOL_CODE is required.');
  if (!/^[A-Za-z0-9][A-Za-z0-9 _-]*$/.test(schoolCode.trim()))
    throw new Error(`SCHOOL_CODE "${schoolCode}" must be letters/digits (plus space, - or _).`);
  if (!schoolName?.trim()) throw new Error('SCHOOL_NAME is required.');
  if (!/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(packageName?.trim() ?? ''))
    throw new Error(
      `PACKAGE_NAME "${packageName}" must be a lowercase Android package like com.instiflow.schoolname.`,
    );
  if (channel && !/^[a-z0-9][a-z0-9-_]*$/.test(channel.trim()))
    throw new Error(`CHANNEL "${channel}" must be lowercase letters, digits, - or _.`);
  if (profile && !['internal', 'production'].includes(profile))
    throw new Error(`PROFILE "${profile}" must be "internal" or "production".`);
  if (accent && !/^#[0-9a-fA-F]{6}$/.test(accent.trim()))
    throw new Error(`ACCENT_COLOR "${accent}" must be a #RRGGBB colour.`);
}

/** Existing school matching by code or package; conflicts fail loudly. */
export function findExistingSchool(configs, { schoolCode, packageName }) {
  const code = schoolCode.trim().toLowerCase();
  const byCode = configs.find((c) => c.schoolCode?.trim().toLowerCase() === code);
  const byPackage = configs.find((c) => c.bundleId === packageName.trim());
  if (byCode && byPackage && byCode.id !== byPackage.id)
    throw new Error(
      `school_code "${schoolCode}" belongs to school "${byCode.id}" but package ` +
        `"${packageName}" belongs to school "${byPackage.id}". Fix the inputs; refusing to guess.`,
    );
  const existing = byCode ?? byPackage ?? null;
  if (existing && existing.bundleId !== packageName.trim())
    throw new Error(
      `School "${existing.id}" (code ${existing.schoolCode}) already uses package ` +
        `"${existing.bundleId}", not "${packageName}". Changing a package breaks updates and ` +
        'push registration; refusing. Use the existing package or a new school_code.',
    );
  return existing;
}

export function buildSchoolConfig({ id, schoolCode, schoolName, packageName, accent, easOwner }) {
  return {
    id,
    name: schoolName.trim(),
    shortName: schoolCode.trim().toUpperCase(),
    schoolCode: schoolCode.trim(),
    accent: (accent?.trim() || DEFAULT_ACCENT).toUpperCase(),
    appName: schoolName.trim(),
    slug: `instiflow-${id}`,
    bundleId: packageName.trim(),
    scheme: deriveScheme(schoolCode),
    splashBackgroundColor: '#FAF7F4',
    adaptiveIconBackgroundColor: '#FFFFFF',
    easOwner,
    easProjectId: null,
    logoBase64File: null,
    logoDataUri: null,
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
}

export function upsertEasProfiles(eas, id, channel) {
  const env = {
    SCHOOL_ID: id,
    EXPO_PUBLIC_SCHOOL_ID: id,
    APP_ENV: 'production',
    EXPO_PUBLIC_APP_ENV: 'production',
    EXPO_PUBLIC_API_URL: API_URL,
  };
  eas.cli ??= {};
  // Remote version source + autoIncrement is how local builds get their
  // versionCode; never let a generated profile fall back to a local
  // versionCode that app.config.ts does not set.
  eas.cli.appVersionSource ??= 'remote';
  eas.build ??= {};
  eas.submit ??= {};
  // Internal APK and production AAB share one channel (same as DMPS), so an
  // OTA published to that channel reaches both binaries.
  //
  // An existing committed profile wins over the dispatched inputs: CI must
  // build with exactly the profile that works locally (same channel,
  // environment, credentialsSource, autoIncrement, buildType). The backend
  // dispatched channel "dmps-internal" for DMPS while the committed
  // delhi-model-internal profile uses "delhi-model-production" — overwriting
  // it made the CI binary listen on a channel no OTA is published to, and
  // diverged from every local build. Only missing fields are filled in;
  // env identity (SCHOOL_ID etc.) is always forced to this school.
  const mergeProfile = (existing, defaults) => ({
    ...defaults,
    ...(existing ?? {}),
    android: { ...defaults.android, ...(existing?.android ?? {}) },
    env: { ...(existing?.env ?? {}), ...env },
  });
  eas.build[`${id}-internal`] = mergeProfile(eas.build[`${id}-internal`], {
    distribution: 'internal',
    autoIncrement: true,
    credentialsSource: 'remote',
    channel,
    environment: 'production',
    android: { buildType: 'apk' },
  });
  eas.build[`${id}-production`] = mergeProfile(eas.build[`${id}-production`], {
    autoIncrement: true,
    credentialsSource: 'remote',
    channel: eas.build[`${id}-internal`].channel,
    environment: 'production',
    android: { buildType: 'app-bundle' },
  });
  eas.submit[`${id}-production`] ??= {};
  return eas;
}

/**
 * Files generated in the CI checkout that MUST reach the EAS builder:
 * the Firebase client config app.config.ts requires for production builds,
 * the generated school artwork, and the school config/logo they came from.
 * They are untracked in CI, and EAS decides the upload archive from
 * .easignore (or .gitignore when no .easignore exists) — an ignore rule
 * matching any of them silently drops it and the build only fails on the
 * builder, after queueing. .easignore replaces .gitignore for EAS, so it
 * starts as a copy of .gitignore and then explicitly un-ignores these.
 */
export const EASIGNORE_UNIGNORE = [
  '!schools/*.config.json',
  // Root paths too: some schools (greenfield) point firebase.* at
  // ./google-services.json, and a generated file there must also reach
  // the builder instead of being dropped as untracked.
  '!google-services.json',
  '!GoogleService-Info.plist',
  '!schools/*/google-services.json',
  '!schools/*/GoogleService-Info.plist',
  '!schools/*/logo.*.b64',
  '!assets/schools/**',
];

const EASIGNORE_DEFAULT_EXCLUDES = [
  'node_modules/',
  '.expo/',
  'dist/',
  'web-build/',
  'expo-env.d.ts',
  '.env',
  '.env.*',
  '!.env.example',
  '/ios',
  '/android',
  'credentials.json',
  '*.jks',
  '*.p8',
  '*.p12',
  '*.key',
  '*.mobileprovision',
  '*.pem',
  '*firebase-adminsdk*.json',
  'service-account*.json',
];

export function ensureEasignore(root) {
  const easignorePath = join(root, '.easignore');
  let content;
  if (existsSync(easignorePath)) {
    content = readFileSync(easignorePath, 'utf8');
  } else if (existsSync(join(root, '.gitignore'))) {
    content = readFileSync(join(root, '.gitignore'), 'utf8');
  } else {
    content = EASIGNORE_DEFAULT_EXCLUDES.join('\n') + '\n';
  }
  const present = new Set(content.split('\n').map((line) => line.trim()));
  const missing = EASIGNORE_UNIGNORE.filter((line) => !present.has(line));
  if (missing.length > 0) {
    content =
      content.replace(/\n*$/, '\n') +
      '\n# Generated school-build files must reach the EAS builder (see\n' +
      '# scripts/prepare-school-build.mjs ensureEasignore). google-services.json\n' +
      '# is public Firebase client config, not a secret.\n' +
      missing.join('\n') +
      '\n';
  }
  writeFileSync(easignorePath, content);
  return easignorePath;
}

function registryVarName(id) {
  const camel = id.replace(/-([a-z0-9])/g, (_, ch) => ch.toUpperCase());
  return /^[a-zA-Z_$]/.test(camel) ? camel : `school${camel}`;
}

/** Add the static import + SCHOOLS entry if missing. Idempotent. */
export function upsertRegistry(source, id) {
  if (source.includes(`schools/${id}.config.json`)) return source;
  const varName = registryVarName(id);
  const importLine = `import ${varName} from '../../../schools/${id}.config.json';`;
  const importMatches = [...source.matchAll(/^import .*schools\/.*\.config\.json';$/gm)];
  if (importMatches.length === 0)
    throw new Error('src/shared/config/school.ts: no school config imports found; cannot register.');
  const last = importMatches[importMatches.length - 1];
  let next =
    source.slice(0, last.index + last[0].length) +
    '\n' +
    importLine +
    source.slice(last.index + last[0].length);
  const schoolsBlock = next.match(/export const SCHOOLS[^=]*=\s*\{([\s\S]*?)\n\};/);
  if (!schoolsBlock)
    throw new Error('src/shared/config/school.ts: SCHOOLS registry block not found; cannot register.');
  const entry = `  '${id}': ${varName} as SchoolConfig,`;
  next = next.replace(schoolsBlock[0], schoolsBlock[0].replace(/\n\};$/, `\n${entry}\n};`));
  return next;
}

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function loadSchoolConfigs(root) {
  const dir = join(root, 'schools');
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith('.config.json'))
    .sort()
    .map((f) => readJson(join(dir, f)));
}

function mergeState(patch) {
  const statePath = process.env.SCHOOL_BUILD_STATE;
  if (!statePath) return;
  let state = {};
  if (existsSync(statePath)) {
    try {
      state = readJson(statePath);
    } catch {
      state = {};
    }
  }
  writeFileSync(statePath, JSON.stringify({ ...state, ...patch }, null, 2) + '\n');
}

async function fetchLogo(logoUrl) {
  let url;
  try {
    url = new URL(logoUrl);
  } catch {
    throw new Error(`LOGO_URL "${logoUrl}" is not a valid URL.`);
  }
  if (url.protocol !== 'https:')
    throw new Error('LOGO_URL must be an https URL.');
  const response = await fetch(url, { redirect: 'follow' });
  if (!response.ok)
    throw new Error(`LOGO_URL fetch failed: HTTP ${response.status} for ${url.origin}${url.pathname}`);
  const contentType = (response.headers.get('content-type') ?? '').split(';')[0].trim();
  const extByType = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
  const ext = extByType[contentType];
  if (!ext)
    throw new Error(`LOGO_URL must return a png, jpeg or webp image (got "${contentType || 'unknown'}").`);
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length === 0) throw new Error('LOGO_URL returned an empty file.');
  if (buffer.length > MAX_LOGO_BYTES)
    throw new Error(`LOGO_URL image is ${(buffer.length / 1024 / 1024).toFixed(1)} MB; limit is 5 MB.`);
  return { buffer, ext, mime: contentType };
}

async function main() {
  const root =
    process.env.SCHOOL_BUILD_ROOT || join(dirname(fileURLToPath(import.meta.url)), '..');

  const setIdIndex = process.argv.indexOf('--set-eas-project-id');
  if (setIdIndex !== -1) {
    const projectId = process.argv[setIdIndex + 1]?.trim();
    const schoolId = process.env.SCHOOL_ID?.trim();
    if (!projectId) throw new Error('--set-eas-project-id needs a project id value.');
    if (!schoolId) throw new Error('SCHOOL_ID env is required with --set-eas-project-id.');
    const configPath = join(root, 'schools', `${schoolId}.config.json`);
    const config = readJson(configPath);
    config.easProjectId = projectId;
    writeFileSync(configPath, JSON.stringify(config, null, 2) + '\n');
    mergeState({ eas_project_id: projectId });
    console.log(`Set easProjectId for ${schoolId}.`);
    return;
  }

  const inputs = {
    schoolCode: process.env.SCHOOL_CODE ?? '',
    schoolName: process.env.SCHOOL_NAME ?? '',
    packageName: process.env.PACKAGE_NAME ?? '',
    channel: process.env.CHANNEL?.trim() ?? '',
    profile: process.env.PROFILE?.trim() || 'internal',
    accent: process.env.ACCENT_COLOR?.trim() ?? '',
    logoUrl: process.env.LOGO_URL?.trim() ?? '',
    easProjectId: process.env.EAS_PROJECT_ID?.trim() ?? '',
  };
  validateInputs(inputs);

  const configs = loadSchoolConfigs(root);
  const existing = findExistingSchool(configs, inputs);
  const id = existing?.id ?? deriveSchoolId(inputs.schoolCode);
  const channel = inputs.channel || `${id}-production`;

  const easOwner =
    existing?.easOwner || configs.find((c) => c.easOwner)?.easOwner || 'anishkumar101';

  let config;
  if (existing) {
    // Keep curated fields (appName, slug, scheme, logo, easProjectId);
    // refresh identity fields from the backend inputs.
    config = {
      ...existing,
      name: inputs.schoolName.trim(),
      schoolCode: inputs.schoolCode.trim(),
      ...(inputs.accent ? { accent: inputs.accent.toUpperCase() } : {}),
    };
  } else {
    config = buildSchoolConfig({ id, ...inputs, easOwner });
  }
  if (inputs.easProjectId) config.easProjectId = inputs.easProjectId;

  let hasLogo = Boolean(config.logoDataUri || config.logoBase64File);
  if (inputs.logoUrl) {
    const { buffer, ext, mime } = await fetchLogo(inputs.logoUrl);
    mkdirSync(join(root, 'schools', id), { recursive: true });
    const base64 = buffer.toString('base64');
    config.logoBase64File = `schools/${id}/logo.${ext}.b64`;
    writeFileSync(
      join(root, config.logoBase64File),
      (base64.match(/.{1,76}/g) ?? []).join('\n') + '\n',
    );
    config.logoDataUri = `data:${mime};base64,${base64}`;
    hasLogo = true;
  }

  mkdirSync(join(root, 'schools'), { recursive: true });
  writeFileSync(
    join(root, 'schools', `${id}.config.json`),
    JSON.stringify(config, null, 2) + '\n',
  );

  const registryPath = join(root, 'src', 'shared', 'config', 'school.ts');
  const registry = readFileSync(registryPath, 'utf8');
  const nextRegistry = upsertRegistry(registry, id);
  if (nextRegistry !== registry) writeFileSync(registryPath, nextRegistry);

  const easPath = join(root, 'eas.json');
  const eas = upsertEasProfiles(readJson(easPath), id, channel);
  writeFileSync(easPath, JSON.stringify(eas, null, 2) + '\n');

  // The channel the binary will actually listen on: a committed profile's
  // channel wins over the dispatched one (see upsertEasProfiles). Report
  // the real one in outputs/state/callback, never the dispatched guess.
  const profileName = `${id}-${inputs.profile}`;
  const actualChannel = eas.build[profileName]?.channel ?? channel;
  if (actualChannel !== channel)
    console.warn(
      `Warning: dispatched channel "${channel}" differs from committed profile ` +
        `"${profileName}" channel "${actualChannel}"; building with "${actualChannel}" ` +
        'so CI matches local builds and OTA publishing. Fix the backend channel ' +
        `for ${inputs.schoolCode} to "${actualChannel}".`,
    );
  if (actualChannel !== `${id}-production`)
    console.warn(
      `Warning: channel "${actualChannel}" is not "${id}-production". OTA publishing ` +
        `(scripts/ota-all.mjs) expects <school-id>-production; updates must be ` +
        `published to branch "${actualChannel}" for this binary to receive them.`,
    );

  // Generated google-services.json / artwork / config are untracked in CI;
  // make sure the EAS upload archive cannot ignore them away.
  ensureEasignore(root);

  const outputs = {
    school_id: id,
    school_slug: config.slug,
    profile_name: profileName,
    channel: actualChannel,
    eas_owner: config.easOwner,
    eas_project_id: config.easProjectId ?? '',
    has_logo: String(hasLogo),
  };
  if (process.env.GITHUB_OUTPUT) {
    for (const [key, value] of Object.entries(outputs))
      appendFileSync(process.env.GITHUB_OUTPUT, `${key}=${value}\n`);
  }
  mergeState({
    school_id: id,
    school_slug: config.slug,
    profile_name: outputs.profile_name,
    channel: actualChannel,
    dispatched_channel: channel,
    eas_project_id: config.easProjectId ?? null,
  });
  console.log(
    JSON.stringify(
      { ...outputs, existing_school: Boolean(existing), package_name: config.bundleId },
      null,
      2,
    ),
  );
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  main().catch((error) => {
    console.error(error.message);
    mergeState({ error_code: 'prepare_failed', error: error.message });
    process.exit(1);
  });
}
