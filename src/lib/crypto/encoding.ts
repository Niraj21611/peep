/**
 * Safe encoding & randomness helpers for browser Web Crypto operations.
 */

export function assertWebCrypto(): Crypto {
  if (
    typeof globalThis.crypto === "undefined" ||
    typeof globalThis.crypto.subtle === "undefined" ||
    typeof globalThis.crypto.getRandomValues !== "function"
  ) {
    throw new Error(
      "Web Crypto API is unavailable in this browser context. Please use HTTPS or localhost."
    );
  }
  return globalThis.crypto;
}

export function generateRandomBytes(length: number): Uint8Array<ArrayBuffer> {
  const webCrypto = assertWebCrypto();
  const buffer = new ArrayBuffer(length);
  const bytes = new Uint8Array(buffer);
  webCrypto.getRandomValues(bytes);
  return bytes;
}

export function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return buffer;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  if (!base64 || typeof base64 !== "string") {
    throw new Error("Invalid base64 input.");
  }
  const binary = atob(base64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

