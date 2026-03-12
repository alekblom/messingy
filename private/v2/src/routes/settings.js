const { Router } = require('express');
const { requireAuth } = require('../middleware/auth');
const { getPool } = require('../db');

const router = Router();

const VALID_CHAINS = ['sui', 'solana', 'ethereum', 'polygon', 'base'];

// GET /api/settings — current user settings
router.get('/', requireAuth, async (req, res) => {
  try {
    const db = getPool();
    const [rows] = await db.execute(
      'SELECT * FROM user_settings WHERE user_id = ?',
      [req.user.userId]
    );

    if (rows.length === 0) {
      // Create default row
      await db.execute('INSERT IGNORE INTO user_settings (user_id) VALUES (?)', [req.user.userId]);
      const [fresh] = await db.execute('SELECT * FROM user_settings WHERE user_id = ?', [req.user.userId]);
      return res.json({ settings: fresh[0] || null });
    }

    res.json({ settings: rows[0] });
  } catch (err) {
    console.error('[SETTINGS] get error:', err.message);
    res.status(500).json({ error: { message: 'Failed to fetch settings.', code: 'INTERNAL' } });
  }
});

// PUT /api/settings — update anti-spam thresholds + paid DM config
router.put('/', requireAuth, async (req, res) => {
  try {
    const db = getPool();
    const {
      min_balance_chain, min_balance_amount, min_balance_token,
      paid_dm_chain, paid_dm_amount, paid_dm_wallet,
    } = req.body;

    // Validate chains
    if (min_balance_chain && !VALID_CHAINS.includes(min_balance_chain)) {
      return res.status(400).json({ error: { message: 'Invalid min_balance_chain.', code: 'BAD_REQUEST' } });
    }
    if (paid_dm_chain && !VALID_CHAINS.includes(paid_dm_chain)) {
      return res.status(400).json({ error: { message: 'Invalid paid_dm_chain.', code: 'BAD_REQUEST' } });
    }

    // Validate amounts
    if (min_balance_amount !== undefined && min_balance_amount !== null) {
      const amt = parseFloat(min_balance_amount);
      if (isNaN(amt) || amt < 0) {
        return res.status(400).json({ error: { message: 'Invalid min_balance_amount.', code: 'BAD_REQUEST' } });
      }
    }
    if (paid_dm_amount !== undefined && paid_dm_amount !== null) {
      const amt = parseFloat(paid_dm_amount);
      if (isNaN(amt) || amt < 0) {
        return res.status(400).json({ error: { message: 'Invalid paid_dm_amount.', code: 'BAD_REQUEST' } });
      }
    }

    await db.execute(
      `UPDATE user_settings SET
         min_balance_chain = ?, min_balance_amount = ?, min_balance_token = ?,
         paid_dm_chain = ?, paid_dm_amount = ?, paid_dm_wallet = ?
       WHERE user_id = ?`,
      [
        min_balance_chain || null,
        min_balance_amount !== undefined && min_balance_amount !== null ? parseFloat(min_balance_amount) : null,
        min_balance_token || null,
        paid_dm_chain || null,
        paid_dm_amount !== undefined && paid_dm_amount !== null ? parseFloat(paid_dm_amount) : null,
        paid_dm_wallet || null,
        req.user.userId,
      ]
    );

    const [updated] = await db.execute('SELECT * FROM user_settings WHERE user_id = ?', [req.user.userId]);
    res.json({ settings: updated[0] });
  } catch (err) {
    console.error('[SETTINGS] update error:', err.message);
    res.status(500).json({ error: { message: 'Failed to update settings.', code: 'INTERNAL' } });
  }
});

module.exports = router;
