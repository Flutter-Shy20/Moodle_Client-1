// src/sync/push/pushProfile.ts
// Pousse les modifications du profil local vers Moodle.
// Propriétaire : CLIENT — le profil local gagne toujours en cas de conflit.
//
// Pas de détection de conflit : Moodle n'expose pas la date de modification du profil
// via les Web Services, et le CLIENT gagne toujours (cf. resolve.ts → profile: "CLIENT").
// L'ancienne vérification comparait l'heure ACTUELLE du serveur au dernier push :
// elle signalait un faux conflit à chaque modification du profil.

import { moodleFetch } from "../../config/moodleApi.js";
import type { PushStep } from "../types.js";
import { errorMessage } from "../../utils/errors.js";
import type { MoodleSiteInfo } from "../../types/moodle.js";

export const pushProfile: PushStep = async ({ prisma, token, emitter }) => {
  emitter.emit("progress", { step: "PUSH", entity: "profile", status: "start" });

  const user = await prisma.localUser.findFirst({
    where: { sync_status: "PENDING_PUSH" },
  });

  if (!user) {
    emitter.emit("progress", { step: "PUSH", entity: "profile", status: "done", pushed: 0 });
    return { pushed: 0, conflicts: 0 };
  }

  try {
    // Pousser la version locale vers Moodle
    await moodleFetch("core_user_update_users", {
      users: [{
        id:        user.moodleUserId,
        firstname: user.name.split(" ")[0] ?? user.name,
        lastname:  user.name.split(" ").slice(1).join(" ") || user.name,
      }],
    }, token);

    // Récupérer le servertime après le push pour mettre à jour les colonnes sync
    const { servertime: newServertime } = await moodleFetch<MoodleSiteInfo>(
      "core_webservice_get_site_info",
      {},
      token
    );

    await prisma.localUser.update({
      where: { id: user.id },
      data: {
        sync_status:         "SYNCED",
        server_timemodified: newServertime,
        last_synced_at:      newServertime,
      },
    });

    emitter.emit("progress", { step: "PUSH", entity: "profile", status: "done", pushed: 1 });
    return { pushed: 1, conflicts: 0 };

  } catch (err) {
    emitter.emit("progress", { step: "PUSH_ERROR", entity: "profile", error: errorMessage(err) });
    emitter.emit("progress", { step: "PUSH", entity: "profile", status: "done", pushed: 0 });
    return { pushed: 0, conflicts: 0 };
  }
};