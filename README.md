# Spinner

Spin Docker containers up and down on [Railway](https://railway.com) using its public GraphQL API
(`https://backboard.railway.com/graphql/v2`).

- **Spin up** → `serviceCreate` with `source: { image }` (Railway deploys it automatically), plus
  `serviceDomainCreate` when a public port is given.
- **Status** → `environment.serviceInstances { latestDeployment { status } }`, polled every 3s while
  a deployment is in progress.
- **Spin down** → `serviceDelete` (removes the service and all its deployments).

Only services whose name starts with `spin-` are listed or deletable, so the app can't touch other
services in the same project.

## Free plan checks

- The image dropdown offers presets that need no env vars and fit the Free plan. You can also type
  any public image (Docker Hub, ghcr.io, quay.io, GitLab…).
- Before spin-up, the image's size is read from its registry and compared with the 4 GB limit.
- Each container has a collapsible **Usage** panel. It compares image size, RAM, vCPU, volume and
  ephemeral disk with the Free plan limits; RAM, CPU and disk are live Railway metrics.
- **Free plan check** flags every container over a limit, and checks the estimated monthly cost
  against the $1/month Free credit.
- The limits live in `client/src/lib/limits.ts`; change them there for other plans.

## Stack & layout

The browser never sees the Railway token; only the Express server talks to the GraphQL API.

```
server/
  index.ts            entry: starts the app
  app.ts              Express app: routers, SPA, error handling
  config.ts           env vars and constants
  types.ts            API response shapes
  lib/                graphql client, HttpError, async cache
  utils/              image-ref parsing, request validation
  services/           containers (create/list/delete), usage (metrics), registry (image size), environment
  routes/             /api/containers, /api/images
  middleware/         asyncHandler, errorHandler, SPA static serving
client/src/
  theme/              MUI theme (palette, typography, component defaults) + ThemeRoot
  components/         reusable UI: ActionButton, ConfirmButton, ExpandToggle, StatusChip,
                      LevelChip, LevelNote, UsageMeter, SectionHeader, EmptyState
  lib/                api client, formatting, plan limits, metrics, presets, hooks
  features/
    spin-up/          image dropdown, live image check, form
    containers/       data hook, list, card, collapsible usage panel
    plan/             whole-project Free plan summary
```

## Setup

1. Create an **account or workspace token**: <https://railway.com/account/tokens>
2. Create (or choose) a Railway project for the containers and copy its project ID.
3. `cp .env.example .env` and fill in `RAILWAY_TOKEN` and `RAILWAY_PROJECT_ID`.
   `RAILWAY_ENVIRONMENT_ID` is optional; it defaults to the project's primary environment.
4. Install and run:

```bash
npm install
npm run dev        # API on :3001, UI on http://localhost:5173
```

To find the environment IDs, run this in <https://railway.com/graphiql>:

```graphql
query ($id: String!) {
  project(id: $id) { name primaryEnvironmentId environments { edges { node { id name } } } }
}
```

## Deploy to Railway

```bash
npm run build      # vite build -> dist/client, tsc -> dist/server
npm start          # serves API + built UI on $PORT
```

Push the repo to Railway (or run `railway up`). Railway runs `npm run build` and `npm start`.
Set `RAILWAY_TOKEN`, `RAILWAY_PROJECT_ID` and, optionally, `RAILWAY_ENVIRONMENT_ID` as service
variables. Keep the spun-up containers in a separate project from the app itself.

## API

| Method | Path                  | Body                         |
| ------ | --------------------- | ---------------------------- |
| GET    | `/api/containers`     |                              |
| POST   | `/api/containers`     | `{ image, name?, port? }`    |
| GET    | `/api/containers/:id` |                              |
| DELETE | `/api/containers/:id` |                              |
| GET    | `/api/images?image=`  |                              |
