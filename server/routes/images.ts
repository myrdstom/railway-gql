import { Router } from "express";
import { HttpError } from "../lib/errors.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { getImageInfo } from "../services/registry.js";
import { parseImage } from "../utils/validation.js";

export const imagesRouter = Router();

// GET /api/images?image=nginx:alpine — size lookup so the UI can check the free-plan limit first.
imagesRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const image = parseImage(req.query.image);
    try {
      res.json(await getImageInfo(image));
    } catch (err) {
      throw new HttpError(404, (err as Error).message);
    }
  }),
);
