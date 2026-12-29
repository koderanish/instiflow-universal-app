# Push notifications setup (FCM + APNs)

App code is ready: presence + Expo push token register on login for every role,
in-app inbox works without push. Pop-up push needs the two credential setups
below plus a **new native build** (OTA alone cannot add push credentials).

Push is **per school** (white-label): each school has its own bundle
id/package, scheme, EAS project, signing credentials and Firebase app.
See `docs/WHITE_LABEL.md`.

## Delhi Model Public School (default school)

Production identity — the Firebase Android app is registered with exactly
this package name:

- Android package / iOS bundle id: `com.instiflow.dmps`
- Deep-link scheme: `dmps`
- App nickname in Firebase: `Delhi Model Public School`
- school_code: `DMPS`

Non-production variants install side by side, so they need their own
Firebase apps before push works on those builds:

| EAS profile              | Android package / iOS bundle id | Scheme        |
| ------------------------ | ------------------------------- | ------------- |
| `delhi-model-production` | `com.instiflow.dmps`            | `dmps`        |
| `delhi-model-preview`    | `com.instiflow.dmps.preview`    | `dmpspreview` |
| `development`            | `com.instiflow.dmps.dev`        | `dmpsdev`     |

Delhi Model EAS project: `2efe2434-afd0-4cea-be1c-0b1454e9477c`
(`easProjectId` in `schools/delhi-model.config.json`).

The legacy Greenfield build is preserved unchanged
(`com.instiflow.greenfield`, scheme `instiflow`, EAS project
`@anishkumar101/instiflow-greenfield`, profiles `preview` / `production`).

## 1. Android — Firebase (FCM)

1. https://console.firebase.google.com → **Add project** → name `InstiFlow`
   (Analytics optional, can skip).
2. **Add app → Android** with package name `com.instiflow.dmps`,
   nickname `Delhi Model Public School`. Add
   `com.instiflow.dmps.preview` (and `.dev` if needed) the same way
   before testing push on a preview/dev build — a build whose package
   name is not registered in Firebase gets no push token.
3. Download **google-services.json** (one file covers all Android apps in
   the project) and put it at `schools/delhi-model/google-services.json`.
   It is public client config, safe to commit. `app.config.ts` picks it
   up from the school config (or the `GOOGLE_SERVICES_JSON` EAS file
   env var). If the file is missing, a production EAS build
   (`delhi-model-production` / `delhi-model-internal`) now **fails** with
   the missing path in the error instead of silently shipping an
   inbox-only APK; development/preview builds and OTA only warn. A file
   with no Android client for this build's package (variant suffix
   included, e.g. `com.instiflow.dmps.preview`) also fails the production
   build; on preview/dev it warns loudly and the file is omitted, so that
   variant is knowingly inbox-only — register the variant package in
   Firebase and replace the file (one file covers every package) before
   testing push on a preview/dev build, or test push on a
   production/internal build.
4. Firebase Console → Project settings → **Service accounts** →
   **Generate new private key**. This JSON is a **secret**: never commit
   it, never paste it in chat. `.gitignore` blocks
   `*firebase-adminsdk*.json`.
5. Upload it to EAS (from the app folder):

   ```bash
   eas credentials --profile delhi-model-production
   # Android → Push Notifications: Manage your FCM V1 credentials
   # → Upload a new service account key → select the downloaded JSON
   ```

   Repeat for `delhi-model-preview` if EAS asks per profile. Verify with
   `eas credentials` → Android → each profile shows FCM V1 key present.

## 2. iOS — APNs (needs paid Apple Developer account)

1. https://console.firebase.google.com → same project → **Add app → iOS**
   with bundle id `com.instiflow.dmps` (plus `.preview` / `.dev`
   variants), download **GoogleService-Info.plist** to
   `schools/delhi-model/GoogleService-Info.plist` (public config, safe to
   commit; picked up by `app.config.ts`).
2. APNs key: `eas credentials --profile delhi-model-production` → iOS →
   **Push Notifications: Manage your Apple Push Notifications Key** →
   let EAS create/upload the `.p8` key (EAS logs into Apple for you), or
   upload an existing key from developer.apple.com → Keys.
3. The Push Notifications capability is added by the `expo-notifications`
   plugin at build time; no Xcode step needed.

## 3. Native builds (after credentials)

```bash
cd ~/Desktop/Desktop/InstiFlow/InstiFlow-Mobile-App
git pull && npm install
python3 scripts/generate-school-assets.py delhi-model

# Delhi Model preview APK for phone testing (internal distribution)
npm run build:dmps:preview
# = eas build --profile delhi-model-preview --platform android

# Delhi Model production
npm run build:dmps:production
eas build --profile delhi-model-production --platform ios
```

Install the new build on the phone (old build will not get pop-up push).
After that, OTA updates work on the same runtime version via
`npm run ota:dmps:preview` / `npm run ota:dmps:production`
(aliases of `ota:delhi-model:*`).

## 4. Test checklist

1. Install the Delhi Model preview build, login as parent (Rajesh) →
   allow notifications.
2. Admin Panel → Communication → Send Update: count shows
   `with app ≥ 1 · push-ready ≥ 1`.
3. Send update with app in background → pop-up notification appears.
4. Tap it → app opens; inbox shows the update, badge clears on read.
5. Repeat login as Teacher / Driver / Bus Attendant / Support / Admin.
6. Kill app fully, send again → pop-up still arrives.
7. Logout, send again → no pop-up for the logged-out user on that phone.

If `push-ready` stays 0: check notification permission is granted, the
build is the new native build (not Expo Go / old APK), the build's
package name (`com.instiflow.dmps` / `.preview` / `.dev`) is registered
in Firebase, and `eas credentials` shows the FCM V1 key / APNs key for
that profile. The in-app status card (inbox/profile) shows the exact
token error from the phone when registration fails.

If `push-ready` is 1 but delivered stays 0 with the app closed, the token
registered fine and delivery is failing after that — check, in order:

1. **FCM V1 service-account key uploaded to this school's EAS project**
   (step 1.5 above). `google-services.json` in the APK only lets the phone
   get a token; Expo's push service needs the FCM V1 key on the EAS
   project to actually deliver. Verify with `eas credentials` for the
   `delhi-model-internal` / `delhi-model-production` profile.
2. **Android channel importance on the phone**: Settings → Apps → Delhi
   Model → Notifications → the school channel must be Urgent with sound.
   Android locks channel importance at first creation, so a channel
   created by an older build (or lowered by hand) cannot be raised by app
   code — raise it in settings, or uninstall and reinstall the new build.
   The app now creates the `default` channel at startup (MAX importance,
   sound, vibration, lockscreen public) before login/permission.
3. Battery optimisation / autostart restrictions on the phone (common on
   Xiaomi/Oppo/Vivo): allow background activity for the app.
