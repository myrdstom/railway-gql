// Deletes containers once they pass their expiry time, so a forgotten demo can't run up a bill.

import { REAPER_INTERVAL_MS, guardrails } from "../config.js";
import { deleteContainer, listContainers } from "./containers.js";

/** Deletes every expired container. Returns the ids it deleted. */
export async function reapExpired(now = Date.now()): Promise<string[]> {
  if (guardrails().ttlMinutes <= 0) return [];

  const expired = (await listContainers()).filter(
    (c) => c.expiresAt !== null && Date.parse(c.expiresAt) <= now,
  );

  const deleted: string[] = [];
  for (const c of expired) {
    try {
      await deleteContainer(c.id);
      deleted.push(c.id);
      console.log(`Auto-deleted expired container ${c.name}`);
    } catch (err) {
      console.warn(`Failed to auto-delete ${c.name}:`, (err as Error).message);
    }
  }
  return deleted;
}

/** Runs reapExpired on an interval. Returns a stop function. */
export function startReaper(intervalMs = REAPER_INTERVAL_MS): () => void {
  const tick = () => {
    reapExpired().catch((err) => console.warn("Reaper run failed:", (err as Error).message));
  };
  const timer = setInterval(tick, intervalMs);
  timer.unref();
  return () => clearInterval(timer);
}
