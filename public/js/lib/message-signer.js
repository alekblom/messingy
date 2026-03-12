/**
 * Client-side message hashing + wallet signing for Provifier verification.
 * Uses browser-native crypto.subtle for SHA-256.
 */

import * as wallet from './wallet.js';

const DOMAIN_PREFIX = 'provifier:v1:messingy:message:';

export async function hashMessage(plaintext) {
  const data = new TextEncoder().encode(DOMAIN_PREFIX + plaintext);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = new Uint8Array(hashBuffer);
  return Array.from(hashArray).map(b => b.toString(16).padStart(2, '0')).join('');
}

export async function signMessageContent(plaintext) {
  if (!wallet.isConnected()) return null;

  try {
    const hash = await hashMessage(plaintext);
    const messageBytes = new TextEncoder().encode(hash);
    const signature = await wallet.signMessage(messageBytes);
    return { hash, signature };
  } catch (err) {
    console.warn('[MSG-SIGNER] Sign failed:', err.message);
    return null;
  }
}
