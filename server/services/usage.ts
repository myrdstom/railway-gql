// Live resource usage per service: RAM, CPU and ephemeral disk from Railway's `metrics`
// query (one call, grouped by service), plus attached volumes.

import { USAGE_CACHE_MS, railwayConfig } from "../config.js";
import { cached } from "../lib/cache.js";
import { gql } from "../lib/graphql.js";
import type { Usage } from "../types.js";

const WINDOW_MS = 15 * 60 * 1000;

type Measurement = "MEMORY_USAGE_GB" | "CPU_USAGE" | "EPHEMERAL_DISK_USAGE_GB";

interface UsageQuery {
  metrics: {
    measurement: Measurement;
    tags: { serviceId: string | null };
    values: { ts: number; value: number }[];
  }[];
  environment: {
    volumeInstances: {
      edges: {
        node: { serviceId: string | null; currentSizeMB: number; sizeMB: number; mountPath: string };
      }[];
    };
  };
}

const USAGE_QUERY = `
  query ($projectId: String!, $environmentId: String!, $serviceId: String, $startDate: DateTime!) {
    metrics(
      projectId: $projectId
      environmentId: $environmentId
      serviceId: $serviceId
      startDate: $startDate
      measurements: [MEMORY_USAGE_GB, CPU_USAGE, EPHEMERAL_DISK_USAGE_GB]
      groupBy: [SERVICE_ID]
      sampleRateSeconds: 60
    ) {
      measurement
      tags { serviceId }
      values { ts value }
    }
    environment(id: $environmentId) {
      volumeInstances { edges { node { serviceId currentSizeMB sizeMB mountPath } } }
    }
  }
`;

const FIELD: Record<Measurement, keyof Omit<Usage, "volume">> = {
  MEMORY_USAGE_GB: "memoryGb",
  CPU_USAGE: "cpuVcpu",
  EPHEMERAL_DISK_USAGE_GB: "ephemeralDiskGb",
};

const emptyUsage = (): Usage => ({ memoryGb: null, cpuVcpu: null, ephemeralDiskGb: null, volume: null });

/**
 * Latest usage per service id, for one service or the whole environment.
 * Returns an empty map (rather than failing) when metrics are unavailable.
 */
export async function fetchUsage(environmentId: string, serviceId?: string): Promise<Map<string, Usage>> {
  const usage = new Map<string, Usage>();
  const entry = (id: string) => {
    if (!usage.has(id)) usage.set(id, emptyUsage());
    return usage.get(id)!;
  };

  try {
    const data = await gql<UsageQuery>(USAGE_QUERY, {
      projectId: railwayConfig().projectId,
      environmentId,
      serviceId: serviceId ?? null,
      startDate: new Date(Date.now() - WINDOW_MS).toISOString(),
    });

    for (const m of data.metrics) {
      const latest = m.values.at(-1);
      if (m.tags.serviceId && latest) entry(m.tags.serviceId)[FIELD[m.measurement]] = latest.value;
    }
    for (const { node: v } of data.environment.volumeInstances.edges) {
      if (!v.serviceId) continue;
      entry(v.serviceId).volume = {
        usedGb: v.currentSizeMB / 1000,
        sizeGb: v.sizeMB / 1000,
        mountPath: v.mountPath,
      };
    }
  } catch (err) {
    console.warn("Usage metrics unavailable:", (err as Error).message);
  }
  return usage;
}

/**
 * Environment-wide usage, shared for a minute: Railway samples metrics about once a minute,
 * so polling faster only spends API quota.
 */
export const cachedUsage = cached(USAGE_CACHE_MS, (envId) => fetchUsage(envId));
