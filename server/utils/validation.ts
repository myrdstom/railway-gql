// Request input validation. Each function returns the cleaned value or throws a 400.

import { HttpError } from "../lib/errors.js";

// Docker image ref: [registry/]name[:tag][@digest]
const IMAGE_RE = /^[a-z0-9]+(?:[._\/:@-][a-zA-Z0-9]+)*$/;
const NAME_RE = /^[a-z0-9](?:[a-z0-9-]{0,28}[a-z0-9])?$/;
const SERVICE_ID_RE = /^[0-9a-f-]{36}$/;

export function parseImage(value: unknown, fallback?: string): string {
  const image = String(value ?? fallback ?? "").trim();
  if (!IMAGE_RE.test(image) || image.length > 200) {
    throw new HttpError(400, "Invalid Docker image reference");
  }
  return image;
}

/** Optional lowercase service name (without the app prefix). */
export function parseName(value: unknown): string | undefined {
  const name = String(value ?? "").trim().toLowerCase();
  if (!name) return undefined;
  if (!NAME_RE.test(name)) {
    throw new HttpError(400, "Name must be lowercase letters, digits and dashes (max 30)");
  }
  return name;
}

export function parsePort(value: unknown, opts: { required?: boolean } = {}): number | undefined {
  if (value === undefined || value === null || value === "") {
    if (opts.required) throw new HttpError(400, "Port is required");
    return undefined;
  }
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new HttpError(400, "Port must be an integer between 1 and 65535");
  }
  return port;
}

export function parseServiceId(value: unknown): string {
  const id = String(value ?? "");
  if (!SERVICE_ID_RE.test(id)) throw new HttpError(400, "Invalid id");
  return id;
}
