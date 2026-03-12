/**
 * Client-side E2E encryption using Web Crypto API.
 * MVP approach: AES-GCM with a shared key derived from a conversation secret.
 * Full Signal-style protocol can come later.
 */

const ALGO = 'AES-GCM';
const KEY_LENGTH = 256;

/**
 * Derive an AES key from a shared secret string (e.g. conversation ID + wallet signatures).
 */
async function deriveKey(sharedSecret) {
  const rawKey = await crypto.subtle.digest('SHA-256',
    new TextEncoder().encode(sharedSecret)
  );
  return crypto.subtle.importKey('raw', rawKey, { name: ALGO }, false, ['encrypt', 'decrypt']);
}

/**
 * Encrypt a plaintext message. Returns base64(iv:ciphertext).
 */
export async function encrypt(plaintext, sharedSecret) {
  const key = await deriveKey(sharedSecret);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(plaintext);

  const ciphertext = await crypto.subtle.encrypt(
    { name: ALGO, iv },
    key,
    encoded
  );

  // Combine IV + ciphertext and base64 encode
  const combined = new Uint8Array(iv.length + ciphertext.byteLength);
  combined.set(iv);
  combined.set(new Uint8Array(ciphertext), iv.length);

  return btoa(String.fromCharCode(...combined));
}

/**
 * Decrypt a message. Input is base64(iv:ciphertext).
 */
export async function decrypt(encrypted, sharedSecret) {
  const key = await deriveKey(sharedSecret);
  const combined = Uint8Array.from(atob(encrypted), c => c.charCodeAt(0));

  const iv = combined.slice(0, 12);
  const ciphertext = combined.slice(12);

  const plainBuffer = await crypto.subtle.decrypt(
    { name: ALGO, iv },
    key,
    ciphertext
  );

  return new TextDecoder().decode(plainBuffer);
}

/**
 * Generate a conversation shared secret from both user IDs.
 * This is the MVP approach — a real protocol would use ECDH key exchange.
 */
export function makeSharedSecret(conversationId, myUserId, otherUserId) {
  const ids = [myUserId, otherUserId].sort((a, b) => a - b);
  return `messingy:v1:${conversationId}:${ids[0]}:${ids[1]}`;
}
