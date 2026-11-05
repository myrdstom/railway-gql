// Environment configuration, read once and validated lazily so the server can boot
// (and report a clear error) even when variables are missing.

import { HttpError } from "./lib/errors.js";

export const RAILWAY_API_URL = "https://backboard.railway.com/graphql/v2";

/** Every service this app creates gets this name prefix; only those can be listed or spun down. */
export const NAME_PREFIX = "spin-";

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
