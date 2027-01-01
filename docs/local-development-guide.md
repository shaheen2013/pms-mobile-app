# Mediusware PMS Mobile App — Complete Local Development Guide (A to Z)

This guide covers everything a developer needs to go from a fresh machine to running, debugging, testing, building, and shipping changes in **`pms-mobile-app`** with zero guesswork.

> **Tech Stack Snapshot**
> - **Framework:** Expo SDK `~58.1.0` + Expo Router `~58.0.33`
> - **Runtime:** React `19.3.0` · React Native `0.88.1` (New Architecture & React Compiler enabled)
> - **Styling & UI:** NativeWind `5.0.0-rc.2` · `react-native-css@4.0.0-rc.1` · Tailwind CSS `^4.3.5` · React Native Reusables
> - **State & Data:** TanStack Query `^5.108.4` · Zustand `^5.1.0`
> - **Language & Quality:** TypeScript `~6.0.3` · ESLint `^9.39.5` · Jest `~30.5.2` (`jest-expo`)
> - **Node.js:** `24` (see [`.nvmrc`](../.nvmrc))
> - **Android Build:** OpenJDK `17` · Gradle `9.4.1` · Hermes enabled

---

## 1. Prerequisites (Install Once)

### Required for Everyone
| Tool | Version | Why |
|---|---|---|
| **Git** | Latest | Cloning repo & branch workflow |
| **NVM + Node.js** | **Node 24** (`.nvmrc`) | JS runtime & npm packages |
| **VS Code** (recommended) | Latest | Best DX with TypeScript, ESLint, Tailwind CSS IntelliSense |

### For Android Development (Linux / macOS / Windows)
- **OpenJDK 17** (`java -version` should report `17.x`)
- **Android Studio** with:
  - Android SDK Platform (latest stable / matching Expo SDK 58)
  - Android SDK Build-Tools
  - Android SDK Platform-Tools (`adb`)
  - Android Emulator (optional, if not using a physical phone)
- Environment variables (add to `~/.bashrc` or `~/.zshrc`):

```bash
export ANDROID_HOME="$HOME/Android/Sdk"
export PATH="$PATH:$ANDROID_HOME/emulator:$ANDROID_HOME/platform-tools:$ANDROID_HOME/cmdline-tools/latest/bin"
```

*(On macOS Android SDK is usually `$HOME/Library/Android/sdk`; on Windows `%LOCALAPPDATA%\Android\Sdk`.)*

### For iOS Development (macOS Only)
- **Xcode** (latest stable) + Command Line Tools (`xcode-select --install`)
- **CocoaPods** (`brew install cocoapods` or `sudo gem install cocoapods`)
- An iOS Simulator downloaded via Xcode → Settings → Components

### Quick Verification
```bash
git --version
node -v        # v24.x.x
npm -v
java -version  # 17.x.x (Android)
adb version    # Android platform-tools
```

---

## 2. Clone the Repository & Switch Node Version

```bash
git clone git@github-coredeveloper:shaheen2013/pms-mobile-app.git
cd pms-mobile-app
```

> If your SSH config uses default `github.com` instead of the alias `github-coredeveloper`, clone via:
> ```bash
> git clone git@github.com:shaheen2013/pms-mobile-app.git
> ```

Checkout the active development branch and activate **Node 24**:

```bash
git checkout development
git pull origin development

# Using NVM
nvm install    # reads .nvmrc (24)
nvm use
node -v        # confirm v24.x.x
```

> **Tip (NVM shell quirk):** If your terminal reports `npm: No such file or directory`, run:
> ```bash
> source ~/.nvm/nvm.sh && nvm use && hash -r
> ```

---

## 3. Install Dependencies

Use clean install to respect `package-lock.json` and the `lightningcss` override:

```bash
npm ci
```

*(If `npm ci` fails because you intentionally modified dependencies, use `npm install`.)*

Validate dependency compatibility with Expo SDK 58:

```bash
npx expo install --check
```

---

## 4. Environment Configuration

The app reads **one** public environment variable ([`src/lib/api/config.ts`](../src/lib/api/config.ts)):

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `EXPO_PUBLIC_API_URL` | No | `https://hr.mediusware.xyz` | Backend API base URL (also auto-converted to `ws://` / `wss://` for WebSockets) |

Create a `.env.local` file in the repo root (already gitignored via `.env*.local`):

```bash
# Default staging/production API
EXPO_PUBLIC_API_URL=https://hr.mediusware.xyz

# OR point to a local backend (pick the right host for your device):
# Android Emulator -> http://10.0.2.2:8000
# iOS Simulator    -> http://localhost:8000
# Physical Phone   -> http://<YOUR-LAN-IP>:8000
```

