import { Router } from "express";
import { guardrails } from "../config.js";
import { rateLimitState } from "../lib/rateLimit.js";
import type { AppStatus } from "../types.js";

export const statusRouter = Router();

// GET /api/status — guardrails for the UI, plus Railway API quota as last reported.
statusRouter.get("/", (_req, res) => {
  const body: AppStatus = { guardrails: guardrails(), rateLimit: rateLimitState() };
  res.json(body);
});
