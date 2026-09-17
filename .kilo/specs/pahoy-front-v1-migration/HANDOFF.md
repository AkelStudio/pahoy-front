# Handoff — `/v1` frontend migration

**Purpose:** resume the SDD execution in a fresh session. Read this first, then
`requirements.md`, `design.md`, `tasks.md`, `environment.md` in this folder.

**Last updated:** 2026-09-16 (after T20).

## Status

- **Branch:** `api-migration` · **HEAD:** `6db594d` · **working tree:** clean except this untracked file.
- **Progress:** T01–T20 complete; **next is T21**.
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

## Next task — T21 (Contracts list/detail migration)

- **Goal:** enriched list + username-less detail on `/v1`.
- **Files:** `src/hooks/use-contracts-list.ts`, `src/pages/contracts-list.tsx`,
  `src/pages/contract-detail.tsx`, `src/hooks/use-contract-detail.ts`.
- **Do:** envelope `{data,meta}` + English statuses; `gigName`/`gigFrontImage`/
  `counterparty*`; detail drops `client_username`/`talent_username` (use
  `talentInfo` + counterparty); timeline/index maps to English; `gigId`; 204
  delete/update helpers with `If-Match` if surfaced (OQ-F7).
- **Note:** T17 already migrated `use-contract-detail.ts` and adapted
  `contract-detail.tsx` to v1 types; T21 now mainly owns `use-contracts-list.ts`
  + `contracts-list.tsx`, plus any remaining detail polish.
- **Verify:** list + detail render; status colors/timeline correct; build passes.

### Remaining tasks after T21

- **T22** legacy cleanup — **no `apiMultipart` call sites remain**, so delete the
  shim; also `validateToken`, `types/legacy-chat.ts`, `PaginatedResponse`, the
  legacy `_general` branches, and `src/hooks/USE_CHAT_MESSAGES_IMPLEMENTATION.md`.
- **T23** test-suite updates (fix `use-current-user` + `use-reverse-geocode`);
  **T24** Android build + docs.
- Note: T17 contracts/confirmation/card/detail; T18 `utils/realtime.ts`;
  T19 `use-chat-messages` + `utils/chat.ts`; T20 typing/presence.
- See `tasks.md` for exact steps/verify per task.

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
- 2FA test account: `/tmp/kilo/2fa-account.json` (first two recovery codes consumed).

## Open gaps / decisions to remember

- **OQ-F9** no TOTP status read endpoint → local `pahoy_totp_enabled` hint only.
- **OQ-F10 (needs a backend/deployment decision):** `presign` is PUT-only and the
  bucket is private; `profilePic`/`Gig.*Img` are raw storage **keys**, so persisted
  images cannot render as `<img src>`. T13 previews only the fresh upload via an
  object URL. Needs public read/CDN or a GET presign.
- `/auth/user` always returns `location: null` (by design); `/gigs/search` 422s when
  the caller has no location. `PATCH /auth/update-location` takes `{latitude,longitude}`.
- Auth responses no longer leak internal refresh fields (backend `763d401`, ADR 0010).
- Gig image clearing sends `""` (update schema accepts strings, not null).

## Working conventions (match these when resuming)

1. **One task at a time.** Implement → verify → propose the commit → **wait for the
   user's approval** → commit. Never commit a task unprompted.
2. **Commit style:** Angular Conventional Commits (`feat(scope): …`) with a short
   body of `-` bullets. Stage only the task's files.
3. **Verify every task:** `npm run build` (tsc + vite) and the focused unit tests.
4. **Live integration pattern:** write a temporary
   `src/utils/__tests__/_t<NN>.integration.test.ts` that exercises the real local
   backend, run it, then **delete it before committing** (guarded by
   `describe.skipIf(!API_BASE.startsWith("http://localhost:4000"))`).
5. **Keep the suite baseline:** tests live in `src/**`; vitest excludes `.kilo/**`
   (Agent Manager worktrees are full repo copies). Baseline after T17 is **6
   pre-existing failures** in 2 files — `use-current-user.test.ts` (4) and
   `use-reverse-geocode.consumer-bug.test.tsx` (2) — to be fixed in T23.
   (`contract-card.test.tsx` was migrated in T17 and passes.) Do not add new
   failures; when a source change flips a legacy assertion, update that
   assertion minimally.
6. **OCC helpers** live in `src/utils/{user-location,profile,gig}.ts`; contract
   writes in `src/utils/contract.ts` with the `useIdempotencyKey()` hook. Reuse
   them rather than calling `api` directly for writes.

## Suggested first actions in the new session

1. Read this file + `tasks.md` T21.
2. Start the backend (`environment.md` §3) and confirm
   `curl -s localhost:4000/v1/health/ready`.
3. Execute T21, then propose the commit for approval.
