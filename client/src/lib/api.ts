// HTTP client for the Express API. Types mirror server/types.ts.

export interface Usage {
  memoryGb: number | null;
  cpuVcpu: number | null;
  ephemeralDiskGb: number | null;
  volume: { usedGb: number; sizeGb: number; mountPath: string } | null;
}

export interface Container {
  id: string;
  name: string;
  image: string | null;
  imageSizeBytes: number | null;
  createdAt: string;
  status: string | null;
  url: string | null;
  usage: Usage | null;
}

export interface ImageInfo {
  image: string;
  sizeBytes: number;
}

export interface SpinUpInput {
  image: string;
  name?: string;
  port?: number;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? `Request failed (${res.status})`);
  return body as T;
}

export const api = {
  listContainers: () => request<Container[]>("/api/containers"),
  createContainer: (input: SpinUpInput) =>
    request<Container>("/api/containers", { method: "POST", body: JSON.stringify(input) }),
  deleteContainer: (id: string) => request<void>(`/api/containers/${id}`, { method: "DELETE" }),
  imageInfo: (image: string, signal?: AbortSignal) =>
    request<ImageInfo>(`/api/images?image=${encodeURIComponent(image)}`, { signal }),
};
