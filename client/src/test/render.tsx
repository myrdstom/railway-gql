import type { ReactElement } from "react";
import { render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ThemeProvider } from "@mui/material";
import { createAppTheme } from "../theme/theme";
import type { Container } from "../lib/api";

/** Renders inside the app theme and returns a userEvent instance alongside the queries. */
export function renderWithTheme(ui: ReactElement) {
  const user = userEvent.setup();
  return { user, ...render(<ThemeProvider theme={createAppTheme("light")}>{ui}</ThemeProvider>) };
}

export function makeContainer(overrides: Partial<Container> = {}): Container {
  return {
    id: "11111111-1111-1111-1111-111111111111",
    name: "spin-test",
    image: "nginx:alpine",
    imageSizeBytes: 26e6,
    createdAt: "2026-11-06T10:00:00.000Z",
    expiresAt: null,
    status: "SUCCESS",
    url: "https://spin-test.up.railway.app",
    port: 80,
    usage: { memoryGb: 0.01, cpuVcpu: 0.001, ephemeralDiskGb: 0.02, volume: null },
    ...overrides,
  };
}

/** A fetch Response with a JSON body. */
export function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
    ...init,
  });
}
