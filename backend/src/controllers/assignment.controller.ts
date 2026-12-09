// src/controllers/assignment.controller.ts
import type { RequestHandler } from "express";
import { getAuthContext } from "../middlewares/authenticate.js";
import * as assignService from "../services/assignment.service.js";
import { validateSaveDraft, validateSubmitAssignment } from "../validators/assignment.validator.js";

// PUT /api/assignments/:id/draft
export const saveDraft: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const { id } = req.params;
  const { text } = req.body; 
  // Géré en amont par le middleware Multer (upload.array → tableau de fichiers)
  const files = Array.isArray(req.files) ? req.files : undefined;

  // 1. Validation des entrées
  const { errors, parsedId: localAssignId } = validateSaveDraft({ id, text });
  
  if (errors.length > 0) {
    return res.status(400).json({ errors });
  }

  // 2. Exécution du service métier
  const submission = await assignService.saveLocalDraft(
    auth.prisma, 
    auth.user.email, 
    localAssignId, 
    text, 
    files
  );
  
  res.json({ message: "Draft saved locally. Ready for sync.", submission });
};

// POST /api/assignments/:id/submit
export const submitAssignment: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const { id } = req.params;

  // 1. Validation des entrées
  const { errors, parsedId: localAssignId } = validateSubmitAssignment({ id });
  
  if (errors.length > 0) {
    return res.status(400).json({ errors });
  }

  // 2. Exécution du service métier
  const submission = await assignService.submitAssignmentLocally(auth.prisma, localAssignId);
  
  res.json({ message: "Assignment locked and submitted locally. Ready for sync.", submission });
};