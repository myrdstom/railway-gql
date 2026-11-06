import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { makeContainer, renderWithTheme } from "../../test/render";
import { PlanSummary } from "./PlanSummary";

const usage = (memoryGb: number, cpuVcpu = 0) => ({ memoryGb, cpuVcpu, ephemeralDiskGb: 0, volume: null });

describe("PlanSummary", () => {
  it("renders nothing without containers", () => {
    const { container } = renderWithTheme(<PlanSummary containers={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("confirms when everything fits", () => {
    renderWithTheme(<PlanSummary containers={[makeContainer({ usage: usage(0.005) })]} />);
    expect(screen.getByText("Everything running fits within the Free plan.")).toBeInTheDocument();
    expect(screen.getByText(/1 container using 5.0 MB RAM/)).toBeInTheDocument();
  });

  it("warns when close to a limit", () => {
    renderWithTheme(<PlanSummary containers={[makeContainer({ usage: usage(0.085) })]} />);
    expect(screen.getByText(/Close to a Free plan limit/)).toBeInTheDocument();
  });

  it("lists every breach and the credit overrun", () => {
    renderWithTheme(
      <PlanSummary
        containers={[
          makeContainer({ id: "a", name: "spin-big", imageSizeBytes: 5e9, usage: usage(0.4) }),
          makeContainer({ id: "b", name: "spin-ok", usage: usage(0.01) }),
        ]}
      />,
    );
    expect(screen.getByText("Free plan limits exceeded")).toBeInTheDocument();
    expect(screen.getByText("spin-big: Image size (5.00 GB)")).toBeInTheDocument();
    expect(screen.getByText(/more than the \$1.00 Free credit/)).toBeInTheDocument();
    expect(screen.getByText(/2 containers using/)).toBeInTheDocument();
  });

  it("flags cost alone when per-container limits are fine", () => {
    renderWithTheme(<PlanSummary containers={[makeContainer({ usage: usage(0.05, 0.1) })]} />);
    expect(screen.getByText("Free plan limits exceeded")).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });
});
