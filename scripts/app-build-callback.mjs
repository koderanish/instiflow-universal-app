#!/usr/bin/env node
/**
 * POST a school-build status callback to the InstiFlow backend.
 *
 * Env:
 *   CALLBACK_URL               backend endpoint (https; http only for localhost)
 *   APP_BUILD_CALLBACK_SECRET  sent as header `x-app-build-secret`
 *   CALLBACK_STATUS            running | succeeded | failed
 *   JOB_ID, INSTITUTION_ID, SCHOOL_CODE, SCHOOL_NAME, PACKAGE_NAME,
 *   CHANNEL, PROFILE           workflow inputs, echoed back
 *   SCHOOL_BUILD_STATE         optional JSON state file merged into payload
 *                              (school_id, eas_build_id, artifact_url, error…)
 *   GITHUB_RUN_ID / GITHUB_REPOSITORY / GITHUB_SERVER_URL  run link
 *
 * No CALLBACK_URL = manual run: logs and exits 0.
 * A URL without the secret is an error: never send an unauthenticated callback.
 *
 * Also: `--record-error` with ERROR_CODE/ERROR_MESSAGE env merges an error
 * into $SCHOOL_BUILD_STATE (used by workflow steps that fail early).
 *
 * A rejected callback must say WHY in the workflow log: the backend reply
 * body (e.g. 401 "Invalid app build secret", 503 callback not set up) and
 * the owner action are printed, never just "callback HTTP 401", and never
 * the secret value itself. The workflow steps have no continue-on-error,
 * so a secret mismatch fails the "Callback running" step in seconds
 * instead of hiding behind a green 0s step after a 17-minute build.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export function validateCallbackUrl(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`CALLBACK_URL "${raw}" is not a valid URL.`);
  }
  const isLocalhost = ['localhost', '127.0.0.1'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && isLocalhost))
    throw new Error('CALLBACK_URL must be https (http is only allowed for localhost).');
  return url;
}

export function buildPayload(env, state) {
  const profile = env.PROFILE?.trim() || 'internal';
  const runUrl =
    env.GITHUB_SERVER_URL && env.GITHUB_REPOSITORY && env.GITHUB_RUN_ID
      ? `${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}`
      : null;
  return {
    job_id: env.JOB_ID ?? null,
    institution_id: env.INSTITUTION_ID ?? null,
    school_code: env.SCHOOL_CODE ?? null,
    school_name: env.SCHOOL_NAME ?? null,
    package_name: env.PACKAGE_NAME ?? null,
    channel: state.channel ?? env.CHANNEL ?? null,
    profile,
    platform: 'android',
    build_type: profile === 'production' ? 'aab' : 'apk',
    status: env.CALLBACK_STATUS,
    school_id: state.school_id ?? null,
    school_slug: state.school_slug ?? null,
    profile_name: state.profile_name ?? null,
    eas_project_id: state.eas_project_id ?? null,
    eas_build_id: state.eas_build_id ?? null,
    eas_build_url: state.eas_build_url ?? null,
    eas_build_status: state.eas_build_status ?? null,
    artifact_url: state.artifact_url ?? state.download_url ?? null,
    download_url: state.download_url ?? state.artifact_url ?? env.DOWNLOAD_URL ?? null,
    github_run_id: env.GITHUB_RUN_ID ?? null,
    github_run_url: runUrl,
    error_code: state.error_code ?? null,
    error: state.error ?? null,
  };
}

function readState() {
  const statePath = process.env.SCHOOL_BUILD_STATE;
  if (!statePath || !existsSync(statePath)) return {};
  try {
    return JSON.parse(readFileSync(statePath, 'utf8'));
  } catch {
    return {};
  }
}

/**
 * Human-readable callback rejection: HTTP status + backend message + the
 * exact owner action. `secret` is only used to scrub it out of the body
 * if a backend ever echoed it back; it is never printed.
 */
