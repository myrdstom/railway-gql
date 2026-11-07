import { useCallback, useEffect, useState } from "react";
import { UNAUTHORIZED_EVENT, api, type Session } from "../../lib/api/api";

export type SessionState =
  | { status: "loading" }
  | { status: "error"; error: string }
  | { status: "ready"; session: Session };

const signedOut = (s: Session): Session => ({ ...s, authenticated: false, username: null });

export function useSession() {
  const [state, setState] = useState<SessionState>({ status: "loading" });

  const load = useCallback(async () => {
    try {
      setState({ status: "ready", session: await api.session() });
    } catch (err) {
      setState({ status: "error", error: (err as Error).message });
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const onUnauthorized = () =>
      setState((s) => (s.status === "ready" ? { status: "ready", session: signedOut(s.session) } : s));
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    const res = await api.login(username, password);
    setState((s) =>
      s.status === "ready" ? { status: "ready", session: { ...s.session, authenticated: true, username: res.username } } : s,
    );
  }, []);

  const logout = useCallback(async () => {
    await api.logout().catch(() => {});
    setState((s) => (s.status === "ready" ? { status: "ready", session: signedOut(s.session) } : s));
  }, []);

  return { state, login, logout, retry: load };
}
