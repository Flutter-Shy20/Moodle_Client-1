// src/sync/push/pushCourses.ts
import fs from "fs";
import path from "path";
import { moodleFetch } from "../../config/moodleApi.js";
import { env } from "../../config/env.js";
import { resolveUserMediaPath } from "../../utils/storage.js";
import { decryptMediaBuffer } from "../../utils/mediaCrypto.js";
import type { PushStep } from "../types.js";
import { errorMessage } from "../../utils/errors.js";
import type { MoodleCourseSection, MoodleCreatedCourse, MoodleNameValue, MoodleUploadResponse } from "../../types/moodle.js";

export const pushCourses: PushStep = async ({ prisma, token, emitter }) => {
  emitter.emit("progress", { step: "PUSH", entity: "courses", status: "start" });

  const pendingCourses = await prisma.course.findMany({
    where: { sync_status: "PENDING_PUSH", server_id: null },
    include: { sections: true }
  });

  const user = await prisma.localUser.findFirst();

  let pushed = 0;
  let conflicts = 0;

  for (const course of pendingCourses) {
    try {
      let draftItemId = 0;
      
      // Upload de l'image si présente
            if (course.imageUrl && user) {
        try {
          const fullPath = resolveUserMediaPath(user.email, course.imageUrl);
          const encryptedBuffer = fs.readFileSync(fullPath);

          const fileBuffer = decryptMediaBuffer(
            encryptedBuffer,
            user.email
          );
          if (fs.existsSync(fullPath)) {
            const mimeType = fullPath.toLowerCase().endsWith(".png")
              ? "image/png"
              : "image/jpeg";

            const blobArrayBuffer = new ArrayBuffer(fileBuffer.byteLength);

          new Uint8Array(blobArrayBuffer).set(fileBuffer);

          const blob = new Blob([blobArrayBuffer], {
            type: mimeType || "application/octet-stream",
          });

            const formData = new FormData();
            formData.append("token", token);
            formData.append("itemid", String(draftItemId));
            formData.append("filearea", "draft");
            formData.append("file", blob, path.basename(fullPath));

            const uploadUrl = `${env.MOODLE_URL}/webservice/upload.php`;
            const uploadRes = await fetch(uploadUrl, {
              method: "POST",
              body: formData,
            });

            if (uploadRes.ok) {
              const uploadData = (await uploadRes.json()) as MoodleUploadResponse;

              if (Array.isArray(uploadData) && uploadData[0]?.itemid) {
                draftItemId = uploadData[0].itemid;
              }
            }
          } else {
            console.warn(`[SYNC WARNING] Image de cours introuvable : ${course.imageUrl}`);
          }
        } catch (error) {
          console.error(
            `[SYNC SECURITY] Image de cours refusée pour le cours ${course.id}:`,
            errorMessage(error)
          );
          throw error;
        }
      }

      // Préparation des paramètres pour core_course_create_courses
      const newCourse: {
        fullname: string;
        shortname: string | null;
        categoryid: number;
        summary: string;
        courseformatoptions?: MoodleNameValue[];
      } = {
        fullname: course.title,
        shortname: course.shortName,
        categoryid: course.categoryId || 1, // Catégorie 1 par défaut
        summary: course.summary || "",
      };
      const courseParams = { courses: [newCourse] };

      if (draftItemId !== 0) {
        // Envoi de l'image de couverture du cours
        // Parfois pris en charge par courseformatoptions, sinon on le passe au premier niveau
        newCourse.courseformatoptions = [
          { name: "overviewfiles_filemanager", value: String(draftItemId) }
        ];
      }

      const numSections = course.sections.length > 1 ? course.sections.length - 1 : 1; 
      if (!newCourse.courseformatoptions) {
        newCourse.courseformatoptions = [];
      }
      newCourse.courseformatoptions.push({ name: "numsections", value: String(numSections) });

      // Même création que core_course_create_courses, mais le plugin inscrit aussi le créateur
      // (rôle "creatornewroleid", comme l'interface Moodle). enrol_manual_enrol_users exigeait
      // des droits de manager : un simple créateur de cours n'avait pas accès à son cours.
      const { data: serverResponse, servertime } = await moodleFetch<MoodleCreatedCourse[]>(
        "local_offline_sync_create_courses",
        courseParams,
        token
      );

      // La réponse est un tableau de cours créés
      if (!Array.isArray(serverResponse) || serverResponse.length === 0 || !serverResponse[0].id) {
        throw new Error("Erreur inattendue de Moodle lors de la création du cours.");
      }

      const newServerId = serverResponse[0].id;

      // Mettre à jour le cours local avec le server_id et SYNCED
      await prisma.course.update({
        where: { id: course.id },
        data: {
          server_id: newServerId,
          sync_status: "SYNCED",
          server_timemodified: servertime,
          last_synced_at: servertime
        }
      });

      // Récupérer les sections générées par Moodle pour les renommer et obtenir leur server_id
      try {
        const { data: courseContents } = await moodleFetch<MoodleCourseSection[]>(
          "core_course_get_contents",
          { courseid: newServerId },
          token
        );
        if (Array.isArray(courseContents)) {
          for (const mSection of courseContents) {
            // Sans index, Prisma ignorerait le filtre sectionIndex et toucherait toutes les sections
            if (mSection.section === undefined) continue;

            // Mise à jour de l'ID de la section locale
            await prisma.section.updateMany({
              where: { courseId: course.id, sectionIndex: mSection.section },
              data: {
                server_id: mSection.id,
                sync_status: "SYNCED",
                server_timemodified: servertime,
                last_synced_at: servertime
              }
            });

            // Renommer la section sur Moodle pour matcher le nom local défini par l'enseignant
            const localSection = course.sections.find(s => s.sectionIndex === mSection.section);
            if (localSection && localSection.name && localSection.name !== mSection.name) {
              try {
                await moodleFetch("core_update_inplace_editable", {
                  component: "format_topics",
                  itemtype: "sectionname",
                  itemid: mSection.id,
                  value: localSection.name
                }, token);
              } catch (renameErr) {
                console.warn(`[SYNC WARNING] Impossible de renommer la section ${mSection.id}:`, errorMessage(renameErr));
              }
            }
          }
        }
      } catch (err) {
        console.warn(`[SYNC WARNING] Impossible de récupérer les sections du cours ${newServerId}:`, errorMessage(err));
        // Fallback si ça échoue : juste marquer comme SYNCED
        await prisma.section.updateMany({
          where: { courseId: course.id },
          data: {
            sync_status: "SYNCED",
            server_timemodified: servertime,
            last_synced_at: servertime
          }
        });
      }

      // Ajout de CourseEnrollment pour la sync PULL
      await prisma.courseEnrollment.upsert({
        where: { courseServerId: newServerId },
        update: { enrolledOnServer: true, syncEnabled: true },
        create: { courseServerId: newServerId, enrolledOnServer: true, syncEnabled: true }
      });

      pushed++;
      emitter.emit("progress", { step: "PUSH", entity: "course", localId: course.id });

    } catch (err) {
      console.error(`Error pushing course ${course.id}:`, err);
      emitter.emit("progress", {
        step: "PUSH_ERROR", entity: "course",
        localId: course.id, error: errorMessage(err),
      });
    }
  }

  emitter.emit("progress", { step: "PUSH", entity: "courses", status: "done", pushed });
  return { pushed, conflicts };
};
