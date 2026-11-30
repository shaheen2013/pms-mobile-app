# Mediusware PMS

An Expo SDK 58 mobile app built with Expo Router, React Native Reusables, NativeWind 5, and Tailwind CSS 4.

The app starts in light mode on Android, iOS and web, including when the system preference is dark. The branded navy welcome/header is intentional.

## Start

Use Node.js 24 (see `.nvmrc`). With NVM installed, run `nvm use` first.

```bash
npm install
npx expo start --clear
```

## Screens and flows

- Branded welcome screen, followed by staff email sign-in.
- Six-digit email verification, password sign-in, and password reset request screens.
- Six-character client access and business unit selection.
- Dashboard with workspace switching, milestone progress, search, notifications, and task creation.
- Home, Milestones, Inbox, My Work, and Account tabs. Tasks can be completed; channel messages can be added locally.

This is an interactive UI demo. There is no authentication or messaging backend connected: no email or reset link is sent, and no credential is verified by a server. In the demo, a valid email and any six-digit code work; client codes accept any six letters/numbers. Password sign-in accepts eight or more characters. Session, tasks, and messages live in memory and reset on reload or sign-out. Connect a real backend before using these flows for authentication or shared work.

## Structure

- `src/app/` — Expo Router screens and navigators only.
- `src/components/ui/` — official Reusables components, adapted for NativeWind v5 and React Native 0.88 refs.
- `src/components/brand/`, `layout/`, `navigation/` — shared branding and screen composition.
- `src/features/auth/` — form components, validation, and verification countdown.
- `src/features/workspace/` — demo data and separate session/work contexts.
- `src/features/dashboard/` — dashboard cards, workspace selector, and dialogs.
- `assets/brand/` — vector logo sources and rendered app/splash assets.
- `global.css` and `src/lib/theme.ts` — matching light/dark design tokens.

Follow [reusables-ui-rules.md](./reusables-ui-rules.md) for new UI. Add missing components with the official CLI:

```bash
npx @react-native-reusables/cli@latest add <component>
```

The CLI's current NativeWind registry still emits v4 APIs in some components. Use v5's `styled` wrapper in place of `cssInterop` and preserve React Native 0.88's component ref types when integrating additions. Its doctor currently checks v4 configuration; this project intentionally uses Tailwind 4 CSS configuration.

NativeWind `5.0.0-rc.2` is paired with `react-native-css@4.0.0-rc.1`. Expo Metro's Lightning CSS is pinned to `1.30.1` to avoid a native compiler AST incompatibility; Tailwind retains its own required compiler. Utilities use unlayered imports to preserve React Native Web precedence, and Metro uses a 16px rem scale.

Apply transform animations such as `animate-spin` to a wrapping native `View`, keeping the Reusables SVG `Icon` inside it. Animating the SVG root directly can fail in Reanimated's native CSS interpolator.

## Validation

```bash
npm run lint
npm run typecheck
npx expo install --check
npx expo-doctor
```

Native branding changes are applied when creating a new native build.

## API reference and local tests

All 1,217 supplied API operations are indexed in [docs/api/endpoints.md](./docs/api/endpoints.md), with [per-operation test cases](./docs/api/test-cases.md). Future API work follows [skills/pms-api/SKILL.md](./skills/pms-api/SKILL.md). The imported reference stays out of the app bundle; JWT examples are redacted.

The shared client in `src/lib/api/client.ts` provides request encoding, current-token injection, multipart support, timeout/cancellation and structured errors for future feature integration. Screens currently use demo data.

Run `npm run verify` for reference drift checks, lint, typecheck, Expo dependency validation, and all local Android/iOS Jest tests. See [docs/testing.md](./docs/testing.md) for device acceptance cases and [docs/test-results.md](./docs/test-results.md) for recorded results. Mocked tests do not validate the live backend or replace native iPhone testing.

## Recovering a stale development session

After changing NativeWind, Metro configuration, or Reusables dependencies, stop the old Metro server and fully reload the app with a fresh bundle:

```bash
npm run android:clean
# Or start Metro without opening a device:
npm run start:clean
```

A numbered `Requiring unknown module` error during Fast Refresh can come from an old module graph. The `react-native-css` setup error can accompany a session started without the current NativeWind Metro resolver. A clean server restart and a full app reload are required; Fast Refresh alone does not reload Metro configuration. Keep the `withNativewind` wrapper in `metro.config.js` and preserve its resolver when composing configuration.

If Bash reports `/home/solyman/.local/bin/npm: No such file or directory`, restore Node's NVM path and clear Bash's remembered executable paths in that terminal:

```bash
source ~/.nvm/nvm.sh
nvm use
hash -r
npm run android:clean
```
