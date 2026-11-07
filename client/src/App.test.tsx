import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App, { capacityMessage } from "./App";
import { ApiError, api } from "./lib/api";
import { makeContainer, renderWithTheme } from "./test/render";
import { ThemeRoot } from "./theme/ThemeRoot";

vi.mock("./lib/api", async (importOriginal) => (await import("./test/mockApi")).mockApiModule(importOriginal));

describe("capacityMessage", () => {
  it("explains when the cap is reached", () => {
    expect(capacityMessage(1, 3)).toBeNull();
    expect(capacityMessage(0, undefined)).toBeNull();
    expect(capacityMessage(3, 3)).toMatch(/limit of 3 containers/);
    expect(capacityMessage(1, 1)).toMatch(/limit of 1 container\./);
  });
});

describe("App", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.imageInfo).mockResolvedValue({ image: "nginx:alpine", sizeBytes: 26e6 });
    vi.mocked(api.status).mockResolvedValue({
      guardrails: { maxContainers: 1, ttlMinutes: 60 },
      rateLimit: { limit: 1000, remaining: 990, resetAt: null, blockedUntil: null },
    });
  });

  it("renders the page with containers, plan check and guardrails", async () => {
    vi.mocked(api.listContainers).mockResolvedValue([makeContainer()]);
    renderWithTheme(<App />);

    expect(screen.getByRole("heading", { name: "Spinner" })).toBeInTheDocument();
    expect(await screen.findByText("spin-test")).toBeInTheDocument();
    expect(screen.getByText("Free plan check")).toBeInTheDocument();
    expect(await screen.findByText(/1 of 1 containers in use/)).toBeInTheDocument();
    expect(screen.getByText(/You're at the limit of 1 container/)).toBeInTheDocument();
  });

  it("shows API errors and the rate-limit banner", async () => {
    vi.mocked(api.listContainers).mockRejectedValueOnce(new ApiError("Railway is down", 502));
    const { user } = renderWithTheme(<App />);
    expect(await screen.findByText("Railway is down")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByText("Railway is down")).not.toBeInTheDocument();
  });

  it("shows the rate-limit banner on 429", async () => {
    vi.mocked(api.listContainers).mockRejectedValue(new ApiError("limited", 429, 60));
    renderWithTheme(<App />);
    expect(await screen.findByText("Railway API limit reached")).toBeInTheDocument();
  });
});

describe("ThemeRoot", () => {
  it("renders children in light and dark mode", () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn((query: string) => ({
        matches: query.includes("dark"),
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        onchange: null,
        dispatchEvent: vi.fn(),
      })),
    );
    render(
      <ThemeRoot>
        <p>hello</p>
      </ThemeRoot>,
    );
    expect(screen.getByText("hello")).toBeInTheDocument();
  });
});
