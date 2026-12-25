import crypto from "node:crypto";
import {
  getActiveSubKey,
  getSubKey,
} from "../config/keys.js";
import { getSafeUserFolderName } from "./storage.js";

const MAGIC = Buffer.from("MCLMEDIA", "ascii");
const VERSION = 1;
const IV_LENGTH = 12;
const TAG_LENGTH = 16;
const KEY_ID_LENGTH_BYTES = 1;
const MAX_KEY_ID_LENGTH = 32;

const getPurpose = (email: string): string =>
  `media:${getSafeUserFolderName(email)}`;

const buildAad = (email: string): Buffer =>
  Buffer.from(
    `moodle-client:media:v${VERSION}:${getSafeUserFolderName(email)}`,
    "utf8"
  );

/**
 * Indique uniquement si le marqueur du format média est présent.
 * Cette fonction ne garantit pas que le fichier est valide :
 * seul decryptMediaBuffer vérifie l'en-tête et le tag GCM.
 */
export const isEncryptedMedia = (data: Buffer): boolean =>
  data.length >= MAGIC.length &&
  data.subarray(0, MAGIC.length).equals(MAGIC);

export const encryptMediaBuffer = (
  plain: Buffer,
  email: string
): Buffer => {
  const { id, key } = getActiveSubKey(getPurpose(email));
  const keyId = Buffer.from(id, "ascii");

  if (
    keyId.length < 1 ||
    keyId.length > MAX_KEY_ID_LENGTH ||
    !/^[A-Za-z0-9_-]+$/.test(id)
  ) {
    throw new Error("Identifiant de clé média invalide.");
  }

  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);

  cipher.setAAD(buildAad(email));

  const ciphertext = Buffer.concat([
    cipher.update(plain),
    cipher.final(),
  ]);

  const tag = cipher.getAuthTag();

  const header = Buffer.concat([
    MAGIC,
    Buffer.from([VERSION]),
    Buffer.from([keyId.length]),
    keyId,
    iv,
    tag,
  ]);

  return Buffer.concat([header, ciphertext]);
};

/**
 * Déchiffre exclusivement les fichiers au format MCLMEDIA.
 * Les fichiers en clair, les en-têtes invalides, les fichiers tronqués
 * et les fichiers altérés provoquent une erreur.
 */
export const decryptMediaBuffer = (
  stored: Buffer,
  email: string
): Buffer => {
  if (!isEncryptedMedia(stored)) {
    throw new Error(
      "Fichier média non chiffré ou en-tête média invalide."
    );
  }

  const minimumHeaderLength =
    MAGIC.length +
    1 +
    KEY_ID_LENGTH_BYTES +
    1 +
    IV_LENGTH +
    TAG_LENGTH;

  if (stored.length < minimumHeaderLength) {
    throw new Error("Fichier média chiffré tronqué.");
  }

  let offset = MAGIC.length;

  const version = stored.readUInt8(offset++);
  if (version !== VERSION) {
    throw new Error("Version de chiffrement média non supportée.");
  }

  const keyIdLength = stored.readUInt8(offset++);

  if (keyIdLength < 1 || keyIdLength > MAX_KEY_ID_LENGTH) {
    throw new Error("Longueur de l'identifiant de clé invalide.");
  }

  const headerLength =
    MAGIC.length +
    1 +
    KEY_ID_LENGTH_BYTES +
    keyIdLength +
    IV_LENGTH +
    TAG_LENGTH;

  if (stored.length < headerLength) {
    throw new Error("En-tête média tronqué.");
  }

  const keyIdBuffer = stored.subarray(offset, offset + keyIdLength);
  const keyId = keyIdBuffer.toString("ascii");
  offset += keyIdLength;

  if (!/^[A-Za-z0-9_-]{1,32}$/.test(keyId)) {
    throw new Error("Identifiant de clé média invalide.");
  }

  const iv = stored.subarray(offset, offset + IV_LENGTH);
  offset += IV_LENGTH;

  const tag = stored.subarray(offset, offset + TAG_LENGTH);
  offset += TAG_LENGTH;

  const ciphertext = stored.subarray(offset);

  const key = getSubKey(getPurpose(email), keyId);

  if (!key) {
    throw new Error(`Clé média indisponible : ${keyId}`);
  }

  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    key,
    iv
  );

  decipher.setAAD(buildAad(email));
  decipher.setAuthTag(tag);

  try {
    return Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]);
  } catch {
    throw new Error(
      "Échec du déchiffrement média : fichier altéré, clé incorrecte ou mauvais utilisateur."
    );
  }
};