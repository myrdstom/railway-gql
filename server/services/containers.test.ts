import { beforeEach, describe, expect, it, vi } from "vitest";
import { gql } from "../lib/graphql.js";
import { ENV_ID, SERVICE_ID, instance } from "../test/fixtures.js";
import {
  createContainer,
  deleteContainer,
  expiresAt,
  getContainer,
  invalidateContainers,
  listContainers,
  toContainer,
} from "./containers.js";
import { imageSizeOrNull } from "./registry.js";
import { cachedUsage } from "./usage.js";

vi.mock("../lib/graphql.js", () => ({ gql: vi.fn() }));
vi.mock("./environment.js", () => ({ environmentId: vi.fn(async () => "env-1") }));
vi.mock("./registry.js", () => ({ imageSizeOrNull: vi.fn(async () => 26e6) }));
vi.mock("./usage.js", () => ({ cachedUsage: vi.fn(async () => new Map()) }));

const gqlMock = vi.mocked(gql);

/** Routes mocked GraphQL calls by operation, like a tiny fake Railway. */
function fakeRailway(nodes: ReturnType<typeof instance>[]) {
  gqlMock.mockImplementation(async (query: string, vars: Record<string, unknown> = {}) => {
    if (query.includes("serviceInstances")) {
      return { environment: { serviceInstances: { edges: nodes.map((node) => ({ node })) } } } as never;
    }
    if (query.includes("serviceInstance(")) {
      const node = nodes.find((n) => n.serviceId === vars.serviceId);
      if (!node) throw new Error("not found");
      return { serviceInstance: node } as never;
    }
    if (query.includes("serviceCreate")) {
      const input = vars.input as { name: string; source: { image: string } };
      const node = instance({ serviceId: "new-id", serviceName: input.name, source: input.source, latestDeployment: null, domains: { serviceDomains: [] } });
      nodes.push(node);
      return { serviceCreate: { id: "new-id" } } as never;
    }
    if (query.includes("serviceDomainCreate")) return { serviceDomainCreate: { domain: "x.up.railway.app" } } as never;
    if (query.includes("serviceDelete")) return { serviceDelete: true } as never;
    throw new Error(`unexpected query: ${query}`);
  });
}

