# Design — PaHoy Frontend `/v1` API Migration

- **Feature id:** `pahoy-front-v1-migration`
- **Depends on:** `requirements.md` (approved).
- **Constraint:** no visual redesign; adapt transport, types, lifecycle, and the
  screens that consume data that changed shape.

---

## 1. Architecture overview

Introduce a single, typed integration boundary and migrate feature code to it.
Today every page calls `api()`/`apiMultipart()` directly with hand-rolled types.
The target keeps the same import surface (`@/utils/api`) but makes it speak `/v1`
consistently, then fixes each call site.

```
pages / components / hooks
        │  (only via @/utils/api + @/utils/<domain>)
        ▼
┌───────────────────────────────────────────────┐
│ utils/api.ts       transport: /v1, Bearer,     │
│                    envelopes, errors, OCC,     │
│                    idempotency, auto-refresh   │
├───────────────────────────────────────────────┤
│ utils/auth.ts      access+refresh store,       │
│                    single-flight refresh,      │
│                    session-ended signal        │
├───────────────────────────────────────────────┤
│ utils/media.ts     presign → PUT → key         │
├───────────────────────────────────────────────┤
│ utils/realtime.ts  Socket.IO singleton          │
├───────────────────────────────────────────────┤
│ types/*.ts         camelCase v1 models         │
└───────────────────────────────────────────────┘
        │
        ▼
/v1 REST  +  /socket.io gateway
```

Design principles:
- **One boundary:** feature code never builds raw `fetch` URLs or headers.
- **Fail loudly during migration:** legacy `/api/*` calls must be gone, not shimmed.
- **Server is authoritative:** versions, `onboardingComplete`, and money strings
  are read from responses, never optimistically invented.

---

## 2. Configuration & environment

| Var | Meaning | Notes |
| --- | --- | --- |
| `VITE_API_URL` | API **origin** (e.g. `http://localhost:4000`) | Client appends `/v1`. Strip any trailing slash and any trailing `/v1`. |
| `VITE_SOCKET_URL` | Socket.IO gateway origin (e.g. `http://localhost:4001`) | Separate deployable (ADR 0001). |
| `VITE_API_PREFIX` | Optional, default `/v1` | Override only for testing. |

`vite.config.ts` PWA `runtimeCaching` currently matches `/\/api\/.*/`; change to
`/\/v1\/(gigs|profile|skills|contracts|reviews|talents|chat)\/.*/` and ensure
`/v1/auth/*` and any non-GET are never cached. Keep `NetworkFirst`, keep the 300s max age.
The cache name is referenced in **two** places and both must change together:
`vite.config.ts` (`cacheName`) and `auth.ts`'s `clearApiCache()` (hardcoded
`"api-cache"`). Bump to a new name (e.g. `v1-api-cache`) so stale `/api` entries
cannot be served.

---

## 3. Transport layer — `src/utils/api.ts`

### 3.1 Types

```ts
export type ApiErrorCode =
  | "BAD_REQUEST" | "UNAUTHORIZED" | "FORBIDDEN" | "NOT_FOUND"
  | "CONFLICT" | "PRECONDITION_FAILED" | "VALIDATION_ERROR"
  | "PRECONDITION_REQUIRED" | "RATE_LIMITED" | "INTERNAL_ERROR" | string;

export class ApiError extends Error {
  status: number;
  code: ApiErrorCode;
  details?: Record<string, string[] | string>;
  currentVersion?: number;
  requestId?: string;
  /** Convenience for existing form code: field -> messages */
  get fieldErrors(): Record<string, string[]>;
}
```

- `fieldErrors` maps `details` (`{field: [msg]}`) and falls back to
  `{_general:[message]}` so existing form error handlers keep working with minimal edits.
- Success envelope helpers:

```ts
export interface PageMeta { page: number; pageSize: number; total: number; totalPages: number; }
export interface Page<T> { data: T[]; meta: PageMeta; }
export interface CursorPage<T> { data: T[]; meta: { nextCursor: string | null }; }
```

### 3.2 Request options

```ts
interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  /** OCC: number, "v3", or quoted ETag; stringified into If-Match. */
  ifMatch?: number | string;
  /** Idempotency-Key for retryable mutations. */
  idempotencyKey?: string;
  /** Escape hatch for unauthenticated calls (auth endpoints). */
  auth?: boolean;         // default true
  signal?: AbortSignal;
}
```

