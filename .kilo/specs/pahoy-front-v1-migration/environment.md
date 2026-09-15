# Environment runbook — `pahoy-front-v1-migration`

Local development environment for the `/v1` frontend migration. Verified
2026-09-15: API `:4000`, gateway `:4001`, DB/Redis healthy, full 2FA flow passes,
CORS allows `http://localhost:5173`.

## 1. Infrastructure (Docker, already provisioned)

| Container | Image | Host port(s) | Notes |
| --- | --- | --- | --- |
| `pahoy-pg-dev` | `postgis/postgis:16-3.4` | **5433** → 5432 | user/pass/db = `pahoy` (note: **5433**, not 5432) |
| `pahoy-redis-dev` | `redis:7-alpine` | 6379 | Socket.IO adapter |
| `pahoy-minio-dev` | `minio/minio` | 9000 / 9001 | bucket `pahoy` exists; `minioadmin`/`minioadmin` |

```bash
# If they are not running:
docker start pahoy-pg-dev pahoy-redis-dev pahoy-minio-dev
```

## 2. Toolchain

- Node **v24.10.0** (satisfies backend `engines.node >=24`).
- pnpm **11.24.0** (backend `packageManager`). Corepack's cache was corrupt;
  repaired with `corepack install -g pnpm@11.24.0 && corepack enable`.

## 3. Backend (`../pahoy-backend`)

`apps/api` and `apps/gateway` read `process.env` directly (no dotenv), and
`packages/db` loads `.env` from its own cwd. Therefore **export the root `.env`
before every command**.

```bash
cd ../pahoy-backend
set -a; . ./.env; set +a           # root .env is git-ignored; created for local dev

pnpm --filter @pahoy/db db:generate
pnpm --filter @pahoy/db db:deploy   # migrations already applied
pnpm --filter @pahoy/db db:seed

pnpm --filter @pahoy/api dev        # :4000
pnpm --filter @pahoy/gateway dev    # :4001
```

Local `../pahoy-backend/.env` (git-ignored) key values: `DATABASE_URL` points at
**`localhost:5433`**, `REDIS_URL=redis://localhost:6379`, `S3_ENDPOINT=http://localhost:9000`,
`CORS_ORIGINS=http://localhost:5173,...`.

## 4. Frontend (`pahoy-front`)

`.env.local` (git-ignored) overrides the prod value in `.env`:

```env
VITE_API_URL=http://localhost:4000
VITE_SOCKET_URL=http://localhost:4001
```

`npm run dev` → `http://localhost:5173`. During the migration the app still calls
`/api/*`, so screens will fail until transport tasks land — that is expected.

## 5. Test accounts (local dev DB)

| Account | Purpose |
| --- | --- |
| register new | created during smoke tests |
| `twofa+<ts>@pahoy.local` | TOTP-enabled (secret + recovery codes saved to `/tmp/kilo/2fa-account.json`) |
| `TEST_USER/EMAIL/PASSWORD` in `pahoy-front/.env` | generic login fixture |

## 6. Verified contract (2026-09-15)

- `register` / non-2FA `login` → `{accessToken, refreshToken, user}`.
- 2FA: `login` → `{requires2fa, tempToken}`; `/auth/totp/verify` → clean token pair.
- `/auth/user`, `/profile/retrieve` (`ETag: v1`, `version`), `/media/presign`
  (`{url,key,headers}`) all match `openapi.json`.
- `GET /v1/health/ready` → `{status:"ok",db:"up",redis:"up"}`; Socket.IO handshake 200.

## 7. Known backend issues to raise (non-blocking for the frontend)

1. ~~**Internal token fields leaked.**~~ **Fixed upstream** (backend `763d401`,
   ADR 0010): `issueTokenPair()` no longer returns the refresh hash, so register /
   non-2FA login / refresh return exactly `{accessToken, refreshToken, user}`.
   Locked by `response-shape.integration.test.ts`. The TOTP `verify` path was
   already clean.
2. **No TOTP status read** (`UserResponse` has no `totpEnabled`) — tracked as OQ-F9.
3. Infra Postgres is exposed on **5433**; any doc/default assuming 5432 will fail.
4. **`location` is never returned by `/auth/user`** (by design —
   `apps/api/src/auth/service.ts` sets `location: null`; PostGIS is exposed via geo
   endpoints). `PATCH /auth/update-location` takes `{latitude,longitude}`, requires
   `If-Match` (428/412), and returns the user with an incremented `version` but no
   location. Use the submitted coordinates for UI state.
5. **`GET /gigs/search` needs a location.** With no query params it uses the
   caller's stored location and returns **422** `VALIDATION_ERROR`
   (`location: ["latitude/longitude required (none set yet)"]`) when the user has
   none. Explicit `?latitude=&longitude=` works. T09's home screen catches this and
   shows the empty state; it populates once the user sets a location (T07).
6. **Stored media keys have no read URL.** `presign` only signs **PUT**
   (`PutObjectCommand`); there is no GET presign and the local bucket is
   `private`. `ProfileResponse.profilePic` and `Gig.*Img` are raw storage **keys**
   (`<userId>/<scope>/<name>`), so they cannot be used directly as `<img src>`.
   Needs a backend/deployment decision (public bucket or ingress/CDN read, or a
   GET/download presign endpoint) — tracked as OQ-F10. Until then, T13 previews
   the freshly uploaded image from a local object URL; persisted images will not
   render.

## 8. Session note

Backend `dev` processes are session-scoped background tasks. In a new session,
re-run §3 to bring API/gateway up before running the app.
