# Automated school builds (GitHub Actions + EAS)

One workflow builds a white-label Android app for any school:
`.github/workflows/school-build.yml`, dispatched by the InstiFlow backend
(or manually from the Actions tab). `internal` produces an **APK**,
`production` produces an **AAB**. Apple/iOS is **not** automated.

What the workflow does:

1. Callbacks `running` to the backend.
2. Generates/updates the school config (`schools/<id>.config.json`), the
   runtime registry (`src/shared/config/school.ts`) and EAS profiles
   (`<id>-internal` / `<id>-production`, `credentialsSource: "remote"`) via
   `scripts/prepare-school-build.mjs`. An existing school is matched by
   `school_code` or package first — e.g. `DMPS` / `com.instiflow.dmps`
   resolves to the existing `delhi-model` school, never a duplicate.
3. Decodes the shared Firebase `google-services.json` from a secret into
   `schools/<id>/google-services.json` and verifies the package is
   registered in it.
4. Creates/links the school's EAS project when none is configured
   (`eas init --account <owner> --json --non-interactive`, slug
   `instiflow-<id>`), and pins the project id into the school config.
5. Verifies the Expo config (package, project id, Firebase file), runs
   the build-script tests, then `eas build --platform android --non-interactive --json
   --wait`.
6. Callbacks `succeeded` with the EAS build id + artifact URL, or `failed`
   with a stable `error_code` and the exact owner action needed.

Generated files live only in the CI runner — **the workflow does not commit
anything back to the repo**. EAS Build's upload archive is decided by
`.easignore` (which replaces `.gitignore` for EAS): the committed
`.easignore` copies `.gitignore` and explicitly un-ignores the generated
school files (`schools/*/google-services.json`, `assets/schools/**`, school
config/logo), and `prepare-school-build.mjs` re-ensures those lines in the
runner, so the generated config, registry entry, profiles, artwork and
`google-services.json` all reach the builder. `google-services.json` is
written to the exact `firebase.androidGoogleServicesFile` path from the
school config — the path `app.config.ts` requires on the builder.

A committed EAS profile is never overwritten by dispatched inputs: channel,
environment, `credentialsSource` and `autoIncrement` stay exactly as in
local builds (e.g. DMPS dispatched with channel `dmps-internal` still builds
`delhi-model-internal` on `delhi-model-production`, and the callback reports
that real channel). Only a school with no committed profile gets a generated
one from the dispatched channel. Fix the backend to dispatch
`<school-id>-production` so inputs match reality. Re-running for the same school is safe: the
school id, slug and profiles are derived deterministically, `eas init`
re-links the same project, and the callback returns `eas_project_id` so the
backend can store it and pass it back as the `eas_project_id` input next
time. For OTA publishing (`scripts/ota-all.mjs`) the school config +
profiles still need to be committed to the repo once (run
`scripts/add-school.mjs` locally or commit the generated files); until then
the school is buildable but not part of `ota:all`.

## Owner setup (one time)

Add three repository secrets in GitHub: repo **Settings > Secrets and
variables > Actions > New repository secret**.

| Secret | Value |
| --- | --- |
| `EXPO_TOKEN` | Expo access token for the account that owns the school EAS projects (`anishkumar101`). Create at expo.dev > account settings > Access tokens. A robot user token also works. |
| `GOOGLE_SERVICES_JSON_BASE64` | Base64 of `google-services.json` from the **shared** Firebase project (one project, every school): `base64 -w0 google-services.json`. Update this secret every time a new school package is registered in Firebase. |
| `APP_BUILD_CALLBACK_SECRET` | Shared secret the backend checks on callbacks. Same value in the backend's env. Generate a long random string; never commit it. |

No other secrets are needed. Signing credentials stay in EAS remote
credentials; nothing secret is hardcoded in the repo or workflow.

## Dispatch inputs

| Input | Required | Notes |
| --- | --- | --- |
| `job_id` | yes | Backend build job id, echoed in callbacks. |
| `institution_id` | yes | Backend institution id, echoed in callbacks. |
| `school_code` | yes | Backend `school_code`, e.g. `DMPS`. New schools get id/slug/scheme derived from it. |
| `school_name` | yes | Display name, e.g. `Delhi Model Public School`. |
| `package_name` | yes | Android package, e.g. `com.instiflow.dmps`. Must already be registered in Firebase (below). |
| `channel` | yes | EAS Update channel. Use `<school-id>-production` (e.g. `delhi-model-production`) so `ota:all` reaches the binary. |
| `profile` | yes | `internal` (APK) or `production` (AAB). |
| `callback_url` | no | Backend https endpoint. Empty = manual run, no callbacks. |
| `logo_url` | no | https png/jpg/webp logo (<= 5 MB). Artwork is generated from it. Without it the build uses shared InstiFlow artwork + initials tile. |
| `accent_color` | no | `#RRGGBB`. |
| `eas_project_id` | no | Existing EAS project id; skips `eas init`. |

