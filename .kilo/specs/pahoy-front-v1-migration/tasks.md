# Tasks — PaHoy Frontend `/v1` API Migration

- **Feature id:** `pahoy-front-v1-migration`
- **Depends on:** approved `requirements.md` + `design.md`.
- **Execution rules:** one task at a time; verify each (typecheck/tests/lint);
  review + approval after each task; propose a commit message, then commit only
  after approval. OQ-F1/F2/F3/F4/F6 are resolved (see `requirements.md` §6).
- **Prerequisite:** local backend running (`pahoy-backend` `pnpm dev`; API `:4000`,
  gateway `:4001`) with a 2FA-capable test account before T05B/T24.
- **Repo:** `pahoy-front`. All paths relative to `pahoy-front/`.

Legend: **Dep** = prerequisites · **Verify** = required validation before marking done.

---

## Phase 0 — Foundations

### T01 — Config, env, and dependency scaffolding
- **Goal:** Establish `/v1` origin + gateway URL and the realtime dependency.
- **Files:** `.env.example` (new), `src/vite-env.d.ts`, `src/utils/config.ts` (new), `package.json`, `vite.config.ts`, `src/utils/auth.ts`, `README.md`.
- **Steps:**
  1. Add `VITE_SOCKET_URL` to env typing; document `VITE_API_URL` as an origin
     (client appends `/v1`) and strip trailing slash/`/v1` in the client.
  2. Add `socket.io-client` dependency.
  3. Replace PWA `runtimeCaching` `/\/api\/.*/` with a `/v1` read-only pattern;
     bump the cache name in **both** `vite.config.ts` (`cacheName`) and
     `auth.ts` (`clearApiCache`) so stale `/api` entries cannot be served.
  4. Update README env section.
- **Dep:** OQ-F6.
- **Verify:** `npm run build`; dev server boots; no `/api/` left in `vite.config.ts`.

### T02 — Session store + single-flight refresh
- **Goal:** Replace the single-token store with access/refresh + rotation.
- **Files:** `src/utils/auth.ts`.
- **Steps:** implement `pahoy_access_token`/`pahoy_refresh_token` storage,
  `getAccessToken()`, `setSession()`, `clearSession()`, `getRefreshToken()`,
  `refreshAccess()` (module-level `refreshing` promise, `auth:false` on the refresh
  call), and a session-ended callback/hook. Keep `getToken()`/`clearToken()` aliases
  temporarily so the codebase still compiles mid-migration.
- **Dep:** —
- **Verify:** unit tests for rotation persistence + concurrent refresh dedupe.

### T03 — Transport rewrite: `api()` for `/v1`
- **Goal:** One client that speaks the v1 contract.
- **Files:** `src/utils/api.ts`, `src/utils/media.ts` (new), `src/utils/ids.ts` (new).
- **Steps:**
  1. Implement `api<T>(path, opts)` with `/v1` base, `Bearer`, JSON, `{data,meta}`,
     `204`, `If-Match`, `Idempotency-Key`, `401` refresh-once-then-retry.
  2. Rewrite `ApiError` to `{status, code, message, details, currentVersion, requestId}`
     with a `fieldErrors` getter for compatibility.
  3. Mark `apiMultipart` and `validateToken` as deprecated shims (still `/api/*`, so
     they fail loudly) and remove them in T22 once every call site is migrated; add
     `uploadFile(blob, scope)` (presign → PUT → key). Deleting them now would break
     `tsc` because `main.tsx` and 5 upload pages are not migrated until T04/T13–T15.
  4. Add `newIdempotencyKey()`/`newMessageId()`.
- **Dep:** T02.
- **Verify:** unit tests: envelope parse, empty body, error mapping, 401 retry,
  428/412 surfacing, idempotency header passthrough; the `api()` transport uses only
  `/v1` (the only `/api/*` literals remaining are inside the deprecated shim block,
  removed in T22).

---

## Phase 1 — Auth & account

