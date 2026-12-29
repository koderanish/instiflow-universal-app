import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  buildSchoolConfig,
  deriveSchoolId,
  deriveScheme,
  findExistingSchool,
  upsertEasProfiles,
  upsertRegistry,
  validateInputs,
} from '../prepare-school-build.mjs';
import {
  assertPackageRegistered,
  decodeGoogleServices,
} from '../prepare-google-services.mjs';
import { classifyEasFailure, parseEasBuildJson } from '../parse-eas-build.mjs';
import { buildPayload, validateCallbackUrl } from '../app-build-callback.mjs';

const SCRIPTS = join(dirname(fileURLToPath(import.meta.url)), '..');

test('derive id and scheme from school code', () => {
  assert.equal(deriveSchoolId('DMPS'), 'dmps');
  assert.equal(deriveSchoolId('Sunrise Public'), 'sunrise-public');
  assert.equal(deriveScheme('DMPS'), 'dmps');
  assert.equal(deriveScheme('123 School'), 'if123school');
});

test('validateInputs rejects bad package, channel, profile, accent', () => {
  const good = {
    schoolCode: 'SPS',
    schoolName: 'Sunrise Public School',
    packageName: 'com.instiflow.sps',
    channel: 'sps-production',
    profile: 'internal',
    accent: '#1A73E8',
  };
  validateInputs(good);
  assert.throws(() => validateInputs({ ...good, packageName: 'Com.Instiflow.SPS' }), /PACKAGE_NAME/);
  assert.throws(() => validateInputs({ ...good, packageName: 'sps' }), /PACKAGE_NAME/);
  assert.throws(() => validateInputs({ ...good, channel: 'SPS Production' }), /CHANNEL/);
  assert.throws(() => validateInputs({ ...good, profile: 'preview' }), /PROFILE/);
  assert.throws(() => validateInputs({ ...good, accent: 'blue' }), /ACCENT_COLOR/);
  assert.throws(() => validateInputs({ ...good, schoolCode: '' }), /SCHOOL_CODE/);
});

test('DMPS resolves to existing delhi-model school; conflicts fail', () => {
  const configs = [
    { id: 'delhi-model', schoolCode: 'DMPS', bundleId: 'com.instiflow.dmps' },
    { id: 'greenfield', schoolCode: 'GIS', bundleId: 'com.instiflow.greenfield' },
  ];
  const found = findExistingSchool(configs, {
    schoolCode: 'dmps',
    packageName: 'com.instiflow.dmps',
  });
  assert.equal(found.id, 'delhi-model');
  assert.equal(
    findExistingSchool(configs, { schoolCode: 'NEW', packageName: 'com.instiflow.new' }),
    null,
  );
  assert.throws(
    () => findExistingSchool(configs, { schoolCode: 'DMPS', packageName: 'com.instiflow.other' }),
    /already uses package/,
  );
  assert.throws(
    () =>
      findExistingSchool(configs, { schoolCode: 'DMPS', packageName: 'com.instiflow.greenfield' }),
    /refusing to guess/,
  );
});

test('new school config shape matches existing schools', () => {
  const config = buildSchoolConfig({
    id: 'sps',
    schoolCode: 'SPS',
    schoolName: 'Sunrise Public School',
    packageName: 'com.instiflow.sps',
    accent: '',
    easOwner: 'anishkumar101',
  });
  assert.equal(config.slug, 'instiflow-sps');
  assert.equal(config.scheme, 'sps');
  assert.equal(config.easProjectId, null);
  assert.equal(config.firebase.androidGoogleServicesFile, './schools/sps/google-services.json');
  assert.equal(config.assets.icon, './assets/schools/sps/icon.png');
});

test('eas profiles: internal APK + production AAB, remote credentials, channel', () => {
  const eas = upsertEasProfiles({ build: {}, submit: {} }, 'sps', 'sps-production');
  assert.equal(eas.build['sps-internal'].android.buildType, 'apk');
  assert.equal(eas.build['sps-internal'].distribution, 'internal');
  assert.equal(eas.build['sps-production'].android.buildType, 'app-bundle');
  assert.equal(eas.build['sps-internal'].credentialsSource, 'remote');
  assert.equal(eas.build['sps-production'].credentialsSource, 'remote');
  assert.equal(eas.build['sps-internal'].channel, 'sps-production');
  assert.equal(eas.build['sps-production'].channel, 'sps-production');
  assert.equal(eas.build['sps-production'].env.SCHOOL_ID, 'sps');
  assert.equal(eas.build['sps-production'].env.EXPO_PUBLIC_APP_ENV, 'production');
});

