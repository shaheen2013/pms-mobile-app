# Local verification results

## All boards crash fix: 2026-12-07 (Asia/Dhaka)

The Android exit history recorded repeated `LOW_MEMORY` terminations, with earlier runs reaching approximately 1.3-1.9 GB PSS. The All boards reproducer increased native heap rapidly and was stopped above 1.2 GB PSS. Inspection of field types and lengths, without logging description contents or credentials, identified one board description with 3,659,760 characters. Passing that whole string to native Text caused the failure despite `numberOfLines={2}`. Isolating avatars and progress animations did not resolve it; those components remain unchanged.

Board cards now pass a maximum 240-character excerpt plus an ellipsis to native Text. API data remains intact. Search avoids allocating lowercase copies of descriptions when the search is empty or the board name already matches. Settings keep descriptions above 4,000 characters out of TextInput, preserve them exactly when other settings are saved, and offer an explicit replacement action. The mobile description input is limited to 4,000 characters. No backend data was edited during native verification.

The Overview query also used the unsupported `ordering=due_date`. It now uses `due_in_days`, matching the current web client's sortable-field mapping and the endpoint's validation response.

| Check | Result | Scope |
| --- | --- | --- |
| `npm run verify` | PASS: 34 suites, 14,516 tests | API reference drift, lint, TypeScript, installed Expo dependency compatibility, Android/iOS Jest projects |
| New regression cases | PASS on Android/iOS Jest | Accepted ordering; bounded multi-megabyte card text and tab navigation; large-description preservation and explicit replacement |
| Android emulator | PASS | Existing API-backed workspace with 15 boards: three Overview / All boards cycles, scrolling to the end and back on every cycle; no app exit or ordering error |
| Android memory | PASS for the observed reproduction | Fixed full cards remained around 721-738 MB PSS during the initial 30-second observation; subsequent complete navigation/scroll cycles sampled 761,698 / 787,677 / 812,717 KB PSS, below the prior rapid-growth reproduction |
| Android/iOS JavaScript export | PASS | `npx expo export --platform android --platform ios --output-dir /tmp/pms-board-crash-fixed-export --no-bytecode --max-workers 2`; JS compilation, not a new native binary |
| `git diff --check` | PASS | No whitespace errors |

Native checks used read-only navigation in the connected Android emulator. No native create/update/delete operation was performed. Settings persistence checks used injected mock responses. Physical iPhone behavior and long-duration memory profiling were not run. Expo dependency compatibility used the installed SDK map because networking was disabled.

Temporary evidence: `/tmp/pms-board-crash-final-verify.log`, `/tmp/pms-board-crash-export.log`, `/tmp/pms-board-native-regression.log`, `/tmp/pms-board-description-fix-native.log`, `/tmp/pms-board-fixed-native.png`, and `/tmp/pms-board-native-regression-final.png`.

## Mobile Boards verification: 2026-12-07 (Asia/Dhaka)

Board navigation now replaces the Milestones tab and Home summary. The existing Milestones route remains available. Web frontend source and unrelated feature behavior were left unchanged.

The mobile implementation follows the current web Board source: Overview / All boards, board health and attention views, search and filters, favorites, Board / List views, task creation and editing, membership-based assignees, dates and priorities, movement and ordering, subtasks, comments with replies/mentions/files/reactions, task and board activity, time entries, visibility, member roles, column customization, ownership transfer and confirmed deletion. On mobile, explicit task actions provide movement and ordering. Workflow categories match the web: 0 To do, 1 In progress, 2 In review, 3 Done, 4 Others. Done requires an assignee and tracked time.

The imported API snapshot has older category and task-create field descriptions. The current web client uses `assignee_ids` for task creation and `assignees` for task updates and subtask creation; mobile follows that client. These differences still need staging acceptance.

| Check | Result | Scope |
| --- | --- | --- |
| `npm run verify` | PASS: 34 suites, 14,510 tests, zero failures | API reference drift, lint without warnings, TypeScript, installed Expo dependency map, Android/iOS Jest projects |
| Board regression suite | PASS: 11 cases per platform | Tab replacement, scoped navigation, filtering, membership IDs, viewer restrictions, Review/Done rules, dates, failed draft retention, column ordering, final-column protection, confirmation before deletion, overview cursors/workspace changes, comment/activity response mapping |
| Android/iOS JavaScript export | PASS | `npx expo export --platform android --platform ios --output-dir /tmp/pms-boards-native-export-final --no-bytecode --max-workers 2`; bundle compilation, not signed native builds |
| Mobile web visual check | PASS at 390 x 844 | Headless Chrome with mock API responses and external requests blocked; Home, Overview, All boards and Kanban inspected; no runtime exceptions or page horizontal overflow in the successful run |
| `git diff --check` | PASS | No whitespace errors |

The dependency check used the installed SDK map because networking was disabled. Tests and visual checks use local mocks, not live backend data. Native Android/iPhone keyboard, accessibility, gestures, safe areas, picker/upload behavior and live API/RBAC acceptance were not run. ADB could not start in the restricted environment. The historical Maestro sign-in flow still needs a staging authentication update before native execution.

Temporary evidence: `/tmp/pms-boards-final-verify.log`, `/tmp/pms-boards-final-export.log`, `/tmp/pms-boards-visual.log`, and `/tmp/pms-boards-{home,overview,list,kanban}.png`.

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
