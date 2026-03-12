const { Router } = require('express');
const { requireAuth } = require('../middleware/auth');
const { getPool, getAlexiuzPool } = require('../db');
const nameResolver = require('../services/name-resolver');

const router = Router();

// GET /api/conversations — list user's conversations
router.get('/', requireAuth, async (req, res) => {
  try {
    const db = getPool();
    const userId = req.user.userId;

    const [rows] = await db.execute(
      `SELECT c.*,
        (SELECT m.body_encrypted FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_message_preview,
        (SELECT m.sender_id FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_sender_id
       FROM conversations c
       WHERE c.user_a_id = ? OR c.user_b_id = ?
       ORDER BY c.last_message_at DESC
       LIMIT 50`,
      [userId, userId]
    );

    const conversations = rows.map(c => {
      const isUserA = c.user_a_id === userId;
      return {
        id: c.id,
        otherUserId: isUserA ? c.user_b_id : c.user_a_id,
        otherHandle: isUserA ? c.user_b_handle : c.user_a_handle,
        myHandle: isUserA ? c.user_a_handle : c.user_b_handle,
        lastMessageAt: c.last_message_at,
        lastMessagePreview: c.last_message_preview || null,
        lastSenderId: c.last_sender_id || null,
        createdAt: c.created_at,
      };
    });

    res.json({ conversations });
  } catch (err) {
    console.error('[CONVERSATIONS] list error:', err.message);
    res.status(500).json({ error: { message: 'Failed to list conversations.', code: 'INTERNAL' } });
  }
});

// POST /api/conversations — start new conversation
router.post('/', requireAuth, async (req, res) => {
  try {
    const db = getPool();
    const alexiuzDb = getAlexiuzPool();
    const userId = req.user.userId;
    let { recipient } = req.body;

    if (!recipient || typeof recipient !== 'string') {
      return res.status(400).json({ error: { message: 'Recipient required.', code: 'BAD_REQUEST' } });
    }
    recipient = recipient.trim();

    // Check sender has verified wallet
    const [senderSettings] = await db.execute(
      'SELECT blockinity_verified, wallet_address FROM user_settings WHERE user_id = ?',
      [userId]
    );
    if (!senderSettings.length || !senderSettings[0].blockinity_verified) {
      return res.status(403).json({ error: { message: 'You must verify your wallet before messaging.', code: 'WALLET_REQUIRED' } });
    }

    let recipientUserId = null;
    let recipientHandle = recipient;
    let senderHandle = null;

    // Resolve sender handle
    const [senderUser] = await alexiuzDb.execute(
      'SELECT username FROM users WHERE id = ?', [userId]
    );
    senderHandle = senderUser.length ? '@' + senderUser[0].username : String(userId);

    // Resolve recipient
    if (nameResolver.isDomainName(recipient)) {
      // Blockchain domain — resolve to wallet address, then find user by wallet
      const resolved = await nameResolver.resolve(recipient);
      if (!resolved) {
        return res.status(404).json({ error: { message: `Could not resolve ${recipient}.`, code: 'DOMAIN_NOT_FOUND' } });
      }

      const [recipientByWallet] = await db.execute(
        'SELECT user_id FROM user_settings WHERE wallet_address = ? AND blockinity_verified = 1',
        [resolved.address]
      );
      if (!recipientByWallet.length) {
        return res.status(404).json({ error: { message: 'Recipient wallet not registered on Messingy.', code: 'RECIPIENT_NOT_FOUND' } });
      }
      recipientUserId = recipientByWallet[0].user_id;
      recipientHandle = recipient;
    } else {
      // Alexiuz username (strip leading @)
      const username = recipient.startsWith('@') ? recipient.slice(1) : recipient;
      const [recipientUser] = await alexiuzDb.execute(
        'SELECT id FROM users WHERE username = ?', [username]
      );
      if (!recipientUser.length) {
        return res.status(404).json({ error: { message: `User @${username} not found.`, code: 'RECIPIENT_NOT_FOUND' } });
      }
      recipientUserId = recipientUser[0].id;
      recipientHandle = '@' + username;

      // Check recipient has verified wallet
      const [recipientSettings] = await db.execute(
        'SELECT blockinity_verified FROM user_settings WHERE user_id = ?',
        [recipientUserId]
      );
      if (!recipientSettings.length || !recipientSettings[0].blockinity_verified) {
        return res.status(403).json({ error: { message: 'Recipient has not verified their wallet.', code: 'RECIPIENT_WALLET_REQUIRED' } });
      }
    }

    if (recipientUserId === userId) {
      return res.status(400).json({ error: { message: 'Cannot message yourself.', code: 'BAD_REQUEST' } });
    }

    // Normalize pair: user_a_id < user_b_id
    const userAId = Math.min(userId, recipientUserId);
    const userBId = Math.max(userId, recipientUserId);
    const userAHandle = userId === userAId ? senderHandle : recipientHandle;
    const userBHandle = userId === userBId ? senderHandle : recipientHandle;

    // Check if conversation already exists
    const [existing] = await db.execute(
      'SELECT id FROM conversations WHERE user_a_id = ? AND user_b_id = ?',
      [userAId, userBId]
    );

    if (existing.length > 0) {
      return res.json({ conversation: { id: existing[0].id, existing: true } });
    }

    // Create new conversation
    const [result] = await db.execute(
      `INSERT INTO conversations (user_a_id, user_b_id, user_a_handle, user_b_handle)
       VALUES (?, ?, ?, ?)`,
      [userAId, userBId, userAHandle, userBHandle]
    );

    res.status(201).json({ conversation: { id: result.insertId, existing: false } });
  } catch (err) {
    console.error('[CONVERSATIONS] create error:', err.message);
    res.status(500).json({ error: { message: 'Failed to create conversation.', code: 'INTERNAL' } });
  }
});

// GET /api/conversations/:id — conversation details
router.get('/:id', requireAuth, async (req, res) => {
  try {
    const db = getPool();
    const userId = req.user.userId;
    const convId = req.params.id;

    const [rows] = await db.execute(
      'SELECT * FROM conversations WHERE id = ? AND (user_a_id = ? OR user_b_id = ?)',
      [convId, userId, userId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: { message: 'Conversation not found.', code: 'NOT_FOUND' } });
    }

    const c = rows[0];
    const otherUserId = c.user_a_id === userId ? c.user_b_id : c.user_a_id;

    // Fetch other party's settings (for paid DM info)
    const [otherSettings] = await db.execute(
      'SELECT paid_dm_chain, paid_dm_amount, paid_dm_wallet, min_balance_chain, min_balance_amount, min_balance_token FROM user_settings WHERE user_id = ?',
      [otherUserId]
    );

    res.json({
      conversation: {
        id: c.id,
        userAId: c.user_a_id,
        userBId: c.user_b_id,
        userAHandle: c.user_a_handle,
        userBHandle: c.user_b_handle,
        lastMessageAt: c.last_message_at,
        createdAt: c.created_at,
      },
      otherUserSettings: otherSettings[0] || null,
    });
  } catch (err) {
    console.error('[CONVERSATIONS] get error:', err.message);
    res.status(500).json({ error: { message: 'Failed to get conversation.', code: 'INTERNAL' } });
  }
});

module.exports = router;