### T04 — Login/signup on the token pair
- **Goal:** Auth pages use `{accessToken,refreshToken,user}`.
- **Files:** `src/pages/login.tsx`, `src/pages/signup.tsx`, `src/main.tsx` (`SplashGuard`, `RequireAuth`).
- **Steps:** swap payload (`passwordConfirm`) and response handling; store session;
  update `validateToken`/guards to the Bearer session; keep Spanish error mapping via
  `ApiError.fieldErrors`.
- **Dep:** T03.
- **Verify:** manual login/signup against backend; `tsc` passes; pages render errors.

### T05 — Login 2FA interrupt
- **Goal:** Complete login when `requires2fa` is returned.
- **Files:** `src/pages/login.tsx`, `src/pages/totp-verify.tsx` (new), `src/main.tsx` (route).
- **Steps:** hold `tempToken` in memory; add a code step accepting 6-digit code or
  recovery code; call `/v1/auth/totp/verify`; on success store session and go home;
  never persist `tempToken`.
- **Dep:** T04, OQ-F3.
- **Verify:** unit test of the verify flow; manual against a 2FA-enabled account.

### T05B — TOTP settings UI (OQ-F3, in scope)
- **Goal:** Full 2FA management: setup, confirm, disable, regenerate recovery codes.
- **Files:** `src/pages/totp-settings.tsx` (new), `src/hooks/use-totp.ts` (new),
  `src/pages/profile.tsx` (entry), `src/main.tsx` (route `/profile/totp`).
- **Steps:** setup → QR (`qr-code-styling`) + manual secret; confirm → one-time
  `recoveryCodes` with copy/download + "I saved them" gate; disable `{password,code}`;
  recovery `{password}`; persist a local `totpEnabled` hint (OQ-F9 — no backend status
  read); map errors via `ApiError.fieldErrors`, back off on 429.
- **Dep:** T03, T04.
- **Verify:** unit test the hook; manual setup→login-with-2FA→disable against a local
  account; one-time codes cannot be re-fetched.

### T06 — Account actions (email, password, delete)
- **Goal:** Correct payloads/verbs and session-revocation behavior.
- **Files:** `src/pages/change-email.tsx`, `src/pages/change-password.tsx`,
  `src/pages/profile.tsx`.
- **Steps:** camelCase payloads; delete-account `POST` with `{password}` (add
  password confirmation to the dialog); logout `POST {refreshToken}` then clear
  session; after password change, clear session + route to login with a notice.
- **Dep:** T03.
- **Verify:** manual flows; errors map to the right fields; build passes.

### T07 — Location update with OCC
- **Goal:** `PATCH /auth/update-location` with `If-Match`, body `{latitude,longitude}`.
- **Files:** `src/components/application/location/location-section.tsx`,
  `src/utils/coordinates.ts`, `src/utils/user-location.ts` (new),
  `src/pages/complete-profile.tsx` (location button).
- **Steps:** track `User.version` (fetch `/auth/user` when unknown); send
  `If-Match`; `{latitude,longitude}` body; on success store the response `version`;
  handle `412`/`428` by re-reading `currentVersion` (or `/auth/user`) and retrying once.
  The response does **not** echo `location` (PostGIS is not exposed on `/auth/user`),
  so UI state uses the submitted coordinates.
- **Dep:** T03.
- **Verify:** unit tests for coordinate conversion and the 412/428 retry; live update
  returns 200 with an incremented `version` and a stale `If-Match` returns 412.

---

## Phase 2 — Shared types + reads

### T08 — v1 type models
- **Goal:** camelCase models matching `openapi.json`.
- **Files:** `src/types/common.ts`, `user.ts`, `profile.ts`, `gig.ts`, `contract.ts`,
  `chat.ts`, `review.ts`, `media.ts`; `src/types/legacy-chat.ts` (deprecated legacy
  DRF shapes kept so unmigrated consumers still compile — removed in T22);
  `src/utils/enums.ts`, `src/utils/money.ts`.
- **Steps:** define types per design §4; add `utils/enums.ts` (English → Spanish labels)
  and `utils/money.ts` (`formatMoney`, string-safe); move shared `Page`/`CursorPage`/
  `ApiErrorEnvelope`/`PriceType`/`ContractStatus` into `types/common.ts` and repoint
  not-yet-migrated consumers to `types/legacy-chat.ts` (import-path only).
