import express from "express";
import { onRailway } from "./config.js";
import { requireAuth } from "./middleware/auth.js";
import { apiNotFound, errorHandler } from "./middleware/errorHandler.js";
import { spa } from "./middleware/spa.js";
import { authRouter } from "./routes/auth.js";
import { containersRouter } from "./routes/containers.js";
import { imagesRouter } from "./routes/images.js";
import { statusRouter } from "./routes/status.js";

export function createApp() {
  const app = express();
  if (onRailway()) app.set("trust proxy", 1);
  app.use(express.json({ limit: "10kb" }));

  app.get("/healthz", (_req, res) => res.json({ ok: true }));

  app.use("/api", authRouter);
  app.use("/api", requireAuth);
  app.use("/api/containers", containersRouter);
  app.use("/api/images", imagesRouter);
  app.use("/api/status", statusRouter);
  app.use("/api", apiNotFound);

  app.use(spa());
  app.use(errorHandler);
  return app;
}
