export const CREDENTIAL_CATEGORIES = [
  "Banking",
  "Credit Card",
  "Investment",
  "Insurance",
  "Other",
] as const;

export type CredentialCategory = (typeof CREDENTIAL_CATEGORIES)[number];

/**
 * Plaintext credential structure that exists ONLY in browser memory while unlocked.
 * Never persisted or transmitted in plaintext.
 */
export interface CredentialPayload {
  bankName: string;
  category: CredentialCategory;
  username: string;
  password: string;
  url?: string;
  notes?: string;
}

/**
 * Encrypted credential envelope stored in MongoDB and sent over the network.
 */
export interface EncryptedCredentialRecord {
  id: string;
  userId: string;
  encryptedData: string;
  iv: string;
  createdAt: Date | string;
  updatedAt: Date | string;
}

/**
 * Decrypted credential combined with its record metadata for UI display while unlocked.
 */
export interface DecryptedCredential {
  id: string;
  userId: string;
  createdAt: Date | string;
  updatedAt: Date | string;
  data: CredentialPayload;
}

/**
 * Vault key-derivation parameters persisted alongside the encrypted verification value.
 */
export interface VaultKdfParams {
  memorySize: number;
  iterations: number;
  parallelism: number;
}

/**
 * Vault metadata returned to the client for initialization check and Argon2id key derivation.
 * Contains NO master password and NO derived key.
 */
export interface VaultMetadata {
  id: string;
  userId: string;
  salt: string;
  verificationData: string;
  verificationIv: string;
  algorithm: string;
  version: number;
  kdfMemorySize: number;
  kdfIterations: number;
  kdfParallelism: number;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface CreateVaultInput {
  salt: string;
  verificationData: string;
  verificationIv: string;
  algorithm: string;
  version: number;
  kdfMemorySize: number;
  kdfIterations: number;
  kdfParallelism: number;
}

export interface EncryptedCredentialInput {
  encryptedData: string;
  iv: string;
}

