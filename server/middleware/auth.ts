import type { NextFunction, Request, Response } from "express";
import { authSettings } from "../config.js";
import { SESSION_COOKIE, readCookie, verifySession } from "../lib/session/session.js";

export const LOCKED_MESSAGE = "Sign-in isn't configured. Set APP_USERNAME and APP_PASSWORD on the server.";

export function sessionUser(req: Request): string | null {
  const auth = authSettings();
  if (auth.mode === "off") return "";
  if (auth.mode === "locked") return null;
  const user = verifySession(auth.secret, readCookie(req.headers.cookie, SESSION_COOKIE));
  return user !== null && user === auth.username ? user : null;
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const mode = authSettings().mode;
  if (mode === "off") return next();
  if (mode === "locked") return res.status(503).json({ error: LOCKED_MESSAGE });
  if (sessionUser(req) !== null) return next();
  res.status(401).json({ error: "Not signed in" });
}
