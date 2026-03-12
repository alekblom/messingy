const { Router } = require('express');
const { requireAuth } = require('../middleware/auth');
const { getPool } = require('../db');
const { deductCredit } = require('../services/credit-client');
const { getBalance } = require('../services/blockinity-client');
const { isValidHash } = require('../services/encryption');
const config = require('../config');

const router = Router();

// GET /api/messages/:conversationId — paginated messages
router.get('/:conversationId', requireAuth, async (req, res) => {
  try {
    const db = getPool();
    const userId = req.user.userId;
    const convId = req.params.conversationId;
    const cursor = req.query.cursor || null;
    const limit = Math.min(parseInt(req.query.limit, 10) || 50, 100);

    // Verify user is part of conversation
    const [conv] = await db.execute(
      'SELECT id FROM conversations WHERE id = ? AND (user_a_id = ? OR user_b_id = ?)',
      [convId, userId, userId]
    );
    if (conv.length === 0) {
      return res.status(404).json({ error: { message: 'Conversation not found.', code: 'NOT_FOUND' } });
    }

    let query, params;
    if (cursor) {
      query = `SELECT * FROM messages WHERE conversation_id = ? AND id < ? ORDER BY id DESC LIMIT ?`;
      params = [convId, cursor, limit];
    } else {
      query = `SELECT * FROM messages WHERE conversation_id = ? ORDER BY id DESC LIMIT ?`;
      params = [convId, limit];
    }

    const [messages] = await db.execute(query, params);

    res.json({
      messages: messages.reverse(), // return oldest-first
      nextCursor: messages.length > 0 ? messages[0].id : null,
      hasMore: messages.length === limit,
    });
  } catch (err) {
    console.error('[MESSAGES] list error:', err.message);
    res.status(500).json({ error: { message: 'Failed to fetch messages.', code: 'INTERNAL' } });
  }
});

// POST /api/messages/:conversationId — send message
router.post('/:conversationId', requireAuth, async (req, res) => {
  try {
    const db = getPool();
    const userId = req.user.userId;
    const convId = req.params.conversationId;
    const { body_encrypted, body_hash, pvf_signature, paid_tx_hash, paid_chain, paid_amount } = req.body;

    if (!body_encrypted || !body_hash) {
      return res.status(400).json({ error: { message: 'body_encrypted and body_hash required.', code: 'BAD_REQUEST' } });
    }

    if (!isValidHash(body_hash)) {
      return res.status(400).json({ error: { message: 'Invalid body_hash format.', code: 'BAD_REQUEST' } });
    }

    // Verify user is part of conversation
    const [conv] = await db.execute(
      'SELECT * FROM conversations WHERE id = ? AND (user_a_id = ? OR user_b_id = ?)',
      [convId, userId, userId]
    );
    if (conv.length === 0) {
      return res.status(404).json({ error: { message: 'Conversation not found.', code: 'NOT_FOUND' } });
    }

    const c = conv[0];
    const receiverId = c.user_a_id === userId ? c.user_b_id : c.user_a_id;

    // Gate check 1: Sender must have verified wallet
    const [senderSettings] = await db.execute(
      'SELECT blockinity_verified, wallet_address, wallet_chain FROM user_settings WHERE user_id = ?',
      [userId]
    );
    if (!senderSettings.length || !senderSettings[0].blockinity_verified) {
      return res.status(403).json({ error: { message: 'You must verify your wallet before messaging.', code: 'WALLET_REQUIRED' } });
    }

    // Gate check 2: Receiver's min balance threshold
    const [receiverSettings] = await db.execute(
      'SELECT * FROM user_settings WHERE user_id = ?',
      [receiverId]
    );
    if (receiverSettings.length && receiverSettings[0].min_balance_chain && receiverSettings[0].min_balance_amount) {
      const rs = receiverSettings[0];
      const senderBalance = await getBalance(
        rs.min_balance_chain,
        senderSettings[0].wallet_address,
        rs.min_balance_token
      );
      if (senderBalance < parseFloat(rs.min_balance_amount)) {
        return res.status(403).json({
          error: {
            message: `Recipient requires minimum ${rs.min_balance_amount} on ${rs.min_balance_chain}.`,
            code: 'BALANCE_THRESHOLD',
            required: { chain: rs.min_balance_chain, amount: rs.min_balance_amount, token: rs.min_balance_token },
          },
        });
      }
    }

    // Gate check 3: Paid DM requirement
    if (receiverSettings.length && receiverSettings[0].paid_dm_amount && parseFloat(receiverSettings[0].paid_dm_amount) > 0) {
      if (!paid_tx_hash) {
        return res.status(402).json({
          error: {
            message: `Recipient requires payment of ${receiverSettings[0].paid_dm_amount} on ${receiverSettings[0].paid_dm_chain}.`,
            code: 'PAID_DM_REQUIRED',
            required: {
              chain: receiverSettings[0].paid_dm_chain,
              amount: receiverSettings[0].paid_dm_amount,
              wallet: receiverSettings[0].paid_dm_wallet,
            },
          },
        });
      }
    }

    // Gate check 4: Deduct 1¢ credit via Buidlings
    try {
      const token = req.headers.authorization.slice(7);
      await deductCredit(token, 'messingy_message');
    } catch (err) {
      if (err.code === 'INSUFFICIENT_CREDITS') {
        return res.status(402).json({
          error: {
            message: err.message,
            code: 'INSUFFICIENT_CREDITS',
            buyCreditsUrl: err.buyCreditsUrl,
          },
        });
      }
      throw err;
    }

    // Gate check 5: Daily rate limit
    const [countRows] = await db.execute(
      `SELECT COUNT(*) AS cnt FROM messages WHERE sender_id = ? AND created_at > DATE_SUB(NOW(), INTERVAL 1 DAY)`,
      [userId]
    );
    if (countRows[0].cnt >= config.dailyMessageLimit) {
      return res.status(429).json({ error: { message: 'Daily message limit reached.', code: 'RATE_LIMIT' } });
    }

    // Store message
    const [result] = await db.execute(
      `INSERT INTO messages (conversation_id, sender_id, body_encrypted, body_hash, pvf_signature, paid_amount, paid_chain, paid_tx_hash)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [convId, userId, body_encrypted, body_hash, pvf_signature || null, paid_amount || null, paid_chain || null, paid_tx_hash || null]
    );

    // Update conversation last_message_at
    await db.execute(
      'UPDATE conversations SET last_message_at = NOW() WHERE id = ?',
      [convId]
    );

    const [msg] = await db.execute('SELECT * FROM messages WHERE id = ?', [result.insertId]);

    res.status(201).json({ message: msg[0] });
  } catch (err) {
    console.error('[MESSAGES] send error:', err.message);
    res.status(500).json({ error: { message: 'Failed to send message.', code: 'INTERNAL' } });
  }
});

module.exports = router;
