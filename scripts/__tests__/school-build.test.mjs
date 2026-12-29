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
  EASIGNORE_UNIGNORE,
  ensureEasignore,
  findExistingSchool,
  upsertEasProfiles,
  upsertRegistry,
  validateInputs,
} from '../prepare-school-build.mjs';
import {
  assertPackageRegistered,
  decodeGoogleServices,
  ensureEasignoreForPaths,
  resolveGoogleServicesPaths,
} from '../prepare-google-services.mjs';
import {
  classifyEasFailure,
  isEasBuildSuccess,
  logTail,
  normalizeEasStatus,
  parseEasBuildJson,
} from '../parse-eas-build.mjs';
import {
  buildPayload,
  describeCallbackError,
  validateCallbackUrl,
} from '../app-build-callback.mjs';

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

test('eas profiles: committed profile preserved over dispatched channel', () => {
  // DMPS regression: backend dispatched channel dmps-internal, committed
  // delhi-model-internal uses delhi-model-production (local builds + OTA).
  const eas = upsertEasProfiles(
    {
      cli: { appVersionSource: 'remote' },
      build: {
        'delhi-model-internal': {
          distribution: 'internal',
          autoIncrement: true,
          credentialsSource: 'remote',
          channel: 'delhi-model-production',
          environment: 'production',
          android: { buildType: 'apk' },
          env: { SCHOOL_ID: 'delhi-model' },
        },
      },
      submit: {},
    },
    'delhi-model',
    'dmps-internal',
  );
  assert.equal(eas.build['delhi-model-internal'].channel, 'delhi-model-production');
  assert.equal(eas.build['delhi-model-production'].channel, 'delhi-model-production');
  assert.equal(eas.build['delhi-model-internal'].env.EXPO_PUBLIC_SCHOOL_ID, 'delhi-model');
  assert.equal(eas.cli.appVersionSource, 'remote');
});

test('ensureEasignore un-ignores generated school files, keeps secrets out', () => {
  const root = mkdtempSync(join(tmpdir(), 'school-easignore-'));
  writeFileSync(join(root, '.gitignore'), 'node_modules/\n.env\ncredentials.json\n');
  ensureEasignore(root);
  const once = readFileSync(join(root, '.easignore'), 'utf8');
  for (const line of EASIGNORE_UNIGNORE) assert.ok(once.includes(line), line);
  assert.ok(once.includes('credentials.json'));
  assert.ok(once.includes('.env'));
  ensureEasignore(root);
  assert.equal(readFileSync(join(root, '.easignore'), 'utf8'), once);
});

test('google-services paths follow school config firebase path', () => {
  assert.deepEqual(resolveGoogleServicesPaths('/repo', 'dmps', null), [
    'schools/dmps/google-services.json',
  ]);
  assert.deepEqual(
    resolveGoogleServicesPaths('/repo', 'dmps', {
      firebase: { androidGoogleServicesFile: './firebase/dmps.json' },
    }),
    ['firebase/dmps.json', 'schools/dmps/google-services.json'],
  );
  assert.throws(
    () =>
      resolveGoogleServicesPaths('/repo', 'dmps', {
        firebase: { androidGoogleServicesFile: '../outside.json' },
      }),
    /escapes the repo/,
  );
});

test('ensureEasignoreForPaths un-ignores the exact google-services paths written', () => {
  const root = mkdtempSync(join(tmpdir(), 'school-gs-easignore-'));
  writeFileSync(join(root, '.gitignore'), 'node_modules/\n.env\n');
  // Root + custom configured paths (greenfield-style) must reach the builder.
  ensureEasignoreForPaths(root, ['google-services.json', 'firebase/dmps.json']);
  const once = readFileSync(join(root, '.easignore'), 'utf8');
  assert.ok(once.includes('!google-services.json'));
  assert.ok(once.includes('!firebase/dmps.json'));
  // Seeded from .gitignore, so secrets/dependencies stay excluded.
  assert.ok(once.includes('node_modules/'));
  assert.ok(once.includes('.env'));
  ensureEasignoreForPaths(root, ['google-services.json', 'firebase/dmps.json']);
  assert.equal(readFileSync(join(root, '.easignore'), 'utf8'), once);
  // Committed .easignore list covers root Firebase files too.
  assert.ok(EASIGNORE_UNIGNORE.includes('!google-services.json'));
  assert.ok(EASIGNORE_UNIGNORE.includes('!GoogleService-Info.plist'));
});

