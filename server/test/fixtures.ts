import type { InstanceNode } from "../services/instances/instances.js";

export const ENV_ID = "env-1";
export const PROJECT_ID = "proj-1";
export const SERVICE_ID = "11111111-1111-1111-1111-111111111111";

export function instance(overrides: Partial<InstanceNode> = {}): InstanceNode {
  return {
    serviceId: SERVICE_ID,
    serviceName: "spin-test",
    createdAt: "2026-11-06T10:00:00.000Z",
    source: { image: "nginx:alpine" },
    latestDeployment: { id: "dep-1", status: "SUCCESS", staticUrl: null },
    domains: { serviceDomains: [{ id: "dom-1", domain: "spin-test.up.railway.app", targetPort: 80 }] },
    ...overrides,
  };
}

export function json(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
    ...init,
  });
}
