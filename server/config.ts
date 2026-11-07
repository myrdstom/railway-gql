import { HttpError } from "./lib/errors/errors.js";

export const RAILWAY_API_URL = "https://backboard.railway.com/graphql/v2";

export const NAME_PREFIX = "spin-";

export const LIST_CACHE_MS = 10_000;
export const REAPER_TICK_MS = 60_000;
export const REAPER_RESCAN_MS = 30 * 60_000;

export const PORT = Number(process.env.PORT) || 3001;

export interface RailwayConfig {
  token: string;
  projectId: string;
  environmentId?: string;
}

export function railwayConfig(): RailwayConfig {
  const token = process.env.RAILWAY_TOKEN;
  const projectId = process.env.SPINNER_PROJECT_ID;
  if (!token || !projectId) {
    throw new HttpError(500, "RAILWAY_TOKEN and SPINNER_PROJECT_ID must be set");
  }
  return { token, projectId, environmentId: process.env.SPINNER_ENVIRONMENT_ID || undefined };
}

function intEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 ? n : fallback;
}

export interface Guardrails {
  maxContainers: number;
  ttlMinutes: number;
}

export function guardrails(): Guardrails {
  return {
    maxContainers: Math.max(1, intEnv("MAX_CONTAINERS", 3)),
    ttlMinutes: intEnv("CONTAINER_TTL_MINUTES", 60),
  };
}

export const onRailway = () => Boolean(process.env.RAILWAY_ENVIRONMENT_NAME || process.env.RAILWAY_SERVICE_ID);

export type AuthSettings =
  | { mode: "off" }
  | { mode: "locked" }
  | { mode: "on"; username: string; password: string; secret: string };

export function authSettings(): AuthSettings {
  const password = process.env.APP_PASSWORD;
  if (!password) return onRailway() ? { mode: "locked" } : { mode: "off" };
  const username = process.env.APP_USERNAME || "admin";
  return { mode: "on", username, password, secret: `spinner:${username}:${password}` };
}
