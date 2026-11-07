import { act, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App, { capacityMessage } from "./App";
import { ApiError, UNAUTHORIZED_EVENT, api, type Session } from "./lib/api/api";
import { makeContainer, renderWithTheme } from "./test/render";
import { ThemeRoot } from "./theme/ThemeRoot";

vi.mock("./lib/api/api", async (importOriginal) => (await import("./test/mockApi")).mockApiModule(importOriginal));

describe("capacityMessage", () => {
  it("explains when the cap is reached", () => {
    expect(capacityMessage(1, 3)).toBeNull();
    expect(capacityMessage(0, undefined)).toBeNull();
    expect(capacityMessage(3, 3)).toMatch(/limit of 3 containers/);
    expect(capacityMessage(1, 1)).toMatch(/limit of 1 container\./);
  });
});

const OPEN: Session = { authRequired: false, locked: false, authenticated: true, username: null };
const SIGNED_OUT: Session = { authRequired: true, locked: false, authenticated: false, username: null };

describe("App", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.session).mockResolvedValue(OPEN);
    vi.mocked(api.listContainers).mockResolvedValue([]);
    vi.mocked(api.imageInfo).mockResolvedValue({ image: "nginx:alpine", sizeBytes: 26e6 });
    vi.mocked(api.status).mockResolvedValue({
      guardrails: { maxContainers: 1, ttlMinutes: 60 },
      rateLimit: { limit: 1000, remaining: 990, resetAt: null, blockedUntil: null },
    });
  });

  it("renders the page with containers, plan check and guardrails", async () => {
    vi.mocked(api.listContainers).mockResolvedValue([makeContainer()]);
    renderWithTheme(<App />);

    expect(await screen.findByRole("heading", { name: "Spinner" })).toBeInTheDocument();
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

describe("App sign-in", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.listContainers).mockResolvedValue([]);
    vi.mocked(api.status).mockResolvedValue({
      guardrails: { maxContainers: 3, ttlMinutes: 60 },
      rateLimit: { limit: null, remaining: null, resetAt: null, blockedUntil: null },
    });
  });

  it("shows only the sign-in page until signed in, then the dashboard", async () => {
    vi.mocked(api.session).mockResolvedValue(SIGNED_OUT);
    vi.mocked(api.login).mockResolvedValue({ authenticated: true, username: "paul" });
    const { user } = renderWithTheme(<App />);

    expect(await screen.findByRole("button", { name: "Sign in" })).toBeInTheDocument();
    expect(api.listContainers).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText(/Username/), "paul");
    await user.type(screen.getByLabelText(/Password/), "pw");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(api.login).toHaveBeenCalledWith("paul", "pw");
    expect(await screen.findByRole("button", { name: "Sign out" })).toBeInTheDocument();
    expect(api.listContainers).toHaveBeenCalled();
  });

  it("signs out", async () => {
    vi.mocked(api.session).mockResolvedValue({ ...SIGNED_OUT, authenticated: true, username: "paul" });
    vi.mocked(api.logout).mockResolvedValue();
    const { user } = renderWithTheme(<App />);
    await user.click(await screen.findByRole("button", { name: "Sign out" }));
    expect(api.logout).toHaveBeenCalled();
    expect(await screen.findByRole("button", { name: "Sign in" })).toBeInTheDocument();
  });

  it("returns to the sign-in page when the session is lost", async () => {
    vi.mocked(api.session).mockResolvedValue({ ...SIGNED_OUT, authenticated: true, username: "paul" });
    renderWithTheme(<App />);
    await screen.findByRole("button", { name: "Sign out" });
    act(() => {
      window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
    });
    expect(await screen.findByRole("button", { name: "Sign in" })).toBeInTheDocument();
  });

  it("explains a server deployed without credentials", async () => {
    vi.mocked(api.session).mockResolvedValue({ ...SIGNED_OUT, locked: true });
    renderWithTheme(<App />);
    expect(await screen.findByText(/Sign-in isn't configured/)).toBeInTheDocument();
  });

  it("offers a retry when the server can't be reached", async () => {
    vi.mocked(api.session).mockRejectedValueOnce(new Error("Failed to fetch")).mockResolvedValue(OPEN);
    const { user } = renderWithTheme(<App />);
    expect(await screen.findByText(/Couldn't reach the server: Failed to fetch/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByRole("heading", { name: "Spinner" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Sign out" })).not.toBeInTheDocument();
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
