// Shapes returned by the HTTP API (mirrored in client/src/lib/api.ts).

import type { Guardrails } from "./config.js";
import type { RateLimitState } from "./lib/rateLimit.js";

export type DeploymentStatus =
  | "BUILDING"
  | "DEPLOYING"
  | "SUCCESS"
  | "FAILED"
  | "CRASHED"
  | "REMOVED"
  | "REMOVING"
  | "SLEEPING"
  | "SKIPPED"
  | "WAITING"
  | "QUEUED"
  | "INITIALIZING"
  | "NEEDS_APPROVAL";

export interface Usage {
  /** Latest sample of each metric; null when Railway has no data yet (e.g. still deploying). */
  memoryGb: number | null;
  cpuVcpu: number | null;
  ephemeralDiskGb: number | null;
  /** Attached volume, if any. */
  volume: { usedGb: number; sizeGb: number; mountPath: string } | null;
}

export interface Container {
  id: string;
  name: string;
  image: string | null;
  /** Compressed linux/amd64 image size from the registry; null if it couldn't be looked up. */
  imageSizeBytes: number | null;
  createdAt: string;
  /** When the app will delete this container automatically; null if auto-delete is off. */
  expiresAt: string | null;
  status: DeploymentStatus | null;
  url: string | null;
  /** Port the public domain routes to; null without a public domain. */
  port: number | null;
  usage: Usage | null;
}

export interface ImageInfo {
  image: string;
  /** Compressed size of the linux/amd64 image (sum of layers + config), as pulled. */
  sizeBytes: number;
}

export interface LogLine {
  timestamp: string;
  message: string;
  severity: string | null;
}

export interface AppStatus {
  guardrails: Guardrails;
  rateLimit: RateLimitState;
}
