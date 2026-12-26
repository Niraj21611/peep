import { assertWebCrypto, base64ToBytes } from "./encoding";
import { AES_GCM_IV_LENGTH } from "./encryption";

export class VaultDecryptionError extends Error {
  public readonly code: "AUTH_FAILED" | "INVALID_FORMAT" | "CORRUPTED_DATA";

  constructor(
    message: string,
    code: "AUTH_FAILED" | "INVALID_FORMAT" | "CORRUPTED_DATA" = "AUTH_FAILED"
  ) {
    super(message);
    this.name = "VaultDecryptionError";
    this.code = code;
  }
}

/**
 * Decrypts base64-encoded AES-256-GCM ciphertext using the provided IV and CryptoKey.
 */
export async function decryptBytes(
  encryptedDataBase64: string,
  ivBase64: string,
  key: CryptoKey
): Promise<Uint8Array> {
  const webCrypto = assertWebCrypto();

  let ciphertextBytes: Uint8Array<ArrayBuffer>;
  let ivBytes: Uint8Array<ArrayBuffer>;

  try {
    ciphertextBytes = base64ToBytes(encryptedDataBase64);
    ivBytes = base64ToBytes(ivBase64);
  } catch {
    throw new VaultDecryptionError(
      "Stored encrypted data is malformed.",
      "INVALID_FORMAT"
    );
  }

  if (ivBytes.byteLength !== AES_GCM_IV_LENGTH) {
    throw new VaultDecryptionError(
      "Stored initialization vector has an invalid length.",
      "INVALID_FORMAT"
    );
  }

  try {
    const plaintextBuffer = await webCrypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: ivBytes,
        tagLength: 128,
      },
      key,
      ciphertextBytes
    );
    return new Uint8Array(plaintextBuffer);
  } catch {
    throw new VaultDecryptionError(
      "Authentication failed. Incorrect master password or corrupted ciphertext.",
      "AUTH_FAILED"
    );
  }
}

/**
 * Decrypts a UTF-8 string using AES-256-GCM authenticated decryption.
 */
export async function decryptString(
  encryptedDataBase64: string,
  ivBase64: string,
  key: CryptoKey
): Promise<string> {
  const plaintextBytes = await decryptBytes(encryptedDataBase64, ivBase64, key);
  try {
    return new TextDecoder().decode(plaintextBytes);
  } finally {
    plaintextBytes.fill(0);
  }
}

/**
 * Decrypts and parses JSON data using AES-256-GCM authenticated decryption.
 */
export async function decryptJson<T>(
  encryptedDataBase64: string,
  ivBase64: string,
  key: CryptoKey
): Promise<T> {
  const plaintext = await decryptString(encryptedDataBase64, ivBase64, key);
  try {
    return JSON.parse(plaintext) as T;
  } catch {
    throw new VaultDecryptionError(
      "Decrypted credential payload is corrupted.",
      "CORRUPTED_DATA"
    );
  }
}

