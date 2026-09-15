# Requirements — PaHoy Frontend `/v1` API Migration

- **Feature id:** `pahoy-front-v1-migration`
- **Repo:** `pahoy-front` (React 19 + Vite + Capacitor)
- **Target API:** `pahoy-backend` **`/v1`** (Express modular monolith + Socket.IO gateway)
- **Sources of truth (backend):**
  1. `pahoy-backend/docs/openapi.json` — exact request/response shapes (generated from Zod).
  2. `pahoy-backend/docs/frontend-integration.md` — narrative + migration mapping.
  3. `pahoy-backend/docs/adr/` — rationale (ADR 0002, 0003, 0004, 0005, 0006).
- **Status:** Approved — OQ decisions recorded 2026-09-15; ready to execute Phase 0.

---

## 1. Why

The backend was rewritten from Django/DRF to Node/TypeScript and **dropped DRF
compatibility** (ADR 0005). Every request path, field name, auth header,
pagination envelope, error shape, enum value, money type, upload flow, and
concurrency/idempotency semantic the current frontend relies on has changed.
The app currently sends `Authorization: Token …` to `/api/...` and will fail
against the new backend on essentially every screen.

Goal: make the existing frontend shippable against `/v1` **without a redesign** —
same screens, same flows, adapted transport, data model, and lifecycle rules.

---

## 2. Scope

### In scope
- Transport layer rewrite (`/v1`, `Bearer`, JSON, `{data,meta}`, error envelope).
- Access + rotating refresh token model with single-flight auto-refresh.
- Login 2FA interrupt (`requires2fa` → TOTP verify / recovery code).
- TOTP **settings** UI: setup (secret + `otpauthUrl` QR), confirm (recovery codes shown once),
  disable (`password`+`code`), regenerate recovery codes (`password`).
- Account actions: logout, change-email, change-password, delete-account.
- Profile read/update (onboarding + edit) with OCC and presigned media.
- Location update with OCC and `[longitude, latitude]` representation.
- Gigs: list/search/retrieve/my-gigs, create, update, toggle-active, delete.
- Contracts: list, retrieve, create, accept (+idempotency), update/delete.
- Reviews: list (read) and adapt UI to the new response shape.
- Chat: rooms list, room create, cursor messages, send message (REST + Socket.IO).
- Socket.IO realtime for messages, typing, presence.
- English enums, money-as-string, camelCase everywhere.
- PWA/service-worker runtime cache migration (`/api` → `/v1`).
- Removal of legacy adapters (snake_case maps, GeoJSON parser, multipart upload).
- Test + typecheck + lint + Android (Capacitor) build verification.

### Out of scope (deferred, may be scheduled later)
- New backend features the frontend never used: `skills/*`, `talents/search`,
  `gigs/list`, `reviews/my-reviews`-driven screens.
- Backend contract changes (this feature adapts the frontend only).
- Visual redesign; only adjustments forced by data that no longer exists.

---

## 3. Glossary / contract deltas

| Concept | Legacy (frontend today) | Required now |
| --- | --- | --- |
| Base path | `/api/...` with trailing slash | `/v1/...` no trailing slash |
| Auth header | `Authorization: Token <t>` | `Authorization: Bearer <accessToken>` |
| Session | one long-lived token | access (~15m) + rotating refresh (~7d) |
| Params | `snake_case` path/query | `camelCase`; `:skillId`-style |
| Fields | `snake_case` | `camelCase` |
| Lists | `{count,next,previous,results}` | `{data, meta:{page,pageSize,total,totalPages}}` |
| Chat history | page number, `after_id` | cursor `{data, meta:{nextCursor}}`, `?afterId=` |
| Errors | `{detail}` / `{field:[..]}` | `{error:{code,message,details?,currentVersion?,requestId?}}` |
| Concurrency | none | `ETag` on read, `If-Match` on write (428/412) |
| Idempotency | none | `Idempotency-Key`; `messageId` for messages |
| Money | number | string |
| Location | GeoJSON | `[longitude, latitude] \| null` |
| Enums | Spanish | English |
| Media | `multipart/form-data` | presign → PUT → send `key` |

---

## 4. Requirements (user stories + acceptance criteria)

### R1 — Transport layer (`/v1`)
**As a** frontend, **I want** a single API client that speaks the `/v1` contract
**so that** all feature code is uniform.

