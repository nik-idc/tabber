import { argon2, randomBytes, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

// Node's callback-style `argon2` turned into one that returns a promise.
const argon2Async = promisify(argon2);

// OWASP's recommended argon2id settings: 19 MiB of memory, 2 passes, 1 thread.
// https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html
const MEMORY_KIB = 19_456;
const PASSES = 2;
const PARALLELISM = 1;
const HASH_BYTES = 32;
const SALT_BYTES = 16;

/**
 * The standard text format for argon2 hashes ("PHC string"):
 * `$argon2id$v=19$m=19456,t=2,p=1$<salt>$<hash>`, both in base64 without `=`.
 * The settings are saved with each hash, so they can change later without
 * breaking old passwords.
 */
const HASH_FORMAT =
  /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([A-Za-z0-9+/]+)\$([A-Za-z0-9+/]+)$/;

function toBase64(bytes: Buffer): string {
  return bytes.toString("base64").replace(/=+$/, "");
}

/** Hashes a password with a new random salt. */
export async function hashPassword(password: string): Promise<string> {
  // A new salt for every password, so equal passwords get different hashes
  // and precomputed tables of common passwords are useless.
  const salt = randomBytes(SALT_BYTES);
  const hash = await argon2Async("argon2id", {
    message: password,
    nonce: salt,
    memory: MEMORY_KIB,
    passes: PASSES,
    parallelism: PARALLELISM,
    tagLength: HASH_BYTES,
  });
  return `$argon2id$v=19$m=${MEMORY_KIB},t=${PASSES},p=${PARALLELISM}$${toBase64(salt)}$${toBase64(hash)}`;
}

/** Whether `password` matches a hash made by `hashPassword`. */
export async function verifyPassword(
  storedHash: string,
  password: string,
): Promise<boolean> {
  const match = HASH_FORMAT.exec(storedHash);
  if (!match) return false;
  const [, memory, passes, parallelism, salt, expected] = match;
  const expectedBytes = Buffer.from(expected, "base64");

  const actual = await argon2Async("argon2id", {
    message: password,
    nonce: Buffer.from(salt, "base64"),
    memory: Number(memory),
    passes: Number(passes),
    parallelism: Number(parallelism),
    tagLength: expectedBytes.length,
  });
  // Compares in constant time. A normal `===` stops at the first different
  // byte, and that timing difference can leak information.
  return timingSafeEqual(actual, expectedBytes);
}
