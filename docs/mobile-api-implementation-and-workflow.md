# PMS Mobile App — Frontend API Parity Analysis, Best Practices & Full System Workflow

> **Purpose**: Complete technical blueprint for bringing `pms-mobile-app` (Expo / React Native) to full functional and API parity with `pms-frontend` (Next.js). Every endpoint, architecture pattern, gap, best practice, and phased build workflow below is derived directly from `pms-frontend/src/lib/api/` and `pms-mobile-app/`.

---

## Current implementation checkpoint (2026-12-04)

The comparison below was the original planning baseline. Current source includes Phase 0–4 infrastructure, auth/workspace/project integration, daily task controls, boards/blockers, notifications/preferences, project channels and Slack. See `docs/testing.md` for the regression matrix and `docs/test-results.md` for measured results. Phase 4 is locally verified; staging/backend and native-device acceptance remain open. Later phase and release work is not implied by passing mocked endpoint tests.

## 1. Executive Summary: Frontend vs Mobile App Today

| Layer | `pms-frontend` (Next.js 16) | `pms-mobile-app` (Expo 58 / RN 0.88) | Gap / Action Required |
| --- | --- | --- | --- |
| **HTTP Client** | `hrClient` (Axios) with `Bearer` + `X-User-Token`, single-flight 401 refresh, DRF `HrApiError` | `createApiClient` (`fetch`-based) with `Bearer`, `AbortSignal`, timeout, multipart | Add single-flight 401 refresh interceptor + DRF field-error normalization (`ApiError` enhancement) |
| **Server State / Cache** | `@tanstack/react-query` v5 + central `qk` registry (`query-keys.ts`) | Not installed (only Zustand + in-memory `use-work-store.ts`) | Install `@tanstack/react-query` (+ `AppState` / `NetInfo` focus & online managers) and port `qk` |
| **Auth & Session** | `localStorage` + `__auth_user_token` cookie + `BroadcastChannel` | `expo-secure-store` (`auth-storage.ts`) + `use-auth-store.ts` | Wire `refreshAccessToken` on 401, token expiry handling, and clean cache reset on sign-out/workspace switch |
| **Real-time (WebSockets)** | 4 Django Channels WS (`/ws/notifications/`, `/ws/tasks/{id}/`, `/ws/communication/`, `/ws/group-messaging/`) | None | Build RN-safe WS manager with `AppState` pause/resume + token refresh on reconnect |
| **API Modules** | 45+ resource modules under `src/lib/api/` | Only `auth.ts` (login, OTP, reset password, `me`, `businessUnits`) | Implement all real-API resource modules incrementally by priority phase |
| **UI Screens** | Full PMS (Dashboard, Projects, Milestones, Sprints, Tasks, Boards, Blockers, Hours, Comms, Slack, Docs, Vault, etc.) | Auth flow + 5 tabs (`home`, `milestones`, `inbox`, `my-work`, `account`) using local demo data | Replace demo data with real API hooks, add nested detail/modal/sheet routes in Expo Router |

> [!IMPORTANT]
> **Real API vs Demo Data in `pms-frontend`**:
> In `pms-frontend`, `src/lib/data/` (Spaces, etc.) and `src/lib/api/business-units/communication.ts` (Direct Messages & parked unit Inbox) are **in-memory demo fixtures** with no backend API. Do **not** waste time porting those demo modules — only port the real backend APIs listed in Section 2.

---

## 2. Complete Inventory of Real APIs in `pms-frontend`

Base URL: `https://hr.mediusware.xyz` (`EXPO_PUBLIC_API_URL` in mobile, `NEXT_PUBLIC_HR_API_BASE_URL` in web).  
WebSocket Base: `wss://hr.mediusware.xyz` (`http` → `ws`, `https` → `wss`).

