import { beforeEach, describe, expect, it, vi } from "vitest";
import { jsonResponse } from "../../test/render";
import { ApiError, UNAUTHORIZED_EVENT, api } from "./api";

const fetchMock = vi.fn<typeof fetch>();

describe("api", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  it("GETs JSON", async () => {
    fetchMock.mockResolvedValue(jsonResponse([{ id: "1" }]));
    await expect(api.listContainers()).resolves.toEqual([{ id: "1" }]);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/containers");
  });

  it("sends JSON bodies with the right method", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ id: "1" }));
    await api.createContainer({ image: "nginx", port: 80 });
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: "POST", body: '{"image":"nginx","port":80}' });

    await api.setPort("abc", 8080);
    expect(fetchMock.mock.calls[1][0]).toBe("/api/containers/abc/port");
    expect(fetchMock.mock.calls[1][1]).toMatchObject({ method: "PUT", body: '{"port":8080}' });
  });

  it("handles 204 No Content", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    await expect(api.deleteContainer("abc")).resolves.toBeUndefined();
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: "DELETE" });
  });

  it("encodes the image query", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ image: "a", sizeBytes: 1 }));
    await api.imageInfo("ghcr.io/a/b:1");
    expect(fetchMock.mock.calls[0][0]).toBe("/api/images?image=ghcr.io%2Fa%2Fb%3A1");
  });

  it("covers the remaining endpoints", async () => {
    fetchMock.mockImplementation(async () => jsonResponse({}));
    await api.logs("abc");
    await api.status();
    await api.session();
    await api.login("paul", "pw");
    expect(fetchMock.mock.calls.map((c) => c[0])).toEqual([
      "/api/containers/abc/logs",
      "/api/status",
      "/api/session",
      "/api/login",
    ]);
    expect(fetchMock.mock.calls[3][1]).toMatchObject({ method: "POST", body: '{"username":"paul","password":"pw"}' });

    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    await api.logout();
    expect(fetchMock.mock.calls[4]).toEqual(["/api/logout", expect.objectContaining({ method: "POST" })]);
  });

  it("announces a lost session on 401, except for a failed sign-in", async () => {
    const listener = vi.fn();
    window.addEventListener(UNAUTHORIZED_EVENT, listener);
    fetchMock.mockImplementation(async () => jsonResponse({ error: "Not signed in" }, { status: 401 }));

    await expect(api.listContainers()).rejects.toMatchObject({ status: 401 });
    expect(listener).toHaveBeenCalledTimes(1);

    await expect(api.login("a", "b")).rejects.toMatchObject({ status: 401 });
    expect(listener).toHaveBeenCalledTimes(1);
    window.removeEventListener(UNAUTHORIZED_EVENT, listener);
  });

  it("throws ApiError with the server message and Retry-After", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ error: "slow down" }, { status: 429, headers: { "Retry-After": "30" } }));
    const err = await api.listContainers().catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ message: "slow down", status: 429, retryAfterSeconds: 30, isRateLimited: true });
  });

  it("falls back to a generic message", async () => {
    fetchMock.mockResolvedValue(new Response("not json", { status: 500 }));
    const err = await api.status().catch((e) => e);
    expect(err).toMatchObject({ message: "Request failed (500)", retryAfterSeconds: null, isRateLimited: false });
  });
});