> **Security Note:** Never commit `.env.local`, API keys, tokens, keystores (`*.jks`), or credentials. Only variables prefixed with `EXPO_PUBLIC_` are exposed to the app bundle.

> **After changing `.env.local`:** Always restart Metro with `--clear` so the updated value is baked into the bundle.

---

## 5. Run the App Locally (Pick Your Target)

### Option A — Quick Start on Physical Phone (Expo Go)
1. Install **Expo Go** on your Android or iPhone.
2. Put your computer and phone on the **same Wi-Fi network**.
3. Run:
   ```bash
   npm run start:go
   ```
4. Scan the QR code with Expo Go (Android) or Camera app (iOS).

**Different Wi-Fi / Firewall blocking LAN?** Use ngrok tunnel:
```bash
npm run start:tunnel
```

### Option B — Android Emulator or USB Physical Phone (Native Dev Build — Recommended)
First make sure a device/emulator is visible:
```bash
adb devices
```
- **USB Phone:** Enable *Developer Options* → *USB Debugging* → connect USB → tap *Allow* on phone.
- **Emulator:** Start an AVD from Android Studio → Device Manager.

Generate native code (note: `/android` and `/ios` are gitignored!) and build/run:
```bash
npm run android
```
Once the dev build is already installed on your device, for faster daily starts:
```bash
npm run android:clean
```

### Option C — iOS Simulator (macOS Only)
```bash
npm run ios
```

### Option D — Web Browser (Fast UI Checks)
```bash
npm run web
```
*(Note: native features like `expo-secure-store`, `expo-sharing`, keyboard avoidance, and native gesture/tab layouts behave differently on web — always verify UI/UX on a real phone or emulator before opening a PR.)*

### Option E — Metro Only (Clean Cache)
```bash
npm run start:clean
```

---

## 6. Daily Development Workflow & Scripts

All npm scripts in [`package.json`](../package.json):

| Command | Purpose |
|---|---|
| `npm start` | Start Expo dev server |
| `npm run start:clean` | Start Expo with cleared Metro cache |
| `npm run start:go` | Start Expo Go on LAN with cleared cache |
| `npm run start:tunnel` | Start Expo Go via ngrok tunnel |
| `npm run android` | Prebuild/compile & install native Android dev app |
| `npm run android:clean` | Launch Android with cleared Metro cache |
| `npm run ios` | Prebuild/compile & install native iOS dev app |
| `npm run web` | Start Expo Web |
| `npm run api:generate` | Regenerate API docs/index from OpenAPI schema |
| `npm run api:check` | Verify API generated files match schema (1,217 ops) |
| `npm run lint` | Run ESLint via Expo CLI |
| `npm run typecheck` | Run TypeScript type checking (`tsc --noEmit`) |
| `npm test` | Run full Jest suite (iOS + Android projects) |
| `npm run test:android` | Run Jest Android project only |
| `npm run test:ios` | Run Jest iOS project only |
| `npm run test:coverage` | Run Jest with coverage report |
| `npm run verify` | Run **everything**: `api:check` + `lint` + `typecheck` + `expo install --check` + `npm test` |

> **Known Jest Note:** Currently the full Jest suite passes cleanly, though an open-handle leak may keep the process alive after completion. If `npm test` hangs after printing results, run:
> ```bash
> npx jest --runInBand --forceExit
> ```
> To run a single test file while iterating:
> ```bash
> npx jest tests/mobile/favorites-routing.test.tsx --runInBand --forceExit
> ```

---

## 7. Project Architecture Map

