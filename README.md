# Spinner

[![CI](https://github.com/myrdstom/railway-gql/actions/workflows/ci.yml/badge.svg)](https://github.com/myrdstom/railway-gql/actions/workflows/ci.yml)

Spin Docker containers up and down on [Railway](https://railway.com) using its public GraphQL API
(`https://backboard.railway.com/graphql/v2`).

| Action | Railway API |
| --- | --- |
| Spin up | `serviceCreate` with `source: { image }` (Railway deploys it), plus `serviceDomainCreate` for a public URL |
| Status | `environment.serviceInstances { latestDeployment { status } }` |
| Usage | `metrics(groupBy: SERVICE_ID)` for RAM / CPU / disk, `volumeInstances` for volumes |
| Logs | `deploymentLogs(deploymentId)` |
| Change port | `serviceDomainUpdate` (or `serviceDomainCreate` if there's no domain yet) |
| Spin down | `serviceDelete` (removes the service and all its deployments) |

Only services whose name starts with `spin-` are listed or changed, so the app can't touch other
services in the same project.

## Features

- **Image dropdown** of presets that need no env vars and fit the Free plan, or any public image
  (Docker Hub, ghcr.io, quay.io, GitLab…). The image's size is read from its registry before
  spin-up and compared with the 4 GB limit.
- **Usage panel** per container: image size, RAM, vCPU, volume and ephemeral disk against the Free
  plan limits, with notes on what each number means (samples, compressed size, cost estimate).
- **Free plan check** flags every breach and compares estimated monthly cost with the $1 credit.
- **Logs panel**, opened automatically when a container crashes or fails to deploy.
- **Port editor**: fix the "URL returns 502" case when the port doesn't match the app.
- **Instant feedback**: a "queued" card appears the moment you click Spin up.

## Guardrails

The deployed app spends real money on your Railway account, so it protects itself:

| Risk | Guardrail | Config |
| --- | --- | --- |
| Anyone with the URL can start containers | One shared password (HTTP basic auth) for the UI and API; `/healthz` stays open for health checks | `APP_PASSWORD` |
| Too many containers | Creating fails with 409 once the cap is reached; the UI disables Spin up and says why | `MAX_CONTAINERS` (default 3) |
| Forgotten containers keep billing | Containers are deleted automatically after a TTL; each card shows a countdown | `CONTAINER_TTL_MINUTES` (default 60, 0 = off) |
| Token reaches other projects | Use a workspace token and a dedicated project | `RAILWAY_TOKEN` |
| Bill runs away anyway | Set a usage limit in Railway: Workspace → Usage | Railway dashboard |

The server logs a warning on startup if `APP_PASSWORD` is not set.

### Staying under Railway's API rate limit

Railway allows **100 API requests/hour on Free, 1,000 on Hobby** and 10,000 on Pro, per token.
Naive polling (every 3 s from each tab, two calls per refresh) would exhaust Free in minutes.

- **Shared server cache**: the container list is cached for 10 s and shared by every tab; usage
  metrics are cached for 60 s (Railway samples them about once a minute anyway).
- **Slower polling**: 5 s while something is deploying, 30 s when idle, and none while the tab is
  hidden.
- **Back off on 429**: the server reads `Retry-After`, refuses further calls locally until then,
  and forwards the header; the UI pauses polling and shows a countdown banner.
- **Quota display**: remaining requests (from `X-RateLimit-*` headers) are shown under the form.

## Design decisions

- **Spin down deletes the service** rather than stopping its deployment. A stopped service still
  counts against the project and is easy to forget; delete is a clean create/destroy lifecycle.
- **The Railway token stays on the server.** The browser only talks to this app's API, which
  validates input and limits what can be done (prefix ownership, cap, TTL).
- **Ownership by name prefix** (`spin-`) is simple and visible in the Railway dashboard. A real
  multi-user version would record ownership in a database.
- **Basic auth instead of a login system**: the browser handles the prompt and sends credentials
  with every fetch, so no session code is needed. Enough for a demo; not for multiple users.
- **Polling instead of websockets**: Railway does offer subscriptions, but polling through a
  shared server cache keeps the API usage predictable and the code small.

With more time: per-user accounts and ownership, env vars for custom images, streaming logs via
Railway's GraphQL subscriptions, and end-to-end tests against a sandbox project.

## Stack & layout

```
server/
  index.ts            entry: starts the app and the reaper
  app.ts              Express app: health check, auth, routers, SPA, error handling
  config.ts           env vars, guardrails and constants
  types.ts            API response shapes
  lib/                graphql client, rate-limit tracking, HttpError, async cache
  utils/              image-ref parsing, request validation
  services/           containers, instances, domains, logs, usage, registry, environment, reaper
  routes/             /api/containers, /api/images, /api/status
  middleware/         basicAuth, asyncHandler, errorHandler, SPA static serving
client/src/
  theme/              MUI theme + ThemeRoot
  components/         reusable UI: ActionButton, ConfirmButton, ExpandToggle, InlineNumberEdit,
                      LogViewer, StatusChip, LevelChip, LevelNote, UsageMeter, SectionHeader, EmptyState
  lib/                api client, formatting, plan limits, metrics, presets, hooks
  features/
    spin-up/          image dropdown, live image check, form
    containers/       data hook, list, card, usage panel, logs, port editor, expiry countdown
    plan/             whole-project Free plan summary
    status/           guardrails note, rate-limit banner
```

## Setup

Requires Node 22.12+.

1. Create a **workspace token**: <https://railway.com/account/tokens>
2. Create an empty Railway project for the containers and copy its project ID.
3. `cp .env.example .env` and fill it in.
4. Install and run:

```bash
npm install
npm run dev        # API on :3001, UI on http://localhost:5173
```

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
  every service, the reaper, auth and every route.
- **Client**: Vitest + Testing Library + jsdom. Covers lib functions, every reusable component,
  the hooks (polling, back-off, tab visibility, optimistic updates) and each feature.

CI (`.github/workflows/ci.yml`) runs typecheck, tests with coverage and the build on Node 22 and
24 for every push and pull request, and uploads the HTML coverage report as an artifact.

## Deploy to Railway

```bash
npm run build      # vite build -> dist/client, tsc -> dist/server
npm start          # serves API + built UI on $PORT
```

Deploy the repo on Railway (New Project → Deploy from GitHub repo). Set `RAILWAY_TOKEN`,
`RAILWAY_PROJECT_ID` and **`APP_PASSWORD`** as service variables, and optionally `MAX_CONTAINERS`
and `CONTAINER_TTL_MINUTES`. Use `/healthz` as the health check path. Keep the spun-up containers
in a different project from the one hosting this app.

## API

| Method | Path                       | Body / query              |
| ------ | -------------------------- | ------------------------- |
| GET    | `/healthz`                 | (no auth)                 |
| GET    | `/api/status`              | guardrails + API quota    |
| GET    | `/api/containers`          |                           |
| POST   | `/api/containers`          | `{ image, name?, port? }` |
| GET    | `/api/containers/:id`      |                           |
| DELETE | `/api/containers/:id`      |                           |
| PUT    | `/api/containers/:id/port` | `{ port }`                |
| GET    | `/api/containers/:id/logs` |                           |
| GET    | `/api/images`              | `?image=nginx:alpine`     |
