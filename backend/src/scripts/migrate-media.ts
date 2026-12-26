// src/scripts/migrate-media.ts
// Au démarrage, après la préparation des bases :
//   1. déplace les anciens dossiers de médias (data/media/<email nettoyé>) vers le
//      nouveau nom unique (<DATABASE_DIR>/media/<email nettoyé>_<hash>) ;
//   2. chiffre les fichiers encore en clair, et rechiffre ceux d'une ancienne clé.
// Peut tourner à chaque démarrage : ce qui est déjà fait est ignoré.
//
// Ancien dossier PARTAGÉ par plusieurs profils (ex. "a.b@x.fr" et "a_b@x.fr") :
// impossible de savoir à qui appartient chaque fichier. Chaque profil récupère
// uniquement les fichiers que SA base est seule à référencer (LocalFile.localPath,
// image de cours). Un fichier référencé par plusieurs profils n'est donné à aucun :
// il apparaîtra « non téléchargé » et sera retéléchargé depuis Moodle. Le dossier
// partagé est laissé en place pour vérification, puis à supprimer à la main.

import fs from "fs";
import path from "path";
import { getDb } from "../config/db.js";
import { getProfileBlockReason } from "../db/profileHealth.js";
import { errorMessage } from "../utils/errors.js";
import { getLegacyUserMediaDir, resolveUserMediaDir } from "../utils/storage.js";
import { reencryptMediaFile } from "../utils/mediaCrypto.js";

interface ProfileRef {
  email: string;
  dbPath: string;
}

/** Tous les fichiers d'un dossier, récursivement (chemins absolus) */
const listFiles = (dir: string): string[] => {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return listFiles(full);
    return entry.isFile() && !entry.name.endsWith(".tmp") ? [full] : [];
  });
};

/** Déplace un dossier ; copie puis supprime s'il change de disque (DATABASE_DIR ailleurs) */
const moveDir = (from: string, to: string): void => {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  try {
    fs.renameSync(from, to);
  } catch {
    fs.cpSync(from, to, { recursive: true, force: false, errorOnExist: false });
    fs.rmSync(from, { recursive: true, force: true });
  }
};

/** Chemins relatifs des fichiers que la base du profil référence */
const referencedPaths = async (profile: ProfileRef): Promise<Set<string>> => {
  const prisma = getDb(profile.email, profile.dbPath);
  const [files, courses] = await Promise.all([
    prisma.localFile.findMany({ where: { localPath: { not: null } }, select: { localPath: true } }),
    prisma.course.findMany({ where: { imageUrl: { not: null } }, select: { imageUrl: true } }),
  ]);
  const paths = [
    ...files.map((f) => f.localPath as string),
    ...courses.map((c) => c.imageUrl as string).filter((u) => !/^https?:\/\//i.test(u)),
  ];
  return new Set(paths.map((p) => path.normalize(p)));
};

const relocateLegacyFolders = async (profiles: ProfileRef[]): Promise<void> => {
  // Regrouper les profils par ancien dossier
  const groups = new Map<string, ProfileRef[]>();
  for (const profile of profiles) {
    const legacy = getLegacyUserMediaDir(profile.email);
    if (legacy === resolveUserMediaDir(profile.email) || !fs.existsSync(legacy)) continue;
    groups.set(legacy, [...(groups.get(legacy) ?? []), profile]);
  }

  for (const [legacy, owners] of groups) {
    if (owners.length === 1) {
      const target = resolveUserMediaDir(owners[0]!.email);
      if (fs.existsSync(target)) {
        // Les deux existent : on complète le nouveau dossier sans rien écraser
        fs.cpSync(legacy, target, { recursive: true, force: false, errorOnExist: false });
        fs.rmSync(legacy, { recursive: true, force: true });
      } else {
        moveDir(legacy, target);
      }
      console.log(`[MEDIA] ${path.basename(legacy)} → ${path.basename(target)}`);
      continue;
    }

    // Dossier partagé : chaque profil reçoit les fichiers que lui seul référence
    const refs = new Map<ProfileRef, Set<string>>();
    for (const owner of owners) refs.set(owner, await referencedPaths(owner));

    for (const owner of owners) {
      const target = resolveUserMediaDir(owner.email);
      let copied = 0;
      for (const rel of refs.get(owner)!) {
        const claimedByOthers = owners.some((o) => o !== owner && refs.get(o)!.has(rel));
        const from = path.join(legacy, rel);
        const to = path.join(target, rel);
        if (claimedByOthers || !fs.existsSync(from) || fs.existsSync(to)) continue;
        fs.mkdirSync(path.dirname(to), { recursive: true });
        fs.copyFileSync(from, to);
        copied++;
      }
      console.log(`[MEDIA] shared folder ${path.basename(legacy)}: ${copied} file(s) → ${path.basename(target)}`);
    }
    console.warn(
      `[MEDIA] ${legacy} was shared by ${owners.length} profiles and is kept for manual check. ` +
        `Delete it once the profiles are verified.`
    );
  }
};

export const migrateMediaFolders = async (
  allProfiles: ProfileRef[]
): Promise<{ encrypted: number; failed: number }> => {
  // Profils bloqués (base illisible) : on ne touche pas à leurs fichiers
  const profiles = allProfiles.filter((p) => !getProfileBlockReason(p.email));

  try {
    await relocateLegacyFolders(profiles);
  } catch (err) {
    console.error(`[MEDIA] Folder migration failed: ${errorMessage(err)}`);
  }

  let encrypted = 0;
  let failed = 0;
  for (const profile of profiles) {
    for (const file of listFiles(resolveUserMediaDir(profile.email))) {
      try {
        if (await reencryptMediaFile(profile.email, file)) encrypted++;
      } catch (err) {
        failed++;
        console.error(`[MEDIA] Cannot encrypt ${path.basename(file)}: ${errorMessage(err)}`);
      }
    }
  }
  return { encrypted, failed };
};
