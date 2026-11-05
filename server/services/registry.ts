// Looks up a public Docker image's size through the OCI distribution API, using an anonymous
// pull token. Works for Docker Hub, ghcr.io, quay.io, registry.gitlab.com and other v2 registries.

import { cached } from "../lib/cache.js";
import type { ImageInfo } from "../types.js";
import { parseImageRef, type ImageRef } from "../utils/imageRef.js";

const ACCEPT = [
  "application/vnd.oci.image.index.v1+json",
  "application/vnd.docker.distribution.manifest.list.v2+json",
  "application/vnd.oci.image.manifest.v1+json",
  "application/vnd.docker.distribution.manifest.v2+json",
].join(", ");

const TIMEOUT_MS = 10_000;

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

/** Exchanges a `WWW-Authenticate: Bearer realm=...` challenge for an anonymous pull token. */
async function anonymousToken(challenge: string, repository: string): Promise<string> {
  const params = Object.fromEntries(
    [...challenge.matchAll(/(\w+)="([^"]*)"/g)].map((m) => [m[1], m[2]]),
  );
  if (!params.realm) throw new Error("Registry requires unsupported authentication");

  const url = new URL(params.realm);
  if (params.service) url.searchParams.set("service", params.service);
  url.searchParams.set("scope", `repository:${repository}:pull`);

  const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`Registry auth failed (${res.status})`);
  const body = (await res.json()) as { token?: string; access_token?: string };
  const token = body.token ?? body.access_token;
  if (!token) throw new Error("Registry returned no token");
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
  if ([401, 403, 404].includes(res.status)) {
    throw new Error(`Image not found or not public: ${image}`);
  }
  if (!res.ok) throw new Error(`Registry responded ${res.status}`);

  let manifest = (await res.json()) as Manifest;

  // Multi-arch index: pick linux/amd64, which is what Railway runs.
  if (manifest.manifests) {
    const amd64 = manifest.manifests.find(
      (m) => m.platform?.os === "linux" && m.platform.architecture === "amd64",
    );
    if (!amd64) throw new Error("Image has no linux/amd64 variant");
    const sub = await fetchManifest(ref, amd64.digest, token);
    if (!sub.ok) throw new Error(`Registry responded ${sub.status}`);
    manifest = (await sub.json()) as Manifest;
  }

  if (!manifest.layers) throw new Error("Unsupported manifest format");
  const sizeBytes =
    manifest.layers.reduce((sum, l) => sum + l.size, 0) + (manifest.config?.size ?? 0);
  return { image, sizeBytes };
}

/** Image size lookup, cached for an hour per image reference. */
export const getImageInfo = cached(60 * 60 * 1000, lookup);

/** Like getImageInfo, but resolves to null instead of throwing. */
export async function imageSizeOrNull(image: string | null): Promise<number | null> {
  if (!image) return null;
  try {
    return (await getImageInfo(image)).sizeBytes;
  } catch {
    return null;
  }
}
