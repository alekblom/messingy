const { getPool } = require('../db');
const { commitBatch } = require('./provifier-client');
const config = require('../config');

let timer = null;

async function runBatch() {
  const db = getPool();
  try {
    const [rows] = await db.execute(
      'SELECT id, body_hash FROM messages WHERE pvf_signature IS NOT NULL AND pvf_batch_id IS NULL ORDER BY id ASC'
    );

    if (rows.length === 0) {
      console.log('[BATCHER] No pending messages, skipping');
      return;
    }

    console.log(`[BATCHER] Processing ${rows.length} messages`);

    const entries = rows.map(r => ({
      table: 'messages',
      rowId: String(r.id),
      dataHash: r.body_hash,
    }));

    const result = await commitBatch(entries);

    const [batchResult] = await db.execute(
      `INSERT INTO pvf_batches (merkle_root, leaf_count, tx_digest, chain)
       VALUES (?, ?, ?, 'sui')`,
      [result.merkleRoot, result.leafCount, result.txDigest || null]
    );
    const batchId = batchResult.insertId;

    for (const receipt of result.receipts) {
      await db.execute(
        `UPDATE messages SET pvf_batch_id = ?, pvf_merkle_proof = ? WHERE id = ?`,
        [batchId, JSON.stringify(receipt.merkleProof), Number(receipt.rowId)]
      );
    }

    console.log(`[BATCHER] Committed batch #${batchId}: ${result.leafCount} messages, root=${result.merkleRoot.slice(0, 16)}...`);
  } catch (err) {
    console.error('[BATCHER] Batch failed:', err.message);
  }
}

function startBatcher() {
  console.log(`[BATCHER] Started, interval: ${config.batchIntervalMs}ms`);
  setTimeout(runBatch, 10000);
  timer = setInterval(runBatch, config.batchIntervalMs);
}

function stopBatcher() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}

module.exports = { startBatcher, stopBatcher, runBatch };
