import { z } from "zod";
import { CREDENTIAL_CATEGORIES } from "@/types/credentials";

const base64Regex = /^[A-Za-z0-9+/]+={0,2}$/;

/**
 * Server-side validation for vault initialization metadata.
 * Accepts only salt, encrypted verification value, IV, and KDF parameters.
 */
export const createVaultSchema = z.object({
  salt: z
    .string()
    .min(16, "Invalid salt length")
    .max(256, "Salt is too long")
    .regex(base64Regex, "Salt must be valid base64"),
  verificationData: z
    .string()
    .min(16, "Invalid verification ciphertext")
    .max(1024, "Verification ciphertext is too long")
    .regex(base64Regex, "Verification data must be valid base64"),
  verificationIv: z
    .string()
    .length(16, "Verification IV must encode exactly 12 bytes")
    .regex(base64Regex, "Verification IV must be valid base64"),
  algorithm: z.literal("argon2id-aes-256-gcm"),
  version: z.number().int().min(1).max(10),
  kdfMemorySize: z.number().int().min(16384).max(262144),
  kdfIterations: z.number().int().min(1).max(20),
  kdfParallelism: z.number().int().min(1).max(8),
});

/**
 * Server-side validation for encrypted credential envelopes.
 * Plaintext credential fields are never accepted by server actions.
 */
export const encryptedCredentialSchema = z.object({
  encryptedData: z
    .string()
    .min(16, "Encrypted data is invalid")
    .max(65536, "Encrypted credential exceeds maximum allowed size")
    .regex(base64Regex, "Encrypted data must be valid base64"),
  iv: z
    .string()
    .length(16, "IV must encode exactly 12 bytes")
    .regex(base64Regex, "IV must be valid base64"),
});

/**
 * Client-side form validation run BEFORE encryption in the browser.
 */
export const credentialFormSchema = z.object({
  bankName: z
    .string()
    .trim()
    .min(1, "Bank / Institution name is required")
    .max(120, "Name must be 120 characters or fewer"),
  category: z.enum(CREDENTIAL_CATEGORIES),
  username: z
    .string()
    .trim()
    .min(1, "User ID / Username is required")
    .max(200, "Username must be 200 characters or fewer"),
  password: z
    .string()
    .min(1, "Password is required")
    .max(500, "Password must be 500 characters or fewer"),
  url: z
    .string()
    .trim()
    .max(500, "URL must be 500 characters or fewer")
    .optional()
    .or(z.literal(""))
    .refine(
      (value) => {
        if (!value) return true;
        const candidate = /^https?:\/\//i.test(value) ? value : `https://${value}`;
        try {
          const parsed = new URL(candidate);
          return parsed.protocol === "http:" || parsed.protocol === "https:";
        } catch {
          return false;
        }
      },
      { message: "Please enter a valid http(s) website URL" }
    ),
  notes: z
    .string()
    .trim()
    .max(2000, "Notes must be 2000 characters or fewer")
    .optional()
    .or(z.literal("")),
});

