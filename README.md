# Krikbuzz Live

Krikbuzz Live is a real-time cricket match centre for following a persistent demo match. It combines ball-by-ball scoring, a reconnecting WebSocket feed, predictions, fan chat, a leaderboard, an admin simulator and optional Gemini-powered commentary and match questions.

## Features

- Live scoreboard and ordered ball feed backed by persisted MongoDB events.
- WebSocket replay and reconnect support, with Redis Pub/Sub for multiple backend instances.
- Sign-up and login with fan accounts, plus protected admin controls.
- Over-based predictions with duplicate prevention, locking and settlement points.
- Moderated fan chat, live chat updates and a leaderboard.
- Ask the Match answers from verified MongoDB match statistics; unsupported questions should be refused.
- Optional Gemini commentary, moderation and Ask the Match provider integration, with deterministic fallbacks when the provider is not configured or unavailable.
- Responsive match centre and SVG cricket favicon.

## Technology

| Area | Technologies |
|---|---|
| Frontend | React 18, TypeScript, Vite, React Router, TanStack Query, Axios, Zustand |
| Backend | Node.js, Express, TypeScript, WebSocket (`ws`) |
| Persistence | MongoDB with Mongoose and replica-set transactions |
| Cross-instance services | Redis Pub/Sub, simulator lease and chat rate limiting |
| Authentication and validation | JWT, bcrypt, Zod |
| AI | Google Gemini through `@google/generative-ai` |
| Tests | Vitest unit tests and runnable MongoDB, Redis, REST and WebSocket acceptance scripts |

## Architecture

The React client reads match snapshots and history through REST, then subscribes to `/ws` for live ball, commentary, chat and leaderboard events. The Express backend persists deliveries and prediction changes in MongoDB transactions. MongoDB is the source of truth; WebSocket replay catches up clients from their last sequence. When Redis is configured, backend instances publish and subscribe to match events and share simulator ownership and chat rate limits.

Gemini calls run separately from ball persistence and delivery. Ask the Match builds its context from stored match and ball statistics. If Gemini is missing or unavailable, the backend uses documented deterministic fallbacks; a fallback response is not a provider-generated response.

## Project structure

```text
client/                 React and Vite application
  public/               Static assets, including favicon.svg
  src/                  Match UI, features, styles and shared WebSocket client
server/                 Express and WebSocket backend
  src/                  API, simulator, MongoDB models, AI and scoring engine
  src/load/             Runtime acceptance and load-test scripts
scripts/dev.mjs         Starts client and server workspaces together
docker-compose.yml      Local MongoDB replica set and Redis
.env.example            Environment variable template with placeholders
package.json            npm workspace scripts
```

## Prerequisites

- Node.js 20 or newer and npm.
- Docker Desktop with Docker Compose for local MongoDB and Redis, or reachable equivalents.
- Git for source control.
- A Gemini API key only if provider-backed AI is desired.

## Install and configure

From the repository root, install the locked dependencies and make a local environment file:

```powershell
npm.cmd ci
Copy-Item .env.example .env
```

Edit `.env` locally. Set a long random `JWT_SECRET`, a private `ADMIN_EMAIL` and strong `ADMIN_PASSWORD`. Never commit `.env`. `GEMINI_API_KEY` may remain blank for deterministic development fallbacks. `GEMINI_MODEL` defaults to `gemini-3.8-flash`.

## Start MongoDB and Redis with Docker

```powershell
docker compose up -d
docker compose ps
```

The Compose file starts MongoDB 7 as a single-node `rs0` replica set and Redis 7. The MongoDB health check initializes the replica set, which is required for transactions. Stop the services with `docker compose down`; named MongoDB volume data is retained. To remove that data, Docker requires an explicit volume removal command; do not do that unless you intend to delete it.

## Run the application

To start both workspaces from the repository root:

```powershell
npm.cmd run dev
```

Or run them in separate terminals:

```powershell
npm.cmd run dev -w server
npm.cmd run dev -w client
```

The client is available at `http://localhost:5173` and the API at `http://localhost:4000`. The WebSocket endpoint is `ws://localhost:4000/ws?matchId=demo&since=0`.

Seed or update the admin account using the values in `.env`:

```powershell
npm.cmd run seed:admin
```

For a compiled backend, build first and then run `npm.cmd start -w server`. The Vite development client can continue to run separately.

## Environment variables