- **Dep:** —
- **Verify:** `tsc` with types wired to new `api()` signatures; unit tests for
  `enums`/`money`.

### T09 — Profile & home reads
- **Goal:** Migrate identity/profile/gig-count reads.
- **Files:** `src/pages/home-screen.tsx`, `src/pages/profile.tsx`,
  `src/pages/profile-edit.tsx` (read part), `src/hooks/use-current-user.ts`,
  `src/main.tsx` (`RequireOnboarding`).
- **Steps:** `/v1/auth/user`, `/v1/profile/retrieve`; `profilePic`, `gigCount`,
  `onboardingComplete`; `location` tuple; drop `pk`/`uuid` fallbacks.
- **Dep:** T03, T08.
- **Verify:** home/profile render with real data; no `snake_case` in files.

### T10 — Gigs reads (search, retrieve, my-gigs)
- **Goal:** All gig read paths on `/v1`.
- **Files:** `src/pages/search.tsx`, `src/pages/chambas-screen.tsx` (read),
  `src/pages/gig-overview.tsx` (gig retrieve + my-gigs ownership),
  `src/pages/chat-list.tsx` (gig-name lookup). `home-screen.tsx` gig read landed in T09.
  The gig reads inside `chat-conversation.tsx` and `use-contract-detail.ts` are
  **deferred to T17**: they feed legacy `Contract`/`GigDetail` props and can only
  move once the contract layer is migrated.
- **Steps:** envelope `{data,meta}`; camelCase; search `text` + `radiusMeters`
  (km→m); `my-gigs?isActive=`; gig `version` captured for later writes;
  `talentInfo` new shape; drop `rating`/verified badges (OQ-F4).
- **Dep:** T08.
- **Verify:** manual search/retrieve/my-gigs; unit test for km→m mapping.

### T11 — Chat rooms list rework
- **Goal:** Adapt to the minimal `ChatRoom`.
- **Files:** `src/hooks/use-chat-rooms.ts`, `src/pages/chat-list.tsx`,
  `src/components/application/chat/room-item.tsx`, `src/utils/chat.ts`,
  `src/types/chat.ts`.
- **Steps:** envelope; remove `participants`/`participant_names`/`last_message`
  usage; resolve counterparty from `/v1/gigs/retrieve` `talentInfo` (cached);
  drop the last-message preview per OQ-F1; remove `resolveOtherParticipant`.
- **Dep:** T08, OQ-F1.
- **Verify:** hook + room-item tests updated; manual list renders.

### T12 — Reviews read + card rework
- **Goal:** Reviews list camelCase and no author names.
- **Files:** `src/pages/gig-overview.tsx`.
- **Steps:** `/v1/reviews/list?gig=` envelope; `clientSatisfaction` average;
  rework `ReviewCard` for OQ-F4 (generic author / drop avatar-name dependency).
- **Dep:** T08, OQ-F4.
- **Verify:** gig overview renders reviews with satisfaction only; build passes.

---

## Phase 3 — Writes (OCC, idempotency, media)

### T13 — Media upload pipeline
- **Goal:** Replace every multipart upload with presign → PUT → key.
- **Files:** `src/pages/profile-edit.tsx`, `src/pages/complete-profile.tsx`,
  `src/pages/nueva-chamba-screen.tsx`, `src/pages/edit-chamba-screen.tsx`.
- **Steps:** call `uploadFile(blob, scope)`; send returned keys in JSON payloads;
  preserve crop/dimension validation and upload/error UI.
- **Dep:** T03.
- **Verify:** unit test `uploadFile` (PUT headers, no auth); manual upload renders image.

### T14 — Profile writes (onboarding + edit) with OCC
- **Goal:** JSON profile updates with `If-Match` and onboarding rules.
- **Files:** `src/pages/complete-profile.tsx`, `src/pages/profile-edit.tsx`.
- **Steps:** send `firstName,lastName,birthDate,documentId` on first update; JSON
  (no FormData); `If-Match` from read `version`; store new version; handle 412/428;
  remove `onboardingComplete` from the payload.
