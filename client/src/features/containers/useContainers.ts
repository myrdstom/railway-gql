import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TRANSITIONAL_STATUSES } from "../../components";
import { ApiError, api, type Container, type SpinUpInput } from "../../lib/api";
import { usePageVisible } from "../../lib/usePageVisible";

// The server shares one list for 10s and metrics for 60s, so polling faster gains nothing.
export const POLL_BUSY_MS = 5_000;
export const POLL_IDLE_MS = 30_000;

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

  const refresh = useCallback(async () => {
    const startedAt = writes.current;
    try {
      const list = await api.listContainers();
      if (writes.current !== startedAt) return;
      setContainers(list);
      setError(null);
    } catch (err) {
      fail(err);
    }
  }, [fail]);

  const busy =
    pending !== null ||
    removing.size > 0 ||
    (containers ?? []).some((c) => c.status === null || TRANSITIONAL_STATUSES.has(c.status));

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
        setContainers((prev) => [c, ...(prev ?? []).filter((p) => p.id !== c.id)]);
        setError(null);
      } catch (err) {
        fail(err);
      } finally {
        setPending(null);
      }
    },
    [fail],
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
        setContainers((prev) => (prev ?? []).filter((c) => c.id !== id));
        setError(null);
      } catch (err) {
        fail(err);
      } finally {
        track(setRemoving, id, false);
      }
    },
    [fail],
  );

  const setPort = useCallback(
    async (id: string, port: number) => {
      track(setSavingPort, id, true);
      try {
        const updated = await api.setPort(id, port);
        writes.current++;
        setContainers((prev) => (prev ?? []).map((c) => (c.id === id ? updated : c)));
        setError(null);
      } catch (err) {
        fail(err);
      } finally {
        track(setSavingPort, id, false);
      }
    },
    [fail],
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
