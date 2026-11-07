import { renderHook, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, type AppStatus } from "../../lib/api/api";
import { renderWithTheme } from "../../test/render";
import { GuardrailsNote } from "./GuardrailsNote";
import { RateLimitBanner } from "./RateLimitBanner";
import { useAppStatus } from "./useAppStatus";

vi.mock("../../lib/api/api", async (importOriginal) => (await import("../../test/mockApi")).mockApiModule(importOriginal));

const status = (overrides: Partial<AppStatus["rateLimit"]> = {}, ttlMinutes = 60): AppStatus => ({
  guardrails: { maxContainers: 3, ttlMinutes },
  rateLimit: { limit: null, remaining: null, resetAt: null, blockedUntil: null, ...overrides },
});

describe("RateLimitBanner", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(100_000);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows a countdown while limited", () => {
    renderWithTheme(<RateLimitBanner until={100_000 + 90_000} />);
    expect(screen.getByText("Railway API limit reached")).toBeInTheDocument();
    expect(screen.getByText(/paused for 2 min/)).toBeInTheDocument();
  });

  it("renders nothing when not limited or already expired", () => {
    const { container, rerender } = renderWithTheme(<RateLimitBanner until={null} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<RateLimitBanner until={50_000} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("GuardrailsNote", () => {
  it("summarizes limits and quota", () => {
    renderWithTheme(<GuardrailsNote status={status({ remaining: 840, limit: 1000 })} count={2} />);
    expect(
      screen.getByText("2 of 3 containers in use · each is deleted after 60 min · 840/1000 API requests left this hour"),
    ).toBeInTheDocument();
  });

  it("handles no auto-delete and unknown quota", () => {
    renderWithTheme(<GuardrailsNote status={status({}, 0)} count={0} />);
    expect(screen.getByText("0 of 3 containers in use · no auto-delete")).toBeInTheDocument();
  });
});

describe("useAppStatus", () => {
  it("loads status and ignores failures", async () => {
    vi.mocked(api.status).mockResolvedValueOnce(status());
    const { result } = renderHook(() => useAppStatus());
    await waitFor(() => expect(result.current).toEqual(status()));

    vi.mocked(api.status).mockRejectedValueOnce(new Error("down"));
    const second = renderHook(() => useAppStatus());
    await waitFor(() => expect(api.status).toHaveBeenCalledTimes(2));
    expect(second.result.current).toBeNull();
  });

  it("doesn't fetch while hidden", () => {
    vi.mocked(api.status).mockClear();
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    renderHook(() => useAppStatus());
    expect(api.status).not.toHaveBeenCalled();
  });
});