- **Dep:** T07, T08, T13.
- **Verify:** onboarding completes end-to-end; edit persists; 412 path handled.

### T15 — Gig writes (create/update) with media + OCC
- **Goal:** JSON gig create/update, price string, enum, keys, `If-Match`.
- **Files:** `src/pages/nueva-chamba-screen.tsx`, `src/pages/edit-chamba-screen.tsx`.
- **Steps:** build JSON bodies; `price` string; `priceType:"Fixed"｜"Hourly"`;
  `gigFrontImg/gigSecondImg/gigThirdImg` keys; update sends `If-Match` and stores
  the returned version; remove `removedImages` empty-string hack in favor of
  sending a key or omitting/replacing.
- **Dep:** T10, T13.
- **Verify:** create + edit gigs against backend; images resolve; build passes.

### T16 — Gig active toggle with OCC
- **Goal:** `PATCH /gigs/update/:gigId {isActive}` + `If-Match`.
- **Files:** `src/pages/chambas-screen.tsx`.
- **Steps:** keep a per-gig version map from `my-gigs`; send `If-Match`; on success
  update the stored version; on 412 refetch the row before reverting the optimistic toggle.
- **Dep:** T10.
- **Verify:** toggle persists and reverts correctly on failure.

### T17 — Contract create + accept (idempotency + OCC)
- **Goal:** Exactly-once proposal and accept.
- **Files:** `src/components/application/chat/contract-proposal-modal.tsx`,
  `src/pages/contract-confirmation.tsx`, `src/components/application/chat/contract-card.tsx`,
  `src/hooks/use-contract-detail.ts` and `src/pages/chat-conversation.tsx`
  (gig reads deferred here from T10, since they feed the contract layer).
- **Steps:** create `{gig, price(string), priceType}` + `Idempotency-Key`; follow-up
  message with `contract` id + `messageId`; accept with `If-Match` + a fresh
  `Idempotency-Key` per action (reused on retry); handle 409/412 by refetching and
  informing the user; price string formatting.
- **Dep:** T03, T08, T10.
- **Verify:** unit tests for idempotency-key lifecycle; manual proposal + accept.

---

## Phase 4 — Realtime & chat writes

### T18 — Socket.IO client
- **Goal:** Realtime transport with token refresh/reconnect.
- **Files:** `src/utils/realtime.ts` (new), `src/utils/auth.ts` (logout hook).
- **Steps:** singleton `getSocket()` (`auth:{token}`, websocket-only);
  `connect_error` → refresh then reconnect; `disconnect()` on `clearSession()`;
  typed event helpers and ack error mapping.
- **Dep:** T02, T03, OQ-F2.
- **Verify:** unit test connect/auth-refresh; manual connect to the gateway.

### T19 — `use-chat-messages` cursor + socket
- **Goal:** Cursor history + realtime send/receive; remove polling.
- **Files:** `src/hooks/use-chat-messages.ts`, `src/utils/chat.ts`.
- **Steps:** initial newest-first load + reverse; older via `afterId`/`nextCursor`;
  `Map<id,Message>` dedupe retained; send via `message:send` with `messageId`, fall
  back to REST POST (+`Idempotency-Key`); subscribe `message:new`; camelCase fields;
  remove 5s polling.
- **Dep:** T11, T18.
- **Verify:** hook tests for cursor + dedupe + optimistic send; manual two-client chat.

### T20 — Chat conversation wiring
- **Goal:** Screen uses the new room/message/contract shapes and typing/presence.
- **Files:** `src/pages/chat-conversation.tsx`,
  `src/components/application/chat/message-bubble.tsx`,
  `src/components/application/chat/chat-input.tsx`,
  `src/components/application/chat/room-item.tsx`.
- **Steps:** own-message check via `senderId`; counterparty via gig `talentInfo`;
  `contractId`/`createdAt`; typing start/stop events; `presence:update`; message
  attachment keys.
- **Dep:** T18, T19.
- **Verify:** manual chat: send/receive, typing, presence, contract card renders.

