// Live resource usage per service: RAM, CPU and ephemeral disk from Railway's `metrics` query
// (grouped by service), plus attached volumes. These are GraphQL fragments that the container
// queries embed, so a list with usage costs one Railway request instead of two.

import { railwayConfig } from "../../config.js";
import type { Usage } from "../../types.js";

const WINDOW_MS = 15 * 60 * 1000;

type Measurement = "MEMORY_USAGE_GB" | "CPU_USAGE" | "EPHEMERAL_DISK_USAGE_GB";

export interface MetricRow {
  measurement: Measurement;
  tags: { serviceId: string | null };
  values: { ts: number; value: number }[];
}

export interface VolumeEdges {
  edges: { node: { serviceId: string | null; currentSizeMB: number; sizeMB: number; mountPath: string } }[];
}

/** Variable declarations the fragments need (besides `$environmentId: String!`). */
export const USAGE_VARIABLES = "$projectId: String!, $startDate: DateTime!";

/** Top-level `metrics` field. With `forService`, the query must also declare `$serviceId`. */
export const metricsField = (forService = false) => `
  metrics(
    projectId: $projectId
    environmentId: $environmentId
    ${forService ? "serviceId: $serviceId" : ""}
    startDate: $startDate
    measurements: [MEMORY_USAGE_GB, CPU_USAGE, EPHEMERAL_DISK_USAGE_GB]
    groupBy: [SERVICE_ID]
    sampleRateSeconds: 60
  ) {
    measurement
    tags { serviceId }
    values { ts value }
  }
`;

/** Selection inside `environment(id: $environmentId) { ... }`. */
export const VOLUMES_FIELD = "volumeInstances { edges { node { serviceId currentSizeMB sizeMB mountPath } } }";

export function usageVariables(now = Date.now()) {
  return { projectId: railwayConfig().projectId, startDate: new Date(now - WINDOW_MS).toISOString() };
}

const FIELD: Record<Measurement, keyof Omit<Usage, "volume">> = {
  MEMORY_USAGE_GB: "memoryGb",
  CPU_USAGE: "cpuVcpu",
  EPHEMERAL_DISK_USAGE_GB: "ephemeralDiskGb",
};

const emptyUsage = (): Usage => ({ memoryGb: null, cpuVcpu: null, ephemeralDiskGb: null, volume: null });

/** Latest sample per service and measurement, plus volumes, keyed by service id. */
export function parseUsage(metrics: MetricRow[], volumes: VolumeEdges): Map<string, Usage> {
  const usage = new Map<string, Usage>();
  const entry = (id: string) => {
    if (!usage.has(id)) usage.set(id, emptyUsage());
    return usage.get(id)!;
  };

  for (const m of metrics) {
    const latest = m.values.at(-1);
    if (m.tags.serviceId && latest) entry(m.tags.serviceId)[FIELD[m.measurement]] = latest.value;
  }
  for (const { node: v } of volumes.edges) {
    if (!v.serviceId) continue;
    entry(v.serviceId).volume = {
      usedGb: v.currentSizeMB / 1000,
      sizeGb: v.sizeMB / 1000,
      mountPath: v.mountPath,
    };
  }
  return usage;
}
