# White-label builds — one app per school

Every school gets its **own native app**: own name, icon, splash, bundle
id/package, deep-link scheme, EAS project, OTA channels, signing
credentials and Firebase app. The code is shared; the identity is not.
A build only ever signs in to its own school — the backend `school_code`
is compiled in and sent with every login, and there is no school-code
field for the user to type.

## Schools today

| School id     | App name    | school_code | Bundle id / package        | Scheme       | EAS slug                | EAS project                                |
| ------------- | ----------- | ----------- | -------------------------- | ------------ | ----------------------- | ------------------------------------------ |
| `delhi-model` | Delhi Model | `DMPS`      | `com.instiflow.dmps`       | `dmps`       | `instiflow-delhi-model` | **not created yet** (`easProjectId: null`) |
| `greenfield`  | InstiFlow   | `GIS`       | `com.instiflow.greenfield` | `instiflow`  | `instiflow-greenfield`  | existing project                           |

Delhi Model's production package/bundle id is `com.instiflow.dmps`
(the Firebase Android app is registered with exactly that package name)
and its deep-link scheme is `dmps`. Non-production variants append
suffixes so they install side by side: `com.instiflow.dmps.preview` /
scheme `dmpspreview`, and `com.instiflow.dmps.dev` / scheme `dmpsdev` —
register those package names in Firebase too before testing push on a
preview/dev build.

`delhi-model` is the default: with no env vars set, local runs, the
`development` EAS profile and the login screen are Delhi Model Public
School (crest + name before sign-in, "Powered by InstiFlow" in the
footer). The old `preview` / `production` EAS profiles and
`ota:preview` / `ota:production` scripts are preserved as **Greenfield**
so the existing installed app and its OTA branches keep working.

## How the school is selected

- `SCHOOL_ID` — read by `app.config.ts` (native identity: name, slug,
  scheme, icon, splash, bundle id, EAS project, Firebase files).
- `EXPO_PUBLIC_SCHOOL_ID` — inlined into the JS bundle, read by
  `src/shared/config/school.ts` (login `school_code`, pre-login
  branding, signing-out/loading screens).
- EAS profiles and the `ota:<school>:*` npm scripts set **both**. Always
  set both together; a mismatch would brand the native shell as one
  school and sign in to another.
- No env vars → `delhi-model`. An **unknown id fails loudly** in both
  `app.config.ts` and the bundle — shipping the wrong school's identity
  is worse than a failed build.

Per-school identity lives in `schools/<id>.config.json` (name, short
name, school code, accent, app name, slug, bundle id, scheme, splash /
adaptive colours, EAS owner + project id, logo, asset paths, Firebase
file paths). Runtime code imports the registry in
`src/shared/config/school.ts`; parent/staff/teacher branding, the shared
login and the signing-out overlay all read from there.

## Login and branding behaviour

- Login always sends `school_code` from the compiled config
  (`src/shared/stores/auth-store.ts`, enforced again in the teacher auth
  service). A `schoolCode` passed by a caller is ignored.
- The login hero shows the school crest + full name before sign-in. The
  crest is bundled as a base64 data URI in the school config
  (`logoDataUri`), so it shows over OTA with no network. After sign-in,
  the institution returned by the backend takes over; if it has no logo,
  the bundled crest stays.
- Signing-out and session-restore loading screens fall back to the
  compiled school crest + name, never a neutral "InstiFlow".
- "Powered by InstiFlow" stays in the login footer.

## Assets (icon / splash / notification)

Generated PNGs are binary, so they are produced on the build machine
from the logo stored as wrapped base64 text
(`schools/<id>/logo.<ext>.b64`, mirrored as `logoDataUri`):

```bash
python3 -m pip install Pillow   # once
python3 scripts/generate-school-assets.py delhi-model
# or: npm run school:assets -- delhi-model
```

This writes `assets/schools/<id>/`: `icon.png` (1024, white),
adaptive foreground (crest in the safe zone, white background removed
by flood fill so white detail inside the crest survives), adaptive
background (solid), monochrome + notification silhouettes, splash and
favicon. Source logos are upscaled with Lanczos + light sharpening —
a 256px crest is usable but soft at 1024; ask the school for a
1024px+ PNG/SVG when possible and regenerate.

Until the assets exist on a machine, `app.config.ts` warns once and
falls back to the shared InstiFlow artwork in `assets/images/`, so
`expo config` and OTA exports never break. **A native build must be
made after generating the assets** or it ships the fallback icon.
Icon/splash/name/bundle changes always need a new native build —
they can never arrive over OTA.

## EAS project, channels and credentials (per school)

Each school needs its **own EAS project** (own slug). Until Delhi
Model's project exists, its `easProjectId` is `null`: local runs and
`expo config` work with a warning, but EAS build / OTA for Delhi Model
cannot run. To create it:

```bash
SCHOOL_ID=delhi-model EXPO_PUBLIC_SCHOOL_ID=delhi-model npx eas init
# put the printed project id into schools/delhi-model.config.json (easProjectId)
```

(Or set `EAS_PROJECT_ID` in the shell / EAS environment — it overrides
the config. The config value is preferred so every machine agrees.)

Build profiles and OTA channels are per school in `eas.json`:

- `delhi-model-preview` / `delhi-model-production` →
  channels `delhi-model-preview` / `delhi-model-production`
- `greenfield-preview` / `greenfield-production` →
  channels `greenfield-preview` / `greenfield-production`
- legacy `preview` / `production` (Greenfield, channels `preview` /
  `production`) — preserved for the existing installs.

OTA per school: `npm run ota:delhi-model:preview`,
`npm run ota:delhi-model:production` (same pattern for greenfield).
Never publish one school's bundle to another school's branch/channel —
the scripts pin `SCHOOL_ID` + `EXPO_PUBLIC_SCHOOL_ID` to prevent that.

OTA to **every school in one command** (schools are read from
`schools/*.config.json`, so a new school joins automatically once its
config and `<id>-preview` / `<id>-production` EAS profiles exist):

```bash
npm run ota:all:preview       # every school's preview channel
npm run ota:all               # every school's production channel
npm run ota:all:production -- --message "Fix bus attendance"
```

`scripts/ota-all.mjs` publishes sequentially, one school at a time,
each to its own branch with its own identity pinned. It preflights
every school (EAS project id + matching profile/channel) before
publishing anything, stops at the first failure and prints a summary
(published / failed / not attempted); add `--continue-on-error` to try
the remaining schools anyway, `--only delhi-model,greenfield` for a
subset, and `--dry-run` to see the plan without publishing. Exit code
is non-zero if any school failed.

Credentials are `credentialsSource: "remote"` on every profile. Each
school gets a **separate Android keystore and iOS certificate /
provisioning profile** (different bundle ids cannot share them):

```bash
npx eas credentials --profile delhi-model-production
```

Never commit keystores, `.p8`/`.p12` keys or provisioning profiles —
`.gitignore` already blocks `*.jks`, `*.p8`, `*.p12`, `*.key`,
`*.mobileprovision` and `*.pem`. Keep them in EAS remote credentials.

## Firebase / push (per school)

Push needs a Firebase app per bundle id — see `docs/PUSH_SETUP.md`.
For each school create Android + iOS apps in Firebase for
`<bundleId>`, `<bundleId>.preview` and `<bundleId>.dev`, then place:

- `schools/<id>/google-services.json`
- `schools/<id>/GoogleService-Info.plist`

`app.config.ts` picks them up from the school config paths (or the
`GOOGLE_SERVICES_JSON` / `GOOGLE_SERVICE_INFO_PLIST` EAS file env
vars). These are public client config and may be committed; Firebase
**service-account** keys are secrets and are gitignored — never commit
them. Without the files the app still builds; push is inbox-only.

## Backend check (per school)

Before building for a school, confirm on the backend:

1. The institution exists with exactly this `school_code`
   (e.g. `GET /api/parent/branding?school_code=DMPS` returns Delhi
   Model Public School with the right accent/logo).
2. A real account can sign in: `POST /api/auth/login` with
   `{ email, password, school_code }` returns that school's user.
3. The school's logo/branding in the admin panel matches the bundled
   crest, so pre-login and post-login branding agree.

## Add a new school — checklist

1. Scaffold config + EAS profiles + OTA scripts:
   ```bash
   node scripts/add-school.mjs \
     --id sunrise-public --name "Sunrise Public School" \
     --short-name SPS --code SPS --app-name "Sunrise Public" \
     --bundle-id com.instiflow.sunrisepublic --scheme sunrisepublic \
     --accent "#1A73E8" --logo path/to/logo.png
   ```
2. Register it in `src/shared/config/school.ts` (static import +
   `SCHOOLS` entry — Metro cannot bundle a dynamic require).
3. Generate artwork: `python3 scripts/generate-school-assets.py <id>`
   and eyeball the icon at small size.
4. Create the EAS project for slug `instiflow-<id>`; set `easProjectId`
   in `schools/<id>.config.json`.
5. `npx eas credentials --profile <id>-production` — new Android
   keystore + iOS cert/profile for this bundle id. Never commit keys.
6. Firebase apps for the bundle id (+ `.preview` / `.dev`); drop
   `google-services.json` / `GoogleService-Info.plist` in
   `schools/<id>/`.
7. Backend: verify `school_code`, branding endpoint and a real login
   (above).
8. `SCHOOL_ID=<id> EXPO_PUBLIC_SCHOOL_ID=<id> npx expo config` — check
   name, slug, scheme, bundle id, icon paths and `extra.schoolCode`.
9. Build `<id>-preview`, install on a phone, sign in as each role,
   confirm login branding + school_code, then OTA to `<id>-preview`
   with `npm run ota:<id>:preview` and confirm the update lands.
10. Production build + store listing under the school's app name;
    OTA afterwards only via `npm run ota:<id>:production`.

## What needs a native build vs OTA

| Change                                           | OTA                            | New native build   |
| ------------------------------------------------ | ------------------------------ | ------------------ |
| Login branding, school_code, screens, JS logic   | ✅ (same school, same runtime) | —                  |
| App name, icon, splash, scheme, bundle id        | ❌                             | ✅                 |
| New school / new EAS project / new channel       | ❌                             | ✅ (first install) |
| Firebase files, push credentials, native modules | ❌                             | ✅                 |