### 2.1 Authentication & Session (`auth.ts`)
- `POST /authentication/users/login/` (staff/client login; `user_type: "client"` for email-only OTP)
- `POST /authentication/users/{userId}/verify-otp/`
- `POST /authentication/users/resend-otp/`
- `POST /authentication/onboard-client/login/` (token exchange for shared client link)
- `POST /authentication/onboard-client/token/` (issue client onboard token)
- `POST /authentication/token/refresh/` (**must keep trailing slash** — Django `APPEND_SLASH` 500s on POST without it)
- `POST /authentication/users/forgot-password/`
- `POST /authentication/users/verify-password-reset-otp/`
- `POST /authentication/users/reset-password/`

### 2.2 Business Units, Overview & Dashboards (`units.ts`, `unit-overview.ts`, `statuses.ts`)
- `GET /business-unit/` — list user's Business Units
- `GET /business-unit/me/` — current employee/client profile
- `POST /business-unit/me/onboarding-tour/` — save onboarding state
- `GET /business-unit/{unitId}/projects/` — projects in unit
- `GET /business-unit/{unitId}/project-list/` & `/ownership-list/`
- `GET /business-unit/{unitId}/dashboard/` — unit dashboard stats
- `GET /business-unit/{unitId}/projects/{projectId}/dashboard/` — project dashboard
- `GET /business-unit/{unitId}/overview/` & `/overview/{section}/` — unit overview sections
- `GET|POST /business-unit/{unitId}/statuses/` — unit-level statuses

### 2.3 Members, Roles, Permissions & Clients (`members.ts`, `roles.ts`, `project-members.ts`, `client-memberships.ts`)
- `GET /business-unit/permissions/` — global permission catalogue
- `GET|POST /business-unit/{unitId}/roles/` & `GET|PATCH|DELETE /business-unit/{unitId}/roles/{roleId}/`
- `POST /business-unit/{unitId}/roles/check-role-existance/` & `/copy-role/`
- `GET /business-unit/{unitId}/employees/` (paginated)
- `GET|POST /business-unit/{unitId}/memberships/`, `PATCH|DELETE .../memberships/{id}/`
- `GET /business-unit/{unitId}/memberships/permission/` — caller's own unit permissions
- `GET|POST /business-unit/{unitId}/client-memberships/`, `/clients/`, `/{id}/`
- `GET|POST /pms/{unitId}/projects/{projectId}/project-members/`, `PATCH|DELETE .../project-members/{id}/`
- `GET /pms/{unitId}/projects/{projectId}/unit-members/`, `/roles/`, `/project-members/permissions/`

### 2.4 Milestones & Sprints (`milestones.ts`, `sprints.ts`)
- `GET|POST /pms/{unitId}/projects/{projectId}/milestones/` (`?page_size=100` or paginated)
- `GET|PATCH|DELETE /pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/`
- `GET .../milestones/overview/`, `/milestone-dashboard/summary/`, `/milestone-member-capacity/`, `/last-serial-number/`
- `GET .../milestones/{milestoneId}/milestone-attention/`, `/single-overview/`, `/requirement-table/analytics/`, `/statuses/`, `/statuses/{statusId}/tasks/`
- `GET|POST /pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/sprints/` (`/list/` for names)
- `GET|PATCH|DELETE .../sprints/{sprintId}/`
- `POST .../sprints/{sprintId}/change-position/`
- `GET|POST .../sprints/{sprintId}/statuses/`, `/create-status/`, `/sprint-status/`
- `GET .../sprints/{sprintId}/board-view/`, `/board-view/{statusId}/`, `/statuses/{statusId}/tasks/`
- `GET .../milestones/{milestoneId}/requirement-table/`

### 2.5 Tasks, Subtasks, Checklists, Dependencies, Time, Comments, Attachments & Trash
Base task path: `/pms/{unitId}/projects/{projectId}/milestones/{milestoneId}/sprints/{sprintId}/tasks/`
- **My Tasks**: `GET /pms/my-tasks/`
- **Task CRUD & Bulk**: `GET|POST .../tasks/`, `GET|PATCH|DELETE .../tasks/{taskId}/`, `/bulk-create/`, `/bulk-update/`, `/bulk-update-status-sprint/`, `/bulk-delete/`, `/{taskId}/change-position/`, `/{taskId}/move/`, `/{taskId}/restore/`, `/{taskId}/subtask-list-view/`
- **Task Details**:
  - `.../tasks/{taskId}/activity/`
  - `.../tasks/{taskId}/checklist/` & `/{itemId}/`
  - `.../tasks/{taskId}/dependencies/` & `/{dependencyId}/`
  - `.../tasks/{taskId}/tracktime/` & `/{entryId}/`
  - `.../tasks/{taskId}/comments/` & `/{commentId}/`, `.../tasks/{taskId}/mentionable-users/`
  - `.../tasks/{taskId}/attachments/` & `/bulk/` (also on milestone & sprint levels)
