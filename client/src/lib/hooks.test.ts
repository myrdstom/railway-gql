import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useDebouncedValue } from "./useDebouncedValue";
import { useNow } from "./useNow";
import { usePageVisible } from "./usePageVisible";

describe("useDebouncedValue", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("only updates after the delay", () => {
    const { result, rerender } = renderHook(({ v }) => useDebouncedValue(v, 500), { initialProps: { v: "a" } });
    rerender({ v: "ab" });
    expect(result.current).toBe("a");
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(result.current).toBe("ab");
  });
});

describe("useNow", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("ticks on the interval", () => {
    vi.setSystemTime(1000);
    const { result } = renderHook(() => useNow(1000));
    expect(result.current).toBe(1000);
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(result.current).toBe(2000);
  });
});

describe("usePageVisible", () => {
  it("follows document.visibilityState", () => {
    let state: DocumentVisibilityState = "visible";
    vi.spyOn(document, "visibilityState", "get").mockImplementation(() => state);

    const { result } = renderHook(() => usePageVisible());
    expect(result.current).toBe(true);

    act(() => {
      state = "hidden";
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(result.current).toBe(false);
  });
});
