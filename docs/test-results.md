# Local verification results

## Phase 0–4 verification: 2026-12-04 (Asia/Dhaka)

Node 24.22.2; Expo SDK 58. Local checks only, with injected mock API responses.

| Check | Result | Scope |
| --- | --- | --- |
| `npm run verify` | PASS | API reference drift, lint, TypeScript, Expo dependency check, both Jest projects |
| Android/iOS Jest projects | PASS: 32 suites, 14,488 tests; 0 failures | 16 suites / 7,244 tests per platform; includes Phase 4 contracts, UI flows and session/socket races |
| Lint / TypeScript | PASS | Removed duplicate type imports; no lint warnings in the final verify log |
| Dependency compatibility | PASS using the installed SDK map | Network disabled; online compatibility was not checked |
| Android and iOS JavaScript export | PASS | `npx expo export --platform android --platform ios --output-dir /tmp/pms-phase4-native-export --no-bytecode --max-workers 2`; JS bundle compilation, not signed native builds |

The four prior UI assertions now pass. The pagination test subscribes to returned data during render; the select test retains real controls while replacing the portal's native geometry requirement. No production condition or assertion was disabled. Existing controls, server calls and movement/navigation assertions remain exercised. The regression matrix is in [testing.md](./testing.md).

Live API behavior, actual Android/iPhone acceptance, Slack OAuth, physical pickers and uploads, accessibility and signed builds were not run. Local suite success does not establish those results. Phase 5–7 remains separate work.

Temporary logs: `/tmp/pms-phase4-final-verify.log`, `/tmp/pms-phase4-bundle.log`.

## Historical baseline: 2026-11-30

Recorded on 2026-11-30 (Asia/Dhaka). Node 24, Expo SDK 58, React Native 0.88.1, React 19.3.0. The user requested **local tests only**.

| Check | Result | Scope |
| --- | --- | --- |
| `npm run verify` | PASS | Generated reference, lint, TypeScript, installed Expo versions and both Jest projects |
| Android Jest project | PASS — 7 suites, 7,173 tests | All 1,217 operations plus request boundaries, appearance, validation, code input, session and countdown behavior |
| iOS Jest project | PASS — 7 suites, 7,173 tests | The same tests with Expo's iOS resolution and native mocks |
| Total | **14 suites, 14,346 tests passed; 0 failed** | These are local assertions; mock responses do not prove backend behavior |
| `npx expo install --check` | PASS | Also run separately with network access after the verify command's local-map fallback |
| `npm run test:coverage -- --silent` | PASS | 95.18% lines, 91.15% statements, 83.45% branches, 100% functions for the selected API client / auth validation / appearance files; not whole-app coverage |
| `npm run api:check` | PASS | 851 paths, 1,217 operations, 579 definitions; all definition references resolve |
| API skill validator | PASS | `skills/pms-api/SKILL.md` frontmatter and structure |
| Imported example-token check | PASS | Four JWT-like examples redacted; original-file SHA-256 retained in `api/source.json` |
| iOS JavaScript bundle export | PASS | `npx expo export --platform ios --output-dir /tmp/pms-api-ios-export --no-bytecode --max-workers 2`; JavaScript compilation, not an Xcode/native build |
| Web dark-system startup | PASS | Chrome at 390×844 with emulated `prefers-color-scheme: dark`; computed root background `0 0% 100%`, light color scheme, no horizontal overflow |
| Android dark-system startup | PASS | Pixel 8 emulator, system night mode enabled; cold-start sign-in and verification screens displayed light; no ReactNativeJS/AndroidRuntime errors in the inspected app process |
| Android native navigation | PASS | Client access → workspace selection → Home, Milestones, Inbox, My Work, Account and back to Home; actual UI text assertions and stable test IDs |
| Maestro flow syntax | PASS | YAML parses as 34 steps; stable input and tab test IDs supplied |

Operations with no required parameters do not register empty required-parameter tests. Every operation still has success, HTTP-failure, offline, timeout and cancellation coverage. The two operations without documented responses are explicitly labeled as transport-only cases. The source's two duplicate operationId pairs remain documented rather than silently dropping operations.

## Checks not counted as passed

- **Live backend integration, RBAC, tenant isolation and server validation:** not run, as requested. The app screens still use local demo data. The imported contract's source gaps and backend-only cases remain in the endpoint test matrix.
- **Actual iOS Simulator / iPhone UI:** not run on this Linux host. iOS Jest and bundle compilation passed; physical QuickType, VoiceOver, Dynamic Type, safe-area and lifecycle checks require a Mac/iPhone. Procedures and acceptance cases are in [testing.md](./testing.md).
- **Full native Maestro execution:** the CLI and a standalone installed app identifier are not configured here. `.maestro/demo-smoke.yaml` is saved for Android/iOS execution against an installed build.
- **Full native staff OTP flow:** UIAutomator could not obtain a fresh idle snapshot while the OTP countdown was updating. The client route successfully verified the complete native navigation path instead. OTP behavior passed component tests with Android and iOS presets; actual device autofill remains a separate acceptance check.

Temporary local visual evidence: `/tmp/pms-api-light-android.png`, `/tmp/pms-api-light-dashboard.png` and `/tmp/pms-api-light-web.png`. These are development artifacts and may disappear when temporary files are cleaned.
