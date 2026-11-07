import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, api } from "../../../lib/api/api";
import { makeContainer } from "../../../test/render";
import {
  BUSY_WINDOW_MS,
  PENDING_ID,
  POLL_BUSY_MS,
  POLL_IDLE_MS,
  pendingContainer,
  useContainers,
} from "./useContainers";

vi.mock("../../../lib/api/api", async (importOriginal) => (await import("../../../test/mockApi")).mockApiModule(importOriginal));
const list = vi.mocked(api.listContainers);

const a = makeContainer({ id: "a", name: "spin-a" });
const b = makeContainer({ id: "b", name: "spin-b" });

describe("pendingContainer", () => {
  it("builds a queued placeholder", () => {
    expect(pendingContainer({ image: "nginx", name: "web", port: 80 }, 0)).toMatchObject({
      id: PENDING_ID,
      name: "spin-web",
      status: "QUEUED",
      port: 80,
      createdAt: "1970-01-01T00:00:00.000Z",
    });
    expect(pendingContainer({ image: "nginx" }).name).toBe("spin-…");
  });
});

describe("useContainers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    list.mockResolvedValue([a]);
  });

  it("loads containers on mount", async () => {
    const { result } = renderHook(() => useContainers());
    expect(result.current.shown).toBeNull();
    await waitFor(() => expect(result.current.containers).toEqual([a]));
  });

  it("spins up with an optimistic placeholder", async () => {
    let finish!: (c: typeof b) => void;
    vi.mocked(api.createContainer).mockReturnValue(new Promise((r) => (finish = r)));
    const { result } = renderHook(() => useContainers());
    await waitFor(() => expect(result.current.containers).toEqual([a]));

    act(() => {
      void result.current.spinUp({ image: "nginx", name: "b" });
    });
    expect(result.current.creating).toBe(true);
    expect(result.current.shown?.map((c) => c.id)).toEqual([PENDING_ID, "a"]);

    list.mockResolvedValue([b, a]);
    await act(async () => finish(b));
    expect(result.current.creating).toBe(false);
    expect(result.current.shown?.map((c) => c.id)).toEqual(["b", "a"]);
  });

  it("drops a refresh that started before a write finished", async () => {
    const { result } = renderHook(() => useContainers());
    await waitFor(() => expect(result.current.containers).toEqual([a]));

    let staleList!: (l: (typeof a)[]) => void;
    list.mockReturnValueOnce(new Promise((r) => (staleList = r)));
    vi.mocked(api.createContainer).mockResolvedValue(b);
    list.mockResolvedValue([b, a]);
    act(() => {
      void result.current.refresh();
    });

    await act(() => result.current.spinUp({ image: "nginx" }));
    await act(async () => staleList([a]));
    expect(result.current.containers?.map((c) => c.id)).toEqual(["b", "a"]);
  });

  it("spins down and tracks removal", async () => {
    vi.mocked(api.deleteContainer).mockResolvedValue();
    const { result } = renderHook(() => useContainers());
    await waitFor(() => expect(result.current.containers).toEqual([a]));

    await act(() => result.current.spinDown("a"));
    expect(result.current.containers).toEqual([]);
    expect(result.current.isRemoving("a")).toBe(false);
  });

  it("updates a container's port", async () => {
    vi.mocked(api.setPort).mockResolvedValue({ ...a, port: 8080 });
    const { result } = renderHook(() => useContainers());
    await waitFor(() => expect(result.current.containers).toEqual([a]));

    await act(() => result.current.setPort("a", 8080));
    expect(result.current.containers?.[0].port).toBe(8080);
    expect(result.current.isSavingPort("a")).toBe(false);
  });

  it("surfaces errors and lets them be cleared", async () => {
    vi.mocked(api.deleteContainer).mockRejectedValue(new ApiError("Refusing", 403));
    vi.mocked(api.createContainer).mockRejectedValue(new ApiError("Limit reached", 409));
    vi.mocked(api.setPort).mockRejectedValue(new Error("bad port"));
    const { result } = renderHook(() => useContainers());
    await waitFor(() => expect(result.current.containers).toEqual([a]));

    await act(() => result.current.spinDown("a"));
    expect(result.current.error).toBe("Refusing");
    await act(() => result.current.spinUp({ image: "x" }));
    expect(result.current.error).toBe("Limit reached");
    expect(result.current.creating).toBe(false);
    await act(() => result.current.setPort("a", 1));
    expect(result.current.error).toBe("bad port");

    act(() => result.current.clearError());
    expect(result.current.error).toBeNull();
  });

  describe("polling", () => {
    beforeEach(() => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it("polls slowly when idle and fast while something is deploying", async () => {
      const { result } = renderHook(() => useContainers());
      await waitFor(() => expect(result.current.containers).toEqual([a]));
      list.mockClear();

      await act(() => vi.advanceTimersByTimeAsync(POLL_IDLE_MS));
      expect(list).toHaveBeenCalledTimes(1);

      list.mockResolvedValue([{ ...a, status: "DEPLOYING" }]);
      await act(() => vi.advanceTimersByTimeAsync(POLL_IDLE_MS));
      list.mockClear();
      await act(() => vi.advanceTimersByTimeAsync(POLL_BUSY_MS));
      expect(list).toHaveBeenCalledTimes(1);
    });

    it("falls back to idle polling when a container stays transitional", async () => {
      list.mockResolvedValue([{ ...a, status: null }]);
      const { result } = renderHook(() => useContainers());
      await waitFor(() => expect(result.current.containers).toHaveLength(1));

      list.mockClear();
      await act(() => vi.advanceTimersByTimeAsync(POLL_BUSY_MS));
      expect(list).toHaveBeenCalledTimes(1);

      await act(() => vi.advanceTimersByTimeAsync(BUSY_WINDOW_MS));
      list.mockClear();
      await act(() => vi.advanceTimersByTimeAsync(POLL_BUSY_MS * 3));
      expect(list).not.toHaveBeenCalled();

      await act(() => vi.advanceTimersByTimeAsync(POLL_IDLE_MS));
      expect(list).toHaveBeenCalled();
    });

    it("polls fast again after a write", async () => {
      list.mockResolvedValue([{ ...a, status: "DEPLOYING" }]);
      vi.mocked(api.setPort).mockResolvedValue({ ...a, status: "DEPLOYING", port: 81 });
      const { result } = renderHook(() => useContainers());
      await waitFor(() => expect(result.current.containers).toHaveLength(1));
      await act(() => vi.advanceTimersByTimeAsync(BUSY_WINDOW_MS + POLL_BUSY_MS * 2));

      await act(() => result.current.setPort("a", 81));
      list.mockClear();
      await act(() => vi.advanceTimersByTimeAsync(POLL_BUSY_MS));
      expect(list).toHaveBeenCalled();
    });

    it("stops polling until Retry-After when rate limited", async () => {
      list.mockRejectedValue(new ApiError("rate limited", 429, 120));
      const { result } = renderHook(() => useContainers());
      await waitFor(() => expect(result.current.rateLimitedUntil).not.toBeNull());
      expect(result.current.error).toBeNull();
      list.mockClear();

      await act(() => vi.advanceTimersByTimeAsync(110_000));
      expect(list).not.toHaveBeenCalled();

      list.mockResolvedValue([a]);
      await act(() => vi.advanceTimersByTimeAsync(11_000));
      expect(result.current.rateLimitedUntil).toBeNull();
      expect(list).toHaveBeenCalled();
    });

    it("defaults to 60s when the server gives no Retry-After", async () => {
      list.mockRejectedValue(new ApiError("rate limited", 429));
      const { result } = renderHook(() => useContainers());
      await waitFor(() => expect(result.current.rateLimitedUntil).not.toBeNull());
      expect(result.current.rateLimitedUntil! - Date.now()).toBeGreaterThan(55_000);
    });

    it("pauses while the tab is hidden", async () => {
      let state: DocumentVisibilityState = "visible";
      vi.spyOn(document, "visibilityState", "get").mockImplementation(() => state);
      const { result } = renderHook(() => useContainers());
      await waitFor(() => expect(result.current.containers).toEqual([a]));

      act(() => {
        state = "hidden";
        document.dispatchEvent(new Event("visibilitychange"));
      });
      list.mockClear();
      await act(() => vi.advanceTimersByTimeAsync(POLL_IDLE_MS * 3));
      expect(list).not.toHaveBeenCalled();

      act(() => {
        state = "visible";
        document.dispatchEvent(new Event("visibilitychange"));
      });
      await waitFor(() => expect(list).toHaveBeenCalledTimes(1));
    });
  });
});
