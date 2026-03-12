/**
 * Browser wallet adapter for Sui, Solana, and Ethereum wallets.
 * Sui + Solana: @wallet-standard/core
 * Ethereum: EIP-1193 (window.ethereum)
 */

let activeWallet = null;
let activeAccount = null;
let activeChain = null;

const STORAGE_KEY = 'messingy_wallet';
const CHAIN_STORAGE_KEY = 'messingy_wallet_chain';

export function getAvailableWallets() {
  const wallets = [];

  try {
    const walletsApi = window.walletStandard;
    if (walletsApi && walletsApi.getWallets) {
      const { get } = walletsApi.getWallets();
      for (const w of get()) {
        const chains = w.chains || [];
        if (chains.some(c => c.startsWith('sui:'))) {
          wallets.push({ name: w.name, icon: w.icon || '', chain: 'sui' });
        }
        if (chains.some(c => c.startsWith('solana:'))) {
          wallets.push({ name: w.name, icon: w.icon || '', chain: 'solana' });
        }
      }
    }
  } catch {}

  if (window.ethereum) {
    const name = window.ethereum.isMetaMask ? 'MetaMask'
      : window.ethereum.isCoinbaseWallet ? 'Coinbase Wallet'
      : window.ethereum.isBraveWallet ? 'Brave Wallet'
      : 'Ethereum Wallet';
    const icon = '';
    for (const evmChain of ['ethereum', 'polygon', 'base']) {
      wallets.push({ name, icon, chain: evmChain });
    }
  }

  return wallets;
}

export async function connectWallet(walletName, chain) {
  const EVM_CHAINS = ['ethereum', 'polygon', 'base'];
  if (EVM_CHAINS.includes(chain)) {
    if (!window.ethereum) throw new Error('No Ethereum wallet detected');
    const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
    if (!accounts || accounts.length === 0) throw new Error('No Ethereum accounts found');
    activeWallet = { name: walletName, _evm: true };
    activeAccount = { address: accounts[0] };
    activeChain = chain;
  } else {
    const walletsApi = window.walletStandard;
    if (!walletsApi || !walletsApi.getWallets) throw new Error('Wallet standard not loaded');

    const { get } = walletsApi.getWallets();
    const chainPrefix = chain + ':';
    const wallet = get().find(w => w.name === walletName && (w.chains || []).some(c => c.startsWith(chainPrefix)));
    if (!wallet) throw new Error('Wallet not found: ' + walletName);

    const connectFeature = wallet.features?.['standard:connect'];
    if (!connectFeature) throw new Error('Wallet does not support connect');

    const result = await connectFeature.connect();
    const accounts = result.accounts || [];
    if (accounts.length === 0) throw new Error('No accounts found');

    activeWallet = wallet;
    activeAccount = accounts[0];
    activeChain = chain;
  }

  localStorage.setItem(STORAGE_KEY, walletName);
  localStorage.setItem(CHAIN_STORAGE_KEY, chain);
}

export async function disconnectWallet() {
  if (activeWallet && !activeWallet._evm) {
    const feat = activeWallet.features?.['standard:disconnect'];
    if (feat) { try { await feat.disconnect(); } catch {} }
  }
  activeWallet = null;
  activeAccount = null;
  activeChain = null;
  localStorage.removeItem(STORAGE_KEY);
  localStorage.removeItem(CHAIN_STORAGE_KEY);
}

export async function signMessage(messageBytes) {
  if (!activeWallet || !activeAccount) throw new Error('No wallet connected');

  if (['ethereum', 'polygon', 'base'].includes(activeChain)) {
    const hexMsg = '0x' + Array.from(messageBytes).map(b => b.toString(16).padStart(2, '0')).join('');
    const sig = await window.ethereum.request({
      method: 'personal_sign',
      params: [hexMsg, activeAccount.address],
    });
    return sig.replace(/^0x/, '');
  } else if (activeChain === 'solana') {
    const signFeature = activeWallet.features?.['solana:signMessage'];
    if (!signFeature) throw new Error('Wallet does not support message signing');
    const result = await signFeature.signMessage({ message: messageBytes, account: activeAccount });
    const sigBytes = new Uint8Array(result.signature);
    return Array.from(sigBytes).map(b => b.toString(16).padStart(2, '0')).join('');
  } else {
    const signFeature = activeWallet.features?.['sui:signPersonalMessage'];
    if (!signFeature) throw new Error('Wallet does not support message signing');
    const result = await signFeature.signPersonalMessage({ message: messageBytes, account: activeAccount });
    const sigBytes = new Uint8Array(result.signature);
    return Array.from(sigBytes).map(b => b.toString(16).padStart(2, '0')).join('');
  }
}

export function getAddress() {
  return activeAccount ? activeAccount.address : null;
}

export function getChain() {
  return activeChain;
}

export function isConnected() {
  return activeWallet !== null && activeAccount !== null;
}

export async function autoReconnect() {
  const savedName = localStorage.getItem(STORAGE_KEY);
  const savedChain = localStorage.getItem(CHAIN_STORAGE_KEY);
  if (!savedName || !savedChain) return false;

  await new Promise(r => setTimeout(r, 500));

  try {
    await connectWallet(savedName, savedChain);
    return true;
  } catch {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(CHAIN_STORAGE_KEY);
    return false;
  }
}
