import { Router, type Request, type Response } from "express";
import { authSettings } from "../config.js";
import { clearLoginFailures, loginBlockedFor, recordLoginFailure } from "../lib/loginThrottle/loginThrottle.js";
import { SESSION_COOKIE, SESSION_TTL_MS, safeEqual, signSession } from "../lib/session/session.js";
import { LOCKED_MESSAGE, sessionUser } from "../middleware/auth.js";

export const authRouter = Router();

const cookieOptions = (req: Request) => ({
  httpOnly: true,
  sameSite: "lax" as const,
  secure: req.secure,
  path: "/",
});

authRouter.get("/session", (req, res) => {
  const mode = authSettings().mode;
  const user = sessionUser(req);
  res.json({
    authRequired: mode !== "off",
    locked: mode === "locked",
    authenticated: user !== null,
    username: user || null,
  });
});

authRouter.post("/login", (req: Request, res: Response) => {
  const auth = authSettings();
  if (auth.mode === "off") return res.json({ authenticated: true, username: null });
  if (auth.mode === "locked") return res.status(503).json({ error: LOCKED_MESSAGE });

  const ip = req.ip ?? "unknown";
  const blocked = loginBlockedFor(ip);
  if (blocked > 0) {
    res.setHeader("Retry-After", String(blocked));
    return res.status(429).json({ error: `Too many failed sign-ins. Try again in ${Math.ceil(blocked / 60)} min.` });
  }

  const username = String(req.body?.username ?? "");
  const password = String(req.body?.password ?? "");
  const userOk = safeEqual(username, auth.username);
  const passOk = safeEqual(password, auth.password);
  if (!userOk || !passOk) {
    recordLoginFailure(ip);
    return res.status(401).json({ error: "Wrong username or password" });
  }

  clearLoginFailures(ip);
  res.cookie(SESSION_COOKIE, signSession(auth.secret, auth.username), { ...cookieOptions(req), maxAge: SESSION_TTL_MS });
  res.json({ authenticated: true, username: auth.username });
});

authRouter.post("/logout", (req, res) => {
  res.clearCookie(SESSION_COOKIE, cookieOptions(req));
  res.status(204).end();
});
