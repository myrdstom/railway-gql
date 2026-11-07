// Deletes containers once they pass their expiry time, so a forgotten demo can't run up a bill.
// It wakes every minute but only calls Railway when a known expiry is due (or for a slow
// re-scan), so an idle deployment costs almost no API quota.

import { REAPER_TICK_MS, guardrails } from "../../config.js";
import { deleteContainer, listContainers } from "../containers/containers.js";
import { isCheckDue, scheduleNextCheck } from "../expirySchedule/expirySchedule.js";

/** Deletes every expired container. Returns the ids it deleted. */
export async function reapExpired(now = Date.now()): Promise<string[]> {
  if (guardrails().ttlMinutes <= 0 || !isCheckDue(now)) return [];

  const list = await listContainers();
  const isExpired = (c: (typeof list)[number]) => c.expiresAt !== null && Date.parse(c.expiresAt) <= now;

  const deleted: string[] = [];
  const failed: (string | null)[] = [];
  for (const c of list.filter(isExpired)) {
    try {
      await deleteContainer(c.id);
      deleted.push(c.id);
      console.log(`Auto-deleted expired container ${c.name}`);
    } catch (err) {
      failed.push(c.expiresAt); // already past, so the next tick retries it
      console.warn(`Failed to auto-delete ${c.name}:`, (err as Error).message);
    }
  }

  scheduleNextCheck([...list.filter((c) => !isExpired(c)).map((c) => c.expiresAt), ...failed], now);
  return deleted;
}

/** Runs reapExpired on an interval. Returns a stop function. */
export function startReaper(intervalMs = REAPER_TICK_MS): () => void {
  const tick = () => {
    reapExpired().catch((err) => console.warn("Reaper run failed:", (err as Error).message));
  };
  const timer = setInterval(tick, intervalMs);
  timer.unref();
  return () => clearInterval(timer);
}