| Variable | Purpose | Example/default |
|---|---|---|
| `PORT` | Backend HTTP and WebSocket port | `4000` |
| `MONGODB_URI` | MongoDB connection string; transactions require a replica set | `mongodb://localhost:27017/krikbuzz?replicaSet=rs0` |
| `JWT_SECRET` | Secret used to sign authentication tokens | Replace the placeholder with a random secret of at least 24 characters |
| `JWT_EXPIRES_IN` | Token lifetime | `7d` |
| `CLIENT_URL` | Allowed frontend origin | `http://localhost:5173` |
| `REDIS_URL` | Optional Redis URL for Pub/Sub, simulator lease and distributed chat limits | `redis://localhost:6379` |
| `GEMINI_API_KEY` | Optional Google Gemini API key | Blank placeholder in `.env.example` |
| `GEMINI_MODEL` | Gemini model name | `gemini-3.8-flash` |
| `ADMIN_EMAIL` | Admin account email used by the seed command | `admin@example.com` placeholder |
| `ADMIN_PASSWORD` | Admin account password used by the seed command | Replace the placeholder locally |
| `SIMULATOR_INTERVAL_MS` | Demo delivery interval in milliseconds | `1000` |
| `VITE_API_URL` | Public API origin baked into the Vite client build; the WebSocket client derives `ws:` or `wss:` from this URL | `http://localhost:4000` locally |

## Production deployment

This split deployment keeps the browser client static and runs the Express/WebSocket process as a long-lived Render web service.

### Render backend

Create a **Node Web Service** from this repository with:

| Setting | Value |
|---|---|
| Root Directory | `server` |
| Build Command | `npm install --include=dev && npm run build` |
| Start Command | `npm start` |
| Health Check Path | `/api/health` |

The service must use a long-lived Web Service so its WebSocket server and simulator can stay active. Render provides `PORT`; the backend binds to `0.0.0.0` and uses that port. Do not add a second simulator start command.

Set these variables in **Render**, not Vercel:

| Variable | Production value |
|---|---|
| `MONGODB_URI` | MongoDB Atlas SRV URI for the production database and database user |
| `JWT_SECRET` | A generated, private value of at least 24 characters |
| `JWT_EXPIRES_IN` | Optional; defaults to `7d` |
| `CLIENT_URL` | Exact Vercel origin, such as `https://your-project.vercel.app`; multiple trusted origins may be comma-separated |
| `REDIS_URL` | Upstash **TCP** connection URL, normally `rediss://default:<token>@<endpoint>:<port>` |
| `GEMINI_API_KEY` | Optional private provider key; keep it only on Render |
| `GEMINI_MODEL` | Optional; defaults to `gemini-3.8-flash` |
| `SIMULATOR_INTERVAL_MS` | Optional; defaults to `1000` |
| `PORT` | Supplied by Render; do not set a fixed production port |

`ADMIN_EMAIL` and `ADMIN_PASSWORD` are only needed by the one-off `npm run seed:admin` command. They are not needed by the running server after the admin account has been seeded. If seeding in Render, add them temporarily as Render environment variables, run the command once from the service shell, then remove `ADMIN_PASSWORD` from the service environment. Never put either value in the Vercel project.

### Vercel frontend

Create a Vercel project from the same repository with:

| Setting | Value |
|---|---|
| Root Directory | `client` |
| Framework Preset | Vite |
| Build Command | `npm run build` |
| Output Directory | `dist` |

Set `VITE_API_URL` in Vercel to the Render service origin, for example `https://your-service.onrender.com` (no `/api` suffix). It is a public build-time URL, not a secret. The client converts `https:` to `wss:` for live updates. Do not put `JWT_SECRET`, database credentials, Redis tokens, admin passwords or Gemini keys in Vercel variables, `VITE_*` variables, or client source.

`client/vercel.json` rewrites application routes to `index.html`, so direct visits and refreshes on React Router routes resolve to the client application.

### MongoDB Atlas and Upstash

- Create an Atlas database user with access only to the application database and use the Atlas `mongodb+srv://` URI in Render’s `MONGODB_URI`. URL-encode special characters in the username or password. Atlas clusters are replica sets, which supports the application’s MongoDB transactions.
- Add the Render service’s outbound IP ranges from its Render dashboard to the Atlas project IP access list. If you use Render dedicated outbound IPs, allowlist those. Avoid opening Atlas to all IP addresses unless you have consciously accepted that exposure.
- In Upstash, copy the connection string from **Connect → TCP**, not the REST URL/token pair. Put its TLS `rediss://` string in Render’s `REDIS_URL`. The current `redis` package client uses this URL for Pub/Sub, simulator leasing and shared chat limits.
- Keep the Render service, Atlas cluster and Upstash database in nearby regions where possible. Confirm backend logs show successful MongoDB and Redis startup before smoke testing.

