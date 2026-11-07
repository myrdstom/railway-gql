import { beforeEach, describe, expect, it, vi } from "vitest";
import { RAILWAY_API_URL } from "../config.js";
import { json } from "../test/fixtures.js";
import { HttpError } from "./errors.js";
import { gql } from "./graphql.js";
import { rateLimitState, resetRateLimitState } from "./rateLimit.js";

describe("gql", () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    resetRateLimitState();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("RAILWAY_TOKEN", "tok");
    vi.stubEnv("RAILWAY_PROJECT_ID", "proj");
  });

  it("posts the query with the bearer token and returns data", async () => {
    fetchMock.mockResolvedValue(json({ data: { me: { name: "x" } } }));

    await expect(gql("query { me { name } }", { a: 1 })).resolves.toEqual({ me: { name: "x" } });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(RAILWAY_API_URL);
    expect(init?.method).toBe("POST");
    expect((init?.headers as Record<string, string>).Authorization).toBe("Bearer tok");
    expect(JSON.parse(init?.body as string)).toEqual({ query: "query { me { name } }", variables: { a: 1 } });
  });

  it("throws 502 with joined GraphQL error messages", async () => {
    fetchMock.mockResolvedValue(json({ errors: [{ message: "a" }, { message: "b" }] }));
    await expect(gql("q")).rejects.toMatchObject({ status: 502, message: "a; b" });
  });

  it("throws 502 on a non-JSON or empty response", async () => {
    fetchMock.mockResolvedValue(new Response("oops", { status: 500 }));
    await expect(gql("q")).rejects.toMatchObject({ status: 502, message: "Railway API responded 500" });
  });

  it("requires credentials", async () => {
    vi.stubEnv("RAILWAY_TOKEN", "");
    await expect(gql("q")).rejects.toMatchObject({ status: 500 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("turns a 429 into a rate-limit error and stops calling until Retry-After", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 429, headers: { "retry-after": "30" } }));

    const err = await gql("q").catch((e) => e);
    expect(err).toBeInstanceOf(HttpError);
    expect(err).toMatchObject({ status: 429, retryAfterSeconds: 30 });

    // Second call is refused locally — no extra request spent.
    await expect(gql("q")).rejects.toMatchObject({ status: 429 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("tracks remaining quota from headers", async () => {
    fetchMock.mockResolvedValue(
      json({ data: {} }, { headers: { "x-ratelimit-remaining": "42", "x-ratelimit-limit": "100" } }),
    );
    await gql("q");
    expect(rateLimitState()).toMatchObject({ remaining: 42, limit: 100 });
  });
});
