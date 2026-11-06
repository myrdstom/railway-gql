import { randomBytes } from "node:crypto";
import { Router } from "express";
import { NAME_PREFIX } from "../config.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import {
  createContainer,
  deleteContainer,
  getContainer,
  invalidateContainers,
  listContainers,
} from "../services/containers.js";
import { setPublicPort } from "../services/domains.js";
import { getLogs } from "../services/logs.js";
import { parseImage, parseName, parsePort, parseServiceId } from "../utils/validation.js";

export const containersRouter = Router();

containersRouter.get(
  "/",
  asyncHandler(async (_req, res) => {
    res.json(await listContainers());
  }),
);

containersRouter.post(
  "/",
  asyncHandler(async (req, res) => {
    const image = parseImage(req.body?.image, "nginx:alpine");
    const name = NAME_PREFIX + (parseName(req.body?.name) ?? randomBytes(3).toString("hex"));
    const port = parsePort(req.body?.port);
    res.status(201).json(await createContainer({ name, image, port }));
  }),
);

containersRouter.get(
  "/:id",
  asyncHandler(async (req, res) => {
    res.json(await getContainer(parseServiceId(req.params.id)));
  }),
);

containersRouter.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    await deleteContainer(parseServiceId(req.params.id));
    res.status(204).end();
  }),
);

// PUT /api/containers/:id/port { port } — change which port the public URL routes to.
containersRouter.put(
  "/:id/port",
  asyncHandler(async (req, res) => {
    const id = parseServiceId(req.params.id);
    const port = parsePort(req.body?.port, { required: true })!;
    await setPublicPort(id, port);
    invalidateContainers();
    res.json(await getContainer(id));
  }),
);

containersRouter.get(
  "/:id/logs",
  asyncHandler(async (req, res) => {
    res.json(await getLogs(parseServiceId(req.params.id)));
  }),
);
