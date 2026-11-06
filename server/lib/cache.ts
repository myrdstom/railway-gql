export interface CachedFn<T> {
  (key: string): Promise<T>;
  /** Drops every cached entry (e.g. after a write that changes the result). */
  clear(): void;
}

/**
 * Memoizes an async function per key for `ttlMs`. Concurrent callers share one in-flight
 * promise; failures are not cached.
 */
export function cached<T>(ttlMs: number, fn: (key: string) => Promise<T>): CachedFn<T> {
  const entries = new Map<string, { at: number; value: Promise<T> }>();

  const get = (key: string) => {
    const hit = entries.get(key);
    if (hit && Date.now() - hit.at < ttlMs) return hit.value;

    const value = fn(key);
    const entry = { at: Date.now(), value };
    entries.set(key, entry);
    value.catch(() => {
      if (entries.get(key) === entry) entries.delete(key);
    });
    return value;
  };

  return Object.assign(get, { clear: () => entries.clear() });
}
