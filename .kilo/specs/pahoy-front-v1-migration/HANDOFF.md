# Handoff — `/v1` frontend migration

**Purpose:** record the completed SDD execution of the `/v1` migration. Read the
siblings `requirements.md`, `design.md`, `tasks.md`, `environment.md` for detail.

**Last updated:** 2026-09-17 (after T24 — feature complete).

## Status

- **Branch:** `api-migration` · **HEAD:** `2bb8051` (this handoff commit follows).
- **Progress:** **T01–T24 complete**. `npm run build`, `npm run test` (30 files /
  208 tests), and the Capacitor debug APK all pass.
- **Plan/spec:** `.kilo/specs/pahoy-front-v1-migration/` + `.kilo/plans/pahoy-front-v1-migration.md`.
- Authority for the API contract: `../pahoy-backend/docs/frontend-integration.md`,
  `../pahoy-backend/docs/adr/*`, `../pahoy-backend/docs/openapi.json`.

### Commit map

| Commit | Task |
| --- | --- |
| `d151070` | spec planning |
| `3c5af35` | T01 config/env/deps |
| `25e0283` | T02 rotating session store |
| `c7083ec` | T03 `/v1` transport (`api`, `ApiError`, `uploadFile`, ids) |
| `54fef7f` | T04 login/signup token pair |
| `16aa94d` | T05 TOTP login interrupt |
| `99d7255` | T05B TOTP settings UI |
| `9b54ab2` | T06 account actions |
| `e7ad56a` | T07 location update (OCC) |
| `b3b53fc` | T08 v1 type models |
| `605196d` | T09 profile/home reads |
| `0132a6d` | T10 gigs reads |
| `38b1045` | T11 chat rooms list |
| `18720b7` | T12 reviews read |
| `9d709bb` | T13 media uploads (presign→PUT→key) |
| `1dc3354` | T14 profile writes (OCC) |
| `16e80f0` | T15 gig writes (OCC) |
| `c233e24` | T16 gig active toggle (OCC) |
| `c19c1e4` | T17 contract create/accept (idempotency + OCC) |
| `ccffd7a` | T18 Socket.IO client (`realtime.ts`, session-clear hook) |
| `e9b70e2` | T19 `use-chat-messages` cursor + realtime send |
| `6db594d` | T20 chat typing/presence wiring |
| `4380bca` | docs: track this handoff |
| `b95eed8` | T21 contracts list/detail on `/v1` |
| `b063a53` | T22 legacy cleanup (shims, GeoJSON, dead code) |
| `277a7e0` | T23 test-suite updates (suite fully green) |
| `2bb8051` | T24 README + Android debug build |

## Verification (T24)

- `npm run build` — tsc + vite, clean.
- `npm run test` — **30 files / 208 tests passing, 0 failures**; no test references
  `/api/`, `fromGeoJSON`, `apiMultipart`, `validateToken`, or `legacy-chat`.
- `npm run cap:build` — `BUILD SUCCESSFUL`, `android/app/build/outputs/apk/debug/app-debug.apk`.
- Live smoke probe against the local backend passed: register → profile onboarding
  (`onboardingComplete`) → location OCC (`428` without `If-Match`, `412` stale,
  `200` success) → gig create/update (OCC) → `my-gigs` → search → contract
  create/accept → change password → re-login with the new password → logout.
  Earlier task probes covered toggle, chat cursor/socket, typing/presence,
  contracts list/retrieve, and gateway refresh/reconnect.
- PWA (`vite.config.ts`): the only `runtimeCaching` rule is `method: "GET"` on
  `/\/v1\/(gigs|profile|skills|contracts|reviews|talents|chat)\/.*/`; `/v1/auth/*`
  and non-GET are excluded. Cache name `v1-api-cache` matches `clearApiCache()`.

## Legacy cleanup result (T22)