- **Trash**: `GET /pms/trash/`, `POST /pms/trash/{taskId}/restore/`

### 2.6 SBU Boards (Kanban) (`boards.ts`, `comment-reactions.ts`)
- `GET|POST /business-unit/{unitId}/sbu-boards/`, `GET|PATCH|DELETE .../sbu-boards/{boardId}/`, `/members/`
- `GET .../sbu-boards/overview/stats/`, `/overview/boards/`, `/overview/tasks/`
- `GET|POST /business-unit/{unitId}/{boardId}/columns/`, `GET|PUT|PATCH|DELETE .../columns/{columnId}/`
- `GET|POST /business-unit/{unitId}/{boardId}/columns/{columnId}/tasks/`, `GET .../tasks/{taskId}/`, `PATCH|POST .../update_task/`, `DELETE .../delete/`
- `GET /pms/{unitId}/members/`
- `POST /pms/{unitId}/boards/{boardId}/tasks/{taskId}/comments/{commentId}/reactions/`

### 2.7 Blockers, Hours & Billing (`blockers.ts`, `hours.ts`)
- **Blockers**: `GET|POST /pms/{unitId}/blockers/`, `/counts/`, `/{blockerId}/`, `/{blockerId}/{actionKind}/`
- **Hours**: `GET /pms/{unitId}/hours/summary/`, `/milestones/`, `/entries/`, `/filter-options/`, `/breakdown/`, `/billing/queues/`, `/entries/export/`
- **Hours Actions**: `POST .../entries/approve/`, `/billability/`, `/return/`, `/invoice/`

### 2.8 Communication (Live Channels) & Slack (`communication-live/`, `slack/`)
- **Channels**: `GET|POST /communications/projects/{projectId}/channels/`, `GET|PATCH|DELETE .../{channelId}/`, `GET|POST|DELETE .../{channelId}/members/`
- **Messages**: `GET|POST /communications/channels/{channelId}/messages/`, `/children/{parentId}/`, `/files/`, `/files/delete/`
- **Slack (`group-messaging`)**: `/group-messaging/projects/`, `/connections/`, `/slack/install/`, `/conversations/{channelId}/members/`, `/messages/`, `/mentions/`, `/people/`, `/outbox/`

### 2.9 Notifications, Favorites & Search (`notifications.ts`, `favorites.ts`, `search.ts`)
- **Notifications**: `GET /pms/notifications/`, `/unseen_count/`, `POST /mark_all_read/`, `POST /{id}/mark_read/`
- **Preferences**: `GET /pms/notification-preferences/preferences/`, `PATCH /{id}/`, `POST /bulk-update/`
- **Favorites**: `GET /pms/favorites/`, `POST /toggle/`, `PATCH|DELETE /{id}/`, `POST /{id}/move/`
- **Search**: `GET /pms/task-search/`, `/pms/global-search/`, `/pms/search/`

### 2.10 Product Workspace, Vault, Playbooks, Quality & Admin
- **Features & Visuals**: `/pms/{unitId}/projects/{projectId}/features/`, `.../miro-boards/`, `.../sprints/{sprintId}/screen-sketches/`
- **Product Docs & Planning**: `project-briefs/`, `discovery-logs/`, `competitors/`, `competitor-researches/`, `pms-meetings/` (+ `generate-summary/`, `key-points/`), `documents/` (+ `bulk-upload/`), `tags/`, `docs/` + `pages/` + `versions/`
- **Exports**: `/business-unit/{unitId}/projects/export/`, `/export/history/`, `/regenerate/`
- **Vault (Credentials)**: `/pms/{unitId}/credentials/` (+ `/{id}/reveal/`), `/pms/{unitId}/credential-categories/`
- **Guidance / Playbooks**: `/pms/{unitId}/playbooks/` (+ `restore/`, `mark-read/`, `comments/`, `attachments/bulk/`, `links/bulk/`)
- **Activity Logs & Settings**: `/business-unit/{unitId}/activity-logs/`, `/attachment-label/`, `/notification-settings/`
- **Quality Coach**: `/quality-coach/units/{unitId}/products/{projectId}/audits/`, `/findings/`, `/rulebooks/`
- **MCP Admin**: `/pms-mcp/admin/` (web/admin-oriented; low priority for mobile)

