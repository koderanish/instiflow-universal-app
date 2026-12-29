#!/usr/bin/env node
/**
 * Parse `eas build --json --wait` output (or classify its failure) for the
 * school-build workflow, and merge the result into $SCHOOL_BUILD_STATE so
 * the callback step can report it.
 *
 *   node scripts/parse-eas-build.mjs --json-file eas-build.json
 *   node scripts/parse-eas-build.mjs --log-file eas-build.log   (on failure)
 *
 * On failure the workflow passes only --log-file, but the JSON stdout file
 * sits next to it (eas-build.json): it is read too, because when the remote
 * build itself errors, eas CLI stderr is mostly a generic "build failed"
 * plus a link, while the JSON carries the build id, details URL, status and
 * EAS error message. Without it the callback reported a useless generic
 * failure with no build link after a long queued build.
 *
 * Known setup failures are mapped to stable error_code values with the
 * exact owner action; every failure error also carries the EAS build URL
 * (when known) and the cleaned log tail, so the backend/admin sees the real
 * reason without opening GitHub Actions. A build is only "succeeded" when
 * EAS says status finished with an artifact URL. EAS JSON spells that
 * status "FINISHED" (upper-case enum), so status comparison is
 * case-insensitive and the stored status is normalised to lower-case —
 * comparing against 'finished' verbatim once reported a finished DMPS
 * build (with artifact) as "EAS build failed (status \"FINISHED\")".
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export function stripAnsi(text) {
  // eslint-disable-next-line no-control-regex
  return (text ?? '').replace(/\u001b\[[0-9;]*[A-Za-z]/g, '').replace(/\r/g, '');
}

/** Last meaningful log lines: no ANSI, no blank/progress-only noise. */
export function logTail(log, maxLines = 20, maxChars = 2500) {
  const lines = stripAnsi(log)
    .split('\n')
    .map((line) => line.trimEnd())
    .filter((line) => line.trim() && !/^[⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏\s]+$/.test(line));
  return lines.slice(-maxLines).join('\n').slice(-maxChars);
}

export function normalizeEasStatus(status) {
  return typeof status === 'string' && status.trim()
    ? status.trim().toLowerCase().replace(/[\s-]+/g, '_')
    : null;
}

/** True only when EAS finished AND handed back a downloadable artifact. */
export function isEasBuildSuccess(build) {
  return Boolean(
    build &&
      normalizeEasStatus(build.eas_build_status) === 'finished' &&
      build.artifact_url,
  );
}

export function extractArtifactUrl(build) {
  const a = build?.artifacts;
  const candidates = [
    a?.applicationArchiveUrl, a?.buildUrl, a?.downloadUrl, a?.url,
    Array.isArray(a) ? a[0]?.applicationArchiveUrl ?? a[0]?.buildUrl ?? a[0]?.downloadUrl ?? a[0]?.url : null,
    build?.applicationArchiveUrl, build?.artifactUrl, build?.buildUrl, build?.downloadUrl, build?.download_url,
  ];
  return candidates.find((v) => typeof v === 'string' && /^https:\/\//.test(v)) ?? null;
}

/** Fallback: `eas build:view <id> --json` when build --json lacked artifact. */
export function fetchArtifactViaBuildView(buildId, runner = execFileSync) {
  if (!buildId) return null;
  try {
    const out = runner('eas', ['build:view', String(buildId), '--json'], { encoding: 'utf8', timeout: 120000 });
    const parsed = JSON.parse(String(out).slice(String(out).indexOf('{')));
    const build = Array.isArray(parsed) ? parsed[0] : parsed;
    return extractArtifactUrl(build);
  } catch { return null; }
}

export function parseEasBuildJson(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('eas build --json output was not valid JSON.');
  }
  const build = Array.isArray(parsed) ? parsed[0] : parsed;
  if (!build?.id) throw new Error('eas build --json output has no build id.');
  const artifactUrl = extractArtifactUrl(build);
  const owner = build.project?.ownerAccount?.name;
  const slug = build.project?.slug;
  const buildDetailsUrl =
    build.buildDetailsPageUrl ??
    (owner && slug
      ? `https://expo.dev/accounts/${owner}/projects/${slug}/builds/${build.id}`
      : null);
  const easError =
    build.error?.message ?? build.errorMessage ?? (typeof build.error === 'string' ? build.error : null);
  return {
    eas_build_id: build.id,
    eas_build_status: normalizeEasStatus(build.status),
    artifact_url: artifactUrl,
    download_url: artifactUrl,
    eas_build_url: buildDetailsUrl,
    ...(easError ? { eas_error: easError } : {}),
    ...(build.error?.errorCode ? { eas_error_code: build.error.errorCode } : {}),
  };
}

