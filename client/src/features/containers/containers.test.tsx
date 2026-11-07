import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../../lib/api/api";
import { makeContainer, renderWithTheme } from "../../test/render";
import { ContainerCard } from "./ContainerCard";
import { ContainerList } from "./ContainerList";
import { ExpiryChip } from "./ExpiryChip";
import { USAGE_NOTES } from "./UsagePanel";
import { PENDING_ID } from "./useContainers/useContainers";

vi.mock("../../lib/api/api", async (importOriginal) => (await import("../../test/mockApi")).mockApiModule(importOriginal));

const cardProps = { onSpinDown: vi.fn(), onSetPort: vi.fn() };

describe("ContainerCard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.logs).mockResolvedValue([]);
  });

  it("shows name, status, image, link and cost", () => {
    renderWithTheme(<ContainerCard container={makeContainer()} {...cardProps} />);
    expect(screen.getByText("spin-test")).toBeInTheDocument();
    expect(screen.getByText("running")).toBeInTheDocument();
    expect(screen.getByText("Within free plan")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /spin-test\.up\.railway\.app/ })).toHaveAttribute(
      "href",
      "https://spin-test.up.railway.app",
    );
    expect(screen.getByText("port 80")).toBeInTheDocument();
    expect(screen.getByText(/\/mo$/)).toBeInTheDocument();
  });

  it("expands usage with explanations of the numbers", async () => {
    const { user } = renderWithTheme(<ContainerCard container={makeContainer()} {...cardProps} />);
    expect(screen.queryByText("Ephemeral disk")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Usage" }));
    expect(screen.getByText("Ephemeral disk")).toBeInTheDocument();
    for (const note of USAGE_NOTES) expect(screen.getByText(note)).toBeInTheDocument();
  });

  it("opens usage automatically when over a limit", () => {
    renderWithTheme(
      <ContainerCard
        container={makeContainer({
          imageSizeBytes: 5e9,
          usage: { memoryGb: 0.6, cpuVcpu: 0, ephemeralDiskGb: 0, volume: null },
        })}
        {...cardProps}
      />,
    );
    expect(screen.getByText("Over 2 free limits")).toBeInTheDocument();
    expect(screen.getByText("Over the Free plan limit of 4 GB")).toBeInTheDocument();
  });

  it("explains a crash and opens its logs", async () => {
    vi.mocked(api.logs).mockResolvedValue([{ timestamp: "2026-11-06T10:00:00Z", message: "Error: boom", severity: "error" }]);
    renderWithTheme(<ContainerCard container={makeContainer({ status: "CRASHED" })} {...cardProps} />);
    expect(screen.getByText(/This container crashed/)).toBeInTheDocument();
    expect(await screen.findByText("Error: boom")).toBeInTheDocument();
    expect(api.logs).toHaveBeenCalledWith(makeContainer().id);
  });

  it("says 'failed to deploy' for FAILED", () => {
    renderWithTheme(<ContainerCard container={makeContainer({ status: "FAILED" })} {...cardProps} />);
    expect(screen.getByText(/failed to deploy/)).toBeInTheDocument();
  });

  it("loads logs on demand and reloads them", async () => {
    vi.mocked(api.logs).mockResolvedValueOnce([]).mockRejectedValueOnce(new Error("rate limited"));
    const { user } = renderWithTheme(<ContainerCard container={makeContainer()} {...cardProps} />);
    expect(api.logs).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Logs" }));
    expect(await screen.findByText(/No logs yet/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Reload" }));
    expect(await screen.findByText("Couldn't load logs: rate limited")).toBeInTheDocument();
  });

  it("spins down after confirmation", async () => {
    const onSpinDown = vi.fn();
    const { user } = renderWithTheme(<ContainerCard container={makeContainer()} {...cardProps} onSpinDown={onSpinDown} />);
    await user.click(screen.getByRole("button", { name: "Spin down" }));
    await user.click(screen.getByRole("button", { name: "Delete it" }));
    expect(onSpinDown).toHaveBeenCalledOnce();
  });

  it("changes the public port", async () => {
    const onSetPort = vi.fn();
    const { user } = renderWithTheme(<ContainerCard container={makeContainer()} {...cardProps} onSetPort={onSetPort} />);
    await user.click(screen.getByRole("button", { name: "Change public port" }));
    expect(screen.getByText(/A wrong port makes the URL return 502/)).toBeInTheDocument();
    const input = screen.getByLabelText("Public port");
    await user.clear(input);
    await user.type(input, "8080{Enter}");
    expect(onSetPort).toHaveBeenCalledWith(8080);
  });

  it("offers to add a public URL when there is none, and shows saving", () => {
    const { rerender } = renderWithTheme(
      <ContainerCard container={makeContainer({ port: null, url: null })} {...cardProps} />,
    );
    expect(screen.getByText("no public URL")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add a public URL" })).toBeInTheDocument();

    rerender(<ContainerCard container={makeContainer()} {...cardProps} savingPort />);
    expect(screen.getByText("updating port…")).toBeInTheDocument();
  });

  it("renders a placeholder without actions", () => {
    renderWithTheme(
      <ContainerCard container={makeContainer({ id: PENDING_ID, status: "QUEUED", usage: null })} placeholder {...cardProps} />,
    );
    expect(screen.getByText("Creating the service on Railway…")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Spin down" })).not.toBeInTheDocument();
  });

  it("shows removing state", () => {
    renderWithTheme(<ContainerCard container={makeContainer({ status: "CRASHED" })} removing {...cardProps} />);
    expect(screen.getByText("removing")).toBeInTheDocument();
    expect(screen.queryByText(/This container crashed/)).not.toBeInTheDocument();
  });
});

describe("ExpiryChip", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(Date.parse("2026-11-06T12:00:00Z"));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("counts down to deletion", () => {
    renderWithTheme(<ExpiryChip expiresAt="2026-11-06T12:42:00Z" />);
    expect(screen.getByText("deletes in 42 min")).toBeInTheDocument();
  });

  it("warns when close, and handles the past", () => {
    const { rerender } = renderWithTheme(<ExpiryChip expiresAt="2026-11-06T12:03:00Z" />);
    expect(screen.getByText("deletes in 3 min")).toBeInTheDocument();
    rerender(<ExpiryChip expiresAt="2026-11-06T11:00:00Z" />);
    expect(screen.getByText("deleting soon")).toBeInTheDocument();
  });

  it("renders nothing without an expiry", () => {
    const { container } = renderWithTheme(<ExpiryChip expiresAt={null} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("ContainerList", () => {
  const listProps = {
    isRemoving: () => false,
    isSavingPort: () => false,
    onSpinDown: vi.fn(),
    onSetPort: vi.fn(),
    onRefresh: vi.fn(),
  };

  it("shows skeletons while loading", () => {
    renderWithTheme(<ContainerList containers={null} {...listProps} />);
    expect(screen.getByTestId("containers-loading")).toBeInTheDocument();
  });

  it("shows an empty state", () => {
    renderWithTheme(<ContainerList containers={[]} {...listProps} />);
    expect(screen.getByText(/Nothing running/)).toBeInTheDocument();
  });

  it("lists containers, wires actions per container, and refreshes", async () => {
    const onSpinDown = vi.fn();
    const onSetPort = vi.fn();
    const onRefresh = vi.fn();
    const { user } = renderWithTheme(
      <ContainerList
        containers={[makeContainer({ id: "a", name: "spin-a" }), makeContainer({ id: PENDING_ID, name: "spin-…" })]}
        {...listProps}
        onSpinDown={onSpinDown}
        onSetPort={onSetPort}
        onRefresh={onRefresh}
      />,
    );
    expect(screen.getByText("2 in this project · refreshes automatically")).toBeInTheDocument();
    expect(screen.getByText("Creating the service on Railway…")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Refresh" }));
    expect(onRefresh).toHaveBeenCalled();

    const card = screen.getByText("spin-a").closest(".MuiCard-root") as HTMLElement;
    await user.click(within(card).getByRole("button", { name: "Spin down" }));
    await user.click(within(card).getByRole("button", { name: "Delete it" }));
    expect(onSpinDown).toHaveBeenCalledWith("a");

    await user.click(within(card).getByRole("button", { name: "Change public port" }));
    await user.type(within(card).getByLabelText("Public port"), "1{Enter}");
    await waitFor(() => expect(onSetPort).toHaveBeenCalledWith("a", 801));
  });
});