### T21 — Contracts list/detail migration
- **Goal:** Enriched list + username-less detail on `/v1`.
- **Files:** `src/hooks/use-contracts-list.ts`, `src/pages/contracts-list.tsx`,
  `src/pages/contract-detail.tsx`, `src/hooks/use-contract-detail.ts`.
- **Steps:** envelope + English statuses; `gigName/gigFrontImage/counterparty*`;
  contract detail drops `client_username`/`talent_username` (use `talentInfo` +
  counterparty); timeline/index maps to English; `gigId`; 204 delete/update helpers
  with `If-Match` if surfaced (OQ-F7).
- **Dep:** T08, T10.
- **Verify:** list + detail render; status colors/timeline correct; build passes.

---

## Phase 5 — Cleanup & verification

### T22 — Remove legacy adapters and dead code
- **Goal:** No `/api`, `Token`, snake_case, Spanish enums, GeoJSON, or multipart left.
- **Files:** `src/**` (grep-driven), delete `fromGeoJSON`, `apiMultipart`/`validateToken`
  shims, unused `PaginatedResponse` types, `_general` legacy branches where superseded,
  and the stale `src/hooks/USE_CHAT_MESSAGES_IMPLEMENTATION.md`.
- **Steps:** run a repo-wide audit; remove compatibility aliases only after all
  call sites migrate; keep `ApiError.fieldErrors` (shape mapping is still useful).
- **Dep:** all Phase 1–4 tasks.
- **Verify:** `rg "/api/|Authorization: Token|snake_case markers|gig_secong_img"`
  returns nothing; `npm run build` + `npm run test` pass.

### T23 — Update test suite
- **Goal:** Tests target `/v1` and new shapes.
- **Files:** `src/**/__tests__/*`, `src/**/*.test.ts(x)`.
- **Steps:** update mocks from `/api/...` to `/v1/...` and new response shapes;
  update `contract-card`, `room-item`, `use-chat-rooms`, `use-chat-messages`,
  `use-current-user`, `use-reverse-geocode` tests; add `api`/`auth`/`money` tests.
  Expect substantial churn: ~78 `/api/` matches across ~30 `src` files and 8 test
  files assert legacy shapes — plan review time accordingly.
- **Dep:** T04–T22 (test at each task; this task closes coverage).
- **Verify:** `npm run test` fully green; no test references `/api/`.

### T24 — Platform build + manual smoke + docs
- **Goal:** Ship-ready verification and documentation.
- **Files:** `README.md`, `vite.config.ts` (final), Android/Capacitor outputs.
- **Steps:**
  1. Run `npm run build`, `npm run cap:sync`, `npm run cap:build` (debug).
  2. Smoke against a running backend: register/login/2FA, onboarding, profile edit,
     location, gig CRUD + media, search, chat REST + socket, contract proposal/accept,
     contract list/detail, logout, change-password.
  3. Verify PWA does not cache `/v1/auth/*` or non-GET (fresh profile + devtools).
  4. Update README (env, `/v1`, gateway, migration pointer).
- **Dep:** T23.
- **Verify:** Android debug APK builds; smoke checklist fully passes; docs updated.

---

## Dependency graph (summary)

```
T01 ─┐
T02 ─┼─ T03 ─┬─ T04 ─ T05 ─ T05B
     │       ├─ T06
     │       ├─ T07 ──┐
     │       └─ T13 ──┼─ T14
     │                └─ T15   T10 ─ T16
T08 ─┴─ T09  T08 ─ T10 ─ T11 ─┐
              T08 ─ T12        ├─ T19 ─ T20
        T03 ─ T18 ─────────────┘
        T08,T10 ─ T17
        T08,T10 ─ T21
                          └─ T22 ─ T23 ─ T24
```

## Definition of done (feature)

- Every requirement R1–R13 satisfied and traced to tasks above; TOTP settings (AC3.5–3.9)
  covered by T05B.
- All OQ-F decisions recorded in this spec.
- `npm run build`, `npm run test`, and the Capacitor debug build pass.
- Repo-wide audit finds no legacy `/api`, `Token`, snake_case, Spanish enum,
  GeoJSON, or multipart usage.
- Manual smoke checklist passes against the running `/v1` backend.
