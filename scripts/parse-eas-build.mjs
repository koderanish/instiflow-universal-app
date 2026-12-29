#!/usr/bin/env node
/**
 * Parse `eas build --json --wait` output (or classify its failure) for the
 * school-build workflow, and merge the result into $SCHOOL_BUILD_STATE so
 * the callback step can report it.
 *
 *   node scripts/parse-eas-build.mjs --json-file eas-build.json
 *   node scripts/parse-eas-build.mjs --log-file eas-build.log   (on failure)
 *
 * Known setup failures are mapped to stable error_code values with the
 * exact owner action — never reported as a generic failure, and a build is
 * only "succeeded" when EAS says status finished with an artifact URL.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export function parseEasBuildJson(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('eas build --json output was not valid JSON.');
  }
  const build = Array.isArray(parsed) ? parsed[0] : parsed;
  if (!build?.id) throw new Error('eas build --json output has no build id.');
  const artifactUrl =
    build.artifacts?.buildUrl ??
    build.artifacts?.applicationArchiveUrl ??
    build.applicationArchiveUrl ??
    build.buildUrl ??
    null;
  return {
    eas_build_id: build.id,
    eas_build_status: build.status ?? null,
    artifact_url: artifactUrl,
    eas_build_url: build.buildDetailsPageUrl ?? null,
  };
}

export function classifyEasFailure(log) {
  const text = log ?? '';
  if (/Generating a new Keystore is not supported in --non-interactive|credentials are not set up|no credentials|keystore.*not.*(found|configured)/i.test(text))
    return {
      error_code: 'signing_credentials_setup_required',
      error:
        'Android signing keystore does not exist yet for this package, and EAS cannot ' +
        'generate one in --non-interactive (CI) mode. One-time owner action: run ' +
        '`eas credentials:configure-build --platform android --profile <school-id>-production` ' +
        'interactively once (or generate the keystore in the Expo dashboard > project > ' +
        'Credentials > Android) so EAS stores it remotely, then re-run this build. ' +
        'See docs/AUTOMATED_SCHOOL_BUILDS.md.',
    };
  if (/not logged in|EXPO_TOKEN|unauthorized|authentication|invalid.*token/i.test(text))
    return {
      error_code: 'expo_auth_failed',
      error:
        'EAS authentication failed. Check the EXPO_TOKEN GitHub secret: it must be a valid ' +
        'Expo access token for the account that owns the school EAS projects. ' +
        'See docs/AUTOMATED_SCHOOL_BUILDS.md.',
    };
  if (/google-services|Firebase.*package|no Android client/i.test(text))
    return {
      error_code: 'firebase_setup_failed',
      error:
        'Firebase google-services.json problem during build. Register the package in the ' +
        'shared Firebase project and update GOOGLE_SERVICES_JSON_BASE64. ' +
        'See docs/AUTOMATED_SCHOOL_BUILDS.md.',
    };
  if (/project.*not.*(configured|found)|eas init/i.test(text))
    return {
      error_code: 'eas_project_setup_failed',
      error:
        'EAS project is not configured for this school. Check the eas init step output; ' +
        'the owner may need to create/link the project once. ' +
        'See docs/AUTOMATED_SCHOOL_BUILDS.md.',
    };
  const tail = text.trim().split('\n').slice(-15).join('\n').slice(-2000);
  return {
    error_code: 'eas_build_failed',
    error: `EAS build failed. Last log lines:\n${tail}`,
  };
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
  const args = process.argv.slice(2);
  const jsonIndex = args.indexOf('--json-file');
  const logIndex = args.indexOf('--log-file');
  if (jsonIndex !== -1) {
    const result = parseEasBuildJson(readFileSync(args[jsonIndex + 1], 'utf8'));
    mergeState(result);
    console.log(JSON.stringify(result, null, 2));
    if (result.eas_build_status && result.eas_build_status !== 'finished')
      throw new Error(`EAS build ${result.eas_build_id} ended with status "${result.eas_build_status}".`);
    if (!result.artifact_url)
      throw new Error(`EAS build ${result.eas_build_id} finished but returned no artifact URL.`);
    return;
  }
  if (logIndex !== -1) {
    const failure = classifyEasFailure(readFileSync(args[logIndex + 1], 'utf8'));
    mergeState(failure);
    console.error(`${failure.error_code}: ${failure.error}`);
    return;
  }
  throw new Error('Usage: parse-eas-build.mjs --json-file <file> | --log-file <file>');
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  try {
    main();
  } catch (error) {
    console.error(error.message);
    mergeState({ error_code: 'eas_build_failed', error: error.message });
    process.exit(1);
  }
}
