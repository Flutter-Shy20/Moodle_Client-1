import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";

import { env } from "../config/env.js";

interface FileRecord {
  path: string;
  size: number;
  sha256: string;
}

interface DatabaseRecord extends FileRecord {
  email: string | null;
  originalPath: string;
}

interface BackupManifest {
  formatVersion: 1;
  application: "Moodle Client";
  createdAt: string;
  databases: DatabaseRecord[];
  media: FileRecord[];
  encryption: {
    activeKeyId: string;
    availableKeyIds: string[];
    legacyTokenKeyMode: "TOKEN_ENCRYPTION_KEY" | "JWT_SECRET_FALLBACK";
  };
}

const dataRoot = path.resolve(env.DATABASE_DIR);
const restoreRoot = path.join(
  dataRoot,
  "backups",
  "restores"
);

const hashFile = async (filePath: string): Promise<string> => {
  const hash = crypto.createHash("sha256");

  await new Promise<void>((resolve, reject) => {
    const stream = fs.createReadStream(filePath);

    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("error", reject);
    stream.on("end", resolve);
  });

  return hash.digest("hex");
};

const safeResolve = (
  root: string,
  relativePath: string
): string => {
  if (
    typeof relativePath !== "string" ||
    !relativePath.trim() ||
    path.isAbsolute(relativePath) ||
    relativePath.includes("\0")
  ) {
    throw new Error(`Chemin de sauvegarde invalide : ${relativePath}`);
  }

  const resolvedRoot = path.resolve(root);
  const resolvedPath = path.resolve(resolvedRoot, relativePath);
  const relative = path.relative(resolvedRoot, resolvedPath);

  if (
    !relative ||
    relative === ".." ||
    relative.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relative)
  ) {
    throw new Error(`Chemin hors de la sauvegarde : ${relativePath}`);
  }

  return resolvedPath;
};

const assertRegularFile = async (filePath: string): Promise<void> => {
  const stat = await fs.promises.lstat(filePath);

  if (!stat.isFile() || stat.isSymbolicLink()) {
    throw new Error(`Fichier absent ou non sécurisé : ${filePath}`);
  }
};

const assertDirectory = async (directoryPath: string): Promise<void> => {
  const stat = await fs.promises.lstat(directoryPath);

  if (!stat.isDirectory() || stat.isSymbolicLink()) {
    throw new Error(`Répertoire absent ou non sécurisé : ${directoryPath}`);
  }
};

const checkDatabaseIntegrity = (filePath: string): void => {
  const result = execFileSync(
    "sqlite3",
    [filePath, "PRAGMA integrity_check;"],
    { encoding: "utf8" }
  ).trim();

  if (result !== "ok") {
    throw new Error(
      `Échec integrity_check : ${filePath} : ${result}`
    );
  }
};

const readManifest = async (
  backupDirectory: string
): Promise<BackupManifest> => {
  const manifestPath = path.join(
    backupDirectory,
    "manifest.json"
  );

  await assertRegularFile(manifestPath);

  const raw = await fs.promises.readFile(
    manifestPath,
    "utf8"
  );

  const manifest = JSON.parse(raw) as BackupManifest;

  if (
    manifest.formatVersion !== 1 ||
    manifest.application !== "Moodle Client" ||
    typeof manifest.createdAt !== "string" ||
    !Array.isArray(manifest.databases) ||
    !Array.isArray(manifest.media) ||
    !manifest.encryption ||
    typeof manifest.encryption.activeKeyId !== "string" ||
    !Array.isArray(manifest.encryption.availableKeyIds) ||
    ![
      "TOKEN_ENCRYPTION_KEY",
      "JWT_SECRET_FALLBACK",
    ].includes(manifest.encryption.legacyTokenKeyMode)
  ) {
    throw new Error("Format de manifeste non reconnu ou incomplet.");
  }

  if (manifest.databases.length === 0) {
    throw new Error("Le manifeste ne contient aucune base de données.");
  }

  return manifest;
};

const getCurrentKeyIds = (): Set<string> => {
  return new Set(
    env.ENCRYPTION_KEYS
      .split(",")
      .map((entry) => entry.trim())
      .filter(Boolean)
      .map((entry) => {
        const separator = entry.indexOf(":");
        return separator > 0 ? entry.slice(0, separator) : "";
      })
      .filter(Boolean)
  );
};

