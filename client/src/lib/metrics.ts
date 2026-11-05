// Turns a container's raw usage into free-plan metrics (value vs limit, with a level).

import type { Container } from "./api";
import { formatGb, formatVcpu } from "./format";
import { FREE_PLAN, PRICES, levelFor, type Level } from "./limits";

export interface Metric {
  key: "image" | "memory" | "cpu" | "volume" | "ephemeral";
  label: string;
  /** Measured value in the limit's unit, or null when unknown. */
  value: number | null;
  limit: number;
  valueText: string;
  limitText: string;
  hint: string;
  level: Level;
}

function metric(
  m: Omit<Metric, "level" | "valueText"> & {
    valueText?: string;
    level?: Level;
    format: (v: number) => string;
  },
): Metric {
  const { format, ...rest } = m;
  return {
    ...rest,
    valueText: m.valueText ?? (m.value == null ? "No data yet" : format(m.value)),
    level: m.level ?? levelFor(m.value, m.limit),
  };
}

export function containerMetrics(c: Container): Metric[] {
  const u = c.usage;
  const imageGb = c.imageSizeBytes == null ? null : c.imageSizeBytes / 1e9;
  const vol = u?.volume ?? null;

  return [
    metric({
      key: "image",
      label: "Image size",
      value: imageGb,
      valueText: imageGb == null ? "Unknown" : undefined,
      limit: FREE_PLAN.imageGb,
      limitText: `${FREE_PLAN.imageGb} GB`,
      format: formatGb,
      hint:
        imageGb == null
          ? "Couldn't read the image size from its registry."
          : "Compressed linux/amd64 size, from the image registry.",
    }),
    metric({
      key: "memory",
      label: "RAM",
      value: u?.memoryGb ?? null,
      limit: FREE_PLAN.memoryGb,
      limitText: formatGb(FREE_PLAN.memoryGb),
      format: formatGb,
      hint: "A container that reaches the RAM limit is killed and shows as crashed.",
    }),
    metric({
      key: "cpu",
      label: "vCPU",
      value: u?.cpuVcpu ?? null,
      limit: FREE_PLAN.vcpu,
      limitText: `${FREE_PLAN.vcpu} vCPU`,
      format: formatVcpu,
      hint: "CPU use above the limit is throttled.",
    }),
    metric({
      key: "volume",
      label: "Volume",
      value: vol ? vol.usedGb : null,
      valueText: vol ? `${formatGb(vol.usedGb)} used of ${formatGb(vol.sizeGb)}` : "None attached",
      // A volume provisioned larger than the allowance is over even while mostly empty.
      level: vol && vol.sizeGb > FREE_PLAN.volumeGb ? "over" : undefined,
      limit: FREE_PLAN.volumeGb,
      limitText: formatGb(FREE_PLAN.volumeGb),
      format: formatGb,
      hint: vol
        ? `Persistent disk mounted at ${vol.mountPath}; survives redeploys.`
        : "Persistent disk that survives redeploys. This container has none.",
    }),
    metric({
      key: "ephemeral",
      label: "Ephemeral disk",
      value: u?.ephemeralDiskGb ?? null,
      limit: FREE_PLAN.ephemeralDiskGb,
      limitText: `${FREE_PLAN.ephemeralDiskGb} GB`,
      format: formatGb,
      hint: "The container's own filesystem; wiped on every redeploy.",
    }),
  ];
}

/** Estimated monthly cost if current usage were sustained all month. */
export function monthlyCost(c: Container): number {
  const u = c.usage;
  if (!u) return 0;
  return (
    (u.memoryGb ?? 0) * PRICES.memoryGbMonth +
    (u.cpuVcpu ?? 0) * PRICES.vcpuMonth +
    (u.volume?.sizeGb ?? 0) * PRICES.volumeGbMonth
  );
}
