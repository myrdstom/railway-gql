import express from "express";
import { basicAuth } from "./middleware/basicAuth.js";
import { apiNotFound, errorHandler } from "./middleware/errorHandler.js";
import { spa } from "./middleware/spa.js";
import { containersRouter } from "./routes/containers.js";
import { imagesRouter } from "./routes/images.js";
import { statusRouter } from "./routes/status.js";

export function createApp() {
  const app = express();
  app.use(express.json());

  // Unauthenticated so Railway health checks work.
  app.get("/healthz", (_req, res) => res.json({ ok: true }));

  app.use(basicAuth);
  app.use("/api/containers", containersRouter);
  app.use("/api/images", imagesRouter);
  app.use("/api/status", statusRouter);
  app.use("/api", apiNotFound);

  app.use(spa());
  app.use(errorHandler);
  return app;
}
