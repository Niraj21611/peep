import {
  CREDENTIAL_CATEGORIES,
  type CreateVaultInput,
  type CredentialCategory,
  type CredentialPayload,
  type DecryptedCredential,
  type EncryptedCredentialInput,
  type EncryptedCredentialRecord,
  type VaultMetadata,
} from "@/types/credentials";
import { base64ToBytes, bytesToBase64, generateRandomBytes } from "./encoding";
import { DEFAULT_KDF_PARAMS, deriveEncryptionKey, generateSalt } from "./keyDerivation";
import { encryptJson, encryptString } from "./encryption";
import { VaultDecryptionError, decryptJson, decryptString } from "./decryption";

export const VAULT_ALGORITHM = "argon2id-aes-256-gcm";
export const VAULT_VERSION = 1;
const VAULT_VERIFICATION_TOKEN = "FINANCE_TRACKER_CREDENTIAL_VAULT_V1";

export const VAULT_AUTO_LOCK_MS = 5 * 60_000; // 5 minutes strictly

const VALID_CATEGORIES = new Set<string>(CREDENTIAL_CATEGORIES);

/**
 * Initializes vault metadata for a brand-new user vault.
 * Generates a unique random salt, derives the Argon2id AES-256-GCM key,
 * and encrypts a verification token with a fresh 12-byte IV.
 *
 * Returns the live non-extractable CryptoKey so the user starts unlocked immediately,
 * plus the metadata object safe to persist in the database.
 */
export async function createVault(masterPassword: string): Promise<{
  key: CryptoKey;
  vaultInput: CreateVaultInput;
}> {
  const saltBytes = generateSalt();
  const key = await deriveEncryptionKey(masterPassword, saltBytes, DEFAULT_KDF_PARAMS);
  const verification = await encryptString(VAULT_VERIFICATION_TOKEN, key);

  return {
    key,
    vaultInput: {
      salt: bytesToBase64(saltBytes),
      verificationData: verification.encryptedData,
      verificationIv: verification.iv,
      algorithm: VAULT_ALGORITHM,
      version: VAULT_VERSION,
      kdfMemorySize: DEFAULT_KDF_PARAMS.memorySize,
      kdfIterations: DEFAULT_KDF_PARAMS.iterations,
      kdfParallelism: DEFAULT_KDF_PARAMS.parallelism,
    },
  };
}

/**
 * Unlocks an existing vault by re-deriving the AES-256-GCM key from the stored salt
 * and verifying via authenticated decryption of the stored verification token.
 * Never performs a plaintext password comparison.
 */
export async function unlockVault(
  masterPassword: string,
  metadata: VaultMetadata
): Promise<CryptoKey> {
  if (metadata.algorithm !== VAULT_ALGORITHM) {
    throw new Error("Unsupported vault encryption algorithm.");
  }

  let saltBytes: Uint8Array<ArrayBuffer>;
  try {
    saltBytes = base64ToBytes(metadata.salt);
  } catch {
    throw new Error("Stored vault salt is corrupted.");
  }

  const key = await deriveEncryptionKey(masterPassword, saltBytes, {
    memorySize: metadata.kdfMemorySize,
    iterations: metadata.kdfIterations,
    parallelism: metadata.kdfParallelism,
  });

  try {
    const decryptedToken = await decryptString(
      metadata.verificationData,
      metadata.verificationIv,
      key
    );
    if (decryptedToken !== VAULT_VERIFICATION_TOKEN) {
      throw new Error("Incorrect master password.");
    }
    return key;
  } catch (error) {
    if (error instanceof VaultDecryptionError && error.code === "AUTH_FAILED") {
      throw new Error("Incorrect master password.");
    }
    throw error;
  }
}

/**
 * Encrypts a complete credential payload with a fresh random 12-byte IV.
 */
export async function encryptCredential(
  payload: CredentialPayload,
  key: CryptoKey
): Promise<EncryptedCredentialInput> {
  const normalized: CredentialPayload = {
    bankName: payload.bankName.trim(),
    category: VALID_CATEGORIES.has(payload.category) ? payload.category : "Other",
    username: payload.username.trim(),
    password: payload.password,
    url: payload.url?.trim() || undefined,
    notes: payload.notes?.trim() || undefined,
  };

  return encryptJson(normalized, key);
}

