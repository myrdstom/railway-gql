import { beforeEach, describe, expect, it, vi } from "vitest";
import { gql } from "../../lib/graphql/graphql.js";
import { ENV_ID, SERVICE_ID, instance } from "../../test/fixtures.js";
import { setPublicPort } from "./domains.js";

vi.mock("../../lib/graphql/graphql.js", () => ({ gql: vi.fn() }));
vi.mock("../environment/environment.js", () => ({ environmentId: vi.fn(async () => "env-1") }));
const gqlMock = vi.mocked(gql);

function withInstance(node: ReturnType<typeof instance>) {
  gqlMock.mockImplementation(async (q: string) => {
    if (q.includes("serviceInstance(")) return { serviceInstance: node } as never;
    if (q.includes("serviceDomainCreate")) return { serviceDomainCreate: { domain: "new.up.railway.app" } } as never;
    if (q.includes("serviceDomainUpdate")) return { serviceDomainUpdate: true } as never;
    throw new Error(q);
  });
}

describe("setPublicPort", () => {
  beforeEach(() => {
    gqlMock.mockReset();
  });

  it("updates the existing domain's target port", async () => {
    withInstance(instance());
    await setPublicPort(SERVICE_ID, 8080);

    const update = gqlMock.mock.calls.find(([q]) => q.includes("serviceDomainUpdate"))!;
    expect(update[1]).toEqual({
      input: {
        serviceDomainId: "dom-1",
        serviceId: SERVICE_ID,
        environmentId: ENV_ID,
        domain: "spin-test.up.railway.app",
        targetPort: 8080,
      },
    });
  });

  it("creates a domain when there is none", async () => {
    withInstance(instance({ domains: { serviceDomains: [] } }));
    await setPublicPort(SERVICE_ID, 3000);

    const create = gqlMock.mock.calls.find(([q]) => q.includes("serviceDomainCreate"))!;
    expect(create[1]).toEqual({ input: { serviceId: SERVICE_ID, environmentId: ENV_ID, targetPort: 3000 } });
  });

  it("refuses services this app didn't create", async () => {
    withInstance(instance({ serviceName: "api" }));
    await expect(setPublicPort(SERVICE_ID, 80)).rejects.toMatchObject({ status: 403 });
  });
});
