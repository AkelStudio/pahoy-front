# Plan — Migrate `pahoy-front` to the new `pahoy-backend` `/v1` API

## Objective

Update the existing `pahoy-front` app (React 19 + Vite + Capacitor) so it works
against the rewritten backend contract: `/v1`, `Bearer` access + rotating refresh,
camelCase, `{data, meta}`, English enums, money-as-string, `[lon, lat]` location,
`ETag`/`If-Match`, `Idempotency-Key`, presigned media, and Socket.IO realtime.
Same screens and flows — no visual redesign.

Authoritative docs: `pahoy-backend/docs/frontend-integration.md`,
`pahoy-backend/docs/openapi.json`, `pahoy-backend/docs/adr/`.

Detailed specs live alongside this plan:

- `.kilo/specs/pahoy-front-v1-migration/requirements.md`
- `.kilo/specs/pahoy-front-v1-migration/design.md`
- `.kilo/specs/pahoy-front-v1-migration/tasks.md`

## Why the whole app breaks today

| Area | Legacy (current frontend) | Required (`/v1`) |
| --- | --- | --- |
| Path | `/api/...` + trailing slash | `/v1/...` no trailing slash |
| Auth | `Authorization: Token <t>` | `Authorization: Bearer <access>` |
| Session | one long-lived token | access ~15m + rotating refresh ~7d |
| Fields | `snake_case` | `camelCase` |
| Lists | `{count,next,previous,results}` | `{data, meta}` |
| Chat history | page number | cursor `afterId`/`nextCursor` |
| Errors | `{detail}` | `{error:{code,message,details?,currentVersion?,requestId?}}` |
| Writes | none | `If-Match` (428/412), `Idempotency-Key` |
| Money | number | string |
| Location | GeoJSON | `[longitude, latitude]` |
| Enums | Spanish | English |
| Media | multipart | presign → PUT → send `key` |
| Realtime | none | Socket.IO gateway |

Removed response data to plan around: `ChatRoom` (no participants / last_message),
`Contract` (no client/talent usernames), `Review` (no author names), and
`GigRetrieve.talentInfo` (no rating / isVerified).

## Phases

### Phase 0 — Foundations (T01–T03)
- **T01 Config/env/deps:** `VITE_API_URL` origin (+ client appends `/v1`),
  `VITE_SOCKET_URL`, add `socket.io-client`, migrate PWA `runtimeCaching` from
  `/api/` to `/v1` reads only, README env docs.
- **T02 Session store:** access + refresh in `localStorage`, single-flight
  `refreshAccess()` with rotation persistence, `clearSession()`.
- **T03 Transport:** rewrite `utils/api.ts` to `/v1` (Bearer, JSON, `{data,meta}`,
  204, `If-Match`, `Idempotency-Key`, 401→refresh once→retry), typed `ApiError`
  with `fieldErrors` getter; keep deprecated `apiMultipart`/`validateToken` shims
  (removed in T22); add `uploadFile` + id helpers.

### Phase 1 — Auth & account (T04–T07, T05B)
- **T04** Login/signup on `{accessToken,refreshToken,user}`; guards use Bearer session.
- **T05** 2FA interrupt: `requires2fa`/`tempToken` → `/auth/totp/verify` (code or recovery).
- **T05B** TOTP **settings UI** (in scope): setup QR + secret, one-time recovery codes,
  disable, regenerate; local `totpEnabled` hint (no status read endpoint — OQ-F9).
- **T06** Change email (camelCase), change password (revokes all → re-login),
  delete account (`POST {password}`), logout (`POST {refreshToken}`).
- **T07** `PATCH /auth/update-location` with required `If-Match`;
  body `{latitude,longitude}`; refresh `User.version`; 412/428 re-read + retry.

