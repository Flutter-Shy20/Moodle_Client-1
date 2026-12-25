import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";

import {
  masterDb,
  resolveUserDbPath,
  disconnectAll,
} from "../config/db.js";
import { env } from "../config/env.js";

interface ProfileRecord {
  email: string;
  dbPath: string;
}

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
const masterPath = path.join(dataRoot, "master.db");
const mediaPath = path.join(dataRoot, "media");
const backupRoot = path.join(dataRoot, "backups", "manual");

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

const getFileRecord = async (
  root: string,
  filePath: string
): Promise<FileRecord> => {
  const stat = await fs.promises.stat(filePath);

  return {
    path: path.relative(root, filePath).split(path.sep).join("/"),
    size: stat.size,
    sha256: await hashFile(filePath),
  };
};

const assertRegularFile = async (filePath: string): Promise<void> => {
  const stat = await fs.promises.lstat(filePath);

  if (!stat.isFile() || stat.isSymbolicLink()) {
    throw new Error(`Fichier absent ou non sécurisé : ${filePath}`);
  };
};

const assertDirectory = async (directoryPath: string): Promise<void> => {
  const stat = await fs.promises.lstat(directoryPath);

  if (!stat.isDirectory() || stat.isSymbolicLink()) {
    throw new Error(`Répertoire absent ou non sécurisé : ${directoryPath}`);
  }
};

const discoverProfiles = async (): Promise<ProfileRecord[]> => {
  const profiles = await masterDb.profile.findMany({
    select: {
      email: true,
      dbPath: true,
    },
  });

  const seenPaths = new Set<string>();

  for (const profile of profiles) {
    const absolutePath = resolveUserDbPath(profile.dbPath);

    if (absolutePath === masterPath) {
      throw new Error("Une base utilisateur pointe vers master.db.");
    }

    if (seenPaths.has(absolutePath)) {
      throw new Error(`Base référencée plusieurs fois : ${absolutePath}`);
    }

    await assertRegularFile(absolutePath);
    seenPaths.add(absolutePath);
  }

  return profiles;
};

const createBackupDirectory = (): string => {
  fs.mkdirSync(backupRoot, { recursive: true });

  const timestamp = new Date()
    .toISOString()
    .replace(/[:.]/g, "-");

  const directory = path.join(backupRoot, `backup-${timestamp}`);

  fs.mkdirSync(directory, { recursive: false });
  return directory;
};

const backupDatabase = (
  source: string,
  destination: string
): void => {
  fs.mkdirSync(path.dirname(destination), { recursive: true });

  if (fs.existsSync(destination)) {
    throw new Error(`Destination déjà existante : ${destination}`);
  }

  const quotedDestination = JSON.stringify(path.resolve(destination));

  execFileSync(
    "sqlite3",
    [source, `.backup ${quotedDestination}`],
    {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }
  );

  const integrity = execFileSync(
    "sqlite3",
    [destination, "PRAGMA integrity_check;"],
    { encoding: "utf8" }
  ).trim();

  if (integrity !== "ok") {
    throw new Error(
      `Échec integrity_check pour ${destination} : ${integrity}`
    );
  }
};

const listMediaFiles = async (
  directory: string
): Promise<string[]> => {
  const entries = await fs.promises.readdir(directory, {
    withFileTypes: true,
  });

  const files: string[] = [];

  for (const entry of entries) {
    const absolutePath = path.join(directory, entry.name);

    if (entry.isSymbolicLink()) {
      throw new Error(`Lien symbolique interdit : ${absolutePath}`);
    }

    if (entry.isDirectory()) {
      files.push(...await listMediaFiles(absolutePath));
    } else if (entry.isFile()) {
      files.push(absolutePath);
    } else {
      throw new Error(`Type de fichier non pris en charge : ${absolutePath}`);
    }
  }

  return files;
};