- AC1.1 Every request targets `${API_BASE}/v1` (configurable) with no trailing slash.
- AC1.2 Authenticated requests send `Authorization: Bearer <accessToken>`.
- AC1.3 JSON responses are parsed as T; `204` returns `undefined`.
- AC1.4 Collection responses expose `data` + `meta`; the client must not assume `results`.
- AC1.5 Non-2xx responses throw a typed error carrying `status`, `code`,
  `message`, optional `details`, `currentVersion`, and `requestId`.
- AC1.6 On `401`, the client refreshes once and retries the original request
  exactly once; if refresh fails, the session is cleared and the user is routed to login.
- AC1.7 The client can attach `If-Match` and `Idempotency-Key` headers per request.
- AC1.8 The client surfaces `requestId` on unexpected errors (for bug reports).

### R2 — Session & token model
**As a** user, **I want** my session to persist and rotate safely.

- AC2.1 Login/register store both `accessToken` and `refreshToken` and the `user`.
- AC2.2 The newest `refreshToken` is always persisted after every refresh (rotation).
- AC2.3 Concurrent refreshes (multiple tabs/requests) are de-duplicated into one in-flight refresh.
- AC2.4 A failed refresh (401 / family revoked) clears all tokens and routes to login as "session ended".
- AC2.5 Logout sends `{ refreshToken }` to `/v1/auth/logout`, then clears local session even if the call fails.
- AC2.6 `validateToken`/restore-session uses `/v1/auth/user` and the Bearer flow.

### R3 — Login 2FA interrupt
**As a** user with TOTP enabled, **I want** to complete login with a code.

- AC3.1 When login returns `{requires2fa:true, tempToken}`, the app shows a code step.
- AC3.2 The code step calls `/v1/auth/totp/verify` with `{tempToken, code}` or `{tempToken, recoveryCode}`.
- AC3.3 Success stores tokens and proceeds to `/home`; failure shows an inline error and allows retry.
- AC3.4 `tempToken` is never stored as a Bearer token and is never used for API calls.
- AC3.5 Settings entry shows the current 2FA status and is reachable from profile settings.
- AC3.6 Setup calls `/v1/auth/totp/setup` → `{secret, otpauthUrl}`; renders a QR plus a manual
  key; no server state changes until confirm.
- AC3.7 Confirm calls `/v1/auth/totp/confirm {code}` → `{recoveryCodes}`; codes are shown
  exactly once with copy/download and an "I saved them" gate before leaving.
- AC3.8 Disable calls `/v1/auth/totp/disable {password, code}` and returns to the settings list.
- AC3.9 Regenerate recovery calls `/v1/auth/totp/recovery {password}`; new codes shown once and
  the old set is invalidated.

### R4 — Account management
- AC4.1 Change email posts `{password,newEmail,newEmailConfirm}` to `/v1/auth/change-email`; 409 for taken.
- AC4.2 Change password posts `{currentPassword,newPassword,newPasswordConfirm}`; on success the
  user is informed that **all sessions were revoked** and must log in again.
- AC4.3 Delete account is `POST /v1/auth/delete-account` with `{password}` (not `DELETE`, not unauthenticated body-less).
- AC4.4 All field-level `error.details` map to the correct form fields.

### R5 — Profile (read, onboarding, edit) with OCC + media
- AC5.1 Profile retrieve uses `/v1/profile/retrieve`; the app reads `onboardingComplete`
  (server-derived) instead of sending it.
- AC5.2 First profile update requires `firstName,lastName,birthDate,documentId`
  (`birthDate` as `YYYY-MM-DD`) per backend onboarding rule.
- AC5.3 Every profile update sends `If-Match` with the version last read.
- AC5.4 On `412` the app re-fetches, re-applies the user's edit, and retries (or prompts).
- AC5.5 On `428` the app recovers by re-fetching the version and retrying.
- AC5.6 Profile picture upload uses presign → direct `PUT` → send `key` as `profilePic`;
  a 204/empty body is not expected (update returns the Profile).
- AC5.7 Onboarding gate (`RequireOnboarding`) reads `onboardingComplete` from ProfileResponse.

### R6 — Location with OCC
- AC6.1 `PATCH /v1/auth/update-location` sends `{latitude,longitude}` **and** `If-Match`.
- AC6.2 The app reads location as `[longitude, latitude]` and updates from the returned `User`.
- AC6.3 The stored `User.version` is refreshed after a successful update for subsequent writes.
- AC6.4 Geolocation permission/position errors keep the current graceful messages.

