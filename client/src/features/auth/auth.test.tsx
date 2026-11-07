import { act, renderHook, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, UNAUTHORIZED_EVENT, api, type Session } from "../../lib/api/api";
import { renderWithTheme } from "../../test/render";
import { LoginPage } from "./LoginPage";
import { useSession } from "./useSession";

vi.mock("../../lib/api/api", async (importOriginal) => (await import("../../test/mockApi")).mockApiModule(importOriginal));

const SIGNED_OUT: Session = { authRequired: true, locked: false, authenticated: false, username: null };

describe("LoginPage", () => {
  it("submits trimmed credentials", async () => {
    const onLogin = vi.fn().mockResolvedValue(undefined);
    const { user } = renderWithTheme(<LoginPage onLogin={onLogin} />);
    await user.type(screen.getByLabelText(/Username/), " paul ");
    await user.type(screen.getByLabelText(/Password/), "pw");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(onLogin).toHaveBeenCalledWith("paul", "pw");
  });

  it("shows the error and clears the password on failure", async () => {
    const onLogin = vi.fn().mockRejectedValue(new ApiError("Wrong username or password", 401));
    const { user } = renderWithTheme(<LoginPage onLogin={onLogin} />);
    await user.type(screen.getByLabelText(/Username/), "paul");
    await user.type(screen.getByLabelText(/Password/), "nope");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByText("Wrong username or password")).toBeInTheDocument();
    expect(screen.getByLabelText(/Password/)).toHaveValue("");
    expect(screen.getByRole("button", { name: "Sign in" })).toBeEnabled();
  });
});

describe("useSession", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.session).mockResolvedValue(SIGNED_OUT);
  });

  it("loads the session, signs in and out", async () => {
    vi.mocked(api.login).mockResolvedValue({ authenticated: true, username: "paul" });
    vi.mocked(api.logout).mockRejectedValue(new Error("offline"));
    const { result } = renderHook(() => useSession());
    expect(result.current.state.status).toBe("loading");
    await waitFor(() => expect(result.current.state).toEqual({ status: "ready", session: SIGNED_OUT }));

    await act(() => result.current.login("paul", "pw"));
    expect(result.current.state).toMatchObject({ session: { authenticated: true, username: "paul" } });

    await act(() => result.current.logout());
    expect(result.current.state).toMatchObject({ session: { authenticated: false, username: null } });
  });

  it("propagates sign-in failures to the caller", async () => {
    vi.mocked(api.login).mockRejectedValue(new ApiError("Wrong username or password", 401));
    const { result } = renderHook(() => useSession());
    await waitFor(() => expect(result.current.state.status).toBe("ready"));
    await expect(result.current.login("a", "b")).rejects.toThrow("Wrong username or password");
  });

  it("drops to signed-out on a 401 anywhere, and ignores it before loading", async () => {
    let resolve!: (s: Session) => void;
    vi.mocked(api.session).mockReturnValue(new Promise((r) => (resolve = r)));
    const { result } = renderHook(() => useSession());

    act(() => {
      window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
    });
    expect(result.current.state.status).toBe("loading");

    await act(async () => resolve({ ...SIGNED_OUT, authenticated: true, username: "paul" }));
    act(() => {
      window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
    });
    expect(result.current.state).toMatchObject({ session: { authenticated: false } });
  });

  it("reports an unreachable server and can retry", async () => {
    vi.mocked(api.session).mockRejectedValueOnce(new Error("Failed to fetch"));
    const { result } = renderHook(() => useSession());
    await waitFor(() => expect(result.current.state).toEqual({ status: "error", error: "Failed to fetch" }));
    await act(() => result.current.retry());
    expect(result.current.state.status).toBe("ready");
  });

  it("login/logout before the session loads leave the state alone", async () => {
    vi.mocked(api.session).mockReturnValue(new Promise(() => {}));
    vi.mocked(api.login).mockResolvedValue({ authenticated: true, username: "paul" });
    vi.mocked(api.logout).mockResolvedValue();
    const { result } = renderHook(() => useSession());
    await act(() => result.current.login("paul", "pw"));
    await act(() => result.current.logout());
    expect(result.current.state.status).toBe("loading");
  });
});
