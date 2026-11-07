import { renderHook, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, api } from "../../lib/api/api";
import { PRESETS } from "../../lib/presets/presets";
import { renderWithTheme } from "../../test/render";
import { ImageCheck } from "./ImageCheck";
import { SpinUpForm } from "./SpinUpForm";
import { useImageInfo } from "./useImageInfo";

vi.mock("../../lib/api/api", async (importOriginal) => (await import("../../test/mockApi")).mockApiModule(importOriginal));
const imageInfo = vi.mocked(api.imageInfo);

describe("useImageInfo", () => {
  beforeEach(() => {
    imageInfo.mockReset();
  });

  it("is idle for an empty image", () => {
    const { result } = renderHook(() => useImageInfo("  "));
    expect(result.current).toEqual({ status: "idle" });
  });

  it("looks the image up after a debounce", async () => {
    imageInfo.mockResolvedValue({ image: "nginx", sizeBytes: 5 });
    const { result } = renderHook(() => useImageInfo("nginx"));
    expect(result.current.status).toBe("loading");
    await waitFor(() => expect(result.current).toEqual({ status: "ok", info: { image: "nginx", sizeBytes: 5 } }));
    expect(imageInfo).toHaveBeenCalledWith("nginx", expect.any(AbortSignal));
  });

  it("reports lookup errors", async () => {
    imageInfo.mockRejectedValue(new ApiError("Image not found", 404));
    const { result } = renderHook(() => useImageInfo("nope"));
    await waitFor(() => expect(result.current).toEqual({ status: "error", error: "Image not found" }));
  });

  it("shows loading again while the user is still typing", async () => {
    imageInfo.mockResolvedValue({ image: "a", sizeBytes: 1 });
    const { result, rerender } = renderHook(({ img }) => useImageInfo(img), { initialProps: { img: "a" } });
    await waitFor(() => expect(result.current.status).toBe("ok"));
    rerender({ img: "ab" });
    expect(result.current.status).toBe("loading");
  });
});

describe("ImageCheck", () => {
  it("renders nothing when idle and a progress bar while loading", () => {
    const { container, rerender } = renderWithTheme(<ImageCheck state={{ status: "idle" }} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<ImageCheck state={{ status: "loading" }} />);
    expect(screen.getByText("Checking image size…")).toBeInTheDocument();
  });

  it("explains lookup failures", () => {
    renderWithTheme(<ImageCheck state={{ status: "error", error: "Image not found" }} />);
    expect(screen.getByText(/Couldn't look up this image: Image not found/)).toBeInTheDocument();
  });

  it("shows image size and typical RAM for a preset", () => {
    const nginx = PRESETS.find((p) => p.image === "nginx:alpine")!;
    renderWithTheme(<ImageCheck state={{ status: "ok", info: { image: nginx.image, sizeBytes: 26e6 } }} preset={nginx} />);
    expect(screen.getByText("Image size")).toBeInTheDocument();
    expect(screen.getByText("RAM (typical)")).toBeInTheDocument();
  });

  it("explains unknown RAM for a custom image", () => {
    renderWithTheme(<ImageCheck state={{ status: "ok", info: { image: "custom", sizeBytes: 1e6 } }} />);
    expect(screen.getByText(/only known once it runs/)).toBeInTheDocument();
  });
});

describe("SpinUpForm", () => {
  beforeEach(() => {
    imageInfo.mockReset().mockResolvedValue({ image: "nginx:alpine", sizeBytes: 26e6 });
  });

  it("submits the default preset", async () => {
    const onSubmit = vi.fn();
    const { user } = renderWithTheme(<SpinUpForm onSubmit={onSubmit} busy={false} />);
    await user.click(screen.getByRole("button", { name: "Spin up" }));
    expect(onSubmit).toHaveBeenCalledWith({ image: "nginx:alpine", name: undefined, port: 80 });
  });

  it("picks a preset from the dropdown and fills its port", async () => {
    const onSubmit = vi.fn();
    const { user } = renderWithTheme(<SpinUpForm onSubmit={onSubmit} busy={false} />);

    const input = screen.getByRole("combobox", { name: /Docker image/ });
    await user.clear(input);
    await user.type(input, "uptime");
    await user.click(await screen.findByText("Uptime Kuma"));

    expect(input).toHaveValue("louislam/uptime-kuma:1");
    expect(screen.getByLabelText("Public port")).toHaveValue("3001");

    await user.type(screen.getByLabelText(/Name/), "Mon");
    await user.click(screen.getByRole("button", { name: "Spin up" }));
    expect(onSubmit).toHaveBeenCalledWith({ image: "louislam/uptime-kuma:1", name: "mon", port: 3001 });
  });

  it("accepts any custom image and an empty port", async () => {
    const onSubmit = vi.fn();
    const { user } = renderWithTheme(<SpinUpForm onSubmit={onSubmit} busy={false} />);
    const input = screen.getByRole("combobox", { name: /Docker image/ });
    await user.clear(input);
    await user.type(input, "ghcr.io/me/app:1");
    await user.clear(screen.getByLabelText("Public port"));
    expect(screen.getByText("No public URL")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Spin up" }));
    expect(onSubmit).toHaveBeenCalledWith({ image: "ghcr.io/me/app:1", name: undefined, port: undefined });
  });

  it("clears the port for a private preset", async () => {
    const { user } = renderWithTheme(<SpinUpForm onSubmit={vi.fn()} busy={false} />);
    const input = screen.getByRole("combobox", { name: /Docker image/ });
    await user.clear(input);
    await user.type(input, "redis");
    await user.click(await screen.findByText("Redis"));
    expect(screen.getByLabelText("Public port")).toHaveValue("");
  });

  it("warns and relabels the button for images over the 4 GB limit", async () => {
    imageInfo.mockResolvedValue({ image: "huge", sizeBytes: 5e9 });
    renderWithTheme(<SpinUpForm onSubmit={vi.fn()} busy={false} />);
    expect(await screen.findByText(/larger than the Free plan's 4 GB image limit/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Spin up anyway" })).toBeEnabled();
  });

  it("is disabled with a reason at the container cap", () => {
    renderWithTheme(<SpinUpForm onSubmit={vi.fn()} busy={false} blockedReason="At the limit of 3" />);
    expect(screen.getByText("At the limit of 3")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Spin up" })).toBeDisabled();
  });

  it("shows progress while busy", () => {
    renderWithTheme(<SpinUpForm onSubmit={vi.fn()} busy />);
    expect(screen.getByRole("button", { name: "Spinning up…" })).toBeDisabled();
  });
});
