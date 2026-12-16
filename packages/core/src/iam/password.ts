import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import argon2 from "argon2";

const TRIVIAL_PASSWORDS = new Set([
  "123456789012",
  "password1234", // gitleaks:allow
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

export function normalizeUsername(username: string): string {
  return username.trim().toLowerCase();
}

export function isValidUsername(username: string): boolean {
  return /^[a-z0-9][a-z0-9._-]{2,31}$/.test(normalizeUsername(username));
}

export function deriveUsernameBase(nameOrEmail: string): string {
  const source = nameOrEmail.includes("@")
    ? (nameOrEmail.split("@")[0] ?? nameOrEmail)
    : nameOrEmail;
  const normalized = source
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, ".");
  let start = 0;
  let end = normalized.length;
  while (start < end && "._-".includes(normalized[start]!)) start++;
  while (end > start && "._-".includes(normalized[end - 1]!)) end--;
  const ascii = normalized.slice(start, end).replace(/\.{2,}/g, ".");
  const base =
    ascii.length >= 3
      ? ascii.slice(0, 32)
      : `${ascii || "user"}`.padEnd(3, "0");
  return /^[a-z0-9]/.test(base) ? base : `u${base}`.slice(0, 32);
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
