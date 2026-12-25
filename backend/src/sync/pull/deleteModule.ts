// src/sync/pull/deleteModule.ts
// Suppression locale d'un module supprimé sur Moodle, avec tout son contenu.
// Le schéma n'a pas de suppression en cascade : on supprime les enfants à la main
// (fichiers, remises, devoir, ressources, liens), puis le module.

import fs from "fs";
import { resolveUserMediaPath } from "../../utils/storage.js";
import type { UserDb } from "../../config/db.js";

/**
 * Supprime le module local et son contenu.
 * Ne supprime RIEN si un élément du module a une modification locale non envoyée
 * (ex. une remise d'étudiant en attente) : on ne perd jamais un travail local.
 * @returns true si le module a été supprimé
 */
export const deleteModuleCascade = async (prisma: UserDb, moduleId: number): Promise<boolean> => {
  const mod = await prisma.module.findUnique({
    where: { id: moduleId },
    include: {
      assignments: { include: { introFiles: true, submissions: { include: { submittedFiles: true } } } },
      fileResources: { include: { files: true } },
      folderResources: { include: { files: true } },
      externalUrls: true,
    },
  });
  if (!mod) return false;

  const submissions = mod.assignments.flatMap((a) => a.submissions);
  const files = [
    ...mod.assignments.flatMap((a) => a.introFiles),
    ...submissions.flatMap((s) => s.submittedFiles),
    ...mod.fileResources.flatMap((r) => r.files),
    ...mod.folderResources.flatMap((f) => f.files),
  ];

  const hasLocalWork = [mod, ...mod.assignments, ...submissions, ...mod.fileResources,
    ...mod.folderResources, ...mod.externalUrls, ...files]
    .some((e) => e.sync_status !== "SYNCED");
  if (hasLocalWork) return false;

  await prisma.$transaction([
    prisma.localFile.deleteMany({ where: { id: { in: files.map((f) => f.id) } } }),
    prisma.assignmentSubmission.deleteMany({ where: { id: { in: submissions.map((s) => s.id) } } }),
    prisma.assignment.deleteMany({ where: { moduleId } }),
    prisma.fileResource.deleteMany({ where: { moduleId } }),
    prisma.folderResource.deleteMany({ where: { moduleId } }),
    prisma.externalUrl.deleteMany({ where: { moduleId } }),
    prisma.module.delete({ where: { id: moduleId } }),
  ]);

  // Fichiers téléchargés sur le disque : best effort, la base est déjà à jour
  const user = await prisma.localUser.findFirst();
    if (user) {
    for (const file of files) {
      if (!file.localPath) continue;

      try {
        const fullPath = resolveUserMediaPath(user.email, file.localPath);
        fs.rmSync(fullPath, { force: true });
      } catch (error) {
        console.error(
          `[DELETE MODULE] Suppression physique refusée ou impossible pour ${file.localPath}:`,
          error
        );
      }
    }
  }

  return true;
};
