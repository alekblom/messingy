const config = require('../config');

const BASE_URL = config.blockinity.baseUrl;
const API_KEY = config.blockinity.apiKey;

async function blkFetch(path) {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { 'X-Blockinity-Key': API_KEY },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error?.message || `Blockinity API ${res.status}`);
  }
  return res.json();
}

/**
 * Fetch Blockinity credentials for a wallet address.
 */
async function fetchCredentials(walletAddress) {
  if (!walletAddress) return [];
  try {
    const data = await blkFetch(`/v1/credentials/${encodeURIComponent(walletAddress)}`);
    return data.credentials || [];
  } catch (err) {
    console.error('[BLOCKINITY] fetchCredentials error:', err.message);
    return [];
  }
}

/**
 * Get token balance for any supported chain.
 */
async function getBalance(chain, walletAddress, tokenMint) {
  if (!walletAddress) return 0;
  const NATIVE_SYMBOLS = { sui: 'SUI', solana: 'SOL', ethereum: 'ETH', polygon: 'MATIC', base: 'ETH' };
  const nativeSym = NATIVE_SYMBOLS[chain];
  try {
    const tokenPath = tokenMint && tokenMint !== nativeSym
      ? `/${encodeURIComponent(tokenMint)}`
      : '';
    const data = await blkFetch(`/v1/balance/${chain}/${encodeURIComponent(walletAddress)}${tokenPath}`);
    return data.balance;
  } catch (err) {
    console.error(`[BLOCKINITY] getBalance(${chain}) error:`, err.message);
    return 0;
  }
}

/**
 * Resolve a blockchain domain name (.sol, .eth) to an address.
 */
async function resolveDomain(domain) {
  try {
    const data = await blkFetch(`/v1/resolve/${encodeURIComponent(domain)}`);
    return data; // { domain, chain, address }
  } catch (err) {
    console.error('[BLOCKINITY] resolveDomain error:', err.message);
    return null;
  }
}

module.exports = { fetchCredentials, getBalance, resolveDomain };