### Phase 2 — Types & reads (T08–T12)
- **T08** camelCase type models + `utils/enums.ts` (English→Spanish labels) + `utils/money.ts`.
- **T09** Home/profile reads: `profilePic`, `gigCount`, `onboardingComplete`, location tuple.
- **T10** Gigs reads: envelope, `text`/`radiusMeters`, `my-gigs?isActive=`, capture `version`.
- **T11** Chat rooms list: minimal room; counterparty from gig `talentInfo`; drop last_message.
- **T12** Reviews list camelCase; rework review card (no author names).

### Phase 3 — Writes (T13–T17)
- **T13** Presigned media for profile pic, gig images, message attachments.
- **T14** Profile onboarding/edit: JSON + `If-Match`; first update requires
  `firstName,lastName,birthDate,documentId`; handle 412/428.
- **T15** Gig create/update: JSON, price string, `Fixed|Hourly`, image keys, OCC.
- **T16** Gig active toggle: OCC with per-gig version.
- **T17** Contract create/accept: `Idempotency-Key`, accept also `If-Match`,
  message with `messageId`, surface 409/412 by refetching.

### Phase 4 — Realtime & chat (T18–T21)
- **T18** Socket.IO singleton: `auth:{token}`, websocket-only, refresh + reconnect
  on `connect_error`, disconnect on logout.
- **T19** `use-chat-messages`: cursor history (`afterId`/`nextCursor`), dedupe map,
  socket send with REST fallback, remove polling.
- **T20** Chat conversation wiring: `senderId`, typing, presence, contract card.
- **T21** Contracts list/detail: enriched `counterparty*` items, username-less detail,
  English statuses/timeline.

### Phase 5 — Cleanup & verification (T22–T24)
- **T22** Remove all legacy adapters: no `/api`, `Token`, snake_case, Spanish enums,
  GeoJSON, or multipart left in `src/`.
- **T23** Update test suite to `/v1` and new shapes; add `api`/`auth`/`money` tests.
- **T24** `npm run build` + `npm run cap:sync`/`cap:build`, full manual smoke against
  the running backend, verify PWA cache, update README.

## Decisions (resolved 2026-09-15)

- **OQ-F1** Chat list: gig name + counterparty from `talentInfo` (cached); drop last-message preview.
- **OQ-F2** Realtime: Socket.IO now (T18–T20); REST send fallback.
- **OQ-F3** TOTP **settings UI in scope** (T05B); login interrupt + full setup/confirm/disable/recovery.
- **OQ-F4** Drop `rating`/`isVerified`; use `kycVerified`; generic "Cliente/Talento" authors.
- **OQ-F6** `VITE_API_URL` origin + `VITE_SOCKET_URL`; client appends `/v1`.
- **Backend target:** local `pnpm dev` (API `:4000`, gateway `:4001`).
- **OQ-F9 (new gap):** backend has no TOTP-status read → local `totpEnabled` hint only.

## Definition of Ready (before T01)

1. OQ decisions above accepted.
2. Backend running locally with a 2FA-capable test account.
3. `VITE_API_URL` (origin) + `VITE_SOCKET_URL` set for local dev; `socket.io-client` installed in T01.
4. Build-order shims accepted: T03 keeps deprecated `apiMultipart`/`validateToken`
   shims (removed in T22) so each task's `tsc` gate stays green.
5. PWA cache name bumped in **both** `vite.config.ts` and `auth.ts`; session-ended
   routing via a registered callback wired in `main.tsx` (not `window.location`).
6. Stale docs (`src/hooks/USE_CHAT_MESSAGES_IMPLEMENTATION.md`, root `api-spec.json`)
   cleaned in T22/T24.

## Definition of done

- All requirements R1–R13 satisfied; every screen works against `/v1`.
- OCC (428/412), idempotency, rotation, and realtime behavior verified.
- `npm run build`, `npm run test`, and the Capacitor debug build pass.
- Repo-wide audit finds no legacy contract usage.
- Manual smoke checklist passes against the running backend.

## Execution rules

Follow the project's spec-executor workflow: one task at a time, verify each
(typecheck/tests/lint), review + approval after each task, propose a commit
message (Angular Conventional Commits), commit only after approval.
