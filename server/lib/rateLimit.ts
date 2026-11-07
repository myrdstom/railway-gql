// Tracks Railway's API rate limit from response headers, so we can stop calling the API
// once it has said "429, retry after N seconds" instead of burning more requests.
// Docs: https://docs.railway.com/integrations/api (100 req/h Free, 1000 Hobby, 10000 Pro)

export interface RateLimitState {
  limit: number | null;
  remaining: number | null;
  /** When the current window resets (ISO), if Railway told us. */
  resetAt: string | null;
  /** While set and in the future, calls are refused locally. */
  blockedUntil: string | null;
}

const DEFAULT_RETRY_SECONDS = 60;

let state: RateLimitState = { limit: null, remaining: null, resetAt: null, blockedUntil: null };

export const rateLimitState = (): RateLimitState => ({ ...state });

export function resetRateLimitState() {
  state = { limit: null, remaining: null, resetAt: null, blockedUntil: null };
}

function num(value: string | null): number | null {
  if (value === null || value.trim() === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/** Accepts epoch seconds, epoch ms, delta seconds or an HTTP/ISO date. */
export function parseResetTime(value: string | null, now = Date.now()): Date | null {
  if (!value) return null;
  const n = num(value);
  if (n !== null) {
    if (n > 1e12) return new Date(n); // epoch ms
    if (n > 1e9) return new Date(n * 1000); // epoch seconds
    return new Date(now + n * 1000); // seconds from now
  }
  const t = Date.parse(value);
  return Number.isNaN(t) ? null : new Date(t);
}

/** Seconds until the local block lifts, or 0 if not blocked. */
export function blockedForSeconds(now = Date.now()): number {
  if (!state.blockedUntil) return 0;
  const ms = Date.parse(state.blockedUntil) - now;
  return ms > 0 ? Math.ceil(ms / 1000) : 0;
}

/** Records rate-limit headers from a Railway response. Returns retry seconds on a 429. */
export function recordResponse(res: Response, now = Date.now()): number | null {
  const h = res.headers;
  const limit = num(h.get("x-ratelimit-limit"));
  const remaining = num(h.get("x-ratelimit-remaining"));
  const reset = parseResetTime(h.get("x-ratelimit-reset"), now);
  if (limit !== null) state.limit = limit;
  if (remaining !== null) state.remaining = remaining;
  if (reset) state.resetAt = reset.toISOString();

  if (res.status !== 429) return null;

  const retryAt =
    parseResetTime(h.get("retry-after"), now) ?? reset ?? new Date(now + DEFAULT_RETRY_SECONDS * 1000);
  const seconds = Math.max(1, Math.ceil((retryAt.getTime() - now) / 1000));
  state.blockedUntil = new Date(now + seconds * 1000).toISOString();
  state.remaining = 0;
  return seconds;
}
