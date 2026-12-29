# Kisaan Connect Android

Run commands from the mobile folder. Use Node 24 and the existing Expo project and signing key.

On a fresh clone, download the Android client google-services.json for com.kisaanconnect.app from Firebase Project settings into this folder. Never use a service account key. Run these commands to regenerate webClient.ts and check the project.

```sh
npm ci
node check-google.cjs
npx tsc --noEmit
```

The two local Google client files are ignored by Git. The repository's .easignore includes them for builds submitted from this checkout. Restore them before building on another computer or in CI. Add new source files and assets to the upload list as needed.

For an internal APK, run `npx eas-cli@latest build --platform android --profile preview`. Test Google sign-in and Razorpay test checkout on the installed APK. Expo Go lacks the native modules. This build supports test payments only.