function normalizeDecryptedPayload(raw: unknown): CredentialPayload {
  if (!raw || typeof raw !== "object") {
    throw new VaultDecryptionError(
      "Decrypted credential has an unexpected format.",
      "CORRUPTED_DATA"
    );
  }

  const record = raw as Record<string, unknown>;
  const bankName = typeof record.bankName === "string" ? record.bankName : "";
  const username = typeof record.username === "string" ? record.username : "";
  const password = typeof record.password === "string" ? record.password : "";
  const rawCategory = typeof record.category === "string" ? record.category : "Other";
  const category: CredentialCategory = VALID_CATEGORIES.has(rawCategory)
    ? (rawCategory as CredentialCategory)
    : "Other";
  const url = typeof record.url === "string" && record.url.trim() ? record.url.trim() : undefined;
  const notes =
    typeof record.notes === "string" && record.notes.trim() ? record.notes.trim() : undefined;

  if (!bankName && !username && !password) {
    throw new VaultDecryptionError(
      "Decrypted credential is missing required fields.",
      "CORRUPTED_DATA"
    );
  }

  return { bankName, category, username, password, url, notes };
}

/**
 * Decrypts a single stored encrypted credential record into browser memory.
 */
export async function decryptCredential(
  record: EncryptedCredentialRecord,
  key: CryptoKey
): Promise<DecryptedCredential> {
  const raw = await decryptJson<unknown>(record.encryptedData, record.iv, key);
  const data = normalizeDecryptedPayload(raw);

  return {
    id: record.id,
    userId: record.userId,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    data,
  };
}

/**
 * Decrypts all credential records, isolating any corrupted individual entry
 * so valid entries remain accessible with an accurate count of failures.
 */
export async function decryptAllCredentials(
  records: EncryptedCredentialRecord[],
  key: CryptoKey
): Promise<{
  decrypted: DecryptedCredential[];
  corruptedIds: string[];
}> {
  const decrypted: DecryptedCredential[] = [];
  const corruptedIds: string[] = [];

  for (const record of records) {
    try {
      const item = await decryptCredential(record, key);
      decrypted.push(item);
    } catch {
      corruptedIds.push(record.id);
    }
  }

  decrypted.sort((a, b) => a.data.bankName.localeCompare(b.data.bankName));

  return { decrypted, corruptedIds };
}

/**
 * Validates that a user-supplied URL uses strictly http:// or https://
 * to prevent javascript: or data: XSS vectors when rendering links.
 */
export function getSafeExternalUrl(rawUrl?: string): string | null {
  if (!rawUrl || !rawUrl.trim()) return null;
  const trimmed = rawUrl.trim();
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Generates a cryptographically secure random password using rejection sampling
 * to eliminate modulo bias.
 */
export function generateStrongPassword(length = 20): string {
  const charset =
    "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*_-+=";
  const maxValid = 256 - (256 % charset.length);
  const chars: string[] = [];

  while (chars.length < length) {
    const bytes = generateRandomBytes(length - chars.length + 8);
    for (const byte of bytes) {
      if (byte < maxValid && chars.length < length) {
        chars.push(charset.charAt(byte % charset.length));
      }
    }
  }

  return chars.join("");
}

/**
 * Basic client-side passphrase strength assessment for first-time vault creation.
 */
export function evaluatePassphraseStrength(password: string): {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
} {
  if (!password) return { score: 0, label: "" };

  let points = 0;
  if (password.length >= 10) points += 1;
  if (password.length >= 14) points += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) points += 1;
  if (/\d/.test(password)) points += 1;
  if (/[^A-Za-z0-9]/.test(password)) points += 1;

  if (password.length < 8) return { score: 1, label: "Too short" };
  if (points <= 2) return { score: 1, label: "Weak" };
  if (points === 3) return { score: 2, label: "Fair" };
  if (points === 4) return { score: 3, label: "Strong" };
  return { score: 4, label: "Very strong" };
}

