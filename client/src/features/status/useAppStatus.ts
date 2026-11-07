import { useEffect, useState } from "react";
import { api, type AppStatus } from "../../lib/api/api";
import { usePageVisible } from "../../lib/hooks/usePageVisible";

const POLL_MS = 30_000;

export function useAppStatus(): AppStatus | null {
  const visible = usePageVisible();
  const [status, setStatus] = useState<AppStatus | null>(null);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    const load = () =>
      api
        .status()
        .then((s) => !cancelled && setStatus(s))
        .catch(() => {});
    load();
    const t = setInterval(load, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, [visible]);

  return status;
}
