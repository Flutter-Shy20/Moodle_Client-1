
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

import { masterDb, disconnectAll } from "../config/db.js";
import { env } from "../config/env.js";
import { getSafeUserFolderName } from "../utils/storage.js";
import {
  encryptMediaBuffer,
  decryptMediaBuffer,
  isEncryptedMedia,
} from "../utils/mediaCrypto.js";

type Status = "encrypted" | "already-encrypted" | "skipped" | "error";

interface ReportEntry {
  email: string;
  file: string;
  status: Status;
  message: string;
}

const APPLY = process.argv.includes("--apply");
const MEDIA_ROOT = path.resolve(env.DATABASE_DIR, "media");

const report: ReportEntry[] = [];

const isInside = (parent: string, candidate: string): boolean => {
  const relative = path.relative(parent, candidate);
  return (
    relative !== "" &&
    !relative.startsWith("..") &&
    !path.isAbsolute(relative)
  );
};

const addReport = (
  email: string,
  file: string,
  status: Status,
  message: string
): void => {
  report.push({ email, file, status, message });
};

const identifyPlainMedia = (data: Buffer, filename: string): boolean => {
  const extension = path.extname(filename).toLowerCase();

  if (extension === ".pdf") {
    return data.subarray(0, 5).toString("ascii") === "%PDF-";
  }

  if (extension === ".jpg" || extension === ".jpeg") {
    return (
      data.length >= 3 &&
      data[0] === 0xff &&
      data[1] === 0xd8 &&
      data[2] === 0xff
    );
  }

  if (extension === ".png") {
    return data.subarray(0, 8).equals(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    );
  }

  if (extension === ".gif") {
    const signature = data.subarray(0, 6).toString("ascii");
    return signature === "GIF87a" || signature === "GIF89a";
  }

  if (extension === ".webp") {
    return (
      data.length >= 12 &&
      data.subarray(0, 4).toString("ascii") === "RIFF" &&
      data.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }

  return false;
};

const walkDirectory = (
  directory: string,
  email: string,
  userRoot: string
): void => {
  const entries = fs.readdirSync(directory, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.resolve(directory, entry.name);
    const relative = path.relative(userRoot, fullPath);

    if (!isInside(userRoot, fullPath)) {
      addReport(email, relative, "error", "Chemin hors du dossier utilisateur.");
      continue;
    }

    const stat = fs.lstatSync(fullPath);

    if (stat.isSymbolicLink()) {
      addReport(email, relative, "error", "Lien symbolique refusé.");
      continue;
    }

    if (stat.isDirectory()) {
      walkDirectory(fullPath, email, userRoot);
      continue;
    }

    if (!stat.isFile()) {
      addReport(email, relative, "skipped", "Type de fichier non pris en charge.");
      continue;
    }

    try {
      const stored = fs.readFileSync(fullPath);

      if (isEncryptedMedia(stored)) {
        // Un fichier portant notre marqueur doit être authentifié.
        decryptMediaBuffer(stored, email);
        addReport(
          email,
          relative,
          "already-encrypted",
          "Fichier chiffré et authentifié."
        );
        continue;
      }

      if (!identifyPlainMedia(stored, entry.name)) {
        addReport(
          email,
          relative,
          "error",
          "Format inconnu ou signature incompatible avec l'extension."
        );
        continue;
      }

      if (!APPLY) {
        addReport(
          email,
          relative,
          "skipped",
          "Fichier en clair reconnu. Chiffrement prévu en mode --apply."
        );
        continue;
      }

      const encrypted = encryptMediaBuffer(stored, email);

      // Vérification avant remplacement.
      const decrypted = decryptMediaBuffer(encrypted, email);

      if (!crypto.timingSafeEqual(
        crypto.createHash("sha256").update(stored).digest(),
        crypto.createHash("sha256").update(decrypted).digest()
      )) {
        throw new Error("La vérification du contenu a échoué.");
      }

      const temporaryPath = path.join(
        path.dirname(fullPath),
        `.migrate-${crypto.randomUUID()}.tmp`
      );

      try {
        const fd = fs.openSync(temporaryPath, "wx", stat.mode);
        try {
          fs.writeFileSync(fd, encrypted);
          fs.fsyncSync(fd);
        } finally {
          fs.closeSync(fd);
        }

        const tempStat = fs.lstatSync(temporaryPath);
        if (!tempStat.isFile() || tempStat.isSymbolicLink()) {
          throw new Error("Fichier temporaire invalide.");
        }

        const tempContent = fs.readFileSync(temporaryPath);
        const verified = decryptMediaBuffer(tempContent, email);

        if (!verified.equals(stored)) {
          throw new Error("Le contrôle final du fichier temporaire a échoué.");
        }

        fs.renameSync(temporaryPath, fullPath);

        addReport(
          email,
          relative,
          "encrypted",
          "Chiffré, vérifié et remplacé."
        );
      } finally {
        if (fs.existsSync(temporaryPath)) {
          fs.unlinkSync(temporaryPath);
        }
      }
    } catch (error) {
      addReport(
        email,
        relative,
        "error",
        error instanceof Error ? error.message : String(error)
      );
    }
  }
};

const main = async (): Promise<void> => {
  console.log("\n=== MIGRATION DES FICHIERS MÉDIAS ===");
  console.log(`Mode : ${APPLY ? "APPLICATION" : "SIMULATION"}`);
  console.log(`Dossier : ${MEDIA_ROOT}\n`);

  if (!fs.existsSync(MEDIA_ROOT)) {
    throw new Error("Le dossier média n'existe pas.");
  }

  const rootStat = fs.lstatSync(MEDIA_ROOT);
  if (!rootStat.isDirectory() || rootStat.isSymbolicLink()) {
    throw new Error("Le dossier média racine est invalide.");
  }

  const profiles = await masterDb.profile.findMany({
    select: { email: true },
  });

  const knownFolders = new Map(
    profiles.map((profile) => [
      getSafeUserFolderName(profile.email),
      profile.email,
    ])
  );

  const folders = fs.readdirSync(MEDIA_ROOT, { withFileTypes: true });

  for (const folder of folders) {
    const folderPath = path.resolve(MEDIA_ROOT, folder.name);

    if (folder.isSymbolicLink()) {
      addReport("", folder.name, "error", "Dossier utilisateur symbolique refusé.");
      continue;
    }

    if (!folder.isDirectory()) {
      addReport("", folder.name, "skipped", "Élément hors dossier utilisateur.");
      continue;
    }

    const email = knownFolders.get(folder.name);

    if (!email) {
      addReport(
        "",
        folder.name,
        "error",
        "Dossier sans profil correspondant dans master.db."
      );
      continue;
    }

    if (!isInside(MEDIA_ROOT, folderPath)) {
      addReport(email, folder.name, "error", "Chemin utilisateur invalide.");
      continue;
    }

    walkDirectory(folderPath, email, folderPath);
  }

  console.log("\n=== RAPPORT ===");

  for (const entry of report) {
    console.log(
      `[${entry.status.toUpperCase()}] ${entry.email || "(sans profil)"} | ${entry.file} | ${entry.message}`
    );
  }

  const count = (status: Status): number =>
    report.filter((entry) => entry.status === status).length;

  console.log("\n=== RÉSUMÉ ===");
  console.log(`Chiffrés : ${count("encrypted")}`);
  console.log(`Déjà chiffrés : ${count("already-encrypted")}`);
  console.log(`Ignorés : ${count("skipped")}`);
  console.log(`Erreurs : ${count("error")}`);

  if (count("error") > 0) {
    throw new Error("Migration incomplète : corriger les erreurs du rapport.");
  }

  if (!APPLY) {
    console.log("\nSimulation terminée. Aucun fichier n'a été modifié.");
  } else {
    console.log("\nMigration terminée.");
  }
};

main()
  .catch((error) => {
    console.error("\nÉCHEC :", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectAll();
  });
