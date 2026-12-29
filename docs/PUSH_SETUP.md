# Push notifications setup (FCM + APNs)

App code is ready: presence + Expo push token register on login for every role,
in-app inbox works without push. Pop-up push needs the two credential setups
below plus a **new native build** (OTA alone cannot add push credentials).

Identifiers in this app (variants install side by side):

| Profile | Android package / iOS bundle id |
| --- | --- |
| production | `com.instiflow.greenfield` |
| preview | `com.instiflow.greenfield.preview` |
| development | `com.instiflow.greenfield.dev` |

EAS project: `@anishkumar101/instiflow-greenfield`
(`39ce206b-92dd-494e-b08d-762e5215c002`, already in `app.config.ts`).

## 1. Android — Firebase (FCM)

1. https://console.firebase.google.com → **Add project** → name `InstiFlow`
   (Analytics optional, can skip).
2. **Add app → Android** three times, one per package name above
   (at minimum production + preview). Nickname e.g. `InstiFlow`, `InstiFlow Preview`.
3. Download **google-services.json** (one file covers all Android apps in the
   project) and put it in the repo root. It is public client config, safe to
   commit. `app.config.ts` picks it up automatically.
4. Firebase Console → Project settings → **Service accounts** →
   **Generate new private key**. This JSON is a **secret**: never commit it,
   never paste it in chat. `.gitignore` blocks `*firebase-adminsdk*.json`.
5. Upload it to EAS (from the app folder):

   ```bash
   eas credentials
   # Android → production → Push Notifications: Manage your FCM V1 credentials
   # → Upload a new service account key → select the downloaded JSON
   ```

   Repeat for the preview profile if EAS asks per profile. Verify with
   `eas credentials` → Android → each profile shows FCM V1 key present.

## 2. iOS — APNs (needs paid Apple Developer account)

1. https://console.firebase.google.com → same project → **Add app → iOS**
   for each bundle id above, download **GoogleService-Info.plist** to repo
   root (public config, safe to commit; auto-detected by `app.config.ts`).
2. APNs key: `eas credentials` → iOS → production →
   **Push Notifications: Manage your Apple Push Notifications Key** →
   let EAS create/upload the `.p8` key (EAS logs into Apple for you), or
   upload an existing key from developer.apple.com → Keys.
3. The Push Notifications capability is added by the `expo-notifications`
   plugin at build time; no Xcode step needed.

## 3. Native builds (after credentials)

```bash
cd ~/Desktop/Desktop/InstiFlow/InstiFlow-Mobile-App
git pull && npm install

# Preview APK for phone testing (internal distribution)
eas build --profile preview --platform android

# Production
eas build --profile production --platform android
eas build --profile production --platform ios
```

Install the new build on the phone (old build will not get pop-up push).
After that, OTA updates work as before on the same runtime version.

## 4. Test checklist

1. Install preview build, login as parent (Rajesh) → allow notifications.
2. Admin Panel → Communication → Send Update: count shows
   `with app ≥ 1 · push-ready ≥ 1`.
3. Send update with app in background → pop-up notification appears.
4. Tap it → app opens; inbox shows the update, badge clears on read.
5. Repeat login as Teacher / Driver / Bus Attendant / Support / Admin.
6. Kill app fully, send again → pop-up still arrives.
7. Logout, send again → no pop-up for the logged-out user on that phone.

If `push-ready` stays 0: check notification permission is granted, the build
is the new native build (not Expo Go / old APK), and `eas credentials` shows
the FCM V1 key / APNs key for that profile.