```text
pms-mobile-app/
├── src/
│   ├── app/                     # Expo Router screens & layouts ONLY
│   │   ├── _layout.tsx          # Root Stack, fonts, QueryClient, WS connections, Protected routes
│   │   ├── index.tsx            # Splash & session hydration redirect
│   │   ├── (auth)/              # Onboarding, sign-in, OTP, reset password, client access, workspaces
│   │   ├── (app)/               # Main tab navigator (Home, Boards, Inbox, My Work, Profile)
│   │   ├── projects/            # Projects list & project detail
│   │   ├── milestones/          # Milestone & sprint detail
│   │   ├── sprints/             # Workspace sprints list
│   │   ├── tasks/               # Workspace tasks list & task detail
│   │   ├── boards/              # Board detail & board task detail
│   │   ├── blockers/            # Blockers list & blocker detail
│   │   ├── channels/            # Project channel chat
│   │   ├── slack/               # Slack conversations & chat
│   │   ├── hours/               # Hours & Billing review queues
│   │   ├── export-center/       # Product workbook exports & history
│   │   ├── settings/            # Workspace settings hub
│   │   ├── team/                # Members, roles & clients
│   │   ├── vault/               # Credential vault (15s auto-hide)
│   │   ├── playbooks/           # Guidance & playbooks
│   │   ├── meetings/            # Meetings & AI summaries
│   │   ├── activity/            # Workspace activity logs
│   │   ├── trash/               # Trash & restore (30-day retention)
│   │   ├── favorites/           # Pinned favorites
│   │   ├── attention/           # Overdue, urgent & alerts
│   │   ├── notifications.tsx    # Notifications list
│   │   └── notification-preferences.tsx
│   ├── components/
│   │   ├── ui/                  # React Native Reusables (Button, Card, Dialog, ConfirmAction, etc.)
│   │   ├── layout/              # FeatureScreen, Page, KeyboardSafeView
│   │   ├── navigation/          # AppTabBar
│   │   └── brand/               # BrandMark & logo assets
│   ├── features/                # Feature modules & hooks/components (boards, tasks, communication, slack, etc.)
│   ├── hooks/                   # Shared hooks (color scheme, infinite scroll, keyboard height)
│   ├── lib/
│   │   ├── api/                 # API client, single-flight refresh, typed endpoints, React Query hooks
│   │   ├── ws/                  # AppState-aware WebSockets (notifications, communication, Slack)
│   │   ├── storage/             # SecureStore persistence (serialized writes)
│   │   ├── files.ts             # Cross-platform binary download & share helper
│   │   ├── theme.ts             # Light/dark navigation theme tokens
│   │   └── utils.ts             # cn() helper
│   └── store/                   # Zustand stores (auth, chat, theme, notification banner)
├── tests/
│   ├── api/                     # API contract & client tests
│   └── mobile/                  # Component/screen regression tests (iOS & Android)
├── docs/
│   ├── api/                     # OpenAPI schema, endpoints.md (1,217 ops), test-cases.md
│   ├── testing.md               # Device acceptance test plan
│   └── test-results.md          # Recorded test results
├── .maestro/demo-smoke.yaml     # E2E smoke test flow
├── metro.config.js              # NativeWind v5 Metro resolver (keep withNativewind wrapper!)
├── global.css                   # Tailwind 4 CSS tokens (light & dark)
└── app.json                     # Expo app config (name, version, scheme, plugins, experiments)
```

---

## 8. Key Engineering Rules (Read Before Coding)

1. **NativeWind v5 + Reusables Rules** (see [`reusables-ui-rules.md`](../reusables-ui-rules.md)):
   - Use NativeWind v5 `styled` wrapper instead of v4 `cssInterop`.
   - Do **not** remove `withNativewind` in `metro.config.js`.
   - Do **not** upgrade `lightningcss` directly (`package.json` intentionally pins `1.30.1` via `overrides`).
   - Wrap transform animations (e.g. `animate-spin`) in a `<View>` — never animate an `<Icon>` SVG root directly.
   - When adding a new Reusables component:
     ```bash
     npx @react-native-reusables/cli@latest add <component>
     ```
     Then adapt any v4 `cssInterop` output and React Native 0.88 refs.
2. **React Native Runtime Safety:**
   - **Never** nest `<View>` or `<Icon>` (`react-native-svg`) inside `<Text>`. For `ConfirmAction` with an icon, pass the `triggerIcon` prop.
   - Always add `keyboardShouldPersistTaps="handled"` on every `<ScrollView>` containing inputs or buttons. (`SheetScrollView` already sets this by default.)
   - Avoid `globalThis.atob` / web-only APIs in native paths — use `src/lib/files.ts` helpers for downloads.
   - Respect safe areas (`useSafeAreaInsets` / `SafeAreaView`) on sticky bottom bars and headers.
   - Always put inline `<ApiFeedback error={...} />` **inside** open dialogs/sheets so mutation errors are not hidden behind the sheet.
3. **API & Auth Conventions:**
   - Always go through `apiClient` (`src/lib/api/authenticated-client.ts`) — never call raw `fetch` for authenticated endpoints.
   - Register every new query key in `src/lib/api/query-keys.ts` and include `unitId` when workspace-scoped.
   - Workspace switches automatically cancel in-flight requests, reset chat store, and clear query cache — still scope local selection state (`selected`, filters) by `unitId` if a screen can stay mounted.
   - Keep `npm run api:check` green whenever OpenAPI docs or scripts change.
