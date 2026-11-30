# PMS testing

The current work is **local only**, as requested. No test contacts `hr.mediusware.xyz` or another backend. The 1,217-operation suite injects a fake fetch and uses `https://test.invalid`. It tests the shared client against imported method/path/parameter metadata and simulated statuses. It does not prove backend validation, RBAC, tenant isolation or response schemas.

## Commands

```bash
nvm use
npm run verify
npm run test:android
npm run test:ios
npm run test:coverage
npm run api:check
```

`test:ios` uses the Expo SDK 58 iOS Jest preset on any host. `test:android` uses the Android preset. They exercise platform-specific resolution and RN behavior with native mocks; they do not boot an emulator. UI assertions use React Native Testing Library 14 and React 19's supported test renderer rather than legacy react-test-renderer snapshots.

The same endpoint tests run in both projects. Each operation has method/URL/header/query/body and documented success-status assertions; errors cover documented errors plus 400, 401, 403, 404, 409, 429, 500 and 503. All operations exercise offline failure, cancellation and timeout. Required-parameter rejection applies where those parameters exist. The shared boundary suite covers path escape attempts, Unicode, false/zero values, concurrent cancellation, native multipart, malformed JSON and refreshed/signed-out token lookup. Source-reference checks preserve known missing response contracts and duplicate operation IDs.

[Endpoint inventory](./api/endpoints.md) · [Per-operation test cases](./api/test-cases.md) · [API workflow skill](../skills/pms-api/SKILL.md)

## Mobile regression cases

| ID | Scenario | Expected result | Executable evidence |
| --- | --- | --- | --- |
| APP-01 | Cold start while system appearance is dark | Light forms/cards/navigation from the first app screen; branded navy welcome and header remain navy | Appearance Jest tests; native/browser visual run |
| APP-02 | System changes theme while app is open | App remains light | Native/browser visual run |
| AUTH-01 | Invalid email, short/non-ASCII OTP, malformed client code | Validation blocks continuation | validation.test.ts |
| AUTH-02 | iOS whole-code autofill, including leading zero, from any digit | Six slots update, length capped at six | code-input.test.tsx; actual QuickType requires device |
| AUTH-03 | Paste spaces/punctuation/non-ASCII digits | Sanitize before slot distribution | code-input.test.tsx |
| AUTH-04 | Resend deadline and background clock jump | Cooldown reaches zero, never negative, restarts, cleans up on unmount | countdown.test.ts |
| SESSION-01 | Sign out after tenant switch and task edits | Clear identity, selected tenant and demo work | session.test.tsx |
| SESSION-02 | Batched edits and invalid workspace ID | Retain both valid changes, keep earlier state immutable, refuse unknown tenant | session.test.tsx |
| NAV-01 | Staff or client flow into all five tabs | Correct screen and selected tab, no unknown module/setup errors | Native smoke / Maestro acceptance |

## Apple native acceptance

Run on a macOS iOS simulator with the built app installed, then repeat device-only cases on an iPhone. Linux cannot execute Xcode/iOS Simulator. Set `PMS_TEST_APP_ID` to the installed bundle identifier, passed as `APP_ID` to the Maestro flow; do not invent an App Store identifier or initialize a paid cloud build to run local tests.

```bash
# On a Mac with a booted simulator and this app installed:
xcrun simctl ui booted appearance dark
maestro test -e "APP_ID=$PMS_TEST_APP_ID" .maestro/demo-smoke.yaml
# Repeat using light appearance and a small iPhone + a notched iPhone.
xcrun simctl ui booted appearance light
```

| ID | iOS case | Expected result |
| --- | --- | --- |
| IOS-01 | Cold start, dark system, force-quit/reopen | Light app throughout; dark-on-light status bar on forms, white status bar on navy header |
| IOS-02 | Small screen, notch/Dynamic Island, home indicator | No clipped title, hidden Continue button or tab bar overlap; scroll reaches every control |
| IOS-03 | Number pad, paste, SMS/mail QuickType OTP, Backspace | Correct code distribution and focus; keyboard dismisses; fields stay visible |
| IOS-04 | Dynamic Type at accessibility sizes and VoiceOver | Labels read in order; errors and dialogs announced; actions reachable without text clipping |
| IOS-05 | Reduced Motion enabled | Splash rotation stops; navigation and dialogs still function |
| IOS-06 | Background/resume during OTP cooldown or API call | Correct remaining time; cancelled/stale result cannot restore signed-out state |
| IOS-07 | Native file URI with spaces/Unicode, cancelled picker, interrupted upload | Native multipart file preserved; no hardcoded boundary; cancellation recoverable |
| IOS-08 | Sign-in, workspace switch, all tabs, dialogs, sign-out | Correct state and navigation; no ReactNativeJS runtime errors |
| IOS-09 | HTTPS/ATS, offline, timeout, expired token | Actionable error, no infinite loading or duplicate mutation; no token in logs |

The shared Maestro flow performs an interactive **demo** sign-in and navigation without a backend; it does not test real authentication. Native-only cases that need physical autofill, VoiceOver, Dynamic Type or network conditions remain explicit manual acceptance checks until automated on suitable devices.

## Backend integration, later

Each endpoint's backend-only AUTH/TENANT/BOUNDARY/RACE/IO cases are listed in the generated matrix. Use a disposable staging dataset and independently validate responses/state. In particular the imported client token pattern is `^[A-HJ-NP-Z2-9]{6}$`, while the current UI demo accepts all six ASCII uppercase letters/digits; the server's narrower policy must be integrated deliberately. Tests must not pretend that mocked error responses prove server enforcement.

Record actual command, platform/device, pass/fail counts and remaining checks in [test-results.md](./test-results.md). A skipped native/live check must never be reported as passed.
