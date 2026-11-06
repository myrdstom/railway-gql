// Environment configuration. Read through functions (not module constants) so values are
// validated lazily and tests can change process.env between cases.

import { HttpError } from "./lib/errors.js";

export const RAILWAY_API_URL = "https://backboard.railway.com/graphql/v2";

/** Every service this app creates gets this name prefix; only those can be listed or changed. */
export const NAME_PREFIX = "spin-";

/** How long a container list is shared between requests/tabs (keeps us under the API rate limit). */
export const LIST_CACHE_MS = 10_000;
/** Railway samples metrics about once a minute, so fetching them more often is wasted quota. */
export const USAGE_CACHE_MS = 60_000;
/** How often expired containers are looked for and deleted. */
export const REAPER_INTERVAL_MS = 2 * 60_000;

export const PORT = Number(process.env.PORT) || 3001;

export interface RailwayConfig {
  token: string;
  projectId: string;
  environmentId?: string;
}

export function railwayConfig(): RailwayConfig {
  const token = process.env.RAILWAY_TOKEN;
  const projectId = process.env.RAILWAY_PROJECT_ID;
  if (!token || !projectId) {
    throw new HttpError(500, "RAILWAY_TOKEN and RAILWAY_PROJECT_ID must be set");
  }
  return { token, projectId, environmentId: process.env.RAILWAY_ENVIRONMENT_ID || undefined };
}

function intEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 ? n : fallback;
}

export interface Guardrails {
  /** Max containers this app keeps at once. */
  maxContainers: number;
  /** Containers are deleted this many minutes after creation; 0 disables auto-delete. */
  ttlMinutes: number;
}

export function guardrails(): Guardrails {
  return {
    maxContainers: Math.max(1, intEnv("MAX_CONTAINERS", 3)),
    ttlMinutes: intEnv("CONTAINER_TTL_MINUTES", 60),
  };
}

/** Shared password for the whole app (HTTP basic auth). Unset = no auth, for local dev. */
export const appPassword = () => process.env.APP_PASSWORD || undefined;
