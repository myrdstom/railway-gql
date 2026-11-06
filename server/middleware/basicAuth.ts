import { createHash, timingSafeEqual } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { appPassword } from "../config.js";

const digest = (s: string) => createHash("sha256").update(s).digest();

/** Constant-time string comparison (hashing first makes lengths equal). */
export function safeEqual(a: string, b: string): boolean {
  return timingSafeEqual(digest(a), digest(b));
}

/** Extracts the password from an `Authorization: Basic ...` header (any username). */
export function basicPassword(header: string | undefined): string | null {
  if (!header?.startsWith("Basic ")) return null;
  const decoded = Buffer.from(header.slice(6), "base64").toString("utf8");
  const colon = decoded.indexOf(":");
  return colon === -1 ? null : decoded.slice(colon + 1);
}

/**
 * Protects the whole app with one shared password when APP_PASSWORD is set — the browser shows
 * its native sign-in prompt and then sends the credentials with every request, including fetches.
 * Without APP_PASSWORD (local dev) everything is open.
 */
export function basicAuth(req: Request, res: Response, next: NextFunction) {
  const expected = appPassword();
  if (!expected) return next();

  const given = basicPassword(req.headers.authorization);
  if (given !== null && safeEqual(given, expected)) return next();

  res.setHeader("WWW-Authenticate", 'Basic realm="Spinner", charset="UTF-8"');
  res.status(401).json({ error: "Authentication required" });
}