const copyMedia = async (
  destination: string,
  backupDirectory: string
): Promise<FileRecord[]> => {
  if (!fs.existsSync(mediaPath)) {
    fs.mkdirSync(destination, { recursive: true });
    return [];
  }

  await assertDirectory(mediaPath);
  fs.mkdirSync(destination, { recursive: true });

  const files = await listMediaFiles(mediaPath);
  const records: FileRecord[] = [];

  for (const source of files) {
    const relative = path.relative(mediaPath, source);
    const target = path.join(destination, relative);

    fs.mkdirSync(path.dirname(target), { recursive: true });

    await fs.promises.copyFile(
      source,
      target,
      fs.constants.COPYFILE_EXCL
    );

    records.push(await getFileRecord(backupDirectory, target));
  }

  return records;
};

const getEncryptionKeyIds = (): string[] => {
  return env.ENCRYPTION_KEYS
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      const separator = entry.indexOf(":");
      return separator > 0 ? entry.slice(0, separator) : "";
    })
    .filter(Boolean);
};

const main = async (): Promise<void> => {
  let backupDirectory: string | null = null;

  try {
    console.log("Starting Moodle Client backup...");

    await assertRegularFile(masterPath);

    // Lire le registre avant de fermer les connexions Prisma.
    const profiles = await discoverProfiles();

    // Le backend doit être arrêté pendant toute l'opération.
    await disconnectAll();

    backupDirectory = createBackupDirectory();

    const databasesDirectory = path.join(
      backupDirectory,
      "databases"
    );

    const usersDirectory = path.join(
      databasesDirectory,
      "users"
    );

    const backupMediaDirectory = path.join(
      backupDirectory,
      "media"
    );

    fs.mkdirSync(usersDirectory, { recursive: true });

    console.log("Backing up master.db...");

    const masterBackupPath = path.join(
      databasesDirectory,
      "master.db"
    );

    backupDatabase(masterPath, masterBackupPath);

    const databaseRecords: DatabaseRecord[] = [];

    databaseRecords.push({
      ...(await getFileRecord(backupDirectory, masterBackupPath)),
      email: null,
      originalPath: masterPath,
    });

    for (const [index, profile] of profiles.entries()) {
      const source = resolveUserDbPath(profile.dbPath);
      const filename = `user-${String(index + 1).padStart(3, "0")}.db`;
      const destination = path.join(usersDirectory, filename);

      console.log(`Backing up database for ${profile.email}...`);

      backupDatabase(source, destination);

      databaseRecords.push({
        ...(await getFileRecord(backupDirectory, destination)),
        email: profile.email,
        originalPath: profile.dbPath,
      });
    }

    console.log("Backing up media...");

    const mediaRecords = await copyMedia(
      backupMediaDirectory,
      backupDirectory
    );

    const manifest: BackupManifest = {
      formatVersion: 1,
      application: "Moodle Client",
      createdAt: new Date().toISOString(),
      databases: databaseRecords,
      media: mediaRecords,
      encryption: {
        activeKeyId: env.ACTIVE_KEY_ID,
        availableKeyIds: getEncryptionKeyIds(),
        legacyTokenKeyMode: env.TOKEN_ENCRYPTION_KEY
          ? "TOKEN_ENCRYPTION_KEY"
          : "JWT_SECRET_FALLBACK",
      },
    };

    const manifestPath = path.join(
      backupDirectory,
      "manifest.json"
    );

    await fs.promises.writeFile(
      manifestPath,
      JSON.stringify(manifest, null, 2),
      {
        flag: "wx",
        mode: 0o600,
      }
    );

    // Vérification des empreintes de tous les fichiers sauvegardés.
    for (const record of [...databaseRecords, ...mediaRecords]) {
      const filePath = path.resolve(backupDirectory, record.path);
      const actualHash = await hashFile(filePath);

      if (actualHash !== record.sha256) {
        throw new Error(`Empreinte incorrecte : ${record.path}`);
      }
    }

    console.log("Backup completed successfully.");
    console.log(`Databases: ${databaseRecords.length}`);
    console.log(`Media files: ${mediaRecords.length}`);
    console.log(`Location: ${backupDirectory}`);
  } catch (error) {
    if (backupDirectory && fs.existsSync(backupDirectory)) {
      await fs.promises.rm(backupDirectory, {
        recursive: true,
        force: true,
      });

      console.error("Incomplete backup removed.");
    }

    throw error;
  } finally {
    await disconnectAll();
  }
};

main().catch((error: unknown) => {
  console.error("Backup failed:", error);
  process.exitCode = 1;
});
