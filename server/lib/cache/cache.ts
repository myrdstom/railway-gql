export interface CachedFn<T> {
  (key: string): Promise<T>;
  /** Drops every cached entry (e.g. after a write that changes the result). */
  clear(): void;
}

export interface CacheOptions {
  /** Also cache failures for this long, so a broken key isn't retried on every call. Default 0. */
  errorTtlMs?: number;
}

/**
 * Memoizes an async function per key for `ttlMs`. Concurrent callers share one in-flight
 * promise. Failures are dropped immediately unless `errorTtlMs` is set.
 */
export function cached<T>(ttlMs: number, fn: (key: string) => Promise<T>, opts: CacheOptions = {}): CachedFn<T> {
  const entries = new Map<string, { expiresAt: number; value: Promise<T> }>();

  const get = (key: string) => {
    const hit = entries.get(key);
    if (hit && Date.now() < hit.expiresAt) return hit.value;

    const value = fn(key);
    const entry = { expiresAt: Date.now() + ttlMs, value };
    entries.set(key, entry);
    value.catch(() => {
      if (entries.get(key) !== entry) return;
      if (opts.errorTtlMs) entry.expiresAt = Date.now() + opts.errorTtlMs;
      else entries.delete(key);
    });
    return value;
  };

  return Object.assign(get, { clear: () => entries.clear() });
}
