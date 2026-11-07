import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TRANSITIONAL_STATUSES } from "../../../components";
import { ApiError, api, type Container, type SpinUpInput } from "../../../lib/api/api";
import { usePageVisible } from "../../../lib/hooks/usePageVisible";

// Each refresh that misses the server's 10s cache is one Railway request (Free: 100/hour,
// Hobby: 1,000/hour). Idle, one tab costs ~30/hour; fast polling is limited to a short window
// after something changes, so a container stuck in a transitional state can't drain the quota.
export const POLL_BUSY_MS = 10_000;
export const POLL_IDLE_MS = 120_000;
/** How long fast polling lasts after the last change (a write, or a status change). */
export const BUSY_WINDOW_MS = 3 * 60_000;

export const PENDING_ID = "pending";

/** A placeholder card shown the moment "Spin up" is clicked, before Railway answers. */
export function pendingContainer(input: SpinUpInput, now = Date.now()): Container {
  return {
    id: PENDING_ID,
    name: input.name ? `spin-${input.name}` : "spin-…",
    image: input.image,
    imageSizeBytes: null,
    createdAt: new Date(now).toISOString(),
    expiresAt: null,
    status: "QUEUED",
    url: null,
    port: input.port ?? null,
    usage: null,
  };
}

/**
 * Container list state + actions. Polls while the tab is visible (faster while something is
 * deploying), and backs off completely until Railway's Retry-After when rate limited.
 */
export function useContainers() {
  const visible = usePageVisible();
  const [containers, setContainers] = useState<Container[] | null>(null);
  const [pending, setPending] = useState<Container | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rateLimitedUntil, setRateLimitedUntil] = useState<number | null>(null);
  const [removing, setRemoving] = useState<ReadonlySet<string>>(new Set());
  const [savingPort, setSavingPort] = useState<ReadonlySet<string>>(new Set());

  const fail = useCallback((err: unknown) => {
    if (err instanceof ApiError && err.isRateLimited) {
      setRateLimitedUntil(Date.now() + (err.retryAfterSeconds ?? 60) * 1000);
    } else {
      setError((err as Error).message);
    }
  }, []);

  // Bumped on every successful write. A refresh that started before a write may return a list
  // without it; such stale results are dropped instead of hiding the change until the next poll.
  const writes = useRef(0);

  // Fast polling only runs within BUSY_WINDOW_MS of the last change. A timer closes the window,
  // rather than a check at render time, since identical poll results don't re-render.
  const [changedAt, setChangedAt] = useState(() => Date.now());
  const [recentChange, setRecentChange] = useState(true);
  const statuses = useRef("");
  const markChanged = useCallback(() => {
    setChangedAt(Date.now());
    setRecentChange(true);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setRecentChange(false), BUSY_WINDOW_MS);
    return () => clearTimeout(t);
  }, [changedAt]);

  const refresh = useCallback(async () => {
    const startedAt = writes.current;
    try {
      const list = await api.listContainers();
      if (writes.current !== startedAt) return;
      const signature = list.map((c) => `${c.id}:${c.status}`).join(",");
      if (signature !== statuses.current) {
        statuses.current = signature;
        markChanged();
      }
      setContainers(list);
      setError(null);
    } catch (err) {
      fail(err);
    }
  }, [fail, markChanged]);

  const transitional = (containers ?? []).some((c) => c.status === null || TRANSITIONAL_STATUSES.has(c.status));
  const busy =
    pending !== null || removing.size > 0 || (transitional && recentChange);

  useEffect(() => {
    if (!visible) return;
    const wait = rateLimitedUntil === null ? 0 : rateLimitedUntil - Date.now();
    if (wait > 0) {
      const t = setTimeout(() => setRateLimitedUntil(null), wait);
      return () => clearTimeout(t);
    }
    refresh();
    const t = setInterval(refresh, busy ? POLL_BUSY_MS : POLL_IDLE_MS);
    return () => clearInterval(t);
  }, [visible, busy, rateLimitedUntil, refresh]);

  const spinUp = useCallback(
    async (input: SpinUpInput) => {
      setPending(pendingContainer(input));
      try {
        const c = await api.createContainer(input);
        writes.current++;
        markChanged();
        setContainers((prev) => [c, ...(prev ?? []).filter((p) => p.id !== c.id)]);
        setError(null);
      } catch (err) {
        fail(err);
      } finally {
        setPending(null);
      }
    },
    [fail, markChanged],
  );

  const track = (set: typeof setRemoving, id: string, on: boolean) =>
    set((s) => {
      const next = new Set(s);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  const spinDown = useCallback(
    async (id: string) => {
      track(setRemoving, id, true);
      try {
        await api.deleteContainer(id);
        writes.current++;
        markChanged();
        setContainers((prev) => (prev ?? []).filter((c) => c.id !== id));
        setError(null);
      } catch (err) {
        fail(err);
      } finally {
        track(setRemoving, id, false);
      }
    },
    [fail, markChanged],
  );

  const setPort = useCallback(
    async (id: string, port: number) => {
      track(setSavingPort, id, true);
      try {
        const updated = await api.setPort(id, port);
        writes.current++;
        markChanged();
        setContainers((prev) => (prev ?? []).map((c) => (c.id === id ? updated : c)));
        setError(null);
      } catch (err) {
        fail(err);
      } finally {
        track(setSavingPort, id, false);
      }
    },
    [fail, markChanged],
  );

  const shown = useMemo(
    () => (containers === null ? null : pending ? [pending, ...containers] : containers),
    [containers, pending],
  );

  return {
    /** Real containers (for counting against limits). */
    containers,
    /** What to render: real containers plus the optimistic placeholder. */
    shown,
    error,
    clearError: () => setError(null),
    rateLimitedUntil,
    creating: pending !== null,
    isRemoving: (id: string) => removing.has(id),
    isSavingPort: (id: string) => savingPort.has(id),
    refresh,
    spinUp,
    spinDown,
    setPort,
  };
}
