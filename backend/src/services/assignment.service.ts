// src/services/assignment.service.ts
import path from "path";
import { getUserSubmissionsDir } from "../utils/storage.js";
import { writeMediaFile } from "../utils/mediaCrypto.js";
import { HttpError } from "../utils/errors.js";
import type { UserDb } from "../config/db.js";
import type { UploadedFile } from "./course.service.js";

export const saveLocalDraft = async (
  prisma: UserDb,
  userEmail: string,
  localAssignId: number,
  text?: string | null,
  files?: UploadedFile[]
) => {
  const assignment = await prisma.assignment.findUnique({ where: { id: localAssignId } });
  if (!assignment) throw new HttpError(404, "Assignment not found");

  const localUser = await prisma.localUser.findFirst();
  const moodleUserId = localUser?.moodleUserId ?? null;

  if (assignment.requiresText && text?.trim()) {
    const wordCount = text.trim().split(/\s+/).length;
    if (assignment.wordLimit && wordCount > assignment.wordLimit) {
      throw new HttpError(400, `Limite de mots dépassée. Maximum : ${assignment.wordLimit}`);
    }
  }

  if (files && files.length > 0) {
    if (assignment.maxFiles && files.length > assignment.maxFiles) {
      throw new HttpError(400, `Trop de fichiers. Maximum : ${assignment.maxFiles}`);
    }
    const maxBytes = assignment.maxFileSize || Infinity;
    if (files.some(f => f.size > maxBytes)) {
      throw new HttpError(400, "Un ou plusieurs fichiers dépassent la taille maximale autorisée.");
    }
  }

  let submission = await prisma.assignmentSubmission.findFirst({
    where: {
      assignmentId: localAssignId,
      ...(moodleUserId ? { moodleUserId } : {}),
    },
  });

  if (submission && (submission.state === "SUBMITTED" || submission.state === "GRADED")) {
    throw new HttpError(403, "Cannot edit a submitted assignment.");
  }

  submission = await prisma.assignmentSubmission.upsert({
    where: { id: submission?.id || -1 },
    update: {
      submissionText: text ?? "",
      state: "DRAFT",
      sync_status: "PENDING_PUSH",
      ...(moodleUserId ? { moodleUserId } : {}),
    },
    create: {
      assignmentId: localAssignId,
      submissionText: text ?? "",
      state: "DRAFT",
      sync_status: "PENDING_PUSH",
      ...(moodleUserId ? { moodleUserId } : {}),
    },
  });

  // Sauvegarde physique des fichiers locaux dans le sous-dossier
  if (files && files.length > 0) {
    const submissionsDir = getUserSubmissionsDir(userEmail);
    
    for (const file of files) {
      const filenameRaw = file.originalname.replace(/[^a-zA-Z0-9.-]/g, "_");
      const relativeFilename = `sub_${submission.id}_${Date.now()}_${filenameRaw}`;
      const fullPath = path.join(submissionsDir, relativeFilename);
      
      // Écriture chiffrée dans <DATABASE_DIR>/media/<profil>/submissions/
      await writeMediaFile(userEmail, fullPath, file.buffer);

      await prisma.localFile.create({
        data: {
          submissionId: submission.id,
          filename:     file.originalname,
          mimeType:     file.mimetype,
          fileSize:     file.size,
          // IMPORTANT: On stocke le chemin relatif depuis le dossier racine de l'user
          // ce qui donnera "submissions/sub_X_..."
          localPath:    path.join("submissions", relativeFilename).replace(/\\/g, "/"),
          sync_status:  "PENDING_PUSH" 
        }
      });
    }
  }

  return submission;
};

export const submitAssignmentLocally = async (prisma: UserDb, localAssignId: number) => {
  const localUser = await prisma.localUser.findFirst();
  const moodleUserId = localUser?.moodleUserId ?? null;

  const assignment = await prisma.assignment.findUnique({
    where: { id: localAssignId },
    include: {
      submissions: {
        where: moodleUserId ? { moodleUserId } : undefined,
        include: { submittedFiles: true },
      },
    },
  });

  if (!assignment) {
    throw new HttpError(404, "Assignment not found");
  }

  const submission = assignment.submissions[0];

  if (!submission) {
    throw new HttpError(400, "Aucun contenu à remettre. Ajoutez du texte ou un fichier.");
  }

  // Une copie remise ou notée ne repasse pas en SUBMITTED (sinon la note GRADED était perdue)
  if (submission.state === "SUBMITTED" || submission.state === "GRADED") {
    throw new HttpError(409, "Ce devoir a déjà été remis.");
  }

  if (assignment.requiresText && !submission.submissionText?.trim()) {
    throw new HttpError(400, "Une réponse textuelle est requise pour ce devoir.");
  }

  if (assignment.requiresFile && submission.submittedFiles.length === 0) {
    throw new HttpError(400, "Au moins un fichier est requis pour ce devoir.");
  }

  return prisma.assignmentSubmission.update({
    where: { id: submission.id },
    data:  { state: "SUBMITTED", sync_status: "PENDING_PUSH" },
  });
};