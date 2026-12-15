// src/controllers/module.controller.ts
import type { RequestHandler } from "express";
import { getAuthContext } from "../middlewares/authenticate.js";
import { errorMessage, statusOf } from "../utils/errors.js";
import * as moduleService from "../services/module.service.js";

// POST /api/modules/courses/:courseId/sections/:sectionId
export const createModule: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const courseId = Number(req.params.courseId);
  const sectionId = Number(req.params.sectionId);
  const { modType, name, intro, externalUrl } = req.body;
  const files = Array.isArray(req.files) ? req.files : undefined; // Géré par Multer

  if (!courseId || !sectionId) {
    return res.status(400).json({ error: "courseId and sectionId are required" });
  }

  if (!modType || !name) {
    return res.status(400).json({ error: "modType and name are required" });
  }

  if (!moduleService.isModType(modType)) {
    return res.status(400).json({ error: `Invalid modType. Must be one of: ${moduleService.MOD_TYPES.join(", ")}` });
  }

  if (modType === "url" && !externalUrl) {
    return res.status(400).json({ error: "externalUrl is required for modType 'url'" });
  }

  try {
    const module = await moduleService.createModuleLocally(
      auth.prisma,
      auth.user.email,
      courseId,
      sectionId,
      modType,
      name,
      intro,
      externalUrl,
      files
    );

    res.status(201).json({ message: "Module created locally. Ready for sync.", module });
  } catch (err) {
    console.error("[module.controller] Error creating module:", err);
    res.status(statusOf(err)).json({ error: errorMessage(err) });
  }
};
