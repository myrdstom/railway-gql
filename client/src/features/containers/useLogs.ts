import { useCallback, useEffect, useState } from "react";
import { api, type LogLine } from "../../lib/api";

/** Fetches a container's recent logs while `enabled` (e.g. while the logs panel is open). */
export function useLogs(id: string, enabled: boolean) {
  const [lines, setLines] = useState<LogLine[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setLines(await api.logs(id));
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (enabled) load();
  }, [enabled, load]);

  return { lines, error, loading, reload: load };
}