/** Best-effort build object from the JSON file next to the log, or null. */
export function readSiblingBuildJson(logPath) {
  const jsonPath = join(dirname(logPath), 'eas-build.json');
  if (!existsSync(jsonPath)) return null;
  try {
    const text = readFileSync(jsonPath, 'utf8').trim();
    if (!text) return null;
    return parseEasBuildJson(text);
  } catch {
    return null;
  }
}

const FAILURE_RULES = [
  {
    code: 'signing_credentials_setup_required',
    pattern:
      /Generating a new Keystore is not supported in --non-interactive|credentials are not set up|no credentials|keystore.*not.*(found|configured)|credentials.*not.*configured/i,
    message:
      'Android signing keystore does not exist yet for this package, and EAS cannot ' +
      'generate one in --non-interactive (CI) mode. One-time owner action: run ' +
      '`eas credentials:configure-build --platform android --profile <school-id>-production` ' +
      'interactively once (or generate the keystore in the Expo dashboard > project > ' +
      'Credentials > Android) so EAS stores it remotely, then re-run this build. ' +
      'See docs/AUTOMATED_SCHOOL_BUILDS.md.',
  },
  {
    code: 'expo_auth_failed',
    pattern: /not logged in|EXPO_TOKEN|unauthorized|invalid.*(access )?token|authentication (failed|error)/i,
    message:
      'EAS authentication failed. Check the EXPO_TOKEN GitHub secret: it must be a valid ' +
      'Expo access token for the account that owns the school EAS projects. ' +
      'See docs/AUTOMATED_SCHOOL_BUILDS.md.',
  },
  {
    code: 'firebase_setup_failed',
    pattern:
      /google-services\.json[^\n]*(missing|does not exist|not exist|no Android client|not registered|not valid JSON)|Firebase[^\n]*MISSING|no Android client for package|Refusing to make a production[^\n]*without push/i,
    message:
      'Firebase google-services.json was missing or wrong on the EAS builder. It is ' +
      'generated in CI at the school config firebase.androidGoogleServicesFile path ' +
      'and must be in the EAS upload archive (.easignore un-ignores it). Check that ' +
      'the package is registered in the shared Firebase project and ' +
      'GOOGLE_SERVICES_JSON_BASE64 is current, then re-run. ' +
      'See docs/AUTOMATED_SCHOOL_BUILDS.md.',
  },
  {
    code: 'eas_version_setup_failed',
    pattern:
      /versionCode[^\n]*(not set|missing|required|invalid)|appVersionSource|autoIncrement[^\n]*(version|prompt)|remote version[^\n]*(not|missing)/i,
    message:
      'EAS remote version (versionCode) is not initialised for this project/profile, ' +
      'and --non-interactive cannot prompt for the first value. One-time owner action: ' +
      'run `eas build:version:set --platform android --profile <school-id>-internal` ' +
      'interactively once (or one local build with that profile), then re-run. ' +
      'See docs/AUTOMATED_SCHOOL_BUILDS.md.',
  },
  {
    code: 'eas_channel_setup_failed',
    pattern: /channel[^\n]*(does not exist|not found|no such)/i,
    message:
      'The EAS Update channel for this profile does not exist on the project. ' +
      'Build with the committed profile channel (<school-id>-production) or create ' +
      'the channel once with `eas channel:create <channel>`, then re-run. ' +
      'See docs/AUTOMATED_SCHOOL_BUILDS.md.',
  },
  {
    code: 'eas_project_setup_failed',
    pattern: /project[^\n]*not[^\n]*(configured|found)|eas init|Unknown SCHOOL_ID/i,
    message:
      'EAS project / school config is not configured for this school. Check the ' +
      'eas init step output; the owner may need to create/link the project once. ' +
      'See docs/AUTOMATED_SCHOOL_BUILDS.md.',
  },
];

