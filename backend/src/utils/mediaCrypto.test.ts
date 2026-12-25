import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

import {
  encryptMediaBuffer,
  decryptMediaBuffer,
  isEncryptedMedia,
} from "./mediaCrypto.js";

const USER = "test.user@example.com";
const OTHER_USER = "other.user@example.com";

test("chiffre et déchiffre un fichier binaire", () => {
  const original = crypto.randomBytes(4096);
  const encrypted = encryptMediaBuffer(original, USER);

  assert.equal(isEncryptedMedia(encrypted), true);
  assert.deepEqual(decryptMediaBuffer(encrypted, USER), original);
});

test("accepte un fichier vide", () => {
  const original = Buffer.alloc(0);
  const encrypted = encryptMediaBuffer(original, USER);

  assert.deepEqual(decryptMediaBuffer(encrypted, USER), original);
});

test("refuse le déchiffrement avec un autre utilisateur", () => {
  const encrypted = encryptMediaBuffer(
    Buffer.from("contenu confidentiel"),
    USER
  );

  assert.throws(() => decryptMediaBuffer(encrypted, OTHER_USER));
});

test("refuse un fichier altéré", () => {
  const encrypted = encryptMediaBuffer(
    Buffer.from("document"),
    USER
  );

  const altered = Buffer.from(encrypted);
  altered[altered.length - 1] ^= 0xff;

  assert.throws(() => decryptMediaBuffer(altered, USER));
});

test("refuse un fichier chiffré tronqué", () => {
  const encrypted = encryptMediaBuffer(
    Buffer.from("document"),
    USER
  );

  assert.throws(() =>
    decryptMediaBuffer(encrypted.subarray(0, 12), USER)
  );
});

test("refuse les anciens fichiers en clair", () => {
  const legacy = Buffer.from("%PDF-1.7 ancien fichier", "utf8");

  assert.equal(isEncryptedMedia(legacy), false);
  assert.throws(
    () => decryptMediaBuffer(legacy, USER),
    /non chiffré ou en-tête média invalide/
  );
});

test("produit un chiffrement différent à chaque opération", () => {
  const original = Buffer.from("même contenu");

  const first = encryptMediaBuffer(original, USER);
  const second = encryptMediaBuffer(original, USER);

  assert.notDeepEqual(first, second);
  assert.deepEqual(decryptMediaBuffer(first, USER), original);
  assert.deepEqual(decryptMediaBuffer(second, USER), original);
});
test("refuse un fichier dont le marqueur de chiffrement est altéré", () => {
  const original = Buffer.from("contenu de test", "utf8");
  const encrypted = encryptMediaBuffer(original, USER);

  const altered = Buffer.from(encrypted);
  altered[0] ^= 0xff;

  assert.equal(isEncryptedMedia(altered), false);

  assert.throws(
    () => decryptMediaBuffer(altered, USER),
    /non chiffré ou en-tête média invalide/
  );
});