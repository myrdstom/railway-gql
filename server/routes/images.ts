import { Router } from "express";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { getImageInfo } from "../services/registry/registry.js";
import { parseImage } from "../utils/validation/validation.js";

export const imagesRouter = Router();

imagesRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    res.json(await getImageInfo(parseImage(req.query.image)));
  }),
);
