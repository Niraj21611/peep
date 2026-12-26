import { argon2id } from "hash-wasm";
import type { VaultKdfParams } from "@/types/credentials";
import { assertWebCrypto, generateRandomBytes, toArrayBuffer } from "./encoding";

export const SALT_BYTE_LENGTH = 32; // 256-bit random salt
export const KEY_BYTE_LENGTH = 32; // 256-bit AES-256 key

/**
 * OWASP-aligned Argon2id parameters for client-side WASM key derivation.
 * Stored per-vault so future unlocks always match the original parameters.
 */
export const DEFAULT_KDF_PARAMS: VaultKdfParams = {
  memorySize: 65536, // 64 MiB
  iterations: 3,
  parallelism: 1,
};

export function generateSalt(length: number = SALT_BYTE_LENGTH): Uint8Array<ArrayBuffer> {
  return generateRandomBytes(length);
}

/**
 * Derives raw 256-bit key bytes from the master password and salt via Argon2id.
 */
export async function deriveKeyBytes(
  masterPassword: string,
  salt: Uint8Array,
  params: VaultKdfParams = DEFAULT_KDF_PARAMS
): Promise<Uint8Array> {
  const passwordBytes = new TextEncoder().encode(masterPassword);
  try {
    return await argon2id({
      password: passwordBytes,
      salt,
      parallelism: params.parallelism,
      iterations: params.iterations,
      memorySize: params.memorySize,
      hashLength: KEY_BYTE_LENGTH,
      outputType: "binary",
    });
  } finally {
    passwordBytes.fill(0);
  }
}

/**
 * Imports raw 256-bit bytes as a non-extractable AES-256-GCM CryptoKey.
 */
export async function importAesGcmKey(rawKeyBytes: Uint8Array): Promise<CryptoKey> {
  const webCrypto = assertWebCrypto();
  if (rawKeyBytes.byteLength !== KEY_BYTE_LENGTH) {
    throw new Error("Encryption key must be exactly 256 bits (32 bytes).");
  }

  return webCrypto.subtle.importKey(
    "raw",
    toArrayBuffer(rawKeyBytes),
    { name: "AES-GCM", length: 256 },
    false, // non-extractable key stays inside Web Crypto subsystem
    ["encrypt", "decrypt"]
  );
}

/**
 * Derives a non-extractable AES-256-GCM CryptoKey from a master password using Argon2id,
 * wiping raw key bytes from JS memory immediately after import.
 */
export async function deriveEncryptionKey(
  masterPassword: string,
  salt: Uint8Array,
  params: VaultKdfParams = DEFAULT_KDF_PARAMS
): Promise<CryptoKey> {
  const rawKeyBytes = await deriveKeyBytes(masterPassword, salt, params);
  try {
    return await importAesGcmKey(rawKeyBytes);
  } finally {
    rawKeyBytes.fill(0);
  }
}

