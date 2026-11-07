import { Router } from "express";
import { guardrails } from "../config.js";
import { rateLimitState } from "../lib/rateLimit/rateLimit.js";
import type { AppStatus } from "../types.js";

export const statusRouter = Router();

statusRouter.get("/", (_req, res) => {
  const body: AppStatus = { guardrails: guardrails(), rateLimit: rateLimitState() };
  res.json(body);
});
