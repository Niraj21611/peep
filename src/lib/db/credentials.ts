import { prisma } from "./prisma";
import type {
  CreateVaultInput,
  EncryptedCredentialInput,
} from "@/types/credentials";

/**
 * Retrieve the user's vault metadata (salt, verification ciphertext, KDF params).
 * Returns null if the user has not initialized their vault yet.
 */
export async function getCredentialVaultByUserId(userId: string) {
  return prisma.credentialVault.findUnique({
    where: { userId },
  });
}

/**
 * Initialize a new credential vault for a user.
 * Fails if a vault already exists to prevent accidental salt overwrite.
 */
export async function createCredentialVault(
  userId: string,
  input: CreateVaultInput
) {
  const existing = await prisma.credentialVault.findUnique({
    where: { userId },
    select: { id: true },
  });

  if (existing) {
    throw new Error("A credentials vault is already initialized for this account.");
  }

  return prisma.credentialVault.create({
    data: {
      userId,
      salt: input.salt,
      verificationData: input.verificationData,
      verificationIv: input.verificationIv,
      algorithm: input.algorithm,
      version: input.version,
      kdfMemorySize: input.kdfMemorySize,
      kdfIterations: input.kdfIterations,
      kdfParallelism: input.kdfParallelism,
    },
  });
}

/**
 * Retrieve all encrypted credential records belonging to a user.
 */
export async function getEncryptedCredentialsByUserId(userId: string) {
  return prisma.credential.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
  });
}

/**
 * Store a newly encrypted credential record.
 */
export async function createEncryptedCredential(
  userId: string,
  input: EncryptedCredentialInput
) {
  return prisma.credential.create({
    data: {
      userId,
      encryptedData: input.encryptedData,
      iv: input.iv,
    },
  });
}

/**
 * Replace the ciphertext and IV of an existing credential record owned by the user.
 */
export async function updateEncryptedCredential(
  id: string,
  userId: string,
  input: EncryptedCredentialInput
) {
  const existing = await prisma.credential.findFirst({
    where: { id, userId },
    select: { id: true },
  });

  if (!existing) {
    throw new Error("Credential not found or unauthorized access.");
  }

  return prisma.credential.update({
    where: { id },
    data: {
      encryptedData: input.encryptedData,
      iv: input.iv,
    },
  });
}

/**
 * Delete an encrypted credential record owned by the user without decrypting it.
 */
export async function deleteEncryptedCredential(id: string, userId: string) {
  const existing = await prisma.credential.findFirst({
    where: { id, userId },
    select: { id: true },
  });

  if (!existing) {
    throw new Error("Credential not found or unauthorized access.");
  }

  return prisma.credential.delete({
    where: { id },
  });
}

