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
  expiresAt: string | null;
  status: string | null;
  url: string | null;
  port: number | null;
  usage: Usage | null;
}

export interface ImageInfo {
  image: string;
  sizeBytes: number;
}

export interface LogLine {
  timestamp: string;
  message: string;
  severity: string | null;
}

export interface AppStatus {
  guardrails: { maxContainers: number; ttlMinutes: number };
  rateLimit: {
    limit: number | null;
    remaining: number | null;
    resetAt: string | null;
    blockedUntil: string | null;
  };
}

export interface Session {
  authRequired: boolean;
  locked: boolean;
  authenticated: boolean;
  username: string | null;
}

export interface SpinUpInput {
  image: string;
  name?: string;
  port?: number;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public retryAfterSeconds: number | null = null,
  ) {
    super(message);
  }

  get isRateLimited() {
    return this.status === 429;
  }
}

export const UNAUTHORIZED_EVENT = "spinner:unauthorized";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => ({}));
  if (res.status === 401 && path !== "/api/login") window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
  if (!res.ok) {
    const retry = Number(res.headers.get("Retry-After"));
    throw new ApiError(
      body.error ?? `Request failed (${res.status})`,
      res.status,
      Number.isFinite(retry) && retry > 0 ? retry : null,
    );
  }
  return body as T;
}

const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) });

export const api = {
  listContainers: () => request<Container[]>("/api/containers"),
  createContainer: (input: SpinUpInput) => request<Container>("/api/containers", json("POST", input)),
  deleteContainer: (id: string) => request<void>(`/api/containers/${id}`, { method: "DELETE" }),
  setPort: (id: string, port: number) => request<Container>(`/api/containers/${id}/port`, json("PUT", { port })),
  logs: (id: string) => request<LogLine[]>(`/api/containers/${id}/logs`),
  imageInfo: (image: string, signal?: AbortSignal) =>
    request<ImageInfo>(`/api/images?image=${encodeURIComponent(image)}`, { signal }),
  status: () => request<AppStatus>("/api/status"),
  session: () => request<Session>("/api/session"),
  login: (username: string, password: string) =>
    request<{ authenticated: boolean; username: string | null }>("/api/login", json("POST", { username, password })),
  logout: () => request<void>("/api/logout", { method: "POST" }),
};
