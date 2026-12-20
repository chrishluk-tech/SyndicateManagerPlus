# Building & Releasing the Syndicate Pro Android APK

This project is wrapped with **Capacitor 8** (`android/` directory) and includes an automated GitHub Actions workflow (`.github/workflows/build-android.yml`) that compiles an installable Android `.apk` and publishes it to **GitHub Releases**.

## App Configuration
- **App Name**: Syndicate Pro
- **Package ID**: `com.syndicatepro.app`
- **Min Android Version**: Android 7.0 (API 24)
- **Target Android Version**: Android 16 (API 36)

## 1. Push to GitHub
Use the **GitHub** button in AI Studio (or `git push`) to connect and push this project to your GitHub repository.

## 2. Build an APK Automatically
Once pushed to GitHub, the workflow runs automatically:
- **Every push to `main`**: Builds a downloadable APK attached as a workflow artifact under **Actions -> Build & Release Android APK**.
- **Publishing a GitHub Release in the UI** or **pushing a tag (`v*`)**: Builds the APK and attaches it to that **GitHub Release**.
  ```bash
  git tag v1.0.0
  git push origin v1.0.0
  ```
- **Manual run (including attaching to an existing release)**: Go to **Actions -> Build & Release Android APK -> Run workflow**, enter your existing tag (e.g., `v1.0.0`) in `release_tag`, and it will build and attach the `.apk` to that release.

> **Only seeing `.zip` / `.tar.gz` source archives on a release?** GitHub always generates those automatically. If there's no `.apk` alongside them, check the **Actions** tab to confirm `.github/workflows/build-android.yml` was pushed and finished without errors (if a push synced before the workflow file existed, add it via the GitHub UI or re-push, then run the workflow manually with `release_tag: v1.0.0`).

## 3. Installing the APK on Android
1. Download the `.apk` from your GitHub Release (or Actions artifact).
2. Open it on your Android device.
3. If prompted, allow installation from unknown sources for your browser/Files app.

> **Out-of-the-box signing**: If no release keystore secrets are configured yet, the workflow builds an installable debug-signed APK (`SyndicatePro-vX.Y.Z-debug.apk`).

## 4. Optional: Permanent Release Signing Keystore
For signed release APKs (`SyndicatePro-vX.Y.Z-release.apk`) that allow seamless in-place updates over older versions:

1. Generate a keystore locally:
   ```bash
   keytool -genkeypair -v -keystore release.keystore -alias syndicatepro -keyalg RSA -keysize 2048 -validity 10000
   ```
2. Base64-encode it:
   - macOS/Linux: `base64 -w 0 release.keystore` (or `base64 -i release.keystore | tr -d '\n'`)
3. Add these **Repository Secrets** in GitHub (**Settings -> Secrets and variables -> Actions**):
   - `ANDROID_KEYSTORE_BASE64`: The base64 string of `release.keystore`
   - `KEYSTORE_PASSWORD`: Your keystore password
   - `KEY_ALIAS`: `syndicatepro`
   - `KEY_PASSWORD`: Your key password

## 5. Native Google Sign-In on Android (Configured)
This app uses **`@capacitor-firebase/authentication`** (`skipNativeAuth: true`, bridged into the Firebase JS SDK) so Google Sign-In works natively on Android without WebView popup blocks.

To activate it in your GitHub-built APK:
1. **Set a permanent release keystore** (recommended—see section 4 above). GitHub's Ubuntu runners generate a random debug keystore on every run, so the SHA-1 changes unless you use your own keystore.
2. **Copy your SHA-1 & SHA-256 fingerprints** from either:
   - Your local keystore: `keytool -list -v -keystore release.keystore -alias syndicatepro`
   - Or the **Print APK signing fingerprints** step in your GitHub Actions run log.
3. **Register the Android app in Firebase Console** (`probable-achievment-8cf5x`):
   - Go to **Project Settings → Your apps → Add app → Android**.
   - Package name: `com.syndicatepro.app`
   - Paste your **SHA-1** and **SHA-256** fingerprints.
   - Make sure **Google** is enabled under **Authentication → Sign-in method**.
4. **Add `GOOGLE_SERVICES_JSON` to GitHub Secrets**:
   - Download `google-services.json` from Firebase Console.
   - Copy its full contents into a GitHub repository secret named `GOOGLE_SERVICES_JSON` (**Settings → Secrets and variables → Actions**).
   - Re-run **Build & Release Android APK** (e.g. with `release_tag: v1.0.1`).

## Local Android Studio Build
If you have Android Studio and Java 21 installed locally:
```bash
npm install
npm run android:build
npm run android:open
```
