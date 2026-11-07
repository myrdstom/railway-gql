import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "spinner_session";
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const b64url = (s: string) => Buffer.from(s, "utf8").toString("base64url");
const fromB64url = (s: string) => Buffer.from(s, "base64url").toString("utf8");
const digest = (s: string) => createHash("sha256").update(s).digest();

export function safeEqual(a: string, b: string): boolean {
  return timingSafeEqual(digest(a), digest(b));
}

const mac = (secret: string, payload: string) => createHmac("sha256", secret).update(payload).digest("base64url");

export function signSession(secret: string, username: string, now = Date.now()): string {
  const payload = `${b64url(username)}.${now + SESSION_TTL_MS}`;
  return `${payload}.${mac(secret, payload)}`;
}

export function verifySession(secret: string, token: string | undefined, now = Date.now()): string | null {
  const parts = token?.split(".");
  if (!parts || parts.length !== 3) return null;
  const [user, exp, sig] = parts;
  if (!safeEqual(sig, mac(secret, `${user}.${exp}`))) return null;
  if (!(Number(exp) > now)) return null;
  return fromB64url(user);
}

export function readCookie(header: string | undefined, name: string): string | undefined {
  for (const part of header?.split(";") ?? []) {
    const eq = part.indexOf("=");
    if (eq !== -1 && part.slice(0, eq).trim() === name) return decodeURIComponent(part.slice(eq + 1).trim());
  }
  return undefined;
}