const verifyEncryptionConfiguration = (
  manifest: BackupManifest
): void => {
  const currentKeyIds = getCurrentKeyIds();

  for (const keyId of manifest.encryption.availableKeyIds) {
    if (!currentKeyIds.has(keyId)) {
      throw new Error(
        `Clé de chiffrement requise absente de la configuration : ${keyId}`
      );
    }
  }

  if (!currentKeyIds.has(manifest.encryption.activeKeyId)) {
    throw new Error(
      `Clé active de la sauvegarde absente : ${manifest.encryption.activeKeyId}`
    );
  }

  if (
    manifest.encryption.legacyTokenKeyMode === "TOKEN_ENCRYPTION_KEY" &&
    !env.TOKEN_ENCRYPTION_KEY
  ) {
    throw new Error(
      "TOKEN_ENCRYPTION_KEY est nécessaire pour cette sauvegarde."
    );
  }
};

const verifyRecords = async (
  root: string,
  records: FileRecord[]
): Promise<void> => {
  const seen = new Set<string>();

  for (const record of records) {
    if (
      typeof record.path !== "string" ||
      typeof record.sha256 !== "string" ||
      !/^[a-f0-9]{64}$/i.test(record.sha256) ||
      !Number.isSafeInteger(record.size) ||
      record.size < 0
    ) {
      throw new Error("Entrée de manifeste invalide.");
    }

    const filePath = safeResolve(root, record.path);
    const normalized = path.normalize(record.path);

    if (seen.has(normalized)) {
      throw new Error(
        `Chemin dupliqué dans le manifeste : ${record.path}`
      );
    }

    seen.add(normalized);

    await assertRegularFile(filePath);

    const stat = await fs.promises.stat(filePath);

    if (stat.size !== record.size) {
      throw new Error(`Taille incorrecte : ${record.path}`);
    }

    const actualHash = await hashFile(filePath);

    if (actualHash !== record.sha256) {
      throw new Error(`Empreinte SHA-256 incorrecte : ${record.path}`);
    }
  }
};

const verifyDatabaseRecords = (
  root: string,
  databases: DatabaseRecord[]
): void => {
  const masterRecords = databases.filter(
    (database) => database.email === null
  );

  if (masterRecords.length !== 1) {
    throw new Error(
      "Le manifeste doit contenir exactement une base master.db."
    );
  }

  if (masterRecords[0].path !== "databases/master.db") {
    throw new Error("Chemin de master.db invalide dans le manifeste.");
  }

  const userRecords = databases.filter(
    (database) => database.email !== null
  );

  for (const database of userRecords) {
    if (
      typeof database.email !== "string" ||
      !database.email.trim() ||
      typeof database.originalPath !== "string" ||
      !database.originalPath.trim() ||
      !database.path.startsWith("databases/users/")
    ) {
      throw new Error("Entrée de base utilisateur invalide.");
    }
  }

  for (const database of databases) {
    checkDatabaseIntegrity(safeResolve(root, database.path));
  }
};

const main = async (): Promise<void> => {
  const suppliedPath = process.argv[2];

  if (!suppliedPath) {
    throw new Error(
      "Usage : npm run restore:validate -- <chemin-sauvegarde>"
    );
  }

  const backupDirectory = path.resolve(suppliedPath);

  await assertDirectory(backupDirectory);

  const manifest = await readManifest(backupDirectory);

  console.log("Verifying encryption configuration...");
  verifyEncryptionConfiguration(manifest);

  console.log("Verifying backup files...");

  const allRecords: FileRecord[] = [
    ...manifest.databases,
    ...manifest.media,
  ];

  await verifyRecords(backupDirectory, allRecords);
  verifyDatabaseRecords(backupDirectory, manifest.databases);

  const expectedMediaPaths = manifest.media.map(
    (record) => record.path
  );

  if (expectedMediaPaths.some((file) => !file.startsWith("media/"))) {
    throw new Error("Un chemin média est hors du répertoire media.");
  }

  fs.mkdirSync(restoreRoot, { recursive: true });

  const timestamp = new Date()
    .toISOString()
    .replace(/[:.]/g, "-");

  const destination = path.join(
    restoreRoot,
    `restore-${timestamp}`
  );

  if (fs.existsSync(destination)) {
    throw new Error(`Destination déjà existante : ${destination}`);
  }

  console.log("Copying backup into isolated restore directory...");

  await fs.promises.cp(backupDirectory, destination, {
    recursive: true,
    errorOnExist: true,
    force: false,
  });

  const restoredManifest = await readManifest(destination);

  await verifyRecords(destination, [
    ...restoredManifest.databases,
    ...restoredManifest.media,
  ]);

  verifyDatabaseRecords(
    destination,
    restoredManifest.databases
  );

  console.log("Isolated restoration completed successfully.");
  console.log(`Databases verified: ${restoredManifest.databases.length}`);
  console.log(`Media files verified: ${restoredManifest.media.length}`);
  console.log(`Restore directory: ${destination}`);
  console.log("Active Moodle Client data was not modified.");
};

main().catch((error: unknown) => {
  console.error("Restore validation failed:", error);
  process.exitCode = 1;
});