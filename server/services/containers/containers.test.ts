import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "../../lib/errors/errors.js";
import { gql } from "../../lib/graphql/graphql.js";
import { SERVICE_ID, instance } from "../../test/fixtures.js";
import {
  createContainer,
  deleteContainer,
  expiresAt,
  getContainer,
  invalidateContainers,
  listContainers,
  toContainer,
} from "./containers.js";
import { nextCheck, resetExpirySchedule, scheduleNextCheck } from "../expirySchedule/expirySchedule.js";
import { imageSizeOrNull } from "../registry/registry.js";
import type { MetricRow } from "../usage/usage.js";

vi.mock("../../lib/graphql/graphql.js", () => ({ gql: vi.fn() }));
vi.mock("../environment/environment.js", () => ({ environmentId: vi.fn(async () => "env-1") }));
vi.mock("../registry/registry.js", () => ({ imageSizeOrNull: vi.fn(async () => 26e6) }));

const ENV_ID = "env-1";
const gqlMock = vi.mocked(gql);
const ops = () => gqlMock.mock.calls.map(([q]) => q);

interface Fake {
  metrics?: MetricRow[];
  metricsFail?: boolean;
}

function fakeRailway(nodes: ReturnType<typeof instance>[], fake: Fake = {}) {
  const metrics = fake.metrics ?? [];
  const volumeInstances = { edges: [] };
  gqlMock.mockImplementation(async (query: string, vars: Record<string, unknown> = {}) => {
    if (fake.metricsFail && query.includes("metrics(")) throw new HttpError(502, "Problem processing request");
    if (query.includes("serviceInstances")) {
      return { environment: { serviceInstances: { edges: nodes.map((node) => ({ node })) }, volumeInstances }, metrics } as never;
    }
    if (query.includes("serviceInstance(")) {
      const node = nodes.find((n) => n.serviceId === vars.serviceId);
      if (!node) throw new HttpError(502, "Not Authorized");
      return { serviceInstance: node, environment: { volumeInstances }, metrics } as never;
    }
    if (query.includes("serviceCreate")) {
      const input = vars.input as { name: string; source: { image: string } };
      const node = instance({
        serviceId: `new-${nodes.length}`,
        serviceName: input.name,
        source: input.source,
        latestDeployment: null,
        domains: { serviceDomains: [] },
      });
      nodes.push(node);
      return { serviceCreate: { id: node.serviceId } } as never;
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
    resetExpirySchedule();
    vi.stubEnv("RAILWAY_TOKEN", "tok");
    vi.stubEnv("SPINNER_PROJECT_ID", "proj");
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
    it("returns only this app's services, newest first, with size and usage, in ONE request", async () => {
      fakeRailway(
        [
          instance({ serviceId: "a", serviceName: "spin-old", createdAt: "2026-11-06T09:00:00Z" }),
          instance({ serviceId: "b", serviceName: "spin-new", createdAt: "2026-11-06T11:00:00Z" }),
          instance({ serviceId: "c", serviceName: "postgres", createdAt: "2026-11-06T12:00:00Z" }),
        ],
        { metrics: [{ measurement: "MEMORY_USAGE_GB", tags: { serviceId: "b" }, values: [{ ts: 1, value: 0.1 }] }] },
      );

      const list = await listContainers();
      expect(list.map((c) => c.name)).toEqual(["spin-new", "spin-old"]);
      expect(list[0].usage).toMatchObject({ memoryGb: 0.1 });
      expect(list[1].usage).toBeNull();
      expect(list[0].imageSizeBytes).toBe(26e6);
      expect(gqlMock).toHaveBeenCalledTimes(1);
      expect(ops()[0]).toContain("metrics(");
      expect(gqlMock.mock.calls[0][1]).toMatchObject({ environmentId: ENV_ID, projectId: "proj" });
    });

    it("still lists containers, without usage, when metrics are rejected", async () => {
      vi.spyOn(console, "warn").mockImplementation(() => {});
      fakeRailway([instance()], { metricsFail: true });
      const list = await listContainers();
      expect(list).toHaveLength(1);
      expect(list[0].usage).toBeNull();
      expect(gqlMock).toHaveBeenCalledTimes(2);
    });

    it("does not fall back on errors other than 502 (e.g. rate limited)", async () => {
      gqlMock.mockRejectedValue(new HttpError(429, "limited", 30));
      await expect(listContainers()).rejects.toMatchObject({ status: 429 });
      expect(gqlMock).toHaveBeenCalledTimes(1);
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

    it("tells the reaper about each expiry", async () => {
      fakeRailway([instance()]);
      scheduleNextCheck([], Date.parse("2026-11-07T00:00:00Z"));
      await listContainers();
      expect(nextCheck()).toBe(Date.parse("2026-11-06T11:00:00.000Z"));
    });
  });

  describe("getContainer", () => {
    it("fetches one instance with usage in one request", async () => {
      fakeRailway([instance()]);
      await expect(getContainer(SERVICE_ID)).resolves.toMatchObject({ id: SERVICE_ID, name: "spin-test" });
      expect(gqlMock).toHaveBeenCalledTimes(1);
      expect(ops()[0]).toContain("serviceId: $serviceId");
      expect(vi.mocked(imageSizeOrNull)).toHaveBeenCalledWith("nginx:alpine");
    });

    it("refuses services this app didn't create", async () => {
      fakeRailway([instance({ serviceName: "production-db" })]);
      await expect(getContainer(SERVICE_ID)).rejects.toMatchObject({ status: 403 });
    });

    it("reports an unknown id as 404", async () => {
      fakeRailway([]);
      await expect(getContainer(SERVICE_ID)).rejects.toMatchObject({ status: 404 });
    });

    it("reports a null instance as 404", async () => {
      gqlMock.mockResolvedValue({ serviceInstance: null, environment: { volumeInstances: { edges: [] } }, metrics: [] });
      await expect(getContainer(SERVICE_ID)).rejects.toMatchObject({ status: 404 });
    });

    it("works without usage when metrics are rejected", async () => {
      vi.spyOn(console, "warn").mockImplementation(() => {});
      fakeRailway([instance()], { metricsFail: true });
      await expect(getContainer(SERVICE_ID)).resolves.toMatchObject({ id: SERVICE_ID, usage: null });
    });
  });

  describe("createContainer", () => {
    it("creates the service and a domain for the port", async () => {
      fakeRailway([]);
      const c = await createContainer({ name: "spin-new", image: "redis:7", port: 6379 });

      expect(c).toMatchObject({ id: "new-0", name: "spin-new", image: "redis:7" });
      const create = gqlMock.mock.calls.find(([q]) => q.includes("serviceCreate"))!;
      expect(create[1]).toEqual({
        input: { projectId: "proj", environmentId: ENV_ID, name: "spin-new", source: { image: "redis:7" } },
      });
      const domain = gqlMock.mock.calls.find(([q]) => q.includes("serviceDomainCreate"))!;
      expect(domain[1]).toEqual({ input: { serviceId: "new-0", environmentId: ENV_ID, targetPort: 6379 } });
    });

    it("skips the domain without a port", async () => {
      fakeRailway([]);
      await createContainer({ name: "spin-new", image: "redis:7" });
      expect(ops().some((q) => q.includes("serviceDomainCreate"))).toBe(false);
    });

    it("still succeeds when the domain can't be created", async () => {
      vi.spyOn(console, "warn").mockImplementation(() => {});
      fakeRailway([]);
      const base = gqlMock.getMockImplementation()!;
      gqlMock.mockImplementation(async (q, v) => {
        if (q.includes("serviceDomainCreate")) throw new Error("domain quota");
        return base(q, v);
      });
      await expect(createContainer({ name: "spin-new", image: "nginx", port: 80 })).resolves.toMatchObject({ id: "new-0" });
    });

    it("refuses with 409 at the container cap", async () => {
      vi.stubEnv("MAX_CONTAINERS", "2");
      fakeRailway([instance({ serviceId: "a" }), instance({ serviceId: "b" })]);

      await expect(createContainer({ name: "spin-x", image: "nginx" })).rejects.toMatchObject({
        status: 409,
        message: expect.stringContaining("at most 2 containers"),
      });
      expect(ops().some((q) => q.includes("serviceCreate"))).toBe(false);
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
      await listContainers();
      nodes.length = 0;
      await expect(createContainer({ name: "spin-x", image: "nginx" })).resolves.toMatchObject({ id: "new-0" });
    });

    it("runs simultaneous creates one at a time, so the cap can't be exceeded", async () => {
      vi.stubEnv("MAX_CONTAINERS", "1");
      fakeRailway([]);
      const results = await Promise.allSettled([
        createContainer({ name: "spin-a", image: "nginx" }),
        createContainer({ name: "spin-b", image: "nginx" }),
      ]);
      expect(results.map((r) => r.status)).toEqual(["fulfilled", "rejected"]);
      expect((results[1] as PromiseRejectedResult).reason).toMatchObject({ status: 409 });
      expect(ops().filter((q) => q.includes("serviceCreate"))).toHaveLength(1);
    });

    it("keeps processing the queue after a failed create", async () => {
      vi.stubEnv("MAX_CONTAINERS", "1");
      fakeRailway([instance()]);
      await expect(createContainer({ name: "spin-a", image: "nginx" })).rejects.toMatchObject({ status: 409 });
      vi.stubEnv("MAX_CONTAINERS", "2");
      await expect(createContainer({ name: "spin-b", image: "nginx" })).resolves.toMatchObject({ name: "spin-b" });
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
      expect(ops().some((q) => q.includes("serviceDelete"))).toBe(false);
    });

    it("reports an already-deleted service as 404", async () => {
      fakeRailway([]);
      await expect(deleteContainer(SERVICE_ID)).rejects.toMatchObject({ status: 404 });
    });
  });
});
