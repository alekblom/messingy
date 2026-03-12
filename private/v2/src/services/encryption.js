const crypto = require('crypto');

/**
 * Generate a key derivation hint for a conversation.
 * Actual E2E encryption happens client-side — this just provides
 * a server-side nonce that both parties use in key derivation.
 */
function generateConversationNonce() {
  return crypto.randomBytes(32).toString('hex');
}

/**
 * Verify a SHA-256 hash matches expected format (64 hex chars).
 */
function isValidHash(hash) {
  return typeof hash === 'string' && /^[a-f0-9]{64}$/.test(hash);
}

module.exports = { generateConversationNonce, isValidHash };
