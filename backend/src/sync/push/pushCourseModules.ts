// src/sync/push/pushCourseModules.ts
import fs from "fs";
import { moodleFetch } from "../../config/moodleApi.js";
import { env } from "../../config/env.js";
import { resolveUserMediaPath } from "../../utils/storage.js";
import type { PushStep } from "../types.js";
import { errorMessage } from "../../utils/errors.js";
import { decryptMediaBuffer } from "../../utils/mediaCrypto.js";
import type { LocalFile } from "../../../prisma/user/generated/index.js";
import type { MoodleCreateModuleResponse, MoodleNameValue, MoodleUploadResponse } from "../../types/moodle.js";

/**
 * Activité fille d'un module en attente de push (Assignment, FileResource,
 * FolderResource ou ExternalUrl) : seuls les champs communs utilisés ici.
 */
interface PendingActivity {
  id: number;
  name: string;
  intro?: string | null;       // assign, resource, folder
  description?: string | null; // url
  externalUrl?: string;        // url
  requiresText?: boolean;      // assign
  requiresFile?: boolean;      // assign
  maxFiles?: number | null;    // assign
}

export const pushCourseModules: PushStep = async ({ prisma, token, emitter }) => {
  emitter.emit("progress", { step: "PUSH", entity: "modules", status: "start" });

  const user = await prisma.localUser.findFirst();
  if (!user) {
    emitter.emit("progress", { step: "PUSH", entity: "modules", status: "done", pushed: 0 });
    return { pushed: 0, conflicts: 0 };
  }

  // On récupère les modules créés en local (server_id null) ou modifiés (PENDING_PUSH)
  const pendingModules = await prisma.module.findMany({
    where: { sync_status: "PENDING_PUSH" },
    include: {
      course: true,
      section: true,
      fileResources: { include: { files: true } },
      folderResources: { include: { files: true } },
      assignments: { include: { introFiles: true } },
      externalUrls: true
    }
  });

  let pushed = 0;
  let conflicts = 0; // Pour l'instant pas de conflits complexes gérés ici car ce sont des créations (server_id est null)

  for (const module of pendingModules) {
    try {
      if (!module.course.server_id) {
        emitter.emit("progress", {
          step: "PUSH_ERROR", entity: "module", localId: module.id,
          error: "Le cours parent n'est pas synchronisé avec le serveur."
        });
        continue;
      }

      // Déterminer l'activité associée et ses fichiers locaux
      let activity: PendingActivity | null | undefined = null;
      let localFiles: LocalFile[] = [];
      
      if (module.modType === "assign") {
        const assignment = module.assignments[0];
        activity = assignment;
        localFiles = assignment?.introFiles || [];
      } else if (module.modType === "resource") {
        const fileResource = module.fileResources[0];
        activity = fileResource;
        localFiles = fileResource?.files || [];
      } else if (module.modType === "folder") {
        const folderResource = module.folderResources[0];
        activity = folderResource;
        localFiles = folderResource?.files || [];
      } else if (module.modType === "url") {
        activity = module.externalUrls[0];
      }

      if (!activity) {
        throw new Error(`Aucune activité fille trouvée pour le module ${module.id} de type ${module.modType}`);
      }

      // ─── ÉTAPE 1 : UPLOAD DES FICHIERS (DRAFT AREA MOODLE) ──────────────
      let draftItemId = 0;

      if (localFiles.length > 0) {
        for (const file of localFiles) {
          if (!file.localPath) {
            console.warn(
              `[SYNC WARNING] Chemin local absent pour le fichier ${file.filename}`
            );
            continue;
          }

          const fullPath = resolveUserMediaPath(user.email, file.localPath);
          if (!fs.existsSync(fullPath)) {
            console.warn(`[SYNC WARNING] Fichier local introuvable: ${fullPath}`);
            continue;
          }
          const encryptedBuffer = fs.readFileSync(fullPath);

          const fileBuffer = decryptMediaBuffer(
            encryptedBuffer,
            user.email
          );

         const blobArrayBuffer = new ArrayBuffer(fileBuffer.byteLength);

          new Uint8Array(blobArrayBuffer).set(fileBuffer);

          const blob = new Blob([blobArrayBuffer], {
            type: file.mimeType || "application/octet-stream",
          });

          const formData = new FormData();
          formData.append("token", token);
          formData.append("itemid", String(draftItemId));
          formData.append("filearea", "draft");
          formData.append("file", blob, file.filename);

          const uploadUrl = `${env.MOODLE_URL}/webservice/upload.php`;
          const uploadRes = await fetch(uploadUrl, { method: "POST", body: formData });
          
          if (!uploadRes.ok) throw new Error(`Erreur réseau upload.php: HTTP ${uploadRes.status}`);

          const uploadData = (await uploadRes.json()) as MoodleUploadResponse;
          if (!Array.isArray(uploadData) && uploadData.errorcode) {
             throw new Error(`Moodle Upload Error: ${uploadData.error}`);
          }

          if (Array.isArray(uploadData) && uploadData[0]?.itemid) {
            draftItemId = uploadData[0].itemid;
          }
        }
      }

      // ─── ÉTAPE 2 : APPEL DU PLUGIN PHP LOCAL ───────────────────────
      const options: MoodleNameValue[] = [];

      if (draftItemId !== 0) {
        if (module.modType === "assign") {
          options.push({ name: "introattachments", value: String(draftItemId) });
        } else {
          // Standard behaviour for resources and folders in Moodle
          options.push({ name: "files", value: String(draftItemId) });
          options.push({ name: "display", value: "0" });
        }
      }

      if (module.modType === "assign") {
        // 1 = l'étudiant doit cliquer sur "Remettre" (comme dans le client : brouillon puis remise).
        // Avec 0, Moodle considère chaque brouillon comme remis et le client verrouille la copie.
        options.push({ name: "submissiondrafts", value: "1" });
        options.push({ name: "duedate", value: "0" });
        options.push({ name: "allowsubmissionsfromdate", value: "0" });
        options.push({ name: "grade", value: "100" });
        options.push({ name: "completionsubmit", value: "0" });

        // Types de remise et commentaire de correction : sans eux, Moodle crée un devoir où
        // l'étudiant ne peut rien remettre et où le commentaire de l'enseignant est ignoré.
        // Si le devoir ne précise rien, on active les deux types de remise.
        const wantsText = activity.requiresText ?? false;
        const wantsFile = activity.requiresFile ?? false;
        const noneSet = !wantsText && !wantsFile;
        options.push({ name: "assignsubmission_onlinetext_enabled", value: wantsText || noneSet ? "1" : "0" });
        options.push({ name: "assignsubmission_file_enabled", value: wantsFile || noneSet ? "1" : "0" });
        if (wantsFile || noneSet) {
          options.push({ name: "assignsubmission_file_maxfiles", value: String(activity.maxFiles ?? 20) });
          options.push({ name: "assignsubmission_file_maxsizebytes", value: "0" }); // limite du site
        }
        options.push({ name: "assignfeedback_comments_enabled", value: "1" });
      }

      if (module.modType === "url" && activity.externalUrl) {
        options.push({ name: "externalurl", value: activity.externalUrl });
      }

      const pluginParams = {
        courseid: module.course.server_id,
        sectionnum: module.section?.sectionIndex || 0, 
        modname: module.modType,
        name: activity.name,
        intro: activity.intro || activity.description || "",
        options: options
      };

      const { data: serverResponse, servertime } = await moodleFetch<MoodleCreateModuleResponse>(
        "local_offline_sync_create_module",
        pluginParams,
        token
      );

      // Le plugin devrait renvoyer l'ID du cours module (cmid) et l'ID de l'instance
      // ex: { cmid: 123, instanceid: 456 }
      if (!serverResponse || !serverResponse.cmid) {
        throw new Error("Le plugin n'a pas renvoyé le cmid attendu.");
      }

      // ─── ÉTAPE 3 : MISE À JOUR DE LA BD LOCALE ──────────────
      // Update module
      await prisma.module.update({
        where: { id: module.id },
        data: {
          server_id: serverResponse.cmid,
          sync_status: "SYNCED",
          server_timemodified: servertime,
          last_synced_at: servertime,
        }
      });

      // Update activity
      const activityDataToUpdate = {
        server_id: serverResponse.instanceid || undefined, // si retourné par le plugin
        sync_status: "SYNCED" as const,
        server_timemodified: servertime,
        last_synced_at: servertime,
      };

      if (module.modType === "assign") {
        await prisma.assignment.update({ where: { id: activity.id }, data: activityDataToUpdate });
      } else if (module.modType === "resource") {
        await prisma.fileResource.update({ where: { id: activity.id }, data: activityDataToUpdate });
      } else if (module.modType === "folder") {
        await prisma.folderResource.update({ where: { id: activity.id }, data: activityDataToUpdate });
      } else if (module.modType === "url") {
        await prisma.externalUrl.update({ where: { id: activity.id }, data: activityDataToUpdate });
      }

      // Update files
      if (localFiles.length > 0) {
        await prisma.localFile.updateMany({
          where: { id: { in: localFiles.map(f => f.id) } },
          data: {
            sync_status: "SYNCED",
            server_timemodified: servertime,
            last_synced_at: servertime
          }
        });
      }

      pushed++;
      emitter.emit("progress", { step: "PUSH", entity: "module", localId: module.id });

    } catch (err) {
      console.error(`Error pushing module ${module.id}:`, err);
      emitter.emit("progress", {
        step: "PUSH_ERROR", entity: "module",
        localId: module.id, error: errorMessage(err),
      });
    }
  }

  emitter.emit("progress", { step: "PUSH", entity: "modules", status: "done", pushed });
  return { pushed, conflicts };
};