test('eas failure: real error, build url and log tail reach the callback', () => {
  const build = parseEasBuildJson(
    JSON.stringify([
      {
        id: 'b-9',
        status: 'errored',
        buildDetailsPageUrl: 'https://expo.dev/builds/b-9',
        error: { message: 'Gradle build failed with unknown error', errorCode: 'EAS_BUILD_UNKNOWN_GRADLE_ERROR' },
      },
    ]),
  );
  assert.equal(build.eas_error, 'Gradle build failed with unknown error');
  const failure = classifyEasFailure('\u001b[31mBuild failed\u001b[0m\nsee logs above', build);
  assert.equal(failure.error_code, 'eas_build_failed');
  assert.match(failure.error, /expo\.dev\/builds\/b-9/);
  assert.match(failure.error, /Gradle build failed/);
  assert.match(failure.error, /see logs above/);
  assert.ok(!failure.error.includes('\u001b'));
  const firebase = classifyEasFailure(
    '[white-label] Firebase android file is MISSING for Delhi Model: ' +
      './schools/delhi-model/google-services.json does not exist',
  );
  assert.equal(firebase.error_code, 'firebase_setup_failed');
  assert.match(firebase.error, /Last log lines/);
  assert.equal(logTail('a\n\n\nb'), 'a\nb');
});

test('parse CLI: log mode merges sibling eas-build.json into state', () => {
  const root = mkdtempSync(join(tmpdir(), 'school-parse-'));
  writeFileSync(join(root, 'eas-build.log'), 'remote build errored\n');
  writeFileSync(
    join(root, 'eas-build.json'),
    JSON.stringify([
      {
        id: 'b-42',
        status: 'errored',
        buildDetailsPageUrl: 'https://expo.dev/builds/b-42',
        error: { message: 'google-services.json does not exist on builder' },
      },
    ]),
  );
  const statePath = join(root, 'state.json');
  writeFileSync(statePath, JSON.stringify({ school_id: 'delhi-model' }));
  try {
    execFileSync('node', [join(SCRIPTS, 'parse-eas-build.mjs'), '--log-file', join(root, 'eas-build.log')], {
      env: { ...process.env, SCHOOL_BUILD_STATE: statePath },
      encoding: 'utf8',
    });
  } catch {
    // parse script exits 0 in log mode; stderr carries the classification
  }
  const state = JSON.parse(readFileSync(statePath, 'utf8'));
  assert.equal(state.eas_build_id, 'b-42');
  assert.equal(state.eas_build_url, 'https://expo.dev/builds/b-42');
  assert.equal(state.eas_build_status, 'errored');
  assert.equal(state.error_code, 'firebase_setup_failed');
  assert.match(state.error, /b-42/);
});

test('prepare CLI: DMPS dispatched dmps-internal keeps committed channel', () => {
  const root = makeTempRepo();
  writeFileSync(
    join(root, 'eas.json'),
    JSON.stringify(
      {
        cli: { appVersionSource: 'remote' },
        build: {
          'delhi-model-internal': {
            distribution: 'internal',
            autoIncrement: true,
            credentialsSource: 'remote',
            channel: 'delhi-model-production',
            environment: 'production',
            android: { buildType: 'apk' },
            env: { SCHOOL_ID: 'delhi-model' },
          },
        },
        submit: {},
      },
      null,
      2,
    ),
  );
  const out = JSON.parse(
    runPrepare(root, {
      SCHOOL_CODE: 'DMPS',
      SCHOOL_NAME: 'Delhi Model Public School',
      PACKAGE_NAME: 'com.instiflow.dmps',
      CHANNEL: 'dmps-internal',
      PROFILE: 'internal',
    }),
  );
  assert.equal(out.channel, 'delhi-model-production');
  assert.equal(out.profile_name, 'delhi-model-internal');
  const easignore = readFileSync(join(root, '.easignore'), 'utf8');
  assert.ok(easignore.includes('!schools/*/google-services.json'));
  assert.ok(easignore.includes('!assets/schools/**'));
});

test('eas FINISHED (upper-case enum) with artifact is success, not failure', () => {
  // Regression: DMPS run 52579953892 — EAS said Build finished, script
  // reported 'EAS build failed (status "FINISHED")' because it compared
  // the upper-case enum against 'finished' verbatim.
  const result = parseEasBuildJson(
    JSON.stringify([
      {
        id: '3f62eb8e-f158-453e-b585-4726ca034377',
        status: 'FINISHED',
        artifacts: {
          applicationArchiveUrl: 'https://expo.dev/artifacts/eas/dmps.apk',
          buildUrl: 'https://expo.dev/artifacts/eas/dmps.apk',
        },
        project: { slug: 'instiflow-delhi-model', ownerAccount: { name: 'anishkumar101' } },
      },
    ]),
  );
  assert.equal(result.eas_build_status, 'finished');
  assert.equal(result.artifact_url, 'https://expo.dev/artifacts/eas/dmps.apk');
  assert.match(result.eas_build_url, /instiflow-delhi-model\/builds\/3f62eb8e/);
  assert.equal(isEasBuildSuccess(result), true);
  assert.equal(normalizeEasStatus(' Finished '), 'finished');
  assert.equal(normalizeEasStatus('ERRORED'), 'errored');
  assert.equal(isEasBuildSuccess({ eas_build_status: 'FINISHED', artifact_url: null }), false);
  assert.equal(isEasBuildSuccess({ eas_build_status: 'errored', artifact_url: 'x' }), false);
});

