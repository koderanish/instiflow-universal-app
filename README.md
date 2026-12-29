# InstiFlow Mobile

One Expo (React Native) app for **Teachers, Parents and Staff**. Each role keeps its own screens, theme, translations and data layer, and signs in through one shared login and session.

## What's in the app

| Experience | Route prefix         | Highlights                                                                                    |
| ---------- | -------------------- | --------------------------------------------------------------------------------------------- |
| Teacher    | `/teacher/(app)/...` | Today, diary, messages, classes, attendance, marks, exams, assignments, leave, profile        |
| Parent     | `/parent/(app)/...`  | Children, attendance, fees, diary, bus map, notices, messages, leave, results, first-run tips |
| Staff      | `/staff/(app)/...`   | Today/check-in, driver trip tracking, attendance, profile, payslips                           |
| Shared     | `/login`, `/`        | One sign-in form, role dispatcher and role picker for multi-role accounts                     |

The code is organised by role so screens stay independent:

```text
app/
  _layout.tsx              root providers + session restore
  index.tsx                role dispatcher / role picker
  (auth)/                  unified login
  teacher/(app)/...        teacher routes
  parent/(app)/...         parent routes
  staff/(app)/...          staff routes
src/
  shared/                  auth store, role rules, school config, storage keys
  teacher/                 teacher components, features, i18n, theme, API, store alias
  parent/                  parent components, features, i18n, theme, API, store alias
  staff/                   staff components, features, theme, API, store alias
schools/<id>.config.json  per-school white-label identity (docs/WHITE_LABEL.md)
app.config.ts              Expo config (permissions, plugins, build variants)
```

### How sign-in and roles work

- All three experiences read the same auth store (`src/shared/stores/auth-store.ts`) through their existing `@<role>/stores/auth-store` import, so there is one token pair and one signed-in user.
- The compiled school's `school_code` is always sent with login, locking the build to its school. There is no school-code field; the login screen shows the school's crest and name before sign-in.
- After sign-in, the backend's `roles` decide what the account can open:
  - `teacher` → Teacher experience
  - `parent` → Parent experience
  - any non-teaching, non-student role (driver, support staff, custom roles, etc.) → Staff experience
- Single-role accounts go straight to their home. Multi-role accounts see a role picker at `/` and the choice is remembered (`if.activeRole`).
- Each role guards its own route group and redirects to `/login` or back to `/`. Role query caches and in-memory UI state are cleared on logout, session expiry and login.
- Session data lives in SecureStore on device (`if.accessToken`, `if.refreshToken`, `if.user`, `if.activeRole`) and in `sessionStorage` on web preview.

## Getting started

```bash
npm install
cp .env.example .env   # then set EXPO_PUBLIC_API_URL for your backend
npm start              # Expo dev server
npm run web            # browser preview
npm run ios            # iOS simulator / dev client
npm run android        # Android emulator / dev client
```

Local development against a backend running on the same machine:

```dotenv
EXPO_PUBLIC_API_URL=http://localhost:8000
EXPO_PUBLIC_APP_ENV=development
```

Plain `http` is only allowed for local hosts in development; every other URL must be `https`.

### Checks

```bash
npm run typecheck
npm run lint
npm test -- --runInBand
npx expo export --platform web
npx expo-doctor
```

## Per-school configuration

White-label: one native app per school (name, icon, splash, bundle id,
scheme, EAS project, OTA channels, credentials, Firebase). Identity
lives in `schools/<id>.config.json`; `delhi-model` (Delhi Model Public
School, `DMPS`, package/bundle `com.instiflow.dmps`, scheme `dmps`)
is the default and `greenfield` is preserved. Select a
school with `SCHOOL_ID` + `EXPO_PUBLIC_SCHOOL_ID` (EAS profiles and
`ota:<school>:*` scripts set both); unknown ids fail loudly. One
command updates every school: `npm run ota:all:preview` /
`npm run ota:all` (production), publishing sequentially to each
school's own channel.

Full guide — asset generation, EAS project/credentials, Firebase,
backend checks and the add-a-school checklist — in
[docs/WHITE_LABEL.md](docs/WHITE_LABEL.md).

## Backend notes

The auth endpoints used by the shared store are the existing InstiFlow APIs under `/api`: `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`, `POST /auth/refresh`. Role APIs remain the same as before, now mounted under the same app and token:

- Teacher: `/api/teachers/...`, `/api/attendance`, `/api/timetable/...`, etc.
- Parent: `/api/parent/...`
- Staff: `/api/staff-attendance/me`, `/api/payroll/my`, `/api/transport/my-route`, etc.

Parent push payloads sent by older backend builds use routes like `/(app)/attendance`; the parent notification parser translates these to `/parent/(app)/attendance` before opening them.
