// When the reaper next needs to look at Railway. Every container list reports its expiry
// times here, so the reaper can sleep until one is due instead of polling the API.

import { REAPER_RESCAN_MS } from "../../config.js";

/** Epoch ms of the next check. 0 = check on the next tick (e.g. right after startup). */
let nextCheckAt = 0;

/** A container with this expiry exists: make sure the reaper wakes up for it. */
export function noteExpiry(expiresAt: string | null) {
  if (!expiresAt) return;
  nextCheckAt = Math.min(nextCheckAt, Date.parse(expiresAt));
}

export const isCheckDue = (now = Date.now()) => now >= nextCheckAt;

/** After a check: wake for the earliest remaining expiry, or re-scan later regardless. */
export function scheduleNextCheck(expiries: (string | null)[], now = Date.now()) {
  nextCheckAt = now + REAPER_RESCAN_MS;
  for (const e of expiries) noteExpiry(e);
}

export const nextCheck = () => nextCheckAt;

/** For tests. */
export function resetExpirySchedule() {
  nextCheckAt = 0;
}
