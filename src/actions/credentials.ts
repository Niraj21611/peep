"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import {
  createVaultSchema,
  encryptedCredentialSchema,
} from "@/lib/validations/credentials";
import {
  createCredentialVault,
  createEncryptedCredential,
  deleteEncryptedCredential,
  getEncryptedCredentialsByUserId,
  updateEncryptedCredential,
} from "@/lib/db/credentials";
import type { ActionResponse } from "@/types";
import type {
  CreateVaultInput,
  EncryptedCredentialInput,
  EncryptedCredentialRecord,
  VaultMetadata,
} from "@/types/credentials";

/**
 * Persist initial vault metadata (salt + encrypted verification token + KDF params).
 * Never receives the master password or derived encryption key.
 */
export async function initializeVaultAction(
  input: CreateVaultInput
): Promise<ActionResponse<VaultMetadata>> {
  try {
    const user = await requireUser();

    const validation = createVaultSchema.safeParse(input);
    if (!validation.success) {
      return {
        success: false,
        message: "Invalid vault initialization parameters.",
      };
    }

    const vault = await createCredentialVault(user.id, validation.data);
    revalidatePath("/credentials");

    return {
      success: true,
      message: "Credentials vault initialized securely.",
      data: vault,
    };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Failed to initialize credentials vault.",
    };
  }
}

/**
 * Fetch the latest encrypted credential envelopes for the authenticated user.
 */
export async function fetchEncryptedCredentialsAction(): Promise<
  ActionResponse<EncryptedCredentialRecord[]>
> {
  try {
    const user = await requireUser();
    const records = await getEncryptedCredentialsByUserId(user.id);
    return {
      success: true,
      data: records,
    };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Failed to retrieve encrypted credentials.",
    };
  }
}

/**
 * Store a client-side AES-256-GCM encrypted credential envelope.
 */
export async function createCredentialAction(
  input: EncryptedCredentialInput
): Promise<ActionResponse<EncryptedCredentialRecord>> {
  try {
    const user = await requireUser();

    const validation = encryptedCredentialSchema.safeParse(input);
    if (!validation.success) {
      return {
        success: false,
        message: "Invalid encrypted credential payload.",
      };
    }

    const record = await createEncryptedCredential(user.id, validation.data);
    revalidatePath("/credentials");

    return {
      success: true,
      message: "Credential encrypted and saved.",
      data: record,
    };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof Error ? error.message : "Failed to save credential.",
    };
  }
}

/**
 * Update an existing credential with freshly re-encrypted ciphertext and a new IV.
 */
export async function updateCredentialAction(
  id: string,
  input: EncryptedCredentialInput
): Promise<ActionResponse<EncryptedCredentialRecord>> {
  try {
    const user = await requireUser();

    if (!id || typeof id !== "string") {
      return {
        success: false,
        message: "Invalid credential identifier.",
      };
    }

    const validation = encryptedCredentialSchema.safeParse(input);
    if (!validation.success) {
      return {
        success: false,
        message: "Invalid encrypted credential payload.",
      };
    }

    const record = await updateEncryptedCredential(id, user.id, validation.data);
    revalidatePath("/credentials");

    return {
      success: true,
      message: "Credential re-encrypted and updated.",
      data: record,
    };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof Error ? error.message : "Failed to update credential.",
    };
  }
}

/**
 * Delete an encrypted credential record without requiring decryption.
 */
export async function deleteCredentialAction(
  id: string
): Promise<ActionResponse> {
  try {
    const user = await requireUser();

    if (!id || typeof id !== "string") {
      return {
        success: false,
        message: "Invalid credential identifier.",
      };
    }

    await deleteEncryptedCredential(id, user.id);
    revalidatePath("/credentials");

    return {
      success: true,
      message: "Credential deleted permanently.",
    };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof Error ? error.message : "Failed to delete credential.",
    };
  }
}