Manual test run:

```bash
gh workflow run school-build.yml \
  -f job_id=manual-1 -f institution_id=manual \
  -f school_code=DMPS -f school_name="Delhi Model Public School" \
  -f package_name=com.instiflow.dmps \
  -f channel=delhi-model-production -f profile=internal
```

## Callback contract

`POST callback_url`, header `x-app-build-secret: <APP_BUILD_CALLBACK_SECRET>`,
JSON body. Sent for `running`, then exactly one of `succeeded` / `failed`
(a failed `succeeded` callback is never followed by a false `failed`).

```json
{
  "job_id": "…", "institution_id": "…",
  "school_code": "DMPS", "school_name": "Delhi Model Public School",
  "package_name": "com.instiflow.dmps",
  "channel": "delhi-model-production",
  "profile": "internal", "platform": "android", "build_type": "apk",
  "status": "succeeded",
  "school_id": "delhi-model", "school_slug": "instiflow-delhi-model",
  "profile_name": "delhi-model-internal",
  "eas_project_id": "…", "eas_build_id": "…", "eas_build_url": null,
  "artifact_url": "https://expo.dev/artifacts/…",
  "github_run_id": "…", "github_run_url": "https://github.com/…/actions/runs/…",
  "error_code": null, "error": null
}
```

The backend should verify the header, match `job_id`, and store
`artifact_url` + `eas_project_id`. The artifact URL is EAS-hosted; mirror
the APK/AAB to InstiFlow storage if a permanent download link is needed.

Failure `error_code` values: `secrets_not_configured`,
`prepare_failed`, `firebase_setup_failed`, `eas_project_setup_failed`,
`signing_credentials_setup_required`, `expo_auth_failed`,
`eas_build_failed`, `eas_artifact_missing`, `workflow_failed`. `error` always says what to do next.

EAS JSON status is an upper-case enum (`FINISHED` / `ERRORED`); the parse
script normalises it case-insensitively, and `FINISHED` + artifact URL is
success even if the eas CLI exits non-zero afterwards. Callback steps have
no `continue-on-error`: a rejected callback prints the backend status and
message in the workflow log (401 = `APP_BUILD_CALLBACK_SECRET` mismatch
between GitHub Actions and the backend Vercel env; 503 = backend secret
not set) and fails the step visibly, starting with `Callback running`.

## Firebase limitation (read before first build of a new school)

The workflow **cannot register a new Android app in Firebase**. Before the
first build for a new package, the owner must, in the shared Firebase
project:

1. Firebase console > project settings > **Add app > Android**, register
   the exact package (e.g. `com.instiflow.sunrisepublic`).
2. Download the updated `google-services.json` (it now contains every
   school's package).
3. Update the `GOOGLE_SERVICES_JSON_BASE64` GitHub secret with the new file.

If this is skipped, the workflow fails early with
`firebase_setup_failed`, naming the package and the packages that are
registered — it never ships a build with broken push. DMPS
(`com.instiflow.dmps`) is already registered.

## Signing key limitation (first build per package)

EAS **cannot generate an Android keystore in `--non-interactive` mode**
(`Generating a new Keystore is not supported in --non-interactive mode`).
So the first build for a brand-new package fails with
`signing_credentials_setup_required` until the owner creates the keystore
once, either:

```bash
# interactive, once per school/package
SCHOOL_ID=<id> EXPO_PUBLIC_SCHOOL_ID=<id> \
  eas credentials:configure-build --platform android --profile <id>-production
# choose: Generate a new Android Keystore
```

or in the Expo dashboard: project > Credentials > Android > generate
keystore for the package. EAS then stores it in remote credentials and
every later CI build (internal and production) reuses it — updates keep
the same signing key. Never commit keystores to the repo. Schools whose
keystore already exists in EAS (e.g. DMPS, if its internal build already
created one) need nothing.

The EAS **project** itself is automated: when the school config has no
`easProjectId`, the workflow runs `eas init --account <owner> --json
--non-interactive`, which creates or links `@<owner>/instiflow-<id>`. If
that ever fails (token without project-create permission, slug owned by
another account), the callback reports `eas_project_setup_failed` with the
log link; create the project once at expo.dev and pass `eas_project_id`.

## Notes

- Builds for the same school+profile queue instead of cancelling
  (concurrency group). Different schools build in parallel.
- The internal APK is a production-env build (exact package, no
  `.preview` suffix) on the production channel — same as the DMPS internal
  profile — so it installs as the real app and receives production OTA.
- `versionCode` auto-increments from EAS remote version source.
- iOS: not automated. Apple credentials, bundle ids and TestFlight stay a
  manual per-school process (docs/WHITE_LABEL.md).
- Script tests: `npm run test:scripts`.
