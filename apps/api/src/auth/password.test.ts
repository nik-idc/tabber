import { describe, expect, test } from "vitest";
import { hashPassword, verifyPassword } from "./password.js";

describe("password hashing", () => {
  test("stores argon2id with the settings, a salt, and the hash", async () => {
    const hash = await hashPassword("correct horse");
    expect(hash).toMatch(
      /^\$argon2id\$v=19\$m=19456,t=2,p=1\$[A-Za-z0-9+/]+\$[A-Za-z0-9+/]+$/,
    );
    expect(hash).not.toContain("correct horse");
  });

  test("gives the same password a different hash each time", async () => {
    expect(await hashPassword("same")).not.toBe(await hashPassword("same"));
  });

  test("accepts the right password and rejects others", async () => {
    const hash = await hashPassword("correct horse");
    expect(await verifyPassword(hash, "correct horse")).toBe(true);
    expect(await verifyPassword(hash, "Correct horse")).toBe(false);
    expect(await verifyPassword("not a hash", "correct horse")).toBe(false);
  });
});