describe("containers service", () => {
  beforeEach(() => {
    gqlMock.mockReset();
    invalidateContainers();
    vi.stubEnv("RAILWAY_TOKEN", "tok");
    vi.stubEnv("RAILWAY_PROJECT_ID", "proj");
    vi.stubEnv("MAX_CONTAINERS", "3");
    vi.stubEnv("CONTAINER_TTL_MINUTES", "60");
  });

  describe("expiresAt", () => {
    it("adds the TTL, or returns null when disabled", () => {
      expect(expiresAt("2026-11-06T10:00:00.000Z", 60)).toBe("2026-11-06T11:00:00.000Z");
      expect(expiresAt("2026-11-06T10:00:00.000Z", 0)).toBeNull();
    });
  });

  describe("toContainer", () => {
    it("maps an instance, preferring the service domain and its port", () => {
      expect(toContainer(instance(), null, 5)).toEqual({
        id: SERVICE_ID,
        name: "spin-test",
        image: "nginx:alpine",
        imageSizeBytes: 5,
        createdAt: "2026-11-06T10:00:00.000Z",
        expiresAt: "2026-11-06T11:00:00.000Z",
        status: "SUCCESS",
        url: "https://spin-test.up.railway.app",
        port: 80,
        usage: null,
      });
    });

    it("falls back to the deployment's static URL, and handles missing data", () => {
      const c = toContainer(
        instance({
          source: null,
          domains: { serviceDomains: [] },
          latestDeployment: { id: "d", status: "DEPLOYING", staticUrl: "static.up.railway.app" },
        }),
        null,
        null,
      );
      expect(c).toMatchObject({ image: null, url: "https://static.up.railway.app", port: null, status: "DEPLOYING" });

      const bare = toContainer(instance({ domains: { serviceDomains: [] }, latestDeployment: null }), null, null);
      expect(bare).toMatchObject({ url: null, status: null });
    });
  });

  describe("listContainers", () => {
    it("returns only this app's services, newest first, with size and usage", async () => {
      const usage = { memoryGb: 0.1, cpuVcpu: 0, ephemeralDiskGb: 0, volume: null };
      vi.mocked(cachedUsage).mockResolvedValueOnce(new Map([["b", usage]]));
      fakeRailway([
        instance({ serviceId: "a", serviceName: "spin-old", createdAt: "2026-11-06T09:00:00Z" }),
        instance({ serviceId: "b", serviceName: "spin-new", createdAt: "2026-11-06T11:00:00Z" }),
        instance({ serviceId: "c", serviceName: "postgres", createdAt: "2026-11-06T12:00:00Z" }),
      ]);

      const list = await listContainers();
      expect(list.map((c) => c.name)).toEqual(["spin-new", "spin-old"]);
      expect(list[0].usage).toEqual(usage);
      expect(list[1].usage).toBeNull();
      expect(list[0].imageSizeBytes).toBe(26e6);
    });

    it("shares one Railway call between callers until invalidated", async () => {
      fakeRailway([instance()]);
      await listContainers();
      await listContainers();
      expect(gqlMock).toHaveBeenCalledTimes(1);

      invalidateContainers();
      await listContainers();
      expect(gqlMock).toHaveBeenCalledTimes(2);
    });
  });

  it("getContainer fetches one instance", async () => {
    fakeRailway([instance()]);
    await expect(getContainer(SERVICE_ID)).resolves.toMatchObject({ id: SERVICE_ID, name: "spin-test" });
    expect(vi.mocked(cachedUsage)).toHaveBeenCalledWith(ENV_ID);
    expect(vi.mocked(imageSizeOrNull)).toHaveBeenCalledWith("nginx:alpine");
  });

  describe("createContainer", () => {
    it("creates the service and a domain for the port", async () => {
      fakeRailway([]);
      const c = await createContainer({ name: "spin-new", image: "redis:7", port: 6379 });

      expect(c).toMatchObject({ id: "new-id", name: "spin-new", image: "redis:7" });
      const create = gqlMock.mock.calls.find(([q]) => q.includes("serviceCreate"))!;
      expect(create[1]).toEqual({
        input: { projectId: "proj", environmentId: ENV_ID, name: "spin-new", source: { image: "redis:7" } },
      });
      const domain = gqlMock.mock.calls.find(([q]) => q.includes("serviceDomainCreate"))!;
      expect(domain[1]).toEqual({ input: { serviceId: "new-id", environmentId: ENV_ID, targetPort: 6379 } });
    });

    it("skips the domain without a port", async () => {
      fakeRailway([]);
      await createContainer({ name: "spin-new", image: "redis:7" });
      expect(gqlMock.mock.calls.some(([q]) => q.includes("serviceDomainCreate"))).toBe(false);
    });

    it("still succeeds when the domain can't be created", async () => {
      vi.spyOn(console, "warn").mockImplementation(() => {});
      fakeRailway([]);
      const base = gqlMock.getMockImplementation()!;
      gqlMock.mockImplementation(async (q, v) => {
        if (q.includes("serviceDomainCreate")) throw new Error("domain quota");
        return base(q, v);
      });
      await expect(createContainer({ name: "spin-new", image: "nginx", port: 80 })).resolves.toMatchObject({ id: "new-id" });
    });

    it("refuses with 409 at the container cap", async () => {
      vi.stubEnv("MAX_CONTAINERS", "2");
      fakeRailway([instance({ serviceId: "a" }), instance({ serviceId: "b" })]);

      await expect(createContainer({ name: "spin-x", image: "nginx" })).rejects.toMatchObject({
        status: 409,
        message: expect.stringContaining("at most 2 containers"),
      });
      expect(gqlMock.mock.calls.some(([q]) => q.includes("serviceCreate"))).toBe(false);
    });

    it("uses the singular for a cap of one", async () => {
      vi.stubEnv("MAX_CONTAINERS", "1");
      fakeRailway([instance()]);
      await expect(createContainer({ name: "spin-x", image: "nginx" })).rejects.toThrow("at most 1 container at a time");
    });

    it("counts fresh data, not a stale cached list", async () => {
      vi.stubEnv("MAX_CONTAINERS", "1");
      const nodes = [instance()];
      fakeRailway(nodes);
      await listContainers(); // cached with 1 container
      nodes.length = 0; // deleted elsewhere
      await expect(createContainer({ name: "spin-x", image: "nginx" })).resolves.toMatchObject({ id: "new-id" });
    });
  });

  describe("deleteContainer", () => {
    it("deletes an owned service", async () => {
      fakeRailway([instance()]);
      await deleteContainer(SERVICE_ID);
      const del = gqlMock.mock.calls.find(([q]) => q.includes("serviceDelete"))!;
      expect(del[1]).toEqual({ id: SERVICE_ID });
    });

    it("refuses to delete a service it didn't create", async () => {
      fakeRailway([instance({ serviceName: "production-db" })]);
      await expect(deleteContainer(SERVICE_ID)).rejects.toMatchObject({ status: 403 });
      expect(gqlMock.mock.calls.some(([q]) => q.includes("serviceDelete"))).toBe(false);
    });
  });
});