4. **Routing Rules:**
   - Add every new screen under `src/app/` **and** register its `<Stack.Screen name="..." />` inside `src/app/_layout.tsx` (`<Stack.Protected guard={signedIn}>` for authenticated screens).
   - Never ship dead buttons or routes — verify every `router.push` target exists.
5. **Testing Conventions:**
   - Screens using `useSafeAreaInsets()` need `<SafeAreaProvider>` in Jest test wrappers.
   - Run `npm run typecheck`, `npx eslint <changed-files>` (or `src tests`), and relevant Jest suites before committing.

---

## 9. Building a Local Android APK (Testing on Phone)

> **Important:** The repository uses `com.mediusware.pms` in `app.json` for both Android (`package`) and iOS (`bundleIdentifier`), while local dev/QA Android builds still use debug signing (`signingConfigs.debug`). If you already have an older local `android/` folder, regenerate it with `npx expo prebuild --platform android --clean` before building. For Play Store releases, configure a real production keystore.

```bash
# Ensure native android folder exists
npx expo prebuild --platform android   # only needed if android/ doesn't exist

# Build release APK
cd android
./gradlew assembleRelease

# APK output location:
# android/app/build/outputs/apk/release/app-release.apk
```

Install directly onto a connected phone:
```bash
adb install -r app/build/outputs/apk/release/app-release.apk
```

*(If building without internet after dependencies are cached, append `--offline`.)*

---

## 10. Git Branching & PR Workflow

1. Always start from updated `development`:
   ```bash
   git checkout development
   git pull origin development
   git checkout -b feat/your-feature-name   # or fix/your-bug-name
   ```
2. Make focused, well-scoped commits (avoid mixing unrelated UI refactors with bug fixes).
3. Before opening a PR, run:
   ```bash
   npm run api:check
   npm run typecheck
   npx eslint src tests
   npx jest --runInBand --forceExit
   ```
4. Push your branch and open a PR targeting `development`:
   ```bash
   git push -u origin feat/your-feature-name
   ```
5. Never force-push shared branches (`main`, `development`). Check `git status -sb` before pushing.

---

## 11. Debugging & Troubleshooting

| Problem | Cause | Fix |
|---|---|---|
| `Requiring unknown module` or `react-native-css` setup error | Stale Metro cache or started without NativeWind resolver | Stop Metro, run `npm run start:clean` or `npm run android:clean`, then fully reload the app |
| `npm: No such file or directory` in shell | Terminal didn't load NVM PATH | `source ~/.nvm/nvm.sh && nvm use && hash -r` |
| `expo lint` fails with permission/cache error | Restricted `.expo` directory | Run `npx eslint src tests` directly |
| Physical phone can't reach local backend | Using `localhost` instead of LAN IP | Set `EXPO_PUBLIC_API_URL=http://<LAN-IP>:8000` in `.env.local` and restart Metro with `--clear` |
| Android emulator can't reach local backend | Using `localhost` inside emulator | Use `http://10.0.2.2:8000` in `.env.local` and restart Metro with `--clear` |
| `adb devices` shows `unauthorized` or empty | USB debugging not approved / cable issue | Reconnect USB, toggle USB Debugging, accept prompt on phone, or run `adb kill-server && adb start-server` |
| First tap on button only closes keyboard | Missing `keyboardShouldPersistTaps="handled"` | Add `keyboardShouldPersistTaps="handled"` to the enclosing `<ScrollView>` |
| `No safe area value available` in Jest | Test wrapper lacks `<SafeAreaProvider>` | Wrap rendered screen with `<SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>` |
| Jest prints results then hangs | Open-handle leak | Run with `npx jest --runInBand --forceExit` |
| Gradle fails due to wrong Java version | System Java ≠ 17 | Install OpenJDK 17 and export `JAVA_HOME` pointing to JDK 17 |
| Outdated/corrupted native build after dependency upgrade | Stale `/android` or `/ios` | Run `npx expo prebuild --clean --platform android` (or `ios`), then rebuild |

---

## 12. Related Docs

- [README.md](../README.md) — Project overview & stack notes
- [reusables-ui-rules.md](../reusables-ui-rules.md) — UI & NativeWind v5 component guidelines
- [docs/mobile-api-implementation-and-workflow.md](./mobile-api-implementation-and-workflow.md) — Mobile API architecture
- [docs/api/endpoints.md](./api/endpoints.md) — All 1,217 indexed API operations
- [docs/testing.md](./testing.md) — Device acceptance test checklist
- [skills/pms-api/SKILL.md](../skills/pms-api/SKILL.md) — API integration conventions
