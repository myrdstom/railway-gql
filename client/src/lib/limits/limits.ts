export const FREE_PLAN = {
  imageGb: 4,
  memoryGb: 0.5,
  vcpu: 1,
  volumeGb: 0.5,
  ephemeralDiskGb: 1,
  monthlyCreditUsd: 1,
} as const;

export const PRICES = {
  memoryGbMonth: 10,
  vcpuMonth: 20,
  volumeGbMonth: 0.15,
} as const;

export type Level = "ok" | "warn" | "over" | "unknown";

const RANK: Record<Level, number> = { unknown: 0, ok: 1, warn: 2, over: 3 };

export function levelFor(value: number | null | undefined, limit: number): Level {
  if (value == null) return "unknown";
  const ratio = value / limit;
  if (ratio >= 1) return "over";
  if (ratio >= 0.8) return "warn";
  return "ok";
}

export function worstLevel(levels: Level[]): Level {
  return levels.reduce<Level>((w, l) => (RANK[l] > RANK[w] ? l : w), "unknown");
}

export const LEVEL_COLOR = {
  ok: "success",
  warn: "warning",
  over: "error",
  unknown: "inherit",
} as const;