Removed: `apiMultipart`, `validateToken`, `getToken`/`setToken`/`clearToken`
aliases, `fromGeoJSON` (replaced by `fromLocation`), `toApiPriceType`, Spanish
price-type state, `types/legacy-chat.ts`, `PaginatedResponse`, and
`src/hooks/USE_CHAT_MESSAGES_IMPLEMENTATION.md`. `gig-overview` now creates rooms
via `/v1/chat/rooms/create` with an `Idempotency-Key`.

## Post-T24 follow-up — media reads (ADR 0011)

The backend guide gained a media read route; implemented on the frontend:

- `GET /v1/media/<key>` → **302** presigned GET. `profile`/`gig` are public;
  `message` requires `Bearer`.
- `src/utils/media.ts`: `mediaUrl(key)` (key → API URL; passes absolute/`blob:`/
  `data:` through), `isPrivateMedia(key)`, `fetchMediaBlobUrl(key)` (Bearer +
  one 401 refresh → blob URL).
- `src/hooks/use-media-url.ts`: resolves public keys synchronously and private
  `message` attachments to a blob URL (revoked on change/unmount).
- Wired at every render site: service card, home/profile/profile-edit avatars,
  gig-overview carousel + talent avatar, contracts list, contract confirmation,
  contract detail, edit-chamba, and chat `message-bubble` attachments.
- Also observed (backend `9a1ca4a`): `/auth/user` now returns the stored
  `location` as `[longitude, latitude]`; `fromLocation()` already consumes it, so
  home/profile coordinates populate after a location update.

Live probe confirmed: public media `302`, anonymous `message` `401`, authed
`message` `302`, malformed scope `404`, and the location tuple on `/auth/user`.

## Open gaps / decisions to remember

- **OQ-F9** no TOTP status read endpoint → local `pahoy_totp_enabled` hint only.
- **OQ-F10 resolved** by ADR 0011 (media read route); see the follow-up section above.
- **OQ-F7:** contract update/delete (204, `If-Match`) helpers exist at the API
  level but are not surfaced in the UI yet; the contract-detail cancel button is
  still inert.
- `/gigs/search` 422s when the caller has no location. `PATCH /auth/update-location`
  takes `{latitude,longitude}`; `GET /auth/user` returns `location` as `[lon,lat]`.
- Gig image clearing sends `""` (update schema accepts strings, not null).

## Environment (details in `environment.md`)

Backend processes are **session-scoped**; restart them in a new session:

```bash
# infra (already running; start if needed)
docker start pahoy-pg-dev pahoy-redis-dev pahoy-minio-dev

# backend (root .env is git-ignored; must be exported — apps read process.env)
cd ../pahoy-backend
set -a; . ./.env; set +a
pnpm --filter @pahoy/api dev        # :4000
pnpm --filter @pahoy/gateway dev    # :4001
```

- pnpm is `11.24.0` via corepack (`corepack install -g pnpm@11.24.0 && corepack enable`).
- Postgres is on host **5433** (not 5432); MinIO bucket `pahoy` (private).
- Frontend `.env.local` (git-ignored): `VITE_API_URL=http://localhost:4000`,
  `VITE_SOCKET_URL=http://localhost:4001`.
- Android: JDK 21, `ANDROID_HOME=/home/magneto/Android/Sdk`.

## Working conventions (used during the migration)

1. One task at a time: implement → verify → commit.
2. Angular Conventional Commits (`feat(scope): …`) with `-` bullet bodies.
3. Verify every task with `npm run build` + focused unit tests.
4. Live probes live temporarily in `src/utils/__tests__/_t<NN>.integration.test.ts`,
   guarded by `describe.skipIf(!API_BASE.startsWith("http://localhost:4000"))`, and
   are deleted before committing.
5. OCC helpers: `src/utils/{user-location,profile,gig}.ts`; contract writes in
   `src/utils/contract.ts` with `useIdempotencyKey()`; realtime in
   `src/utils/realtime.ts`.

## Suggested next actions

1. Decide **OQ-F10** (public/CDN read or GET presign) so persisted media renders.
2. Surface contract cancel/update (OQ-F7) if product wants it.
3. Optional: consume `/v1/talents/search` and `/v1/reviews/my-reviews` if new UI is
   needed; both are available and typed but not currently surfaced.