/**
 * Classify a failure from the eas CLI log plus, when available, the parsed
 * build JSON. The returned error always ends with the build URL (if known)
 * and the log tail — classification must never swallow the real message.
 */
export function classifyEasFailure(log, build = null) {
  const text = stripAnsi(log ?? '');
  const easError = build?.eas_error ?? null;
  const haystack = [easError, text].filter(Boolean).join('\n');
  const tail = logTail(text);
  const suffix =
    (build?.eas_build_url ? `\nEAS build: ${build.eas_build_url}` : '') +
    (easError ? `\nEAS error: ${easError}` : '') +
    (tail ? `\nLast log lines:\n${tail}` : '\n(eas CLI produced no log output)');
  if (normalizeEasStatus(build?.eas_build_status) === 'finished' && !build?.artifact_url) {
    return {
      error_code: 'eas_artifact_missing',
      error:
        'EAS build finished but returned no artifact URL, so there is no ' +
        'APK/AAB download to hand to the school. Open the EAS build page ' +
        'and check the artifact/expiry, then retry.' +
        suffix,
    };
  }
  for (const rule of FAILURE_RULES) {
    if (rule.pattern.test(haystack))
      return { error_code: rule.code, error: rule.message + suffix };
  }
  return {
    error_code: 'eas_build_failed',
    error:
      `EAS build failed${build?.eas_build_status ? ` (status "${build.eas_build_status}")` : ''}.` +
      suffix,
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
  const next = { ...state };
  for (const [key, value] of Object.entries(patch)) {
    if (value === null || value === undefined) delete next[key];
    else next[key] = value;
  }
  writeFileSync(statePath, JSON.stringify(next, null, 2) + '\n');
}

function main() {
  const args = process.argv.slice(2);
  const jsonIndex = args.indexOf('--json-file');
  const logIndex = args.indexOf('--log-file');
  if (jsonIndex !== -1) {
    const result = parseEasBuildJson(readFileSync(args[jsonIndex + 1], 'utf8'));
    if (normalizeEasStatus(result.eas_build_status) === 'finished' && !result.artifact_url) {
      const url = fetchArtifactViaBuildView(result.eas_build_id);
      if (url) { result.artifact_url = url; result.download_url = url; }
    }
    if (!isEasBuildSuccess(result)) {
      const failure = classifyEasFailure('', result);
      mergeState({ ...result, ...failure });
      const error = new Error(failure.error);
      error.error_code = failure.error_code;
      throw error;
    }
    mergeState({ ...result, error_code: null, error: null, eas_error: null, eas_error_code: null });
    console.log(
      `EAS build succeeded (status "${result.eas_build_status}"): ${result.artifact_url}`,
    );
    console.log(JSON.stringify(result, null, 2));
    return;
  }
  if (logIndex !== -1) {
    const logPath = args[logIndex + 1];
    const build = readSiblingBuildJson(logPath);
    if (build && normalizeEasStatus(build.eas_build_status) === 'finished' && !build.artifact_url) {
      const url = fetchArtifactViaBuildView(build.eas_build_id);
      if (url) { build.artifact_url = url; build.download_url = url; }
    }
    if (isEasBuildSuccess(build)) {
      // eas CLI exited non-zero after the remote build finished (or the
      // workflow fell into the failure path): the artifact is real, so
      // record success and clear any earlier error instead of inventing
      // a failure for a finished build.
      mergeState({ ...build, error_code: null, error: null, eas_error: null, eas_error_code: null });
      console.log(
        `EAS build succeeded (status "${build.eas_build_status}"): ${build.artifact_url}`,
      );
      return;
    }
    const failure = classifyEasFailure(readFileSync(logPath, 'utf8'), build);
    mergeState({ ...(build ?? {}), ...failure });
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
    mergeState({ error_code: error.error_code ?? 'eas_build_failed', error: error.message });
    process.exit(1);
  }
}
