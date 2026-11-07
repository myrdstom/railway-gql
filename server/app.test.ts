import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "./app.js";
import { HttpError } from "./lib/errors/errors.js";
import { MAX_FAILURES, resetLoginThrottle } from "./lib/loginThrottle/loginThrottle.js";
import { resetRateLimitState } from "./lib/rateLimit/rateLimit.js";
import { SESSION_COOKIE, signSession } from "./lib/session/session.js";
import {
  createContainer,
  deleteContainer,
  getContainer,
  invalidateContainers,
  listContainers,
} from "./services/containers/containers.js";
import { setPublicPort } from "./services/domains/domains.js";
import { getLogs } from "./services/logs/logs.js";
import { getImageInfo } from "./services/registry/registry.js";
import { SERVICE_ID } from "./test/fixtures.js";

vi.mock("./services/containers/containers.js", () => ({
  listContainers: vi.fn(),
  getContainer: vi.fn(),
  createContainer: vi.fn(),
  deleteContainer: vi.fn(),
  invalidateContainers: vi.fn(),
}));
vi.mock("./services/domains/domains.js", () => ({ setPublicPort: vi.fn() }));
vi.mock("./services/logs/logs.js", () => ({ getLogs: vi.fn() }));
vi.mock("./services/registry/registry.js", () => ({ getImageInfo: vi.fn() }));

const app = createApp();
const container = { id: SERVICE_ID, name: "spin-test" };

describe("API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetRateLimitState();
    resetLoginThrottle();
    vi.stubEnv("APP_PASSWORD", "");
    vi.stubEnv("APP_USERNAME", "");
    vi.stubEnv("RAILWAY_ENVIRONMENT_NAME", "");
    vi.stubEnv("RAILWAY_SERVICE_ID", "");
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

    it("passes the lookup's status through", async () => {
      vi.mocked(getImageInfo).mockRejectedValue(new HttpError(404, "Image not found or not public"));
      await request(app).get("/api/images?image=nope").expect(404);
      vi.mocked(getImageInfo).mockRejectedValue(new HttpError(503, "rate limiting"));
      await request(app).get("/api/images?image=nope").expect(503);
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

  it("GET /api/session reports that auth is off locally", async () => {
    await request(app)
      .get("/api/session")
      .expect(200, { authRequired: false, locked: false, authenticated: true, username: null });
    await request(app).post("/api/login").send({}).expect(200);
  });

  describe("deployed on Railway without APP_PASSWORD", () => {
    beforeEach(() => {
      vi.stubEnv("RAILWAY_ENVIRONMENT_NAME", "production");
    });

    it("refuses everything instead of running open", async () => {
      const res = await request(app).get("/api/containers").expect(503);
      expect(res.body.error).toMatch(/APP_PASSWORD/);
      await request(app).post("/api/login").send({ username: "admin", password: "" }).expect(503);
      const session = await request(app).get("/api/session").expect(200);
      expect(session.body).toMatchObject({ authRequired: true, locked: true, authenticated: false });
      await request(app).get("/healthz").expect(200);
    });
  });

  describe("with APP_USERNAME and APP_PASSWORD", () => {
    beforeEach(() => {
      vi.stubEnv("APP_USERNAME", "paul");
      vi.stubEnv("APP_PASSWORD", "s3cret");
      vi.mocked(listContainers).mockResolvedValue([]);
    });

    const login = (username: string, password: string) =>
      request(app).post("/api/login").send({ username, password });

    it("requires a session for the API, but not for /healthz or sign-in", async () => {
      await request(app).get("/api/containers").expect(401, { error: "Not signed in" });
      await request(app).get("/api/status").expect(401);
      await request(app).get("/healthz").expect(200);
      const session = await request(app).get("/api/session").expect(200);
      expect(session.body).toEqual({ authRequired: true, locked: false, authenticated: false, username: null });
    });

    it("signs in with the right credentials and sets an HttpOnly session cookie", async () => {
      const res = await login("paul", "s3cret").expect(200, { authenticated: true, username: "paul" });
      const cookie = res.headers["set-cookie"][0] as string;
      expect(cookie).toMatch(new RegExp(`^${SESSION_COOKIE}=`));
      expect(cookie).toMatch(/HttpOnly/);
      expect(cookie).toMatch(/SameSite=Lax/);

      const agent = request.agent(app);
      await agent.post("/api/login").send({ username: "paul", password: "s3cret" }).expect(200);
      await agent.get("/api/containers").expect(200, []);
      const session = await agent.get("/api/session").expect(200);
      expect(session.body).toMatchObject({ authenticated: true, username: "paul" });

      await agent.post("/api/logout").expect(204);
      await agent.get("/api/containers").expect(401);
    });

    it("rejects a wrong username or password", async () => {
      await login("paul", "wrong").expect(401, { error: "Wrong username or password" });
      await login("admin", "s3cret").expect(401);
      await request(app).post("/api/login").send({}).expect(401);
    });

    it("rejects forged, expired or stale sessions", async () => {
      const get = (token: string) => request(app).get("/api/containers").set("Cookie", `${SESSION_COOKIE}=${token}`);
      await get("garbage").expect(401);
      await get(signSession("wrong-secret", "paul")).expect(401);
      await get(signSession("spinner:paul:s3cret", "paul", Date.now() - 8 * 24 * 3600 * 1000)).expect(401);
      await get(signSession("spinner:paul:s3cret", "paul")).expect(200);

      vi.stubEnv("APP_PASSWORD", "new");
      await get(signSession("spinner:paul:s3cret", "paul")).expect(401);
    });

    it("rejects a session signed with the right key for a different username", async () => {
      const token = signSession("spinner:paul:s3cret", "someone-else");
      await request(app).get("/api/containers").set("Cookie", `${SESSION_COOKIE}=${token}`).expect(401);
    });

    it("throttles repeated failed sign-ins", async () => {
      for (let i = 0; i < MAX_FAILURES; i++) await login("paul", "nope").expect(401);
      const res = await login("paul", "s3cret").expect(429);
      expect(Number(res.headers["retry-after"])).toBeGreaterThan(0);
      expect(res.body.error).toMatch(/Too many failed sign-ins/);
    });
  });
});
