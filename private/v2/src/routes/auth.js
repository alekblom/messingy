const { Router } = require('express');
const { requireAuth } = require('../middleware/auth');
const { getPool, getAlexiuzPool } = require('../db');
const { checkBalance } = require('../services/credit-client');

const router = Router();

// POST /api/auth/ensure — sync Alexiuz user into messingy user_settings
router.post('/ensure', requireAuth, async (req, res) => {
  try {
    const db = getPool();
    const alexiuzDb = getAlexiuzPool();

    // Fetch user from alexiuz
    const [users] = await alexiuzDb.execute(
      'SELECT id, username, email, display_name FROM users WHERE id = ?',
      [req.user.userId]
    );

    if (users.length === 0) {
      return res.status(404).json({ error: { message: 'User not found.', code: 'USER_NOT_FOUND' } });
    }

    const u = users[0];

    // Ensure user_settings row exists
    await db.execute(
      `INSERT IGNORE INTO user_settings (user_id) VALUES (?)`,
      [u.id]
    );

    // Fetch settings
    const [settings] = await db.execute(
      'SELECT * FROM user_settings WHERE user_id = ?',
      [u.id]
    );

    res.json({
      user: {
        id: u.id,
        username: u.username,
        email: u.email,
        displayName: u.display_name,
        walletAddress: settings[0]?.wallet_address || null,
        walletChain: settings[0]?.wallet_chain || null,
        blockinityVerified: !!settings[0]?.blockinity_verified,
      },
    });
  } catch (err) {
    console.error('[AUTH] ensure error:', err.message);
    res.status(500).json({ error: { message: 'Failed to sync user.', code: 'INTERNAL' } });
  }
});

// GET /api/auth/me — current user + settings
router.get('/me', requireAuth, async (req, res) => {
  try {
    const db = getPool();
    const alexiuzDb = getAlexiuzPool();

    const [users] = await alexiuzDb.execute(
      'SELECT id, username, email, display_name FROM users WHERE id = ?',
      [req.user.userId]
    );

    if (users.length === 0) {
      return res.status(404).json({ error: { message: 'User not found.', code: 'USER_NOT_FOUND' } });
    }

    const u = users[0];
    const [settings] = await db.execute(
      'SELECT * FROM user_settings WHERE user_id = ?',
      [u.id]
    );

    res.json({
      user: {
        id: u.id,
        username: u.username,
        email: u.email,
        displayName: u.display_name,
        walletAddress: settings[0]?.wallet_address || null,
        walletChain: settings[0]?.wallet_chain || null,
        blockinityVerified: !!settings[0]?.blockinity_verified,
      },
      settings: settings[0] || null,
    });
  } catch (err) {
    console.error('[AUTH] me error:', err.message);
    res.status(500).json({ error: { message: 'Internal error.', code: 'INTERNAL' } });
  }
});

// POST /api/auth/link-wallet — link + verify wallet
router.post('/link-wallet', requireAuth, async (req, res) => {
  try {
    const { address, chain, signature, message } = req.body;
    if (!address || !chain || !signature || !message) {
      return res.status(400).json({ error: { message: 'Missing fields.', code: 'BAD_REQUEST' } });
    }

    const VALID_CHAINS = ['sui', 'solana', 'ethereum', 'polygon', 'base'];
    if (!VALID_CHAINS.includes(chain)) {
      return res.status(400).json({ error: { message: 'Invalid chain.', code: 'BAD_REQUEST' } });
    }

    // Verify signature based on chain
    let verified = false;
    if (chain === 'sui') {
      const { verifyPersonalMessageSignature } = require('@mysten/sui/verify');
      try {
        const result = await verifyPersonalMessageSignature(
          new TextEncoder().encode(message),
          signature
        );
        verified = result.toSuiAddress() === address;
      } catch { verified = false; }
    } else if (chain === 'solana') {
      const nacl = require('tweetnacl');
      const { PublicKey } = require('@solana/web3.js');
      try {
        const pubkey = new PublicKey(address);
        const msgBytes = new TextEncoder().encode(message);
        const sigBytes = Buffer.from(signature, 'hex');
        verified = nacl.sign.detached.verify(msgBytes, sigBytes, pubkey.toBytes());
      } catch { verified = false; }
    } else {
      // EVM chains
      const { ethers } = require('ethers');
      try {
        const recovered = ethers.verifyMessage(message, '0x' + signature);
        verified = recovered.toLowerCase() === address.toLowerCase();
      } catch { verified = false; }
    }

    if (!verified) {
      return res.status(400).json({ error: { message: 'Signature verification failed.', code: 'INVALID_SIGNATURE' } });
    }

    const db = getPool();
    await db.execute(
      `INSERT INTO user_settings (user_id, wallet_address, wallet_chain, blockinity_verified)
       VALUES (?, ?, ?, 1)
       ON DUPLICATE KEY UPDATE wallet_address = VALUES(wallet_address), wallet_chain = VALUES(wallet_chain), blockinity_verified = 1`,
      [req.user.userId, address, chain]
    );

    res.json({ ok: true, address, chain });
  } catch (err) {
    console.error('[AUTH] link-wallet error:', err.message);
    res.status(500).json({ error: { message: 'Failed to link wallet.', code: 'INTERNAL' } });
  }
});

// GET /api/auth/credits — proxy credit balance from Buidlings
router.get('/credits', requireAuth, async (req, res) => {
  try {
    const token = req.headers.authorization.slice(7);
    const data = await checkBalance(token);
    res.json(data);
  } catch (err) {
    console.error('[AUTH] credits error:', err.message);
    res.status(500).json({ error: { message: 'Failed to fetch credits.', code: 'INTERNAL' } });
  }
});

module.exports = router;
