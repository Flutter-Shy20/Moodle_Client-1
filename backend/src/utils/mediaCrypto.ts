// src/utils/mediaCrypto.ts
// ─────────────────────────────────────────────────────────────
// FICHIERS DE MÉDIAS CHIFFRÉS (AES-256-GCM)
//
// Copies des élèves, sujets téléchargés, images de cours... sont chiffrés sur le
// disque avec la sous-clé du profil : getSubKey("media:<email du profil>").
//
// Format d'un fichier chiffré :
//   "MCMEDIA1" (8 octets) | longueur de l'id de clé (1) | id de clé | IV (12)
//   | contenu chiffré | tag GCM (16)
// L'en-tête entier sert d'AAD : modifier l'id de clé ou l'IV fait échouer la lecture.
// Le tag est À LA FIN pour pouvoir chiffrer en flux (gros fichiers téléchargés).
//
// Un fichier sans l'en-tête est un ancien fichier en clair : il reste lisible, et
// src/scripts/migrate-media.ts le chiffre au démarrage.
// ─────────────────────────────────────────────────────────────

import fs from "fs";
import path from "path";
import crypto from "crypto";
import { Readable } from "stream";
import { pipeline } from "stream/promises";
import { getActiveSubKey, getActiveKeyId, getSubKey } from "../config/keys.js";

const MAGIC = Buffer.from("MCMEDIA1", "ascii");
const IV_BYTES = 12;
const TAG_BYTES = 16;

const purposeFor = (email: string): string => `media:${email.trim().toLowerCase()}`;

interface Header {
  keyId: string;
  iv: Buffer;
  bytes: Buffer; // en-tête complet (AAD)
}

const buildHeader = (keyId: string, iv: Buffer): Buffer => {
  const id = Buffer.from(keyId, "ascii");
  return Buffer.concat([MAGIC, Buffer.from([id.length]), id, iv]);
};

/** Lit l'en-tête d'un fichier : null si le fichier n'est pas chiffré (ancien format) */
const readHeader = (absPath: string): Header | null => {
  const fd = fs.openSync(absPath, "r");
  try {
    const start = Buffer.alloc(MAGIC.length + 1);
    if (fs.readSync(fd, start, 0, start.length, 0) < start.length) return null;
    if (!start.subarray(0, MAGIC.length).equals(MAGIC)) return null;

    const idLen = start[MAGIC.length] as number;
    const rest = Buffer.alloc(idLen + IV_BYTES);
    if (fs.readSync(fd, rest, 0, rest.length, start.length) < rest.length) {
      throw new Error("Encrypted media file is truncated");
    }
    return {
      keyId: rest.subarray(0, idLen).toString("ascii"),
      iv: rest.subarray(idLen),
      bytes: Buffer.concat([start, rest]),
    };
  } finally {
    fs.closeSync(fd);
  }
};

const keyFor = (email: string, keyId: string): Buffer => {
  const key = getSubKey(purposeFor(email), keyId);
  if (!key) throw new Error(`Media file encrypted with key "${keyId}", which is no longer in ENCRYPTION_KEYS`);
  return key;
};

/** true si le fichier est au format chiffré */
export const isEncryptedMedia = (absPath: string): boolean => readHeader(absPath) !== null;

/** true si le fichier est en clair ou chiffré avec une autre clé que la clé active */
export const needsMediaReencrypt = (absPath: string): boolean =>
  readHeader(absPath)?.keyId !== getActiveKeyId();

/** Écrit via un fichier temporaire puis renomme : pas de fichier à moitié écrit */
const writeAtomically = async (absPath: string, write: (tmpPath: string) => Promise<void>): Promise<void> => {
  fs.mkdirSync(path.dirname(absPath), { recursive: true });
  const tmpPath = `${absPath}.${crypto.randomBytes(4).toString("hex")}.tmp`;
  try {
    await write(tmpPath);
    fs.renameSync(tmpPath, absPath);
  } catch (err) {
    fs.rmSync(tmpPath, { force: true });
    throw err;
  }
};

/** Chiffre un flux et l'écrit dans `absPath` (téléchargements, rechiffrement) */
export const writeMediaStream = async (email: string, absPath: string, source: Readable): Promise<void> => {
  const { id, key } = getActiveSubKey(purposeFor(email));
  const iv = crypto.randomBytes(IV_BYTES);
  const header = buildHeader(id, iv);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(header);

  await writeAtomically(absPath, (tmpPath) =>
    pipeline(
      source,
      async function* (chunks: AsyncIterable<Buffer>) {
        yield header;
        for await (const chunk of chunks) yield cipher.update(chunk);
        yield cipher.final();
        yield cipher.getAuthTag();
      },
      fs.createWriteStream(tmpPath)
    )
  );
};

/** Chiffre un contenu en mémoire (fichiers reçus par multer) et l'écrit dans `absPath` */
export const writeMediaFile = (email: string, absPath: string, data: Buffer): Promise<void> =>
  writeMediaStream(email, absPath, Readable.from([data]));

/**
 * Flux du contenu EN CLAIR d'un fichier de médias (chiffré ou ancien fichier en clair).
 * Si le fichier a été modifié, le flux se termine en erreur (tag GCM invalide).
 */
export const createMediaReadStream = (email: string, absPath: string): Readable => {
  const header = readHeader(absPath);
  if (!header) return fs.createReadStream(absPath); // ancien fichier en clair

  const size = fs.statSync(absPath).size;
  const bodyEnd = size - TAG_BYTES; // exclu
  if (bodyEnd < header.bytes.length) throw new Error("Encrypted media file is truncated");

  const tag = Buffer.alloc(TAG_BYTES);
  const fd = fs.openSync(absPath, "r");
  try {
    fs.readSync(fd, tag, 0, TAG_BYTES, bodyEnd);
  } finally {
    fs.closeSync(fd);
  }

  const decipher = crypto.createDecipheriv("aes-256-gcm", keyFor(email, header.keyId), header.iv);
  decipher.setAAD(header.bytes);
  decipher.setAuthTag(tag);

  const body =
    bodyEnd > header.bytes.length
      ? fs.createReadStream(absPath, { start: header.bytes.length, end: bodyEnd - 1 })
      : Readable.from([]);

  return Readable.from(
    (async function* () {
      for await (const chunk of body) yield decipher.update(chunk as Buffer);
      yield decipher.final(); // lève si le fichier a été altéré
    })()
  );
};

/** Contenu EN CLAIR d'un fichier de médias (envoi vers Moodle à la synchro) */
export const readMediaFile = async (email: string, absPath: string): Promise<Buffer<ArrayBuffer>> => {
  const chunks: Buffer[] = [];
  for await (const chunk of createMediaReadStream(email, absPath)) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
};

/**
 * Chiffre avec la clé active un fichier en clair ou chiffré avec une ancienne clé.
 * @returns true si le fichier a été réécrit
 */
export const reencryptMediaFile = async (email: string, absPath: string): Promise<boolean> => {
  if (!needsMediaReencrypt(absPath)) return false;
  await writeMediaStream(email, absPath, createMediaReadStream(email, absPath));
  return true;
};
