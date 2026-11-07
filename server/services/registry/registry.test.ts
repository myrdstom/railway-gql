import { beforeEach, describe, expect, it, vi } from "vitest";
import { json } from "../../test/fixtures.js";
import { getImageInfo, imageSizeOrNull } from "./registry.js";

const fetchMock = vi.fn<typeof fetch>();

const challenge = () =>
  new Response(null, {
    status: 401,
    headers: { "www-authenticate": 'Bearer realm="https://auth.example/token",service="reg"' },
  });

const singleManifest = { layers: [{ digest: "l1", size: 1000 }, { digest: "l2", size: 500 }], config: { digest: "c", size: 10 } };

let n = 0;
const img = (tag = "t") => `example.io/repo/img${++n}:${tag}`;

describe("getImageInfo", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  it("sums layers + config of a single-arch manifest", async () => {
    fetchMock.mockResolvedValueOnce(json(singleManifest));
    const image = img();
    await expect(getImageInfo(image)).resolves.toEqual({ image, sizeBytes: 1510 });
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/^https:\/\/example\.io\/v2\/repo\/img\d+\/manifests\/t$/);
  });

  it("gets an anonymous token on 401 and picks linux/amd64 from an index", async () => {
    fetchMock
      .mockResolvedValueOnce(challenge())
      .mockResolvedValueOnce(json({ token: "anon" }))
      .mockResolvedValueOnce(
        json({
          manifests: [
            { digest: "arm", size: 1, platform: { os: "linux", architecture: "arm64" } },
            { digest: "amd", size: 1, platform: { os: "linux", architecture: "amd64" } },
          ],
        }),
      )
      .mockResolvedValueOnce(json(singleManifest));

    const image = img();
    await expect(getImageInfo(image)).resolves.toMatchObject({ sizeBytes: 1510 });

    const tokenUrl = new URL(String(fetchMock.mock.calls[1][0]));
    expect(tokenUrl.origin + tokenUrl.pathname).toBe("https://auth.example/token");
    expect(tokenUrl.searchParams.get("service")).toBe("reg");
    expect(tokenUrl.searchParams.get("scope")).toMatch(/^repository:repo\/img\d+:pull$/);
    expect(String(fetchMock.mock.calls[3][0])).toMatch(/manifests\/amd$/);
    expect((fetchMock.mock.calls[3][1]?.headers as Record<string, string>).Authorization).toBe("Bearer anon");
  });

  it("accepts access_token from the token endpoint", async () => {
    fetchMock
      .mockResolvedValueOnce(challenge())
      .mockResolvedValueOnce(json({ access_token: "anon2" }))
      .mockResolvedValueOnce(json(singleManifest));
    await expect(getImageInfo(img())).resolves.toMatchObject({ sizeBytes: 1510 });
  });

  it("caches successful lookups", async () => {
    fetchMock.mockResolvedValueOnce(json(singleManifest));
    const image = img();
    await getImageInfo(image);
    await getImageInfo(image);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([404, 403])("reports %i as 404 not found or not public", async (status) => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status }));
    await expect(getImageInfo(img())).rejects.toMatchObject({ status: 404, message: expect.stringMatching(/not found or not public/) });
  });

  it("reports registry rate limiting as 503, not as 'not found'", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 429 }));
    await expect(getImageInfo(img())).rejects.toMatchObject({ status: 503, message: expect.stringMatching(/rate limiting/) });
  });

  it("reports a rate-limited token endpoint as 503", async () => {
    fetchMock.mockResolvedValueOnce(challenge()).mockResolvedValueOnce(new Response(null, { status: 429 }));
    await expect(getImageInfo(img())).rejects.toMatchObject({ status: 503 });
  });

  it("reports other registry errors as 502", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 500 }));
    await expect(getImageInfo(img())).rejects.toMatchObject({ status: 502, message: "Registry responded 500" });
  });

  it("reports network failures as 502", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
    await expect(getImageInfo(img())).rejects.toMatchObject({
      status: 502,
      message: "Couldn't reach the image registry: fetch failed",
    });
  });

  it("caches failures, so a broken image isn't looked up on every refresh", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 404 }));
    const image = img();
    await expect(getImageInfo(image)).rejects.toMatchObject({ status: 404 });
    await expect(getImageInfo(image)).rejects.toMatchObject({ status: 404 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("fails without a linux/amd64 variant", async () => {
    fetchMock.mockResolvedValueOnce(
      json({ manifests: [{ digest: "arm", size: 1, platform: { os: "linux", architecture: "arm64" } }] }),
    );
    await expect(getImageInfo(img())).rejects.toMatchObject({ status: 422, message: expect.stringMatching(/no linux\/amd64/) });
  });

  it("fails when the sub-manifest can't be fetched", async () => {
    fetchMock
      .mockResolvedValueOnce(json({ manifests: [{ digest: "amd", size: 1, platform: { os: "linux", architecture: "amd64" } }] }))
      .mockResolvedValueOnce(new Response(null, { status: 502 }));
    await expect(getImageInfo(img())).rejects.toThrow("Registry responded 502");
  });

  it("rejects unknown manifest formats", async () => {
    fetchMock.mockResolvedValueOnce(json({ schemaVersion: 1 }));
    await expect(getImageInfo(img())).rejects.toThrow("Unsupported manifest format");
  });

  it("rejects unsupported auth challenges", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 401, headers: { "www-authenticate": "Basic" } }));
    await expect(getImageInfo(img())).rejects.toThrow("unsupported authentication");
  });

  it("reports token endpoint failures", async () => {
    fetchMock.mockResolvedValueOnce(challenge()).mockResolvedValueOnce(new Response(null, { status: 500 }));
    await expect(getImageInfo(img())).rejects.toThrow("Registry auth failed (500)");
  });

  it("reports a token response without a token", async () => {
    fetchMock.mockResolvedValueOnce(challenge()).mockResolvedValueOnce(json({}));
    await expect(getImageInfo(img())).rejects.toThrow("Registry returned no token");
  });
});

describe("imageSizeOrNull", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  it("returns null for no image or a failed lookup", async () => {
    await expect(imageSizeOrNull(null)).resolves.toBeNull();
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 404 }));
    await expect(imageSizeOrNull(img())).resolves.toBeNull();
  });

  it("returns the size on success", async () => {
    fetchMock.mockResolvedValueOnce(json(singleManifest));
    await expect(imageSizeOrNull(img())).resolves.toBe(1510);
  });
});
