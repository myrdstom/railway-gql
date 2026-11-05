/**
 * Memoizes an async function per key for `ttlMs`. Concurrent callers share one in-flight
 * promise; failures are not cached.
 */
export function cached<T>(ttlMs: number, fn: (key: string) => Promise<T>): (key: string) => Promise<T> {
  const entries = new Map<string, { at: number; value: Promise<T> }>();

  return (key) => {
    const hit = entries.get(key);
    if (hit && Date.now() - hit.at < ttlMs) return hit.value;

    const value = fn(key);
    entries.set(key, { at: Date.now(), value });
    value.catch(() => entries.delete(key));
    return value;
  };
}
