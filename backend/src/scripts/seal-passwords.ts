// src/scripts/seal-passwords.ts
// Migration au démarrage : chiffre (AES-256-GCM) les hash bcrypt encore stockés en clair.
// On ne peut pas les convertir en argon2id sans le mot de passe : c'est le login suivant
// qui le fera (verifyPassword → needsRehash). Peut tourner plusieurs fois sans effet de bord.

import { masterDb, getDb } from "../config/db.js";
import { isSealed, sealHash } from "../utils/password.js";
import { errorMessage } from "../utils/errors.js";
import { getProfileBlockReason } from "../db/profileHealth.js";

export const sealLegacyPasswordHashes = async (): Promise<{ sealed: number; failed: number }> => {
  const profiles = await masterDb.profile.findMany({ select: { email: true, dbPath: true } });
  let sealed = 0;
  let failed = 0;

  for (const profile of profiles) {
    if (getProfileBlockReason(profile.email)) continue; // base indisponible : rien à faire
    try {
      const prisma = getDb(profile.email, profile.dbPath);
      const user = await prisma.localUser.findFirst({
        select: { id: true, email: true, clientPasswordHash: true },
      });
      if (!user?.clientPasswordHash || isSealed(user.clientPasswordHash)) continue;

      await prisma.localUser.update({
        where: { id: user.id },
        data: { clientPasswordHash: sealHash(user.clientPasswordHash, user.email) },
      });
      sealed++;
    } catch (err) {
      failed++;
      console.error(`[PASSWORD] Migration impossible pour un profil : ${errorMessage(err)}`);
    }
  }
  return { sealed, failed };
};
