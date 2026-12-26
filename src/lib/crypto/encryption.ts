import { assertWebCrypto, bytesToBase64, generateRandomBytes, toArrayBuffer } from "./encoding";

export const AES_GCM_IV_LENGTH = 12; // 96-bit IV recommended for AES-GCM

export interface EncryptedPayload {
  encryptedData: string;
  iv: string;
}

/**
 * Generates a fresh cryptographically secure 12-byte IV.
 * Must be called uniquely for every single encryption operation.
 */
export function generateIv(): Uint8Array<ArrayBuffer> {
  return generateRandomBytes(AES_GCM_IV_LENGTH);
}

/**
 * Encrypts raw bytes using AES-256-GCM with a freshly generated 12-byte IV.
 */
export async function encryptBytes(
  plaintextBytes: Uint8Array,
  key: CryptoKey
): Promise<EncryptedPayload> {
  const webCrypto = assertWebCrypto();
  const iv = generateIv();

  const ciphertextBuffer = await webCrypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv,
      tagLength: 128,
    },
    key,
    toArrayBuffer(plaintextBytes)
  );

  return {
    encryptedData: bytesToBase64(new Uint8Array(ciphertextBuffer)),
    iv: bytesToBase64(iv),
  };
}

/**
 * Encrypts a UTF-8 string using AES-256-GCM with a freshly generated 12-byte IV.
 */
export async function encryptString(
  plaintext: string,
  key: CryptoKey
): Promise<EncryptedPayload> {
  const encoder = new TextEncoder();
  const plaintextBytes = encoder.encode(plaintext);
  try {
    return await encryptBytes(plaintextBytes, key);
  } finally {
    plaintextBytes.fill(0);
  }
}

/**
 * Serializes and encrypts any JSON-serializable object using AES-256-GCM.
 */
export async function encryptJson<T>(
  data: T,
  key: CryptoKey
): Promise<EncryptedPayload> {
  return encryptString(JSON.stringify(data), key);
}

