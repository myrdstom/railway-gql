import express, { type Router } from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** Serves the built React app (dist/client) with an index.html fallback for client routes. */
export function spa(): Router {
  const clientDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../client");
  const router = express.Router();
  router.use(express.static(clientDir));
  router.get("*", (_req, res) => res.sendFile(path.join(clientDir, "index.html")));
  return router;
}