### Deployment smoke test

1. Confirm Render reports a healthy service and `GET https://<render-host>/api/health` returns `200` with `{ "status": "ok" }`.
2. Open the Vercel site and confirm its main document and `/favicon.svg` load without failed requests.
3. Sign up and log in, then confirm the browser calls the Render API origin and the WebSocket connects using `wss://`.
4. Observe ball updates and scoreboard changes without reloading. Disconnect/reconnect the browser and confirm missed deliveries replay in increasing sequence order.
5. Send a chat message, submit a prediction before an over starts, and check the leaderboard after settlement.
6. Confirm fan credentials cannot use admin simulation routes; log in as the seeded admin and verify simulator status.
7. Check Render logs for Atlas connection, Redis subscriber connection and simulator startup. Verify there is one simulator timer per process and only one active owner across instances when Redis is enabled.
8. If Gemini is configured, test commentary, moderation and Ask the Match separately; distinguish provider responses from the deterministic fallback.
9. Check that no service secrets appear in Vercel build output, browser bundles or logs. User authentication tokens are client session state and must not be confused with service credentials.

## Build and tests

```powershell
npm.cmd run build
npm.cmd test
```

`npm.cmd test` runs the server scoring-engine unit tests. Runtime acceptance scripts use the real configured MongoDB and Redis services; they do not substitute mocks:

```powershell
node server/src/load/service-check.mjs
node server/src/load/api-acceptance.mjs
node server/src/load/prediction-concurrency.mjs
node server/src/load/simulator-acceptance.mjs
node server/src/load/ws-acceptance.mjs
node server/src/load/redis-multi-instance.mjs
node server/src/load/redis-reconnect.mjs
```

The simulator acceptance script runs for five minutes by default. The WebSocket acceptance script uses 50 clients by default; the Redis multi-instance script expects backend instances on ports 4000 and 4001. Ensure the backend, MongoDB replica set and Redis are running before using these checks. `node server/src/load/gemini-live.mjs all` sends real provider requests and requires an API key and network access; provider failures are reported as failures, not as fallback successes.

Acceptance scripts also accept `API_URL`, `WS_URL`, `WS_URLS`, `CLIENTS` and `DURATION_MS` as test-only overrides. They are not required in Render or Vercel.

## API overview

Protected endpoints use `Authorization: Bearer <token>`.

| Method and path | Access | Purpose |
|---|---|---|
| `GET /api/health` | Public | Backend health status |
| `POST /api/auth/signup` | Public | Create a fan account with `{ name, email, password }` |
| `POST /api/auth/login` | Public | Authenticate with `{ email, password }`; returns a token and user |
| `GET /api/matches` | Public | List match summaries |
| `GET /api/matches/:id` | Public | Read persisted match state |
| `GET /api/matches/:id/balls?since=<seq>` | Public | Read balls in increasing sequence order after a cursor |
| `POST /api/matches/:id/predictions` | Fan JWT | Submit `{ innings, over, bucket }`; one prediction per user and over |
| `GET /api/matches/:id/leaderboard` | Public | List settled prediction points |
| `GET /api/matches/:id/chat` | Public | Read recent approved chat messages |
| `POST /api/matches/:id/chat` | Fan JWT | Submit `{ text }`; rejected moderation returns 422 and rate limits return 429 |
| `POST /api/matches/:id/ask` | Public | Ask `{ question }` using verified match statistics |
| `POST /api/matches/:id/simulate` | Admin JWT | Start or ensure the demo simulator is running |
| `GET /api/admin/status` | Admin JWT | Read simulator and recent-delivery status |

### WebSocket contract

Connect to `/ws?matchId=demo&since=<last-sequence>`. Events are JSON objects with a `type` field:

- `ball`: `{ type, seq, ball, sentAt }`
- `commentary`: `{ type, seq, innings, text, status }`
- `chat`: `{ type, message }`
- `leaderboard`: `{ type, innings, over }`

Join a match with the last sequence the client has processed. The server replays later persisted balls in sequence order and buffers live events during replay.

## Screenshots

Screenshots can be added here when captured from the running application:

| Desktop match centre | Mobile match centre |
|---|---|
| `docs/screenshots/desktop.png` (placeholder) | `docs/screenshots/mobile.png` (placeholder) |

## Security notes

- `.env` and `.env.*` files are ignored; `.env.example` is the only environment template intended for source control.
- Never put API keys, passwords, database credentials or JWT secrets in source files, screenshots, issues or commits.
- Use TLS, managed database and Redis services, secret management, monitoring, backups and measured capacity planning before a production deployment.
