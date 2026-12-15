import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const loadEnv = () => import("../../src/config/env.js");

describe("config/env : JWT_SECRET", () => {
  const original = process.env.JWT_SECRET as string;

  beforeEach(() => vi.resetModules());
  afterEach(() => {
    process.env.JWT_SECRET = original;
  });

  it("refuse un secret trop court", async () => {
    process.env.JWT_SECRET = "too-short";
    await expect(loadEnv()).rejects.toThrow(/JWT_SECRET/);
  });

  it("refuse une valeur d'exemple", async () => {
    process.env.JWT_SECRET = `change_this_${"a".repeat(40)}`;
    await expect(loadEnv()).rejects.toThrow(/JWT_SECRET/);
  });

  it("accepte un secret valide", async () => {
    process.env.JWT_SECRET = `a-valid-key-${"z".repeat(40)}`;
    const { env } = await loadEnv();
    expect(env.isTest).toBe(true);
  });
});