### R7 — Gigs
- AC7.1 Gigs are read from `/v1/gigs/search` (geo: `latitude`,`longitude`,`radiusMeters`,`text`),
  `/v1/gigs/retrieve/:gigId`, `/v1/gigs/my-gigs?isActive=`, `/v1/gigs/list?talent=`.
- AC7.2 Lists consume `{data,meta}`; `my-gigs` count comes from `meta.total`.
- AC7.3 Create/update send **JSON** (no multipart), `price` as string, `priceType` `Fixed|Hourly`,
  images as uploaded keys (`gigFrontImg`,`gigSecondImg`,`gigThirdImg`).
- AC7.4 Updates send `If-Match`; the app keeps the gig `version` from reads and updates it from write responses.
- AC7.5 Toggle-active is an OCC update via `/v1/gigs/update/:gigId` with `{isActive}` + `If-Match`.
- AC7.6 The "legacy typo" `gigSecondImg` (not `gig_secong_img`) is used everywhere.
- AC7.7 The distance filter maps to `radiusMeters` (`km × 1000`); search text maps to `text`.
- AC7.8 Delete gig (if exposed in UI) sends `If-Match` and expects 204.

### R8 — Contracts
- AC8.1 Contract create sends `{gig, price?, priceType?}` (price as string) with `Idempotency-Key`.
- AC8.2 Accept sends `If-Match` + `Idempotency-Key`; a fresh key per user action; retries reuse it.
- AC8.3 Accept handles `409`/`412` (someone else claimed/changed) by refetching and informing the user.
- AC8.4 List reads enriched items (`gigName`,`gigFrontImage`,`counterpartyName`,
  `counterpartyVerified`,`counterpartyProfilePic`) from `/v1/contracts/list`.
- AC8.5 Retrieve returns the plain contract (no `client_username`/`talent_username`).
- AC8.6 Status enum is English: `Proposal|Active|Concluded|Confirmed|Dispute|Canceled`.
- AC8.7 The contract-proposal chat message includes the `contract` id and a fresh `messageId`.

### R9 — Reviews
- AC9.1 Reviews list reads `{data,meta}` with camelCase fields (`clientReview`,
  `clientSatisfaction`, `talentReview`, `talentSatisfaction`, `contractId`).
- AC9.2 The UI no longer relies on author names (not returned) — see OQ-F4.
- AC9.3 Review dates use `createdAt`; ratings use `clientSatisfaction` for gig average.

### R10 — Chat (REST)
- AC10.1 `GET /v1/chat/rooms` consumes `{data,meta}`; rooms are minimal
  (`id,name,gigId,clientUserId,isActive,createdAt,updatedAt`).
- AC10.2 The UI derives counterparty/gig context from `gigId` + `/v1/gigs/retrieve/:gigId`
  (or drops data that no longer exists — OQ-F1).
- AC10.3 Room create posts `{gig}` with `Idempotency-Key`; repeats return 200 with the same room.
- AC10.4 Messages use the cursor: initial `GET .../messages` (newest-first), older pages via
  `?afterId=<oldestId>&pageSize=`, `meta.nextCursor:null` = no more history.
- AC10.5 Send posts `{content, contract?, attachment?, messageId?}` with `Idempotency-Key` and a
  client `messageId` UUID for at-least-once safety.
- AC10.6 `attachment` is a presigned `key` (`scope:"message"`), not a File.

### R11 — Realtime (Socket.IO)
- AC11.1 The app connects to the gateway with `auth:{token: accessToken}` and `transports:["websocket"]`.
- AC11.2 On `connect_error` (expired/invalid/missing/temp token) the app refreshes over REST and reconnects.
- AC11.3 Client→server: `room:join`, `room:leave`, `message:send`, `typing:start`, `typing:stop` (ack-based).
- AC11.4 Server→client: `message:new` (stored Message), `typing:start|stop`, `presence:update`.
- AC11.5 REST and socket sends share the store; a REST send also fans out as `message:new`.
- AC11.6 Polling is retired once realtime is active.

### R12 — Media upload (presigned)
- AC12.1 `POST /v1/media/presign {contentType, scope}` returns `{url,key,headers}`.
- AC12.2 The app `PUT`s the bytes to `url` with exactly the returned `headers` and **no** Authorization.
- AC12.3 The resource payload sends the returned `key`.
- AC12.4 Disallowed types / oversized files produce a clear UI error.
- AC12.5 Cropping/dimension validation in the existing image flows is preserved.

