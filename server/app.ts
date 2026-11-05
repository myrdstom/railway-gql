import express from "express";
import { apiNotFound, errorHandler } from "./middleware/errorHandler.js";
import { spa } from "./middleware/spa.js";
import { containersRouter } from "./routes/containers.js";
import { imagesRouter } from "./routes/images.js";

export function createApp() {
  const app = express();
  app.use(express.json());

  app.use("/api/containers", containersRouter);
  app.use("/api/images", imagesRouter);
  app.use("/api", apiNotFound);

  app.use(spa());
  app.use(errorHandler);
  return app;
}