### 3.3 Behavior

1. Build URL `${API_ORIGIN}${API_PREFIX}${path}`; assert `path` starts with `/` and
   contains no trailing slash.
2. Headers: `Content-Type: application/json` when a body is present; `Authorization:
   Bearer <access>` when `auth !== false` and a token exists; add `If-Match` and
   `Idempotency-Key` when provided.
3. `res.status === 204` → `undefined as T`.
4. 2xx with a body → `JSON.parse` as `T`.
5. Non-2xx → parse `{error}`; construct `ApiError`. If status is `401` **and** a
   refresh token exists **and** this request was authenticated **and** it has not
   been retried → `await refreshAccess()`, then re-issue once.
6. If refresh fails → `clearSession()` and invoke the registered **session-ended
   callback** (wired in `main.tsx` to `navigate("/", {replace:true})`); `auth.ts`
   itself must not import the router or call `window.location`. Never recurse into
   the refresh endpoint.

### 3.4 Refresh single-flight — `src/utils/auth.ts`

```ts
let accessToken: string | null = null;
let refreshToken: string | null = null;
let refreshing: Promise<void> | null = null;
```

- Persist both tokens in `localStorage` (`pahoy_access_token`, `pahoy_refresh_token`).
- `refreshAccess()` de-duplicates via the module-level `refreshing` promise, posts
  `{refreshToken}` to `/v1/auth/refresh` **with `auth:false`** (no Bearer), stores
  the returned pair (rotation), and returns.
- Never recurse: the refresh call itself must bypass the 401 retry path.
- `clearSession()` removes both tokens and clears the API cache.
- `getToken()` stays for backwards compatibility but now returns the access token.

### 3.5 Uploads — `src/utils/media.ts`

```ts
export async function uploadFile(file: Blob, scope: "profile" | "gig" | "message"): Promise<string> {
  const { url, key, headers } = await api<MediaPresignResponse>("/media/presign", {
    method: "POST",
    body: { contentType: file.type, scope },
  });
  const put = await fetch(url, { method: "PUT", headers, body: file }); // no Authorization
  if (!put.ok) throw new Error("upload failed");
  return key; // send this in the resource payload
}
```

- `apiMultipart` and `validateToken` are deleted.
- Type/size allow-list mirrors the backend (`image/jpeg|png|webp|gif`,
  `application/pdf`, `video/mp4`, `text/plain`); client validates early for UX.

> **Migration shim (build-order constraint).** `apiMultipart` is still imported by 5
> files (`complete-profile`, `profile-edit`, `edit-chamba-screen`,
> `nueva-chamba-screen`, `use-chat-messages`) and `validateToken` by `main.tsx`
> until T04/T13–T15 land. T03 therefore keeps both as deprecated shims and T22
> removes them once every call site is migrated. This keeps each task's
> `tsc` gate green with no silent half-migration at runtime (shims still hit
> `/api/*`, which fails loudly).

---

## 4. Data model — `src/types/`

Replace snake_case models with v1 camelCase models (derived from `openapi.json`).
Single source of truth in `src/types/`:

| File | Types |
| --- | --- |
| `types/common.ts` | `Page<T>`, `PageMeta`, `CursorPage<T>`, `ApiErrorEnvelope`, `PriceType` (`"Fixed"｜"Hourly"`), `ContractStatus` (`"Proposal"｜"Active"｜"Concluded"｜"Confirmed"｜"Dispute"｜"Canceled"`) |
| `types/user.ts` | `User` (`location: [number,number]｜null`, `version`, `isStaff`, `isActive`, …) |
| `types/profile.ts` | `Profile` (`profilePic`, `kycVerified`, `onboardingComplete`, `gigCount`, `version`) |
| `types/gig.ts` | `Gig` (`talentId`, `gigFrontImg`, `gigSecondImg`, `gigThirdImg`, `price: string`, `priceType`, `version`), `GigRetrieve` (+`talentInfo`) |
| `types/contract.ts` | `Contract`, `ContractListItem` (enriched), `CreateContractPayload` |
| `types/chat.ts` | `ChatRoom` (minimal), `Message` (`roomId`,`contractId`,`senderId`,`senderUsername`,`createdAt`) |
| `types/review.ts` | `Review` |
| `types/media.ts` | `MediaPresignResponse` |

