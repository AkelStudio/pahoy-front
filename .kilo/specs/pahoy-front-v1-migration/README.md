# Plan — PaHoy Frontend `/v1` API Migration

The frontend is migrated from the legacy Django/DRF contract (`/api`, `Token`,
snake_case, DRF pagination, multipart) to the new backend contract (`/v1`,
`Bearer`, camelCase, `{data,meta}`, presigned uploads, `ETag`/`If-Match`,
`Idempotency-Key`, Socket.IO).

## Documents

| Doc | Purpose |
| --- | --- |
| [requirements.md](./requirements.md) | Scope, user stories, acceptance criteria, assumptions, open questions, edge cases. |
| [design.md](./design.md) | Architecture, transport/auth design, endpoint mapping, flows, screen impact, testing, rollout, risks. |
| [tasks.md](./tasks.md) | 25 ordered, verifiable tasks (incl. T05B) in 6 phases, with dependencies and definition of done. |
| [environment.md](./environment.md) | Local runbook: infra ports (Postgres **5433**), toolchain, backend/frontend env, test accounts, verified contract, known backend issues. |

## Execution at a glance

| Phase | Tasks | Outcome |
| --- | --- | --- |
| 0 — Foundations | T01–T03 | Env/deps, access+refresh session store with single-flight refresh, `/v1` transport client + media/ids utils. |
| 1 — Auth & account | T04–T07 (+T05B) | Login/signup on token pair, 2FA login interrupt, **full TOTP settings UI**, account actions, OCC location. |
| 2 — Types & reads | T08–T12 | camelCase models + enums/money, identity/profile, gigs, chat rooms, reviews. |
| 3 — Writes | T13–T17 | Presigned media, profile/gig writes with OCC, idempotent contract create/accept. |
| 4 — Realtime & chat | T18–T21 | Socket.IO client, cursor messages, realtime chat screen, contracts list/detail. |
| 5 — Cleanup & verify | T22–T24 | Remove legacy adapters, update tests, Capacitor build + smoke + docs. |

## Decisions (resolved 2026-09-15)

- **OQ-F1** Chat list: gig name + counterparty from `talentInfo` (cached); last-message preview dropped.
- **OQ-F2** Realtime: Socket.IO now (T18–T20), REST send fallback.
- **OQ-F3** TOTP **settings UI in scope** (T05B): setup/confirm/disable/recovery.
- **OQ-F4** Drop rating/`isVerified`; use `kycVerified`; generic "Cliente"/"Talento" authors.
- **OQ-F6** `VITE_API_URL` origin + `VITE_SOCKET_URL`; client appends `/v1`.
- **Backend target:** local `pnpm dev` (API `:4000`, gateway `:4001`).
- **OQ-F9** (new gap) no TOTP-status read endpoint → local `totpEnabled` hint only.

## Remaining minor questions

- **OQ-F5** Unused endpoints (skills/talents/gigs list) screens — out of scope.
- **OQ-F7** Delete-gig / contract cancel endpoints — migrate only if surfaced.
- **OQ-F8** Refresh-token storage hardening (Secure Storage) — follow-up.

## Definition of Ready (before T01)

1. OQ decisions above accepted.
2. Local backend running with a 2FA-capable test account.
3. `VITE_API_URL` (origin) + `VITE_SOCKET_URL` available locally.
4. Build-order shims accepted for T03 (`apiMultipart`/`validateToken` removed in T22).
5. Local backend running per `environment.md` (API `:4000`, gateway `:4001`, Postgres `:5433`).

## Authoritative references

- `pahoy-backend/docs/frontend-integration.md`
- `pahoy-backend/docs/openapi.json`
- `pahoy-backend/docs/adr/` (0002, 0003, 0004, 0005, 0006)