### 2.11 WebSockets (Django Channels)
1. `wss://{HOST}/ws/notifications/?token={accessToken}`
2. `wss://{HOST}/ws/tasks/{taskId}/?token={accessToken}`
3. `wss://{HOST}/ws/communication/?token={accessToken}` (events: `user.status`, `user.typing`, `ack`, `message.created`, `message.updated`, `message.deleted`, `message.liked`, `message.like.removed`, `read`, `channel.added`, `channel.revoked`, `member.added`, `member.remove`)
4. `wss://{HOST}/ws/group-messaging/?token={accessToken}`

---

## 3. What Needs to Be Done + Mobile Best Practices

### 3.1 Core Infrastructure Upgrades (Do First)
1. **Upgrade `src/lib/api/client.ts` (Transport Layer)**:
   - Add **single-flight 401 token refresh** (`inFlightRefresh` promise lock) just like `pms-frontend/src/lib/api/http-client.ts`, calling `POST /authentication/token/refresh/` and retrying the failed request once (`_retried` guard). On refresh failure, trigger `signOut()` in `use-auth-store`.
   - Enhance `ApiError` with a `fieldErrors: Record<string, string[]> | null` parser for DRF `{ field: ["msg"] }`, `{ detail }`, `{ error }`, and bulk array errors `[{}, { field: [...] }]`.
   - Support React Native `FormData` file uploads (`{ uri, name, type }` objects) cleanly without setting manual `Content-Type` boundary.
   - Keep `AbortSignal` cancellation on unmount, workspace switch, and sign-out.
2. **Adopt `@tanstack/react-query` v5**:
   - Keep **Zustand** strictly for client/UI/session state (`use-auth-store`, `use-theme-store`, active filters/selected project).
   - Use **TanStack Query** for all server state: caching, background refetch, `useInfiniteQuery` for DRF `{ count, next, previous, results }` pagination, optimistic updates (task status toggle, reactions), and hierarchical invalidation via a ported `src/lib/api/query-keys.ts` (`qk`).
   - Wire React Native `AppState` (`focusManager`) and `@react-native-community/netinfo` (`onlineManager`) so queries pause in background and auto-refetch when connectivity returns.
3. **Pagination Strategy (Mobile-First)**:
   - Avoid `collectPages()` (20-page eager fetch) on large lists on mobile to save battery/bandwidth; use `useInfiniteQuery` + `FlatList`/`FlashList` `onEndReached` for tasks, comments, activity logs, notifications, and messages.
   - Use `collectPages()` (with cap) only for small lookup lists (unit roles, project statuses, attachment labels).
4. **WebSocket Lifecycle on Mobile**:
   - Build a shared `createReconnectingSocket()` utility that:
     - Connects only when `AppState.currentState === "active"` and `accessToken` is present.
     - Closes gracefully when app goes to `background` and reconnects on `active` (re-reading the freshest `accessToken`).
     - Uses exponential backoff with jitter (e.g., 2s → 4s → 8s → max 30s) instead of fixed 3s spam on poor mobile networks.
5. **Security & Storage**:
   - Keep tokens in `expo-secure-store` (already done in `auth-storage.ts`).
   - Clear **both** `SecureStore` and `queryClient.clear()` on `signOut()` or workspace switch so tenant data never leaks across accounts/units.
   - For Credential Vault (`revealCredential`), mask values by default, use `secureTextEntry` / tap-to-reveal with auto-hide timer, and never log revealed secrets.
