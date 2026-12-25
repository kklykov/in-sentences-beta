# En frases · beta

Landing page and Android test builds of **En frases**, a trainer for Spanish verb forms in context.
The source code lives in a private repository. **What reaches `main` is published at once** (GitHub
Pages).

**Page:** https://kklykov.github.io/in-sentences-beta/

| File | For |
|---|---|
| `downloads/en-frases-<version>-arm64.apk` | Most phones (64-bit, Android 8+) |
| `downloads/en-frases-<version>-armv7.apk` | Older 32-bit phones |
| `index.html` | The download page, in Russian, English and Spanish |
| `confirm/` | The page a sign-up confirmation link ends on; the original is `beta-page/confirm/` of the private repository. Do not move it: the e-mails link to it |
| `version.json` | What the installed apps read to announce a new version |

All builds are signed with the same key (SHA-256 of the certificate
`7ab5303fceea90aacb1aca95f8e9955fee16f3e949bfa0f852128109c880af15`), so a new version installs over
the previous one.

## Before publishing

```sh
node --test                   # the pages and the check itself
node tools/check-release.mjs  # the APKs against version.json, index.html and this file
```

The second one needs Java and the Android SDK build tools (`ANDROID_HOME`). Push only when it says
"Everything matches", and read the lines above it: it cannot know whether an iOS build exists.

In `version.json`, `latest_build` is the newest build and **`min_build` the oldest one that still
works: every build below it is locked out** until it is updated. Raise it only for that. The Android
build is the one of `pubspec.yaml` (18), not the versionCode of the APKs (2018 and 1018). Update the
file last, once the APKs are on the page or the build is in TestFlight; until then the check accepts
the previous Android build in it.

The Onest font in `fonts/` is under the SIL Open Font License (`fonts/OFL.txt`).
