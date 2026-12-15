import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import argon2 from "argon2";

const TRIVIAL_PASSWORDS = new Set([
  "123456789012",
  "password1234",
  "qwertyuiop12",
  "meetstack123",
  "administrator",
  "admin12345678",
  "letmein12345",
  "changeme1234",
]);

export const ARGON2_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19456, // 19 MiB (OWASP recommended minimum)
  timeCost: 2,
  parallelism: 1,
} as const;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function validatePasswordStrength(password: string): void {
  if (typeof password !== "string" || password.length < 12) {
    throw new Error("A senha deve ter no mínimo 12 caracteres");
  }
  if (password.length > 128) {
    throw new Error("A senha deve ter no máximo 128 caracteres");
  }
  const lower = password.trim().toLowerCase();
  if (TRIVIAL_PASSWORDS.has(lower) || /^(.)\1+$/.test(lower)) {
    throw new Error(
      "Senha muito fraca ou trivial; escolha uma senha mais forte",
    );
  }
}

export async function hashPassword(password: string): Promise<string> {
  validatePasswordStrength(password);
  return argon2.hash(password, ARGON2_OPTIONS);
}

export async function verifyPassword(
  hash: string,
  password: string,
): Promise<boolean> {
  if (!hash || !password) return false;
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
}

let cachedDummyHash: Promise<string> | null = null;
/**
 * Used during login when an email does not exist so response timing stays
 * close to a real Argon2id verification (mitigating user enumeration).
 */
export async function verifyDummyPassword(password: string): Promise<void> {
  if (!cachedDummyHash) {
    cachedDummyHash = argon2.hash(
      "dummy-timing-equalization-password-meetstack",
      ARGON2_OPTIONS,
    );
  }
  const dummy = await cachedDummyHash;
  await verifyPassword(dummy, password);
}

export function generateSecureToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function timingSafeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}
