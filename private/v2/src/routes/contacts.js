const { Router } = require('express');
const { requireAuth } = require('../middleware/auth');
const { getPool, getAlexiuzPool } = require('../db');
const nameResolver = require('../services/name-resolver');

const router = Router();

// GET /api/contacts — frequent recipients list
router.get('/', requireAuth, async (req, res) => {
  try {
    const db = getPool();
    const userId = req.user.userId;

    // Get unique conversation partners sorted by most recent message
    const [rows] = await db.execute(
      `SELECT
         CASE WHEN c.user_a_id = ? THEN c.user_b_id ELSE c.user_a_id END AS contact_id,
         CASE WHEN c.user_a_id = ? THEN c.user_b_handle ELSE c.user_a_handle END AS handle,
         c.last_message_at
       FROM conversations c
       WHERE c.user_a_id = ? OR c.user_b_id = ?
       ORDER BY c.last_message_at DESC
       LIMIT 20`,
      [userId, userId, userId, userId]
    );

    res.json({ contacts: rows });
  } catch (err) {
    console.error('[CONTACTS] list error:', err.message);
    res.status(500).json({ error: { message: 'Failed to list contacts.', code: 'INTERNAL' } });
  }
});

// GET /api/contacts/resolve/:handle — resolve a handle
router.get('/resolve/:handle', requireAuth, async (req, res) => {
  try {
    const db = getPool();
    const alexiuzDb = getAlexiuzPool();
    let handle = decodeURIComponent(req.params.handle).trim();

    if (!handle) {
      return res.status(400).json({ error: { message: 'Handle required.', code: 'BAD_REQUEST' } });
    }

    let result = { handle, userId: null, wallet: null, chain: null, verified: false };

    if (nameResolver.isDomainName(handle)) {
      // Blockchain domain
      const resolved = await nameResolver.resolve(handle);
      if (!resolved) {
        return res.status(404).json({ error: { message: `Could not resolve ${handle}.`, code: 'DOMAIN_NOT_FOUND' } });
      }

      result.chain = resolved.chain;
      result.wallet = resolved.address;

      // Check if this wallet is registered on Messingy
      const [settings] = await db.execute(
        'SELECT user_id, blockinity_verified FROM user_settings WHERE wallet_address = ?',
        [resolved.address]
      );
      if (settings.length) {
        result.userId = settings[0].user_id;
        result.verified = !!settings[0].blockinity_verified;
      }
    } else {
      // Alexiuz username
      const username = handle.startsWith('@') ? handle.slice(1) : handle;
      handle = '@' + username;
      result.handle = handle;

      const [users] = await alexiuzDb.execute(
        'SELECT id, username FROM users WHERE username = ?',
        [username]
      );
      if (!users.length) {
        return res.status(404).json({ error: { message: `User @${username} not found.`, code: 'USER_NOT_FOUND' } });
      }

      result.userId = users[0].id;

      // Fetch wallet info
      const [settings] = await db.execute(
        'SELECT wallet_address, wallet_chain, blockinity_verified FROM user_settings WHERE user_id = ?',
        [users[0].id]
      );
      if (settings.length) {
        result.wallet = settings[0].wallet_address;
        result.chain = settings[0].wallet_chain;
        result.verified = !!settings[0].blockinity_verified;
      }
    }

    res.json(result);
  } catch (err) {
    console.error('[CONTACTS] resolve error:', err.message);
    res.status(500).json({ error: { message: 'Failed to resolve handle.', code: 'INTERNAL' } });
  }
});

module.exports = router;
