# Spinner

[![CI](https://github.com/myrdstom/railway-gql/actions/workflows/ci.yml/badge.svg)](https://github.com/myrdstom/railway-gql/actions/workflows/ci.yml)

Spin Docker containers up and down on [Railway](https://railway.com) using its public GraphQL API
(`https://backboard.railway.com/graphql/v2`).

| Action | Railway API |
| --- | --- |
| Spin up | `serviceCreate` with `source: { image }` (Railway deploys it), plus `serviceDomainCreate` for a public URL |
| List + status + usage | One request: `environment { serviceInstances, volumeInstances }` and `metrics(groupBy: SERVICE_ID)` |
| Logs | `deploymentLogs(deploymentId)` |
| Change port | `serviceDomainUpdate` (or `serviceDomainCreate` if there's no domain yet) |
| Spin down | `serviceDelete` (removes the service and all its deployments) |

Only services whose name starts with `spin-` are listed, shown or changed, so the app can't touch
other services in the same project.

## Features

- **Sign-in page**: one username and password, set with `APP_USERNAME` and `APP_PASSWORD`.
- **Image dropdown** of presets that need no env vars and fit the Free plan, or any public image
  (Docker Hub, ghcr.io, quay.io, GitLab…). The image's size is read from its registry before
  spin-up and compared with the 4 GB limit.
- **Usage panel** per container: image size, RAM, vCPU, volume and ephemeral disk against the Free
  plan limits, with notes on what each number means (samples, compressed size, cost estimate).
- **Free plan check** flags every breach and compares estimated monthly cost with the $1 credit.
- **Logs panel**, opened automatically when a container crashes or fails to deploy.
- **Port editor**: fixes the "URL returns 502" case (see [Ports](#ports)).
- **Instant feedback**: a "queued" card appears the moment you click Spin up.

## Ports

The port you enter decides **where Railway's public URL sends traffic**. It doesn't change what the
app inside the container listens on, which the image decides (nginx: 80, Grafana: 3000…).

- Port matches the app: the URL works.
- Port doesn't match: the container shows **SUCCESS** but the URL returns **502**. Fix it with the
  port editor on the card; the URL stays the same and nothing redeploys.
- No port: no public URL (for private services such as Redis).

Presets fill in the right port. For a custom image, check its docs or the `EXPOSE` line in its
Dockerfile. A 502 for the first few seconds of a deploy is normal while the app starts.

## Guardrails

The deployed app spends real money on your Railway account, so it protects itself:

| Risk | Guardrail | Config |
| --- | --- | --- |
| Anyone with the URL can start containers | Sign-in page; every API route needs a session cookie. Deployed without a password, the app refuses all requests rather than running open | `APP_USERNAME`, `APP_PASSWORD` |
| Password guessing | 10 failed sign-ins per IP per 15 minutes, then 429 | |
| Too many containers | Creating fails with 409 at the cap; creates are handled one at a time so simultaneous requests can't exceed it; the UI disables Spin up and says why | `MAX_CONTAINERS` (default 3) |
| Forgotten containers keep billing | Deleted automatically after a TTL; each card shows a countdown | `CONTAINER_TTL_MINUTES` (default 60, 0 = off) |
| Token reaches other projects | Use a workspace token for a dedicated workspace | `RAILWAY_TOKEN` |
| Bill runs away anyway | Set a usage limit in Railway: Workspace → Usage | Railway dashboard |

### Railway API budget

Railway allows **100 API requests/hour on Free, 1,000 on Hobby** and 10,000 on Pro, per token.

| Source | Requests |
| --- | --- |
| Container list (instances + usage in one query, shared by all tabs for 10 s) | 1 per refresh |
| An open tab, idle (refresh every 2 min) | ~30/hour |
| Fast refresh (every 10 s), only for 3 min after a change | ~18 per change |
| Spin up / spin down / port change | ~4 / 2 / 3 |
| Auto-delete, with no tab open | ~2/hour, plus 2 per expired container |

The auto-delete check wakes every minute but only calls Railway when a known expiry is due (and
re-scans every 30 minutes). Refreshing stops while the tab is hidden. On a 429 the server stops
calling Railway until `Retry-After`, and the UI pauses and shows a countdown. Remaining quota is
shown under the form.

## Design decisions

- **Spin down deletes the service** rather than stopping its deployment. A stopped service still
  counts against the project and is easy to forget; delete is a clean create/destroy lifecycle.
- **The Railway token stays on the server.** The browser only talks to this app's API, which
  validates input and limits what can be done (prefix ownership, cap, TTL).
- **Ownership by name prefix** (`spin-`) is simple and visible in the Railway dashboard. A real
  multi-user version would record ownership in a database.
- **Stateless signed sessions**: the cookie holds `username.expiry.HMAC`, so there's no session
  store and sign-ins survive redeploys. HttpOnly + SameSite=Lax (+ Secure behind Railway's HTTPS)
  also blocks cross-site requests that would use the cookie. One shared account is enough for a
  demo; not for multiple users.
- **Polling instead of websockets**: Railway does offer subscriptions, but polling through a
  shared server cache keeps the API usage predictable and the code small.

## Known limitations

- No env vars for spun-up containers, so images that need configuration (databases with
  passwords, apps that read their port from a variable) can't be set up from the UI.
- Public images only; private registries aren't supported.
- Image sizes come from anonymous registry requests, which Docker Hub rate-limits per IP. On a
  busy shared IP, lookups may fail (shown as a warning; spin-up still works).
- Ownership is by name only: a service named `spin-…` created by hand in the target project is
  treated as this app's.

With more time: per-user accounts and ownership, env vars for custom images, streaming logs via
Railway's GraphQL subscriptions, and end-to-end tests against a sandbox project.

## Stack & layout

```
server/
  index.ts            entry: starts the app and the reaper
  app.ts              Express app: health check, sign-in, auth guard, routers, SPA, errors
  config.ts           env vars, auth settings, guardrails and constants
  types.ts            API response shapes
  lib/                graphql client, rate-limit tracking, sessions, login throttle, HttpError, cache
  utils/              image-ref parsing, request validation
  services/           one folder per service, with its test: containers, instances, domains,
                      logs, usage, registry, environment, reaper, expirySchedule
  routes/             /api/session|login|logout, /api/containers, /api/images, /api/status
  middleware/         requireAuth, asyncHandler, errorHandler, SPA static serving
client/src/
  theme/              MUI theme + ThemeRoot
  components/         reusable UI: ActionButton, ConfirmButton, ExpandToggle, InlineNumberEdit,
                      LogViewer, StatusChip, LevelChip, LevelNote, UsageMeter, SectionHeader, EmptyState
  lib/                api client, formatting, plan limits, metrics, presets, hooks
  features/
    auth/             sign-in page, session hook
    spin-up/          image dropdown, live image check, form
    containers/       data hook, list, card, usage panel, logs, port editor, expiry countdown
    plan/             whole-project Free plan summary
    status/           guardrails note, rate-limit banner
```

## Setup

Requires Node 22.12+.

1. Create a **workspace or account token**: <https://railway.com/account/tokens>. Project tokens
   won't work.
2. Create an empty Railway project for the containers and copy its project ID.
3. `cp .env.example .env` and fill it in (`SPINNER_PROJECT_ID` is that project's ID).
4. Install and run:

```bash
npm install
npm run dev        # API on :3001, UI on http://localhost:5173
```

Without `APP_PASSWORD`, local dev skips sign-in. Set it to try the sign-in page.

To find environment IDs, run this in <https://railway.com/graphiql>:

```graphql
query ($id: String!) {
  project(id: $id) { name primaryEnvironmentId environments { edges { node { id name } } } }
}
```

## Tests

```bash
npm test               # all unit tests (server in Node, client in jsdom)
npm run test:coverage  # with coverage; fails below 95% lines/statements/functions or 90% branches
npm run typecheck      # app and test code
```

- **Server**: Vitest + Supertest. The Railway API, registries and `fetch` are mocked, so tests
  never touch a real account. Covers validation, image-ref parsing, caching, rate-limit handling,
  sessions and sign-in throttling, every service, the reaper, auth and every route.
- **Client**: Vitest + Testing Library + jsdom. Covers lib functions, every reusable component,
  the hooks (polling, back-off, tab visibility, optimistic updates, session) and each feature.

CI (`.github/workflows/ci.yml`) runs typecheck, tests with coverage and the build on Node 22 and
24 for every push and pull request, and uploads the HTML coverage report as an artifact.

## Deploy to Railway

`railway.json` sets the build (`npm run build`), start (`npm start`) and health check (`/healthz`).

1. Create a **separate** project to host the app (not the one containers go into).
2. Deploy the repo to it (New Project → Deploy from GitHub repo, or `railway up`).
3. Set these service variables:

| Variable | Value |
| --- | --- |
| `RAILWAY_TOKEN` | Your account/workspace token |
| `SPINNER_PROJECT_ID` | The containers' project |
| `APP_USERNAME`, `APP_PASSWORD` | Your sign-in |
| `MAX_CONTAINERS`, `CONTAINER_TTL_MINUTES` | Optional |

4. Generate a public domain (Settings → Networking).

Don't set `PORT` (Railway provides it) or `RAILWAY_PROJECT_ID` (Railway injects it, pointing at
the hosting project; that's why the target is `SPINNER_PROJECT_ID`).

## API

| Method | Path                       | Body / query                | Auth |
| ------ | -------------------------- | --------------------------- | ---- |
| GET    | `/healthz`                 |                             | no   |
| GET    | `/api/session`             | who is signed in            | no   |
| POST   | `/api/login`               | `{ username, password }`    | no   |
| POST   | `/api/logout`              |                             | no   |
| GET    | `/api/status`              | guardrails + API quota      | yes  |
| GET    | `/api/containers`          |                             | yes  |
| POST   | `/api/containers`          | `{ image, name?, port? }`   | yes  |
| GET    | `/api/containers/:id`      |                             | yes  |
| DELETE | `/api/containers/:id`      |                             | yes  |
| PUT    | `/api/containers/:id/port` | `{ port }`                  | yes  |
| GET    | `/api/containers/:id/logs` |                             | yes  |
| GET    | `/api/images`              | `?image=nginx:alpine`       | yes  |
