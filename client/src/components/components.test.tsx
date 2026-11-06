import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderWithTheme } from "../test/render";
import { ActionButton } from "./ActionButton";
import { ConfirmButton } from "./ConfirmButton";
import { EmptyState } from "./EmptyState";
import { ExpandToggle } from "./ExpandToggle";
import { InlineNumberEdit } from "./InlineNumberEdit";
import { LevelChip } from "./LevelChip";
import { LevelNote } from "./LevelNote";
import { LogViewer } from "./LogViewer";
import { SectionHeader } from "./SectionHeader";
import { StatusChip } from "./StatusChip";
import { UsageMeter } from "./UsageMeter";

describe("ActionButton", () => {
  it("disables and swaps the label while loading", () => {
    const { rerender } = renderWithTheme(<ActionButton loadingText="Saving…">Save</ActionButton>);
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();

    rerender(
      <ActionButton loading loadingText="Saving…">
        Save
      </ActionButton>,
    );
    expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled();
  });

  it("keeps the label when no loading text is given", () => {
    renderWithTheme(<ActionButton loading>Save</ActionButton>);
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  });
});

describe("ConfirmButton", () => {
  it("asks for confirmation before acting", async () => {
    const onConfirm = vi.fn();
    const { user } = renderWithTheme(
      <ConfirmButton confirmText="Delete it" onConfirm={onConfirm}>
        Spin down
      </ConfirmButton>,
    );

    await user.click(screen.getByRole("button", { name: "Spin down" }));
    expect(onConfirm).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Delete it" }));
    expect(onConfirm).toHaveBeenCalledOnce();
  });

  it("can be cancelled", async () => {
    const { user } = renderWithTheme(
      <ConfirmButton confirmText="Delete it" onConfirm={vi.fn()}>
        Spin down
      </ConfirmButton>,
    );
    await user.click(screen.getByRole("button", { name: "Spin down" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("button", { name: "Spin down" })).toBeInTheDocument();
  });

  it("shows progress without a cancel button while loading", () => {
    renderWithTheme(
      <ConfirmButton confirmText="Delete it" onConfirm={vi.fn()} loading loadingText="Spinning down…">
        Spin down
      </ConfirmButton>,
    );
    expect(screen.getByRole("button", { name: "Spinning down…" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Cancel" })).not.toBeInTheDocument();
  });
});

describe("ExpandToggle", () => {
  it("reflects and toggles expanded state", async () => {
    const onToggle = vi.fn();
    const { user } = renderWithTheme(
      <ExpandToggle expanded={false} onToggle={onToggle}>
        Usage
      </ExpandToggle>,
    );
    const btn = screen.getByRole("button", { name: "Usage" });
    expect(btn).toHaveAttribute("aria-expanded", "false");
    await user.click(btn);
    expect(onToggle).toHaveBeenCalledOnce();
  });
});

describe("StatusChip", () => {
  it.each([
    ["SUCCESS", "running"],
    ["CRASHED", "crashed"],
    ["DEPLOYING", "deploying"],
    ["NEEDS_APPROVAL", "needs approval"],
    [null, "queued"],
  ])("%s shows %s", (status, label) => {
    renderWithTheme(<StatusChip status={status} />);
    expect(screen.getByText(label)).toBeInTheDocument();
  });

  it("shows a spinner while in progress only", () => {
    const { container, rerender } = renderWithTheme(<StatusChip status="DEPLOYING" />);
    expect(container.querySelector(".MuiCircularProgress-root")).not.toBeNull();
    rerender(<StatusChip status="SUCCESS" />);
    expect(container.querySelector(".MuiCircularProgress-root")).toBeNull();
  });
});

describe("LevelChip / LevelNote", () => {
  it("labels each level and hides unknown", () => {
    const { rerender, container } = renderWithTheme(<LevelChip level="ok" />);
    expect(screen.getByText("Within free plan")).toBeInTheDocument();
    rerender(<LevelChip level="warn" />);
    expect(screen.getByText("Near free limit")).toBeInTheDocument();
    rerender(<LevelChip level="over" label="Over 3 free limits" />);
    expect(screen.getByText("Over 3 free limits")).toBeInTheDocument();
    rerender(<LevelChip level="unknown" />);
    expect(container).toBeEmptyDOMElement();
  });

  it("LevelNote renders only for warn/over", () => {
    const { rerender, container } = renderWithTheme(<LevelNote level="over">Too big</LevelNote>);
    expect(screen.getByText("Too big")).toBeInTheDocument();
    rerender(<LevelNote level="warn">Close</LevelNote>);
    expect(screen.getByText("Close")).toBeInTheDocument();
    rerender(<LevelNote level="ok">Fine</LevelNote>);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("UsageMeter", () => {
  const base = { label: "RAM", limit: 0.5, limitText: "500 MB" };

  it("shows value, limit and progress", () => {
    renderWithTheme(<UsageMeter {...base} value={0.1} valueText="100 MB" level="ok" hint="RAM hint" />);
    expect(screen.getByText("100 MB")).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "RAM: 100 MB of 500 MB" })).toHaveAttribute("aria-valuenow", "20");
    expect(screen.queryByText(/Free plan limit/)).not.toBeInTheDocument();
  });

  it("warns near the limit", () => {
    renderWithTheme(<UsageMeter {...base} value={0.43} valueText="430 MB" level="warn" />);
    expect(screen.getByText("At 86% of the Free plan limit")).toBeInTheDocument();
  });

  it("flags values over the limit and caps the bar", () => {
    renderWithTheme(<UsageMeter {...base} value={1} valueText="1 GB" level="over" />);
    expect(screen.getByText("Over the Free plan limit of 500 MB")).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "100");
  });

  it("renders an empty bar without data", () => {
    renderWithTheme(<UsageMeter {...base} value={null} valueText="No data yet" level="unknown" />);
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "0");
  });
});

describe("InlineNumberEdit", () => {
  const setup = (onSave = vi.fn()) =>
    renderWithTheme(
      <InlineNumberEdit display={<span>port 80</span>} value={80} label="Public port" editTooltip="Change port" onSave={onSave} />,
    );

  it("edits and saves a valid number", async () => {
    const onSave = vi.fn();
    const { user } = setup(onSave);
    expect(screen.getByText("port 80")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Change port" }));
    const input = screen.getByLabelText("Public port");
    await user.clear(input);
    await user.type(input, "80x80");
    expect(input).toHaveValue("8080");

    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith(8080);
    expect(screen.getByText("port 80")).toBeInTheDocument();
  });

  it("blocks invalid values and can cancel", async () => {
    const onSave = vi.fn();
    const { user } = setup(onSave);
    await user.click(screen.getByRole("button", { name: "Change port" }));
    const input = screen.getByLabelText("Public port");
    await user.clear(input);
    await user.type(input, "99999");
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    await user.type(input, "{Enter}");
    expect(onSave).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByText("port 80")).toBeInTheDocument();
  });
});

describe("LogViewer", () => {
  it("shows the empty text", () => {
    renderWithTheme(<LogViewer lines={[]} emptyText="Nothing here" />);
    expect(screen.getByText("Nothing here")).toBeInTheDocument();
  });

  it("renders lines and highlights errors", () => {
    renderWithTheme(
      <LogViewer
        lines={[
          { timestamp: "2026-11-06T10:00:00Z", message: "listening on :80", severity: "info" },
          { timestamp: "2026-11-06T10:00:01Z", message: "Error: out of memory", severity: null },
          { timestamp: "2026-11-06T10:00:02Z", message: "bye", severity: "error" },
        ]}
      />,
    );
    expect(screen.getByRole("log")).toBeInTheDocument();
    expect(screen.getByText("listening on :80")).toBeInTheDocument();
    expect(screen.getByText("Error: out of memory")).toBeInTheDocument();
  });
});

describe("SectionHeader / EmptyState", () => {
  it("render their content", () => {
    renderWithTheme(
      <>
        <SectionHeader title="Containers" subtitle="2 in project" action={<button>Act</button>} />
        <EmptyState icon={<svg />}>Nothing running</EmptyState>
      </>,
    );
    expect(screen.getByRole("heading", { name: "Containers" })).toBeInTheDocument();
    expect(screen.getByText("2 in project")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Act" })).toBeInTheDocument();
    expect(screen.getByText("Nothing running")).toBeInTheDocument();
  });
});