Notes:
- `ChatRoom` loses `participants`, `participant_names`, `last_message`.
- `Contract` loses `client_username`/`talent_username`.
- `Review` loses author names.
- `talentInfo` has `firstName,lastName,bio,profilePic,location` only (no rating/verified).
- `Message.contractId` and `Message.attachment` are nullable despite being required in
  `openapi.json`; type them as `string | null`.
- Enum label maps live in one place (e.g. `utils/enums.ts`) mapping English → existing Spanish UI copy.

---

## 5. Endpoint mapping (legacy → v1)

| Feature | Legacy | v1 | Key changes |
| --- | --- | --- | --- |
| Register | `POST /api/auth/register/` | `POST /v1/auth/register` | `passwordConfirm`; returns `{accessToken,refreshToken,user}` |
| Login | `POST /api/auth/login/` | `POST /v1/auth/login` | may return `requires2fa`/`tempToken` |
| TOTP verify | — | `POST /v1/auth/totp/verify` | `{tempToken,code｜recoveryCode}` |
| TOTP settings | — | `POST /v1/auth/totp/{setup,confirm,disable,recovery}` | setup→`{secret,otpauthUrl}`; confirm/recovery→`{recoveryCodes}` shown once; disable `{password,code}` |
| Refresh | `/auth/token/refresh/` | `POST /v1/auth/refresh` | `{refreshToken}` → rotated pair |
| Logout | `/auth/token/logout/` | `POST /v1/auth/logout` | body `{refreshToken}` → 204 |
| Current user | `GET /api/auth/user/` | `GET /v1/auth/user` | camelCase, `version`; `location` is **null** (PostGIS location is not exposed here — read via geo endpoints) |
| Change email | `POST …/change-email/` | `POST /v1/auth/change-email` | `newEmail`,`newEmailConfirm` |
| Change password | `POST …/change-password/` | `POST /v1/auth/change-password` | camelCase; revokes all sessions |
| Delete account | `DELETE …/delete-account/` | `POST /v1/auth/delete-account` | body `{password}` |
| Update location | `PATCH …/update-location/` | `PATCH /v1/auth/update-location` | body `{latitude,longitude}`, **required `If-Match`** (428/412); returns User with incremented `version`; `location` not echoed |
| Profile | `GET/PATCH /api/profile/{retrieve,update}/` | `/v1/profile/{retrieve,update}` | PATCH **+If-Match + JSON** |
| Media | multipart | `POST /v1/media/presign` | PUT → send `key` |
| Gigs search | `GET /api/gigs/search/?search=&distance=` | `GET /v1/gigs/search?text=&latitude=&longitude=&radiusMeters=` | params + envelope |
| Gigs retrieve | `/api/gigs/retrieve/:id/` | `/v1/gigs/retrieve/:gigId` | camelCase, `talentInfo` |
| My gigs | `/api/gigs/my-gigs/?is_active=` | `/v1/gigs/my-gigs?isActive=` | envelope; `meta.total` |
| Gig create/update/delete | multipart | `/v1/gigs/{create,update,delete}` | JSON, images=keys, **+If-Match** on update/delete |
| Contracts list | `/api/contracts/list/?status=` | `/v1/contracts/list?status=` | English status, enriched items, envelope |
| Contract retrieve | `/api/contracts/retrieve/:id/` | `/v1/contracts/retrieve/:contractId` | no usernames |
| Contract create | `/api/contracts/create/` | `POST /v1/contracts/create` | +`Idempotency-Key`, price string |
| Contract accept | `/api/contracts/accept/:id/` | `PATCH /v1/contracts/accept/:contractId` | +`If-Match`, +`Idempotency-Key` |
| Contract update/delete | — | `/v1/contracts/{update,delete}` | +`If-Match` |
| Reviews list | `/api/reviews/list/?gig=` | `/v1/reviews/list?gig=` | envelope, camelCase, no names |
| Review update | — | `PATCH /v1/reviews/update/:reviewId` | +`If-Match`, your side only |
| Chat rooms | `/api/chat/rooms/` | `GET /v1/chat/rooms` | minimal room, envelope |
| Room create | `/api/chat/rooms/create/` | `POST /v1/chat/rooms/create` | +`Idempotency-Key` |
| Messages | `/api/chat/rooms/:id/messages/` (page) | `GET /v1/chat/rooms/:roomId/messages?afterId=&pageSize=` | cursor, `meta.nextCursor` |
| Send message | `/api/chat/rooms/:id/messages/` | `POST /v1/chat/rooms/:roomId/messages` | `{content,contract?,attachment?,messageId?}` + key |