### R13 — Cleanup & platform
- AC13.1 No `/api/` path, `Authorization: Token`, `snake_case` field, Spanish enum,
  `{results}`, GeoJSON, or multipart upload remains in `src/`.
- AC13.2 The service worker caches `/v1` reads only; auth/mutation/socket traffic is never cached.
- AC13.3 `VITE_API_URL` semantics and a new gateway URL are documented and used consistently.
- AC13.4 `npm run build` (tsc), `npm run test`, and Capacitor sync/build succeed.
- AC13.5 Manual smoke passes against a running backend for every screen.

---

## 5. Assumptions

1. The backend is reachable at a base URL configurable via env; `/v1` is appended by the client.
2. The Socket.IO gateway runs on a separate origin/configurable URL.
3. Existing UI copy, layout, and navigation remain; only data/transport/lifecycle change.
4. `localStorage` remains the session store (web + Capacitor WebView) unless OQ-F8 changes that.
5. The frontend never computes money with floats; prices are strings formatted for display.
6. Reviews are created by the backend contract lifecycle; there is no create route to call.
7. No new backend work is assumed; gaps are handled frontend-side or raised as open questions.
8. Development and smoke tests target a **local** backend (`pnpm dev`, API `:4000`, gateway
   `:4001`); production `api.pahoy.online` is not used for migration work.

---

## 6. Decisions (resolved 2026-09-15)

| # | Decision |
| --- | --- |
| OQ-F1 | Chat list shows `room.name` (gig name) + counterparty resolved from `/v1/gigs/retrieve` `talentInfo` (cached per gig). Last-message preview is **dropped**. |
| OQ-F2 | Implement Socket.IO realtime in this migration (T18–T20); keep REST send as fallback. |
| OQ-F3 | **Full TOTP settings UI in scope**: setup/confirm/disable/recovery, reachable from profile settings. |
| OQ-F4 | Drop rating/`isVerified` elements; use `Profile.kycVerified` where useful; show generic "Cliente"/"Talento" for review authors. |
| OQ-F6 | `VITE_API_URL` = origin (client appends `/v1`); `VITE_SOCKET_URL` = gateway origin; optional `VITE_API_PREFIX` default `/v1`. Local dev targets `:4000`/`:4001`. |
| Backend | Development + smoke against **local** backend (`pnpm dev`, API `:4000`, gateway `:4001`). |

## 6a. Remaining minor questions (non-blocking)

| # | Question | Default |
| --- | --- | --- |
| OQ-F5 | Add screens for unused endpoints (skills, talents search, gigs/list)? | Out of scope for parity; schedule later. |
| OQ-F7 | Delete-gig and contract cancel/update endpoints — are they in the UI yet? | Migrate only what is currently surfaced; keep helpers ready. |
| OQ-F8 | Refresh token storage: `localStorage` vs Capacitor Secure Storage? | Keep `localStorage` for parity; note follow-up hardening. |
| OQ-F9 | **Backend gap:** no endpoint/field reports whether TOTP is currently enabled (`UserResponse` has no `totpEnabled`). | Track a local `totpEnabled` hint persisted after `confirm`/`disable`; confirm with backend if a status field can be added. Settings actions remain safe without it. |
| OQ-F10 | **Backend/deployment gap:** stored media keys have no read URL (PUT-only presign, private bucket). | Add a GET/download presign or expose read via CDN/ingress (`S3_PUBLIC_ENDPOINT`); until then the UI cannot display persisted `profilePic`/gig images. |

---

## 7. Edge cases to cover

- 401 during parallel requests → exactly one refresh, then all retry once.
- Refresh family revocation → full logout, no retry loop.
- `If-Match` missing (`428`) and stale (`412`) on every versioned write.
- Idempotent retry: same `Idempotency-Key` + same body replays; different body → 409 surfaced.
- Duplicate chat send via socket/REST with same `messageId` → single stored message.
- Cursor pagination: empty history, `nextCursor:null`, duplicate `afterId` anchors.
- Empty/`null` location, missing profile picture, missing gig images.
- Money input boundaries (0.01–999,999,999.99) and string formatting without float drift.
- Offline/timeouts: send retries reuse keys; optimistic gig toggle reverts on failure.
- Enum values arriving in English must map to existing Spanish UI labels.
- Legacy deep links / routes must keep working after data model changes.
