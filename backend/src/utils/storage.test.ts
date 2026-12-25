import { before, describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

let storage: typeof import("./storage.js");
let tempDir: string;

before(async () => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "moodle-storage-test-"));

  process.env.NODE_ENV = "test";
  process.env.DATABASE_DIR = tempDir;
  process.env.JWT_SECRET = "test-secret-that-is-long-enough-123456789";
  process.env.MOODLE_URL = "http://localhost:8080";
  process.env.MOODLE_SERVICE = "test-service";
  process.env.HOST = "false";
  process.env.ENCRYPTION_KEYS = "test:" + "a".repeat(64);
  process.env.ACTIVE_KEY_ID = "test";

  storage = await import("./storage.js");
});

describe("D2 - Stockage utilisateur sécurisé", () => {
  it("génère un nom de dossier stable", () => {
    const first = storage.getSafeUserFolderName("Test.User@gmail.com");
    const second = storage.getSafeUserFolderName("test.user@gmail.com");

    assert.equal(first, second);
  });

  it("sépare deux emails qui auraient le même nom nettoyé", () => {
    const first = storage.getSafeUserFolderName("a.b@example.com");
    const second = storage.getSafeUserFolderName("a_b@example.com");

    assert.notEqual(first, second);
  });

  it("crée un dossier média dans DATABASE_DIR", () => {
    const dir = storage.getUserMediaDir("student@example.com");

    assert.ok(fs.existsSync(dir));
    assert.ok(dir.startsWith(path.join(tempDir, "media")));
  });

  it("résout un chemin relatif autorisé", () => {
    const result = storage.resolveUserMediaPath(
      "student@example.com",
      "submissions/test.pdf"
    );

    assert.ok(result.endsWith(path.join("submissions", "test.pdf")));
  });

  it("refuse une traversée de répertoire", () => {
    assert.throws(() =>
      storage.resolveUserMediaPath(
        "student@example.com",
        "../outside.txt"
      )
    );
  });

  it("refuse un chemin absolu", () => {
    assert.throws(() =>
      storage.resolveUserMediaPath(
        "student@example.com",
        "/etc/passwd"
      )
    );
  });

  it("refuse un chemin Windows absolu", () => {
    assert.throws(() =>
      storage.resolveUserMediaPath(
        "student@example.com",
        "C:\\Windows\\system.ini"
      )
    );
  });

  it("refuse un chemin contenant un segment vide", () => {
    assert.throws(() =>
      storage.resolveUserMediaPath(
        "student@example.com",
        "submissions//test.pdf"
      )
    );
  });

  it("crée le dossier submissions", () => {
    const dir = storage.getUserSubmissionsDir("student@example.com");

    assert.ok(fs.existsSync(dir));
    assert.ok(dir.endsWith("submissions"));
  });
});