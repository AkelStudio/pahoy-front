# Pa·Hoy — Talento local, pa' hoy mismo

Pa·Hoy is a mobile-first platform that connects local talent with clients who need services and products delivered in person. It enables entrepreneurs and independent workers to monetize their skills by prioritizing geographic proximity for service matching.

## Tech Stack

- **React 19** + **TypeScript 5.9** — UI framework with strict typing
- **Vite 8** — Fast dev server and bundler
- **Tailwind CSS 4** — Utility-first styling with custom design tokens
- **React Aria Components** — Accessible, unstyled component primitives
- **React Router 7** — Client-side routing
- **Socket.IO client** — Realtime chat (messages, typing, presence)
- **Motion (Framer Motion)** — Page transitions and animations
- **Leaflet + React Leaflet** — Interactive maps for location selection
- **Recharts** — Data charts

## Getting Started

```bash
# Install dependencies
npm install

# Start development server
npm run dev
```

Open [http://localhost:5173](http://localhost:5173) in your browser.

### Docker (optional)

Start the dev server without installing Node locally:

```bash
docker compose up --build   # first run / after dependency changes
docker compose up           # http://localhost:5173
docker compose down         # stop (keeps the node_modules volume)
docker compose down -v      # stop and drop the node_modules volume
```

The container pins **Node 24.10.0** (matching CI) and runs the same `npm run dev`
server with HMR. Source is bind-mounted; dependencies live in a named volume, so
the host `node_modules` is never required or modified. The defaults point at the
local backend (`http://localhost:4000` REST, `http://localhost:4001` gateway) and
can be overridden via `.env` or shell variables (`VITE_API_URL`,
`VITE_SOCKET_URL`, `VITE_API_PREFIX`, `FRONTEND_PORT`). On Docker Desktop
(macOS/Windows), set `CHOKIDAR_USEPOLLING=true` if HMR stops firing.

The backend still runs from its own compose file:

```bash
docker compose -f ../pahoy-backend/infra/docker-compose.yml up --build
```

## Environment

The app talks to the `pahoy-backend` **`/v1`** API and a Socket.IO gateway. Copy
`.env.example` to `.env` (or `.env.local`) and set:

| Variable | Meaning | Default |
|----------|---------|---------|
| `VITE_API_URL` | API **origin** only (e.g. `http://localhost:4000`). The client appends the prefix; trailing `/` and `/v1` are stripped. | `http://localhost:4000` |
| `VITE_SOCKET_URL` | Socket.IO gateway origin (e.g. `http://localhost:4001`). | `http://localhost:4001` |
| `VITE_API_PREFIX` | Optional API path prefix; change only for testing. | `/v1` |

Local development uses `pahoy-backend` at `:4000` (REST) and `:4001` (gateway).
See `.kilo/specs/pahoy-front-v1-migration/environment.md` for the full runbook.

In the deployed environment both origins are `https://api.pahoy.online` (REST
under `/v1`, Socket.IO under `/socket.io`); see [Deployment](#deployment).

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start Vite dev server |
| `npm run build` | TypeScript check + production build |
| `npm run preview` | Preview production build locally |
| `npm run test` | Run tests (Vitest, single run) |
| `npm run cap:sync` | Copy the web build into the Capacitor Android project |
| `npm run cap:build` | Build + sync + assemble a debug Android APK |
| `npm run cap:open` | Open the Android project in Android Studio |

## Deployment

The SPA is hosted at **https://app.pahoy.online** via S3 + CloudFront
(provisioned by `pahoy-infra`). `.github/workflows/deploy-frontend.yml` runs on
push to `main`:

1. `npm ci && npm run build` with `VITE_API_URL`, `VITE_SOCKET_URL` (both
   `https://api.pahoy.online`) and `VITE_API_PREFIX=/v1`.
2. Assume the AWS role via GitHub OIDC.
3. `aws s3 sync dist/ s3://$S3_BUCKET --delete`, then invalidate CloudFront `/*`.

Repository secrets: `AWS_ROLE_ARN` (`PaHoyGitHubActionsFrontendRoleArn`),
`S3_BUCKET` (`PaHoySpaBucketName`), `CLOUDFRONT_DISTRIBUTION_ID`
(`PaHoyCloudFrontDistributionId`), `VITE_API_URL`, `VITE_SOCKET_URL`.

## Project Structure

```
src/
├── components/
│   ├── base/            # Core UI (Button, Input, Select, etc.)
│   └── application/     # Feature components (modals, navigation, maps, chat)
├── hooks/               # Custom React hooks
├── pages/               # Route-level page components
├── providers/           # Context providers (theme, router)
├── styles/              # Global CSS, theme tokens, typography
├── types/               # TypeScript type definitions
├── utils/               # Utilities (API client, auth, coordinates)
└── main.tsx             # App entry point + route definitions
```

## Key Features

- User registration and login with an access/refresh token pair (2FA supported)
- Service ("gig") listing, search with distance filter, and detail view
- Gig creation and editing with presigned image uploads
- Location selection via interactive Leaflet map
- Real-time chat between talent and clients (Socket.IO: messages, typing, presence)
- Contract proposal and management lifecycle
- Profile completion with geolocation and reverse geocoding
- Bottom tab navigation (Home, Search, Chambas, Messages, Profile)

> **API contract:** the app targets the backend `/v1` API defined in
> `pahoy-backend/docs/frontend-integration.md` and `openapi.json`. The migration
> record lives in `.kilo/specs/pahoy-front-v1-migration/`.

## Design

All UI/UX decisions follow the Figma design system:
https://www.figma.com/design/21azV7Zha4GR2qbyTrCOBk/Pa--Hoy---App-Design
