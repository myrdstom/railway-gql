export const MAX_FAILURES = 10;
export const WINDOW_MS = 15 * 60 * 1000;
const MAX_TRACKED = 10_000;

const failures = new Map<string, { count: number; since: number }>();

const current = (ip: string, now: number) => {
  const f = failures.get(ip);
  if (f && now - f.since >= WINDOW_MS) {
    failures.delete(ip);
    return undefined;
  }
  return f;
};

export function loginBlockedFor(ip: string, now = Date.now()): number {
  const f = current(ip, now);
  if (!f || f.count < MAX_FAILURES) return 0;
  return Math.ceil((f.since + WINDOW_MS - now) / 1000);
}

export function recordLoginFailure(ip: string, now = Date.now()) {
  if (failures.size >= MAX_TRACKED) failures.clear();
  const f = current(ip, now);
  if (f) f.count++;
  else failures.set(ip, { count: 1, since: now });
}

export function clearLoginFailures(ip: string) {
  failures.delete(ip);
}

export function resetLoginThrottle() {
  failures.clear();
}
