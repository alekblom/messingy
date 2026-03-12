const { getPool } = require('../db');
const { resolveDomain } = require('./blockinity-client');

const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

/**
 * Check if a handle is a blockchain domain name (contains '.').
 * Alexiuz usernames don't allow dots, so '.' means domain.
 */
function isDomainName(handle) {
  return handle.includes('.');
}

/**
 * Get the chain for a domain suffix.
 */
function getDomainType(handle) {
  if (handle.endsWith('.sol')) return 'solana';
  if (handle.endsWith('.eth')) return 'ethereum';
  return null;
}

/**
 * Resolve a domain name to { chain, address }.
 * Checks DB cache first (24h TTL), then calls Blockinity.
 */
async function resolve(domain) {
  const db = getPool();
  domain = domain.toLowerCase().trim();

  // Check cache
  const [cached] = await db.execute(
    'SELECT chain, address, resolved_at FROM domain_cache WHERE domain = ?',
    [domain]
  );

  if (cached.length > 0) {
    const age = Date.now() - new Date(cached[0].resolved_at).getTime();
    if (age < CACHE_TTL_MS) {
      return { chain: cached[0].chain, address: cached[0].address };
    }
  }

  // Resolve via Blockinity
  const result = await resolveDomain(domain);
  if (!result || !result.address) return null;

  // Upsert cache
  await db.execute(
    `INSERT INTO domain_cache (domain, chain, address, resolved_at)
     VALUES (?, ?, ?, NOW())
     ON DUPLICATE KEY UPDATE chain = VALUES(chain), address = VALUES(address), resolved_at = NOW()`,
    [domain, result.chain, result.address]
  );

  return { chain: result.chain, address: result.address };
}

/**
 * Reverse lookup: given a wallet address, find cached domain.
 */
async function reverseLookup(address) {
  const db = getPool();
  const [rows] = await db.execute(
    'SELECT domain, chain FROM domain_cache WHERE address = ? ORDER BY resolved_at DESC LIMIT 1',
    [address]
  );
  return rows.length > 0 ? { domain: rows[0].domain, chain: rows[0].chain } : null;
}

module.exports = { isDomainName, getDomainType, resolve, reverseLookup };
