#!/usr/bin/env node
/**
 * Decode + validate the shared Firebase google-services.json for a school
 * build (CI). One Firebase project serves every school; each school's
 * Android package must be registered as an Android app in that project.
 *
 * Env:
 *   GOOGLE_SERVICES_JSON_BASE64  base64 of google-services.json (secret;
 *                                raw JSON is also accepted)
 *   PACKAGE_NAME                 package that must be registered
 *   SCHOOL_ID                    writes the exact path app.config.ts reads:
 *                                firebase.androidGoogleServicesFile from
 *                                schools/<id>.config.json (canonical
 *                                schools/<id>/google-services.json too)
 *
 * Fails with a clear, actionable message when the package is not in the
 * file — the workflow cannot register Firebase apps by itself.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export function decodeGoogleServices(raw) {
  const value = (raw ?? '').trim();
  if (!value)
    throw new Error(
      'GOOGLE_SERVICES_JSON_BASE64 secret is empty. Add it in GitHub repo ' +
        'Settings > Secrets and variables > Actions (base64 of the shared ' +
        'Firebase google-services.json). See docs/AUTOMATED_SCHOOL_BUILDS.md.',
    );
  const text = value.startsWith('{')
    ? value
    : Buffer.from(value.replace(/\s/g, ''), 'base64').toString('utf8');
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(
      'GOOGLE_SERVICES_JSON_BASE64 does not decode to valid JSON. Re-create it with: ' +
        'base64 -w0 google-services.json (downloaded from the shared Firebase project).',
    );
  }
}

export function registeredPackages(parsed) {
  return (parsed?.client ?? [])
    .map((client) => client?.client_info?.android_client_info?.package_name)
    .filter(Boolean);
}

export function assertPackageRegistered(parsed, packageName) {
  const packages = registeredPackages(parsed);
  if (!packages.includes(packageName))
    throw new Error(
      `Firebase package "${packageName}" is not registered in the shared Firebase project. ` +
        `The google-services.json in GOOGLE_SERVICES_JSON_BASE64 only contains: ` +
        `${packages.join(', ') || '(no Android apps)'}. ` +
        'Owner action: Firebase console > shared project > Add app > Android, register ' +
        `package "${packageName}", download the new google-services.json, and update the ` +
        'GOOGLE_SERVICES_JSON_BASE64 GitHub secret. Then re-run this build. ' +
        'See docs/AUTOMATED_SCHOOL_BUILDS.md.',
    );
  return packages;
}

/**
 * The path app.config.ts will look for on the EAS builder. Writing only a
 * hardcoded schools/<id>/google-services.json breaks any school whose
 * config points elsewhere: config verification in CI would pass/fail on a
 * different file than the builder needs, and a production EAS build throws
 * on the missing file only after queueing. Resolve from the school config,
 * refuse paths escaping the repo, and write both locations.
 */
export function resolveGoogleServicesPaths(root, schoolId, schoolConfig) {
  const canonical = join('schools', schoolId, 'google-services.json');
  const configured = schoolConfig?.firebase?.androidGoogleServicesFile?.trim();
  const paths = [canonical];
  if (configured) {
    const rel = configured.replace(/^\.\//, '');
    const abs = resolve(root, rel);
    if (relative(resolve(root), abs).startsWith('..'))
      throw new Error(
        `firebase.androidGoogleServicesFile "${configured}" for ${schoolId} escapes the repo; refusing.`,
      );
    if (rel !== canonical) paths.unshift(rel);
  }
  return paths;
}

/**
 * The written google-services.json is untracked in CI; EAS decides the
 * upload archive from .easignore, so a configured path the committed
 * .easignore does not un-ignore (e.g. ./google-services.json or a custom
 * firebase path) would be dropped and the production build would fail on
 * the builder for a file CI just wrote. Append an un-ignore line for every
 * exact path written. If no .easignore exists yet, seed it from .gitignore
 * first — a bare .easignore would replace .gitignore for the EAS archive
 * and upload node_modules/.env.
 */
export function ensureEasignoreForPaths(root, paths) {
  const easignorePath = join(root, '.easignore');
  let content;
  if (existsSync(easignorePath)) {
    content = readFileSync(easignorePath, 'utf8');
  } else if (existsSync(join(root, '.gitignore'))) {
    content = readFileSync(join(root, '.gitignore'), 'utf8');
  } else {
    content =
      ['node_modules/', '.expo/', 'dist/', '.env', '.env.*', '!.env.example', 'credentials.json'].join(
        '\n',
      ) + '\n';
  }
  const present = new Set(content.split('\n').map((line) => line.trim()));
  const missing = paths.map((rel) => `!${rel}`).filter((line) => !present.has(line));
  if (missing.length > 0) {
    content =
      content.replace(/\n*$/, '\n') +
      '\n# Generated google-services.json must reach the EAS builder\n' +
      missing.join('\n') +
      '\n';
  }
  writeFileSync(easignorePath, content);
  return easignorePath;
}

function mergeState(patch) {
  const statePath = process.env.SCHOOL_BUILD_STATE;
  if (!statePath) return;
  let state = {};
  if (existsSync(statePath)) {
    try {
      state = JSON.parse(readFileSync(statePath, 'utf8'));
    } catch {
      state = {};
    }
  }
  writeFileSync(statePath, JSON.stringify({ ...state, ...patch }, null, 2) + '\n');
}

function main() {
  const root =
    process.env.SCHOOL_BUILD_ROOT || join(dirname(fileURLToPath(import.meta.url)), '..');
  const packageName = process.env.PACKAGE_NAME?.trim();
  const schoolId = process.env.SCHOOL_ID?.trim();
  if (!packageName) throw new Error('PACKAGE_NAME env is required.');
  if (!schoolId) throw new Error('SCHOOL_ID env is required.');

  const parsed = decodeGoogleServices(process.env.GOOGLE_SERVICES_JSON_BASE64);
  const packages = assertPackageRegistered(parsed, packageName);

  let schoolConfig = null;
  const configPath = join(root, 'schools', `${schoolId}.config.json`);
  if (existsSync(configPath)) {
    try {
      schoolConfig = JSON.parse(readFileSync(configPath, 'utf8'));
    } catch {
      throw new Error(`schools/${schoolId}.config.json is not valid JSON; cannot resolve Firebase path.`);
    }
    if (schoolConfig.bundleId && schoolConfig.bundleId !== packageName)
      throw new Error(
        `PACKAGE_NAME "${packageName}" does not match schools/${schoolId}.config.json ` +
          `bundleId "${schoolConfig.bundleId}". Refusing to write google-services.json ` +
          'for the wrong package.',
      );
  }
  const paths = resolveGoogleServicesPaths(root, schoolId, schoolConfig);
  for (const rel of paths) {
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    writeFileSync(join(root, rel), JSON.stringify(parsed, null, 2) + '\n');
  }
  ensureEasignoreForPaths(root, paths);
  mergeState({ google_services_file: paths[0] });
  console.log(
    `google-services.json written for ${schoolId} at ${paths.join(' and ')}; ` +
      `package ${packageName} is registered ` +
      `(${packages.length} Android app(s) in shared Firebase project).`,
  );
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  try {
    main();
  } catch (error) {
    console.error(error.message);
    mergeState({ error_code: 'firebase_setup_failed', error: error.message });
    process.exit(1);
  }
}
