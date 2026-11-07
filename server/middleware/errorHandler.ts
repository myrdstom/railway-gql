import type { NextFunction, Request, Response } from "express";
import { HttpError } from "../lib/errors.js";

/** Turns thrown errors into `{ error }` JSON responses (with Retry-After when rate limited). */
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  const status = err instanceof HttpError ? err.status : 500;
  const message = err instanceof Error ? err.message : "Unexpected error";
  if (err instanceof HttpError && err.retryAfterSeconds) {
    res.setHeader("Retry-After", String(err.retryAfterSeconds));
  }
  if (status >= 500) console.error(err);
  res.status(status).json({ error: message });
}

export function apiNotFound(_req: Request, res: Response) {
  res.status(404).json({ error: "Not found" });
}