export function describeCallbackError(status, bodyText, secret) {
  let backendMessage = '';
  const raw = String(bodyText ?? '').trim();
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      backendMessage = String(parsed.error ?? parsed.message ?? '').trim();
    } catch {
      backendMessage = raw.replace(/\s+/g, ' ');
    }
  }
  if (secret) backendMessage = backendMessage.split(secret).join('[redacted]');
  backendMessage = backendMessage.slice(0, 500);
  let hint = '';
  if (status === 401 || status === 403) {
    hint =
      ' Likely APP_BUILD_CALLBACK_SECRET mismatch: the GitHub Actions secret ' +
      'APP_BUILD_CALLBACK_SECRET and the backend Vercel env var of the same ' +
      'name must hold the exact same value (generate one fresh value, put it ' +
      'in both places, redeploy the backend; do not paste it in chat).';
  } else if (status === 503) {
    hint =
      ' The backend has no APP_BUILD_CALLBACK_SECRET set (or it is empty): ' +
      'set it in the backend Vercel environment to the same value as the ' +
      'GitHub Actions secret, then redeploy the backend.';
  } else if (status === 404) {
    hint =
      ' Callback route not found: check CALLBACK_URL and that the backend ' +
      'deploy with /api/school/app-builds/callback is live.';
  }
  return (
    `Callback rejected by backend: HTTP ${status}` +
    (backendMessage ? ` — backend said: "${backendMessage}".` : '.') +
    hint
  );
}

async function postWithRetry(url, secret, payload) {
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-app-build-secret': secret,
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(15000),
      });
      if (response.ok) return response.status;
      const bodyText = await response.text().catch(() => '');
      lastError = new Error(describeCallbackError(response.status, bodyText, secret));
      lastError.httpStatus = response.status;
      if (response.status < 500) break; // 4xx will not fix itself
    } catch (error) {
      lastError = error;
    }
    if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, attempt * 2000));
  }
  throw lastError;
}

async function main() {
  if (process.argv.includes('--record-error')) {
    const statePath = process.env.SCHOOL_BUILD_STATE;
    if (statePath) {
      const state = readState();
      state.error_code = process.env.ERROR_CODE || 'workflow_failed';
      state.error = process.env.ERROR_MESSAGE || 'Workflow failed.';
      writeFileSync(statePath, JSON.stringify(state, null, 2) + '\n');
    }
    console.error(`${process.env.ERROR_CODE}: ${process.env.ERROR_MESSAGE}`);
    return;
  }

  const status = process.env.CALLBACK_STATUS?.trim();
  if (!['running', 'succeeded', 'failed'].includes(status))
    throw new Error(`CALLBACK_STATUS "${status}" must be running, succeeded or failed.`);

  const callbackUrl = process.env.CALLBACK_URL?.trim();
  if (!callbackUrl) {
    console.log(`No CALLBACK_URL set; skipping "${status}" callback (manual run).`);
    return;
  }
  const secret = process.env.APP_BUILD_CALLBACK_SECRET?.trim();
  if (!secret)
    throw new Error(
      'APP_BUILD_CALLBACK_SECRET secret is missing but CALLBACK_URL is set. ' +
        'Add the secret in GitHub repo Settings > Secrets and variables > Actions, ' +
        'with the same value the backend expects. See docs/AUTOMATED_SCHOOL_BUILDS.md.',
    );

  const url = validateCallbackUrl(callbackUrl);
  const payload = buildPayload(process.env, readState());
  if (status === 'succeeded' && !payload.download_url)
    throw new Error('Succeeded callback has no download_url (state artifact_url/download_url empty); refusing to send a success the backend must reject. Check eas-build.json artifacts and eas build:view output.');
  const httpStatus = await postWithRetry(url, secret, payload);
  console.log(`Callback "${status}" delivered to ${url.origin}${url.pathname} (HTTP ${httpStatus}).`);
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  main().catch((error) => {
    console.error(`Callback failed: ${error.message}`);
    if (process.env.GITHUB_ACTIONS === 'true') {
      const annotation = String(error.message)
        .replace(/%/g, '%25')
        .replace(/\r/g, '%0D')
        .replace(/\n/g, '%0A');
      console.error(`::error title=School build callback failed::${annotation}`);
    }
    process.exit(1);
  });
}
