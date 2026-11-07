import type { Guardrails } from "./config.js";
import type { RateLimitState } from "./lib/rateLimit/rateLimit.js";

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
  memoryGb: number | null;
  cpuVcpu: number | null;
  ephemeralDiskGb: number | null;
  volume: { usedGb: number; sizeGb: number; mountPath: string } | null;
}

export interface Container {
  id: string;
  name: string;
  image: string | null;
  imageSizeBytes: number | null;
  createdAt: string;
  expiresAt: string | null;
  status: DeploymentStatus | null;
  url: string | null;
  port: number | null;
  usage: Usage | null;
}

export interface ImageInfo {
  image: string;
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