6. **File Uploads & Downloads**:
   - Use `expo-document-picker` / `expo-image-picker` for task/comment/channel attachments, and `expo-file-system` + `expo-sharing` (or `expo-web-browser`) for downloading/viewing attachments & exports.
7. **Swagger Contract Discipline**:
   - Keep using `pms-mobile-app/docs/api/endpoints.md` and `schema.swagger.json` as the contract reference, and run `npm run verify` (`api:check`, `lint`, `typecheck`, `expo install --check`, `jest`) at every milestone.

---

## 4. Full System Workflow to Build the Mobile App

Follow this **7-Phase End-to-End Workflow** to build the entire mobile app systematically without breaking existing tests or UI rules.

```text
Phase 0: Core Infra (TanStack Query + 401 Refresh + DRF Errors + WS Manager)
   │
   ▼
Phase 1: Foundation (Auth Polish + Business Units + Projects + Unit Dashboard)
   │
   ▼
Phase 2: Daily Core Work (My Tasks + Milestones + Sprints + Task Detail + Time/Comments)
   │
   ▼
Phase 3: Kanban & Blockers (SBU Boards + Columns + Board Tasks + Blockers)
   │
   ▼
Phase 4: Real-Time Collaboration (Notifications + Inbox + Live Channels + WS)
   │
   ▼
Phase 5: Management & Operations (Hours/Billing + Members/Roles + Favorites + Search)
   │
   ▼
Phase 6: Product & Knowledge Modules (Features, Briefs, Meetings, Docs, Vault, Playbooks, Quality)
   │
   ▼
Phase 7: Offline/Perf Polish + Native Acceptance Matrix + EAS Build & Release
```

### Phase 0 — Core API & State Foundation
- **Goal**: Prepare the transport, caching, and real-time plumbing.
- **Tasks**:
  1. Install `@tanstack/react-query` (via `npx expo install` / `npm`) and wrap `src/app/_layout.tsx` in `QueryClientProvider`.
  2. Add 401 single-flight refresh + `fieldErrors` parsing to `src/lib/api/client.ts`.
  3. Create `src/lib/api/types/` (shared DRF pagination `PaginatedResponse<T>`, `HrValidationErrors`, common user/status/priority types).
  4. Create `src/lib/api/pagination.ts` (`getNextOffset`, `collectPages`) and `src/lib/api/query-keys.ts` (`qk`).
  5. Create `src/lib/ws/socket-client.ts` (AppState-aware reconnecting WebSocket helper).
- **Done Gate**: Unit tests for 401 refresh, DRF error parsing, and `npm run verify` pass.

### Phase 1 — Workspace & Project Context
- **Goal**: Replace demo workspace/home data with real Business Unit & Project APIs.
- **Endpoints**: `/business-unit/`, `/business-unit/me/`, `/business-unit/{id}/projects/`, `/business-unit/{id}/dashboard/`, `/business-unit/{id}/statuses/`.
- **Screens**:
  - Update `src/app/(app)/home.tsx` with real unit KPIs, recent projects, and pull-to-refresh.
  - Add Project selector / Project detail route `src/app/(app)/projects/[projectId]/index.tsx`.
  - Update `account.tsx` with real `/business-unit/me/` profile + sign-out cache clear.
- **Done Gate**: Home & Account render live data; workspace switch clears & refetches queries.

### Phase 2 — Core PMS: My Tasks, Milestones, Sprints & Task Detail
- **Goal**: Complete the primary daily productivity loop for developers/PMs/clients.
- **Endpoints**: `/pms/my-tasks/`, `/milestones/`, `/sprints/`, `/tasks/`, `/checklist/`, `/dependencies/`, `/tracktime/`, `/comments/`, `/attachments/`, `/activity/`, `/ws/tasks/{taskId}/`.
- **Screens**:
  - Replace `use-work-store.ts` demo tasks in `my-work.tsx` with `useMyTasks()` + status/priority filters.
  - Replace demo milestones in `milestones.tsx` with real project milestones → sprint list → sprint tasks.
  - Build Task Detail screen (`tasks/[taskId].tsx`) with tabs/sections: Overview, Subtasks, Checklist, Comments (with @mentions & attachments), Time Tracking, Dependencies, Activity + live `/ws/tasks/{taskId}/` updates.
  - Wire `create-task-dialog.tsx` to `POST .../tasks/` with DRF field validation.
