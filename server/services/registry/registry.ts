import { cached } from "../../lib/cache/cache.js";
import { HttpError } from "../../lib/errors/errors.js";
import type { ImageInfo } from "../../types.js";
import { parseImageRef, type ImageRef } from "../../utils/imageRef/imageRef.js";

const ACCEPT = [
  "application/vnd.oci.image.index.v1+json",
  "application/vnd.docker.distribution.manifest.list.v2+json",
  "application/vnd.oci.image.manifest.v1+json",
  "application/vnd.docker.distribution.manifest.v2+json",
].join(", ");

const TIMEOUT_MS = 10_000;
const SUCCESS_TTL_MS = 60 * 60 * 1000;
const FAILURE_TTL_MS = 10 * 60 * 1000;

function registryError(status: number, image: string): HttpError {
  if ([401, 403, 404].includes(status)) return new HttpError(404, `Image not found or not public: ${image}`);
  if (status === 429) return new HttpError(503, "The image registry is rate limiting lookups; try again later");
  return new HttpError(502, `Registry responded ${status}`);
}

interface Descriptor {
  digest: string;
  size: number;
  platform?: { os: string; architecture: string };
}

interface Manifest {
  manifests?: Descriptor[];
  config?: Descriptor;
  layers?: Descriptor[];
}

function fetchManifest(ref: ImageRef, reference: string, token?: string): Promise<Response> {
  return fetch(`https://${ref.registry}/v2/${ref.repository}/manifests/${reference}`, {
    headers: { Accept: ACCEPT, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
}

async function anonymousToken(challenge: string, repository: string): Promise<string> {
  const params = Object.fromEntries(
    [...challenge.matchAll(/(\w+)="([^"]*)"/g)].map((m) => [m[1], m[2]]),
  );
  if (!params.realm) throw new HttpError(422, "Registry requires unsupported authentication");

  const url = new URL(params.realm);
  if (params.service) url.searchParams.set("service", params.service);
  url.searchParams.set("scope", `repository:${repository}:pull`);

  const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (res.status === 429) throw registryError(429, repository);
  if (!res.ok) throw new HttpError(502, `Registry auth failed (${res.status})`);
  const body = (await res.json()) as { token?: string; access_token?: string };
  const token = body.token ?? body.access_token;
  if (!token) throw new HttpError(502, "Registry returned no token");
  return token;
}

async function lookup(image: string): Promise<ImageInfo> {
  const ref = parseImageRef(image);

  let token: string | undefined;
  let res = await fetchManifest(ref, ref.reference);
  if (res.status === 401) {
    token = await anonymousToken(res.headers.get("www-authenticate") ?? "", ref.repository);
    res = await fetchManifest(ref, ref.reference, token);
  }
  if (!res.ok) throw registryError(res.status, image);

  let manifest = (await res.json()) as Manifest;

  if (manifest.manifests) {
    const amd64 = manifest.manifests.find(
      (m) => m.platform?.os === "linux" && m.platform.architecture === "amd64",
    );
    if (!amd64) throw new HttpError(422, "Image has no linux/amd64 variant");
    const sub = await fetchManifest(ref, amd64.digest, token);
    if (!sub.ok) throw registryError(sub.status, image);
    manifest = (await sub.json()) as Manifest;
  }

  if (!manifest.layers) throw new HttpError(422, "Unsupported manifest format");
  const sizeBytes =
    manifest.layers.reduce((sum, l) => sum + l.size, 0) + (manifest.config?.size ?? 0);
  return { image, sizeBytes };
}

async function lookupOrHttpError(image: string): Promise<ImageInfo> {
  try {
    return await lookup(image);
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw new HttpError(502, `Couldn't reach the image registry: ${(err as Error).message}`);
  }
}

export const getImageInfo = cached(SUCCESS_TTL_MS, lookupOrHttpError, { errorTtlMs: FAILURE_TTL_MS });

export async function imageSizeOrNull(image: string | null): Promise<number | null> {
  if (!image) return null;
  try {
    return (await getImageInfo(image)).sizeBytes;
  } catch {
    return null;
  }
}
