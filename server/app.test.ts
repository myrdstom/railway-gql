import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "./app.js";
import { HttpError } from "./lib/errors.js";
import { resetRateLimitState } from "./lib/rateLimit.js";
import {
  createContainer,
  deleteContainer,
  getContainer,
  invalidateContainers,
  listContainers,
} from "./services/containers.js";
import { setPublicPort } from "./services/domains.js";
import { getLogs } from "./services/logs.js";
import { getImageInfo } from "./services/registry.js";
import { SERVICE_ID } from "./test/fixtures.js";

vi.mock("./services/containers.js", () => ({
  listContainers: vi.fn(),
  getContainer: vi.fn(),
  createContainer: vi.fn(),
  deleteContainer: vi.fn(),
  invalidateContainers: vi.fn(),
}));
vi.mock("./services/domains.js", () => ({ setPublicPort: vi.fn() }));
vi.mock("./services/logs.js", () => ({ getLogs: vi.fn() }));
vi.mock("./services/registry.js", () => ({ getImageInfo: vi.fn() }));

const app = createApp();
const container = { id: SERVICE_ID, name: "spin-test" };

describe("API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetRateLimitState();
    vi.stubEnv("APP_PASSWORD", "");
    vi.stubEnv("MAX_CONTAINERS", "3");
    vi.stubEnv("CONTAINER_TTL_MINUTES", "60");
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("GET /healthz", async () => {
    await request(app).get("/healthz").expect(200, { ok: true });
  });

  it("GET /api/containers lists containers", async () => {
    vi.mocked(listContainers).mockResolvedValue([container] as never);
    await request(app).get("/api/containers").expect(200, [container]);
  });

  describe("POST /api/containers", () => {
    it("creates with a prefixed name and port", async () => {
      vi.mocked(createContainer).mockResolvedValue(container as never);
      await request(app)
        .post("/api/containers")
        .send({ image: "redis:7", name: "Cache", port: "6379" })
        .expect(201, container);
      expect(createContainer).toHaveBeenCalledWith({ name: "spin-cache", image: "redis:7", port: 6379 });
    });

    it("defaults the image and generates a name", async () => {
      vi.mocked(createContainer).mockResolvedValue(container as never);
      await request(app).post("/api/containers").send({}).expect(201);
      const arg = vi.mocked(createContainer).mock.calls[0][0];
      expect(arg.image).toBe("nginx:alpine");
      expect(arg.name).toMatch(/^spin-[0-9a-f]{6}$/);
      expect(arg.port).toBeUndefined();
    });

    it("rejects bad input with 400", async () => {
      const res = await request(app).post("/api/containers").send({ image: "bad image" }).expect(400);
      expect(res.body.error).toMatch(/Invalid Docker image/);
      expect(createContainer).not.toHaveBeenCalled();
    });

    it("passes service errors through (e.g. 409 at the cap)", async () => {
      vi.mocked(createContainer).mockRejectedValue(new HttpError(409, "Limit reached"));
      await request(app).post("/api/containers").send({ image: "nginx" }).expect(409, { error: "Limit reached" });
    });
  });

  it("GET /api/containers/:id", async () => {
    vi.mocked(getContainer).mockResolvedValue(container as never);
    await request(app).get(`/api/containers/${SERVICE_ID}`).expect(200, container);
    await request(app).get("/api/containers/not-a-uuid").expect(400);
  });

  it("DELETE /api/containers/:id", async () => {
    vi.mocked(deleteContainer).mockResolvedValue();
    await request(app).delete(`/api/containers/${SERVICE_ID}`).expect(204);
    expect(deleteContainer).toHaveBeenCalledWith(SERVICE_ID);
  });

  it("PUT /api/containers/:id/port", async () => {
    vi.mocked(setPublicPort).mockResolvedValue();
    vi.mocked(getContainer).mockResolvedValue({ ...container, port: 8080 } as never);

    await request(app).put(`/api/containers/${SERVICE_ID}/port`).send({ port: 8080 }).expect(200);
    expect(setPublicPort).toHaveBeenCalledWith(SERVICE_ID, 8080);
    expect(invalidateContainers).toHaveBeenCalled();

    await request(app).put(`/api/containers/${SERVICE_ID}/port`).send({}).expect(400);
  });

  it("GET /api/containers/:id/logs", async () => {
    const lines = [{ timestamp: "t", message: "m", severity: null }];
    vi.mocked(getLogs).mockResolvedValue(lines);
    await request(app).get(`/api/containers/${SERVICE_ID}/logs`).expect(200, lines);
  });

  describe("GET /api/images", () => {
    it("returns the image size", async () => {
      vi.mocked(getImageInfo).mockResolvedValue({ image: "nginx", sizeBytes: 1 });
      await request(app).get("/api/images?image=nginx").expect(200, { image: "nginx", sizeBytes: 1 });
    });

    it("maps lookup failures to 404", async () => {
      vi.mocked(getImageInfo).mockRejectedValue(new Error("Image not found or not public"));
      await request(app).get("/api/images?image=nope").expect(404);
    });

    it("validates the image", async () => {
      await request(app).get("/api/images?image=").expect(400);
    });
  });

  it("GET /api/status reports guardrails and quota", async () => {
    const res = await request(app).get("/api/status").expect(200);
    expect(res.body).toEqual({
      guardrails: { maxContainers: 3, ttlMinutes: 60 },
      rateLimit: { limit: null, remaining: null, resetAt: null, blockedUntil: null },
    });
  });

  it("returns 404 JSON for unknown API routes", async () => {
    await request(app).get("/api/nope").expect(404, { error: "Not found" });
  });

  it("sends Retry-After when rate limited", async () => {
    vi.mocked(listContainers).mockRejectedValue(new HttpError(429, "rate limited", 42));
    const res = await request(app).get("/api/containers").expect(429);
    expect(res.headers["retry-after"]).toBe("42");
  });

  it("hides unexpected errors behind a 500", async () => {
    vi.mocked(listContainers).mockRejectedValue("weird");
    await request(app).get("/api/containers").expect(500, { error: "Unexpected error" });
  });

  describe("with APP_PASSWORD", () => {
    beforeEach(() => {
    vi.stubEnv("APP_PASSWORD", "s3cret");
  });

    it("requires the password everywhere except /healthz", async () => {
      const res = await request(app).get("/api/status").expect(401);
      expect(res.headers["www-authenticate"]).toMatch(/^Basic/);
      await request(app).get("/").expect(401);
      await request(app).get("/healthz").expect(200);
    });

    it("rejects a wrong password", async () => {
      await request(app).get("/api/status").auth("any", "wrong").expect(401);
    });

    it("accepts the right password with any username", async () => {
      await request(app).get("/api/status").auth("whoever", "s3cret").expect(200);
    });
  });
});
