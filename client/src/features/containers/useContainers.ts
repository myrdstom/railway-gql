import { useCallback, useEffect, useState } from "react";
import { TRANSITIONAL_STATUSES } from "../../components";
import { api, type Container, type SpinUpInput } from "../../lib/api";

const POLL_BUSY_MS = 3000;
const POLL_IDLE_MS = 15000;

/** Container list state + spin up / spin down actions, with polling while anything is changing. */
export function useContainers() {
  const [containers, setContainers] = useState<Container[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [removing, setRemoving] = useState<ReadonlySet<string>>(new Set());

  const refresh = useCallback(async () => {
    try {
      setContainers(await api.listContainers());
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    }
  }, []);

  const busy =
    creating ||
    removing.size > 0 ||
    (containers ?? []).some((c) => c.status === null || TRANSITIONAL_STATUSES.has(c.status));

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, busy ? POLL_BUSY_MS : POLL_IDLE_MS);
    return () => clearInterval(t);
  }, [refresh, busy]);

  const spinUp = useCallback(async (input: SpinUpInput) => {
    setCreating(true);
    try {
      const c = await api.createContainer(input);
      setContainers((prev) => [c, ...(prev ?? []).filter((p) => p.id !== c.id)]);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setCreating(false);
    }
  }, []);

  const spinDown = useCallback(async (id: string) => {
    setRemoving((s) => new Set(s).add(id));
    try {
      await api.deleteContainer(id);
      setContainers((prev) => (prev ?? []).filter((c) => c.id !== id));
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setRemoving((s) => {
        const next = new Set(s);
        next.delete(id);
        return next;
      });
    }
  }, []);

  return {
    containers,
    error,
    clearError: () => setError(null),
    creating,
    isRemoving: (id: string) => removing.has(id),
    refresh,
    spinUp,
    spinDown,
  };
}