---

## 6. Key flows

### 6.1 Authenticated request + refresh

```mermaid
sequenceDiagram
  participant C as api()
  participant A as auth store
  participant S as /v1
  C->>S: request (Bearer access)
  alt 401 and refresh available and not retried
    C->>A: refreshAccess() (single-flight)
    A->>S: POST /auth/refresh {refreshToken}
    alt ok
      A->>A: store rotated pair
      C->>S: retry once (new Bearer)
    else fail
      A->>A: clearSession()
      C-->>C: throw + route to login
    end
  end
```

### 6.2 OCC write

```mermaid
sequenceDiagram
  participant P as Page
  participant A as api()
  P->>A: PATCH /gigs/update/:id (If-Match: version, body)
  alt 200
    A-->>P: resource with new version → store it
  else 428
    A-->>P: ApiError(PRECONDITION_REQUIRED)
    Note over P: re-fetch, resend with version
  else 412
    A-->>P: ApiError(PRECONDITION_FAILED, currentVersion)
    Note over P: re-fetch, re-apply edit, retry or notify
  end
```

### 6.3 Idempotent retry

Generate `crypto.randomUUID()` per user action; keep it in a ref for the action's
lifetime. Retry reuses the same key. A different-body 409 (`CONFLICT`) is surfaced,
not retried. Same pattern for chat `messageId`.

### 6.4 Media upload (profile / gig / message)

presign → `PUT` to `url` with returned `headers` (no auth) → send `key` in the
resource. For profile: `PATCH /profile/update {profilePic: key}` (+`If-Match`).
For gig: include `gigFrontImg/gigSecondImg/gigThirdImg` keys in JSON.

---

## 7. Chat & realtime redesign