- **Done Gate**: Full task CRUD, status change, time logging, commenting, and file attachment upload work end-to-end.

### Phase 3 — SBU Boards (Kanban) & Blockers
- **Goal**: Support board-based workflows and blocker resolution on mobile.
- **Endpoints**: `/business-unit/{unitId}/sbu-boards/*`, `/columns/*`, `/tasks/*`, `/pms/{unitId}/blockers/*`.
- **Screens**:
  - Boards overview + horizontal/swipeable column Kanban view (mobile-friendly column pager instead of wide desktop drag-and-drop, plus move-to-column action sheet).
  - Blockers list (filtered by status/severity) + Report Blocker form + Blocker detail/action sheet.

### Phase 4 — Real-Time Notifications, Live Channels & Slack
- **Goal**: Real-time team communication and notification center.
- **Endpoints**: `/pms/notifications/*`, `/pms/notification-preferences/*`, `/communications/*`, `/group-messaging/*`, `/ws/notifications/`, `/ws/communication/`, `/ws/group-messaging/`.
- **Screens**:
  - Upgrade `inbox.tsx` to real `/pms/notifications/` with unread badge, mark-read, mark-all-read, and deep-linking to tasks/channels.
  - Add Project Channels list + Channel Chat screen (infinite scroll up for history, typing indicator, presence, likes/reactions, thread replies, file upload).
  - Add Notification Preferences screen under `account.tsx`.

### Phase 5 — Hours/Billing, Members/Roles, Global Search & Favorites
- **Goal**: Management, time review, and quick navigation.
- **Endpoints**: `/pms/{unitId}/hours/*`, `/memberships/`, `/roles/`, `/project-members/`, `/client-memberships/`, `/pms/favorites/*`, `/pms/global-search/`, `/pms/search/`.
- **Screens**:
  - Global Search modal/screen accessible from `AppHeader`.
  - Favorites drawer/section for pinned projects/milestones/tasks.
  - Hours & Billing summary + entry approval/return actions (permission-gated via `myUnitPermissions`).
  - Team Members & Roles view (read + invite/assign where permitted).

### Phase 6 — Extended Product & Knowledge Modules
- **Goal**: Parity with remaining `pms-frontend` workspace tools (prioritized by mobile usefulness).
- **Modules**:
  1. **Meetings & AI Summary**: `/pms-meetings/` (view notes, key points, trigger summary).
  2. **Project Briefs, Features & Discovery Logs**: `/features/`, `/project-briefs/`, `/discovery-logs/`, `/competitors/`.
  3. **Docs / Wiki & Documents**: `/docs/` (mobile-friendly Markdown/block reader, document preview/download).
  4. **Credential Vault**: `/credentials/` (tap-to-reveal + copy-to-clipboard with auto-clear).
  5. **Guidance / Playbooks, Activity Logs, Trash & Quality Coach**: `/playbooks/`, `/activity-logs/`, `/trash/`, `/quality-coach/`.

### Phase 7 — Verification, Native Acceptance & Release
- **Per-Feature Checklist**:
  1. Check `docs/api/endpoints.md` + `schema.swagger.json` for exact method, path, params, and status codes.
  2. Implement `src/lib/api/<domain>.ts` + `src/lib/api/hooks/use-<domain>.ts` + `qk` entries.
  3. Add Jest transport & hook tests (success, 400 validation, 401 refresh, 403/404, offline/timeout/cancel, workspace-switch cancellation).
  4. Run `npm run verify` (`api:check`, `lint`, `typecheck`, `expo install --check`, `test`).
  5. Run native acceptance checks from `docs/testing.md` (Android & iOS simulator/device: dark/light cold start, safe areas, keyboard avoiding on forms/chat, background/resume WS reconnect).
  6. Build & distribute via `eas build` / `eas update`.
