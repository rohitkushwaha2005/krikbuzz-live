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