test('registry upsert is idempotent and adds import + entry', () => {
  const source = [
    "import delhiModel from '../../../schools/delhi-model.config.json';",
    '',
    'export const SCHOOLS: Record<string, SchoolConfig> = {',
    "  'delhi-model': delhiModel as SchoolConfig,",
    '};',
    '',
  ].join('\n');
  const once = upsertRegistry(source, 'sunrise-public');
  assert.match(once, /import sunrisePublic from '\.\.\/\.\.\/\.\.\/schools\/sunrise-public\.config\.json';/);
  assert.match(once, /'sunrise-public': sunrisePublic as SchoolConfig,/);
  assert.equal(upsertRegistry(once, 'sunrise-public'), once);
  assert.equal(upsertRegistry(source, 'delhi-model'), source);
});

test('google-services decode + package validation', () => {
  const file = {
    client: [
      { client_info: { android_client_info: { package_name: 'com.instiflow.dmps' } } },
      { client_info: { android_client_info: { package_name: 'com.instiflow.sps' } } },
    ],
  };
  const base64 = Buffer.from(JSON.stringify(file)).toString('base64');
  assert.deepEqual(decodeGoogleServices(base64), file);
  assert.deepEqual(decodeGoogleServices(JSON.stringify(file)), file);
  assert.throws(() => decodeGoogleServices(''), /secret is empty/);
  assert.throws(() => decodeGoogleServices('not-base64-json!!'), /does not decode/);
  assert.deepEqual(assertPackageRegistered(file, 'com.instiflow.sps'), [
    'com.instiflow.dmps',
    'com.instiflow.sps',
  ]);
  assert.throws(
    () => assertPackageRegistered(file, 'com.instiflow.newschool'),
    /not registered in the shared Firebase project.*com\.instiflow\.dmps/s,
  );
});

test('eas build json parsing (array form, artifact url)', () => {
  const result = parseEasBuildJson(
    JSON.stringify([
      {
        id: 'build-123',
        status: 'finished',
        artifacts: { buildUrl: 'https://expo.dev/artifacts/app.apk' },
      },
    ]),
  );
  assert.equal(result.eas_build_id, 'build-123');
  assert.equal(result.artifact_url, 'https://expo.dev/artifacts/app.apk');
  assert.throws(() => parseEasBuildJson('[]'), /no build id/);
  assert.throws(() => parseEasBuildJson('nope'), /not valid JSON/);
});

test('eas failure classification: keystore setup is explicit', () => {
  const keystore = classifyEasFailure(
    'Error: Generating a new Keystore is not supported in --non-interactive mode',
  );
  assert.equal(keystore.error_code, 'signing_credentials_setup_required');
  assert.match(keystore.error, /credentials:configure-build/);
  assert.equal(classifyEasFailure('You are not logged in').error_code, 'expo_auth_failed');
  assert.equal(classifyEasFailure('something else broke').error_code, 'eas_build_failed');
});

test('callback url validation and payload', () => {
  assert.equal(validateCallbackUrl('https://api.example.com/hook').hostname, 'api.example.com');
  assert.equal(validateCallbackUrl('http://localhost:3000/hook').port, '3000');
  assert.throws(() => validateCallbackUrl('http://api.example.com/hook'), /must be https/);
  const payload = buildPayload(
    {
      JOB_ID: 'job-1',
      INSTITUTION_ID: 'inst-1',
      SCHOOL_CODE: 'SPS',
      PROFILE: 'production',
      CALLBACK_STATUS: 'succeeded',
      GITHUB_SERVER_URL: 'https://github.com',
      GITHUB_REPOSITORY: 'koderanish/instiflow-universal-app',
      GITHUB_RUN_ID: '42',
    },
    { school_id: 'sps', eas_build_id: 'b1', artifact_url: 'https://expo.dev/a.aab' },
  );
  assert.equal(payload.build_type, 'aab');
  assert.equal(payload.artifact_url, 'https://expo.dev/a.aab');
  assert.match(payload.github_run_url, /actions\/runs\/42$/);
});