### 7.1 Rooms (minimal model) — OQ-F1
`ChatRoom` is `{id,name,gigId,clientUserId,isActive,createdAt,updatedAt}`.
`useChatRooms` consumes `Page<ChatRoom>`. The list item shows `name` (gig name)
and, to preserve the counterparty label, resolves `gigId → /v1/gigs/retrieve`
`talentInfo.firstName/lastName` (cached per gig, same as today's gig-name cache).
The last-message preview is dropped unless we lazily fetch the newest message per
room; recommended: drop it in this migration and note a future backend enrichment.

### 7.2 Messages (cursor)
- Initial load: `GET .../messages?pageSize=20` → newest-first, store and render
  chronological (reverse client-side as today).
- Older history: `?afterId=<oldestId>&pageSize=20`; `meta.nextCursor` drives `hasOlder`.
- Realtime is the source of new messages; REST send remains a fallback.
- `useChatMessages` keeps its `Map<id,Message>` dedupe; `messageId` makes retries safe.

### 7.3 Socket.IO — OQ-F2
`src/utils/realtime.ts` exports a singleton `getSocket()`:
- `io(SOCKET_URL, { auth:{token: accessToken}, transports:["websocket"] })`.
- `connect_error` → refresh over REST, then `socket.auth = {token}` and reconnect.
- Hooks: `useRoomRealtime(roomId)` joins/leaves, wires `message:new`, `typing:*`,
  `presence:update`; `useTyping(roomId)` emits `typing:start|stop` (debounced).
- Sending: `socket.emit("message:send", {messageId, roomId, content, contractId?, attachment?}, ack)`;
  on `ack.ok` replace optimistic message; on failure fall back to REST then surface error.
- Reconnect on token refresh; disconnect on logout.

---

### 7.4 TOTP settings UI (OQ-F3 — in scope)

Files: `src/pages/totp-settings.tsx` (new), `src/hooks/use-totp.ts` (new),
`src/pages/profile.tsx` (entry point), `src/main.tsx` (route `/profile/totp`).

- **Status:** there is no API read for "is TOTP enabled" (OQ-F9). The screen shows
  actions and a locally persisted `totpEnabled` hint (`localStorage`) updated on
  success of `confirm` (true) / `disable` (false). The hint drives copy only; the
  authoritative gate remains the login interrupt.
- **Setup:** `POST /auth/totp/setup` → `{secret, otpauthUrl}`. Render `otpauthUrl`
  as a QR (reuse the `qr-code-styling` dependency already present) plus the manual
  `secret`. No state change until confirm. Call setup again only for a new secret.
- **Confirm:** `POST /auth/totp/confirm {code}` → `{recoveryCodes}`. Show codes
  **once** with copy/download and an "I saved them" gate; set the local hint true.
- **Disable:** `POST /auth/totp/disable {password, code}` → success clears the hint.
- **Regenerate recovery:** `POST /auth/totp/recovery {password}` → new
  `{recoveryCodes}` shown once; old codes invalidated.
- Errors map via `ApiError.fieldErrors` (400/401/422); 429 disables submit.

## 8. Supporting utilities

- `utils/coordinates.ts`: replace `fromGeoJSON` with `fromLocation(loc: [number,number]|null)`
  → `{latitude: loc[1], longitude: loc[0]}`. Keep `formatCoordinates`. The
  `use-reverse-geocode` hook is unchanged (external Nominatim).
- `utils/money.ts`: `formatMoney(value: string|null)` with `Intl.NumberFormat`;
  no `parseFloat` arithmetic. Existing `$` display sites switch to it.
- `utils/enums.ts`: English enum → Spanish label maps for badges/timeline; status
  color maps updated to English keys.
- `utils/ids.ts`: `newIdempotencyKey()`/`newMessageId()` wrappers over `crypto.randomUUID()`.

---

## 9. Error handling & UX mapping

| Status / code | Client behavior |
| --- | --- |
| 400 `BAD_REQUEST` | Generic error banner; log `requestId`. |
| 401 `UNAUTHORIZED` | Single refresh+retry; else clear session → login. |
| 403 `FORBIDDEN` | "No tienes permiso" message; do not retry. |
| 404 `NOT_FOUND` | "No encontrado" screen (contract/gig/room). |
| 409 `CONFLICT` | Illegal transition / duplicate / idempotency mismatch → informative message + refetch. |
| 412 `PRECONDITION_FAILED` | Refetch; re-apply edit; retry once; if still failing, "cambió en otro dispositivo" + reload. |
| 422 `VALIDATION_ERROR` | Map `details` to form fields via `ApiError.fieldErrors`. |
| 428 `PRECONDITION_REQUIRED` | Recover by fetching version and resending (should be impossible in normal flow). |
| 429 `RATE_LIMITED` | Disable submit + "intenta más tarde"; back off on auth/TOTP. |
| network/timeout | Retryable actions reuse their idempotency key; show connection error. |

All unexpected errors surface `requestId` in the message or a debug affordance.

---

## 10. Screen-by-screen impact

| Screen / hook | Impact |
| --- | --- |
| `main.tsx` | `validateToken` → `/v1/auth/user`; onboarding gate reads `onboardingComplete`. |
| `login.tsx` | new token pair; 2FA step; email-only identifier. |
| `totp-verify.tsx` / `totp-settings.tsx` | login code/recovery step; full settings (setup QR, confirm, disable, recovery) with one-time codes. |
| `signup.tsx` | `passwordConfirm`; pair + user. |
| `splash.tsx` | Bearer session restore. |
| `home-screen.tsx` | envelope + camelCase; location tuple; gigCount not needed. |
| `search.tsx` | `text`/`radiusMeters`; envelope; camelCase. |
| `chambas-screen.tsx` | `isActive` param; envelope; OCC toggle with per-gig version. |
| `nueva-chamba` / `edit-chamba` | JSON body, price string, media keys, OCC, no multipart. |
| `gig-overview.tsx` | camelCase gig + `talentInfo` (drop rating/verified), reviews camelCase, room create + idempotency. |
| `profile.tsx` | envelope/camelCase; logout body; delete-account POST+password; gigCount from profile/my-gigs meta. |
| `profile-edit.tsx` | OCC profile update, media key, location tuple. |
| `complete-profile.tsx` | onboarding required fields, JSON+If-Match, media key, no `onboarding_complete`. |
| `location-section.tsx` | `{latitude,longitude}` + required `If-Match`; refresh User.version; `location` is not read back, so use the submitted coordinates for UI state. |
| `change-email/password.tsx` | camelCase payloads; re-login after password change. |
| `contracts-list.tsx` | English statuses; enriched items camelCase; envelope. |
| `contract-detail.tsx` | no usernames → use `talentInfo` + counterparty; English statuses. |
| `contract-confirmation.tsx` | accept + If-Match + idempotency; price string; no `rating`. |
| `contract-card.tsx` | camelCase; price string; English status; `contractId`. |
| `contract-proposal-modal.tsx` | contract create + idempotency; message with `messageId`. |
| `chat-list.tsx` | minimal rooms; counterparty via gig; drop last_message. |
| `use-chat-rooms.ts` | envelope; cursor/no next URL handling. |
| `use-chat-messages.ts` | cursor pagination; socket send; remove polling; camelCase. |
| `use-contracts-list.ts` | envelope; English statuses; `meta`. |
| `use-contract-detail.ts` | camelCase; `gigId`. |
| `types/*`, `utils/chat.ts` | camelCase; helper signatures updated. |
| PWA `vite.config.ts` | cache `/v1` reads only. |

---

## 11. Testing strategy

- **Unit (vitest)**: `api()` (envelope, 401 refresh+retry, 428/412, error mapping),
  `auth` store (rotation persistence, single-flight, session-ended), `money`,
  `coordinates`, `enums`, `uploadFile`.
- **Hook tests**: `use-chat-rooms` (envelope + no `next` URL), `use-chat-messages`
  (cursor, dedupe, optimistic send), `use-contracts-list` (envelope + English status).
- **Component**: `contract-card`, `room-item` updated to new props; `message-bubble`.
- Existing tests that stub `/api/*` must be updated to `/v1/*` and new shapes.
- **Integration/manual smoke** against a running backend (`/v1/health/ready`), covering:
  register/login/2FA, onboarding, gig CRUD + media, chat send (REST + socket),
  contract proposal/accept, location update, logout/password change.
- **Build gates**: `npm run build` (tsc -b), `npm run test`, `npm run cap:sync`
  and a debug Android assemble.

---

## 12. Rollout strategy

Ship in the phases from `tasks.md`; each phase ends typechecking. The transport +
auth phases deliberately leave old call sites failing (they hit `/api/*`), so the
migration is a focused burn-down with no silent half-migration. Because backend
`/api/*` no longer exists, there is no dual-run window: the frontend is migrated
as one release, gated by the full smoke suite.

---

## 13. Risks & mitigations

| Risk | Mitigation |
| --- | --- |
| Data removed from responses (chat participants, last message, contract usernames, review authors, talent rating/verified). | Confirm OQ-F1/OQ-F4; adapt UI or raise backend enrichment. |
| Refresh single-flight bugs cause logout storms. | Centralize in `auth.ts`; unit-test concurrent refresh. |
| OCC write failures frustrate users. | Re-fetch + re-apply edit + transient notice; keep idempotency keys stable. |
| Socket reconnection loops with expired tokens. | Refresh once on `connect_error`, then reconnect with new token; backoff. |
| Money string misuse. | `utils/money.ts` + lint/code-review; no `parseFloat` on prices. |
| PWA serving stale `/api` cache. | Change `runtimeCaching` pattern; bump cache name; verify in a fresh profile. |
| Capacitor build breakage from new env/deps. | Run `cap:sync` + `cap:build` in the final task. |

---

## 14. Documentation & version control strategy

- Update `pahoy-front/README.md` (env vars, `/v1` base, gateway URL, migration note).
- Remove/ignore the stale legacy `api-spec.json` reference; point to
  `pahoy-backend/docs/frontend-integration.md` + `openapi.json`.
- Delete/rewrite `src/hooks/USE_CHAT_MESSAGES_IMPLEMENTATION.md` (documents `/api`,
  `after_id`, and 5s polling) during T22/T24; also clean the stale root `api-spec.json`
  doc pointer and `TODO`.
- Commits: Angular Conventional Commits, one per approved task, e.g.
  `feat(api): migrate transport layer to /v1`, `refactor(chat): cursor + socket.io`.
- Never commit secrets; `.env` stays local. Spec lives in `.kilo/specs/pahoy-front-v1-migration/`.