test('parse CLI: FINISHED json succeeds and clears stale error state', () => {
  const root = mkdtempSync(join(tmpdir(), 'school-parse-finished-'));
  writeFileSync(
    join(root, 'eas-build.json'),
    JSON.stringify([
      {
        id: 'b-fin',
        status: 'FINISHED',
        artifacts: { applicationArchiveUrl: 'https://expo.dev/artifacts/eas/app.apk' },
      },
    ]),
  );
  const statePath = join(root, 'state.json');
  writeFileSync(
    statePath,
    JSON.stringify({ school_id: 'delhi-model', error_code: 'eas_build_failed', error: 'old' }),
  );
  const out = execFileSync(
    'node',
    [join(SCRIPTS, 'parse-eas-build.mjs'), '--json-file', join(root, 'eas-build.json')],
    { env: { ...process.env, SCHOOL_BUILD_STATE: statePath }, encoding: 'utf8' },
  );
  assert.match(out, /EAS build succeeded/);
  const state = JSON.parse(readFileSync(statePath, 'utf8'));
  assert.equal(state.artifact_url, 'https://expo.dev/artifacts/eas/app.apk');
  assert.equal(state.eas_build_status, 'finished');
  assert.equal('error_code' in state, false);
  assert.equal('error' in state, false);
});

test('parse CLI: log mode with FINISHED sibling json records success', () => {
  const root = mkdtempSync(join(tmpdir(), 'school-parse-log-finished-'));
  writeFileSync(join(root, 'eas-build.log'), 'Build finished\n');
  writeFileSync(
    join(root, 'eas-build.json'),
    JSON.stringify([
      {
        id: 'b-fin2',
        status: 'FINISHED',
        artifacts: { buildUrl: 'https://expo.dev/artifacts/eas/app2.apk' },
      },
    ]),
  );
  const statePath = join(root, 'state.json');
  writeFileSync(statePath, JSON.stringify({ error_code: 'workflow_failed', error: 'old' }));
  execFileSync('node', [join(SCRIPTS, 'parse-eas-build.mjs'), '--log-file', join(root, 'eas-build.log')], {
    env: { ...process.env, SCHOOL_BUILD_STATE: statePath },
    encoding: 'utf8',
  });
  const state = JSON.parse(readFileSync(statePath, 'utf8'));
  assert.equal(state.artifact_url, 'https://expo.dev/artifacts/eas/app2.apk');
  assert.equal('error_code' in state, false);
});

test('finished without artifact is eas_artifact_missing, never success', () => {
  const build = parseEasBuildJson(
    JSON.stringify([{ id: 'b-noart', status: 'FINISHED', artifacts: {} }]),
  );
  const failure = classifyEasFailure('', build);
  assert.equal(failure.error_code, 'eas_artifact_missing');
  assert.match(failure.error, /no artifact URL/);
});

test('callback rejection shows backend reason + secret action, never the secret', () => {
  const secret = 'do-not-print-this-value';
  const unauthorized = describeCallbackError(
    401,
    JSON.stringify({ success: false, error: 'Invalid app build secret' }),
    secret,
  );
  assert.match(unauthorized, /HTTP 401/);
  assert.match(unauthorized, /Invalid app build secret/);
  assert.match(unauthorized, /APP_BUILD_CALLBACK_SECRET mismatch/);
  assert.match(unauthorized, /GitHub Actions secret/);
  assert.match(unauthorized, /Vercel/);
  assert.ok(!unauthorized.includes(secret));
  const notSetUp = describeCallbackError(
    503,
    JSON.stringify({
      success: false,
      error: 'App build callback is not set up. Set APP_BUILD_CALLBACK_SECRET in the backend environment.',
    }),
    secret,
  );
  assert.match(notSetUp, /HTTP 503/);
  assert.match(notSetUp, /not set up/);
  assert.ok(!notSetUp.includes(secret));
  // Even if a backend echoed the secret, it is scrubbed before printing.
  const echoed = describeCallbackError(401, `bad secret ${secret}`, secret);
  assert.ok(!echoed.includes(secret));
  assert.match(echoed, /\[redacted\]/);
});

test('succeeded callback payload includes download_url from artifact_url', () => {
  const payload = buildPayload({ CALLBACK_STATUS: 'succeeded', PROFILE: 'internal' },
    { artifact_url: 'https://expo.dev/artifacts/eas/dmps.apk', eas_build_id: 'b1' });
  assert.equal(payload.download_url, 'https://expo.dev/artifacts/eas/dmps.apk');
  assert.equal(payload.artifact_url, payload.download_url);
});

test('real FINISHED shape: artifacts.applicationArchiveUrl becomes download_url', () => {
  const result = parseEasBuildJson(JSON.stringify([{
    id: '3f62eb8e', status: 'FINISHED',
    artifacts: { applicationArchiveUrl: 'https://expo.dev/artifacts/eas/x.apk', buildUrl: 'https://expo.dev/artifacts/eas/x.apk' },
    buildDetailsPageUrl: 'https://expo.dev/accounts/a/projects/p/builds/3f62eb8e',
  }]));
  assert.equal(result.download_url, 'https://expo.dev/artifacts/eas/x.apk');
  assert.equal(isEasBuildSuccess(result), true);
});