function makeTempRepo() {
  const root = mkdtempSync(join(tmpdir(), 'school-build-'));
  mkdirSync(join(root, 'schools'), { recursive: true });
  mkdirSync(join(root, 'src', 'shared', 'config'), { recursive: true });
  writeFileSync(
    join(root, 'schools', 'delhi-model.config.json'),
    JSON.stringify(
      {
        id: 'delhi-model',
        name: 'Delhi Model Public School',
        shortName: 'DMPS',
        schoolCode: 'DMPS',
        accent: '#FF4F2E',
        appName: 'Delhi Model',
        slug: 'instiflow-delhi-model',
        bundleId: 'com.instiflow.dmps',
        scheme: 'dmps',
        easOwner: 'anishkumar101',
        easProjectId: 'existing-project-id',
        logoBase64File: null,
        logoDataUri: null,
      },
      null,
      2,
    ),
  );
  writeFileSync(
    join(root, 'src', 'shared', 'config', 'school.ts'),
    [
      "import delhiModel from '../../../schools/delhi-model.config.json';",
      'export const SCHOOLS: Record<string, SchoolConfig> = {',
      "  'delhi-model': delhiModel as SchoolConfig,",
      '};',
      '',
    ].join('\n'),
  );
  writeFileSync(join(root, 'eas.json'), JSON.stringify({ build: {}, submit: {} }, null, 2));
  return root;
}

function runPrepare(root, env) {
  return execFileSync('node', [join(SCRIPTS, 'prepare-school-build.mjs')], {
    env: { ...process.env, SCHOOL_BUILD_ROOT: root, ...env },
    encoding: 'utf8',
  });
}

test('prepare CLI: new school end to end, then idempotent re-run', () => {
  const root = makeTempRepo();
  const env = {
    SCHOOL_CODE: 'SPS',
    SCHOOL_NAME: 'Sunrise Public School',
    PACKAGE_NAME: 'com.instiflow.sps',
    CHANNEL: 'sps-production',
    PROFILE: 'internal',
  };
  const out = JSON.parse(runPrepare(root, env));
  assert.equal(out.school_id, 'sps');
  assert.equal(out.profile_name, 'sps-internal');
  assert.equal(out.eas_project_id, '');
  const config = JSON.parse(readFileSync(join(root, 'schools', 'sps.config.json'), 'utf8'));
  assert.equal(config.bundleId, 'com.instiflow.sps');
  const registry = readFileSync(join(root, 'src', 'shared', 'config', 'school.ts'), 'utf8');
  assert.match(registry, /schools\/sps\.config\.json/);
  const eas = JSON.parse(readFileSync(join(root, 'eas.json'), 'utf8'));
  assert.equal(eas.build['sps-internal'].android.buildType, 'apk');

  // Re-run with pinned project id: no duplicate registry entry.
  runPrepare(root, { ...env, EAS_PROJECT_ID: 'proj-9' });
  const registry2 = readFileSync(join(root, 'src', 'shared', 'config', 'school.ts'), 'utf8');
  assert.equal(registry2.match(/schools\/sps\.config\.json/g).length, 1);
  const config2 = JSON.parse(readFileSync(join(root, 'schools', 'sps.config.json'), 'utf8'));
  assert.equal(config2.easProjectId, 'proj-9');
});

test('prepare CLI: DMPS reuses delhi-model and keeps appName/project', () => {
  const root = makeTempRepo();
  const out = JSON.parse(
    runPrepare(root, {
      SCHOOL_CODE: 'DMPS',
      SCHOOL_NAME: 'Delhi Model Public School',
      PACKAGE_NAME: 'com.instiflow.dmps',
      CHANNEL: 'delhi-model-production',
      PROFILE: 'internal',
    }),
  );
  assert.equal(out.school_id, 'delhi-model');
  assert.equal(out.existing_school, true);
  assert.equal(out.eas_project_id, 'existing-project-id');
  assert.equal(existsSync(join(root, 'schools', 'dmps.config.json')), false);
  const config = JSON.parse(readFileSync(join(root, 'schools', 'delhi-model.config.json'), 'utf8'));
  assert.equal(config.appName, 'Delhi Model');
});
