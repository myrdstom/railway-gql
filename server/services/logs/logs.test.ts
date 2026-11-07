import { beforeEach, describe, expect, it, vi } from "vitest";
import { gql } from "../../lib/graphql/graphql.js";
import { SERVICE_ID, instance } from "../../test/fixtures.js";
import { LOG_LIMIT, getLogs } from "./logs.js";

vi.mock("../../lib/graphql/graphql.js", () => ({ gql: vi.fn() }));
vi.mock("../environment/environment.js", () => ({ environmentId: vi.fn(async () => "env-1") }));
const gqlMock = vi.mocked(gql);

describe("getLogs", () => {
  beforeEach(() => {
    gqlMock.mockReset();
  });

  it("returns the latest deployment's logs oldest-first, without extra fields", async () => {
    gqlMock
      .mockResolvedValueOnce({ serviceInstance: instance() })
      .mockResolvedValueOnce({
        deploymentLogs: [
          { timestamp: "2026-11-06T10:00:02Z", message: "second", severity: "info", attributes: [] },
          { timestamp: "2026-11-06T10:00:01Z", message: "first", severity: null },
        ],
      });

    await expect(getLogs(SERVICE_ID)).resolves.toEqual([
      { timestamp: "2026-11-06T10:00:01Z", message: "first", severity: null },
      { timestamp: "2026-11-06T10:00:02Z", message: "second", severity: "info" },
    ]);
    expect(gqlMock.mock.calls[1][1]).toEqual({ deploymentId: "dep-1", limit: LOG_LIMIT });
  });

  it("returns [] when nothing has deployed yet", async () => {
    gqlMock.mockResolvedValueOnce({ serviceInstance: instance({ latestDeployment: null }) });
    await expect(getLogs(SERVICE_ID)).resolves.toEqual([]);
    expect(gqlMock).toHaveBeenCalledTimes(1);
  });

  it("refuses services this app didn't create", async () => {
    gqlMock.mockResolvedValueOnce({ serviceInstance: instance({ serviceName: "other" }) });
    await expect(getLogs(SERVICE_ID)).rejects.toMatchObject({ status: 403 });
  });
});
