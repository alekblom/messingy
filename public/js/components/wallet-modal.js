import { getAvailableWallets, connectWallet } from '../lib/wallet.js';

const CHAIN_ORDER = ['sui', 'solana', 'ethereum', 'polygon', 'base'];
const CHAIN_LABELS = { sui: 'Sui', solana: 'Solana', ethereum: 'Ethereum', polygon: 'Polygon', base: 'Base' };
const CHAIN_INSTALL_LINKS = {
  sui: { label: 'Get Sui Wallet', url: 'https://suiwallet.com' },
  solana: { label: 'Get Phantom', url: 'https://phantom.app' },
  ethereum: { label: 'Get MetaMask', url: 'https://metamask.io' },
  polygon: { label: 'Get MetaMask', url: 'https://metamask.io' },
  base: { label: 'Get Coinbase Wallet', url: 'https://www.coinbase.com/wallet' },
};

export function showWalletModal() {
  return new Promise((resolve, reject) => {
    const existing = document.getElementById('wallet-modal-backdrop');
    if (existing) existing.remove();

    const wallets = getAvailableWallets();
    const grouped = {};
    for (const w of wallets) {
      if (!grouped[w.chain]) grouped[w.chain] = [];
      grouped[w.chain].push(w);
    }

    const backdrop = document.createElement('div');
    backdrop.id = 'wallet-modal-backdrop';
    backdrop.className = 'modal-backdrop';
    backdrop.style.display = 'flex';

    const modal = document.createElement('div');
    modal.className = 'modal';

    let bodyHtml = `<h3 style="font-size:var(--text-lg);font-weight:600;margin-bottom:var(--space-4)">Connect Wallet</h3>`;

    if (wallets.length === 0) {
      bodyHtml += `
        <p style="color:var(--text-secondary);margin-bottom:var(--space-4)">No wallets detected. Install a wallet extension to continue.</p>
        <div style="display:flex;flex-direction:column;gap:var(--space-2)">
          ${CHAIN_ORDER.map(ch => `<a href="${CHAIN_INSTALL_LINKS[ch].url}" target="_blank" rel="noopener" class="btn btn-secondary" style="display:inline-block">${CHAIN_INSTALL_LINKS[ch].label}</a>`).join('')}
        </div>`;
    } else {
      bodyHtml += `<p style="color:var(--text-secondary);font-size:var(--text-sm);margin-bottom:var(--space-4)">Select a wallet to connect:</p>`;
      for (const ch of CHAIN_ORDER) {
        const list = grouped[ch];
        if (!list || list.length === 0) continue;
        bodyHtml += `<div style="margin-bottom:var(--space-3)">
          <div style="font-size:var(--text-xs);color:var(--text-tertiary);text-transform:uppercase;letter-spacing:0.05em;margin-bottom:var(--space-2)">${CHAIN_LABELS[ch]}</div>
          <div style="display:flex;flex-direction:column;gap:var(--space-2)">
            ${list.map(w => `
              <button class="btn btn-secondary wallet-option" data-wallet="${esc(w.name)}" data-chain="${ch}" style="display:flex;align-items:center;gap:var(--space-3);width:100%;justify-content:flex-start;padding:var(--space-3)">
                ${w.icon ? `<img src="${esc(w.icon)}" alt="" width="24" height="24" style="border-radius:var(--radius-sm)">` : ''}
                <span>${esc(w.name)}</span>
              </button>
            `).join('')}
          </div>
        </div>`;
      }
    }

    bodyHtml += `<button class="btn btn-secondary" id="wallet-modal-close" style="margin-top:var(--space-4);width:100%">Cancel</button>`;
    modal.innerHTML = bodyHtml;
    backdrop.appendChild(modal);
    document.body.appendChild(backdrop);

    function close() {
      backdrop.remove();
      reject(new Error('cancelled'));
    }

    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
    modal.querySelector('#wallet-modal-close').addEventListener('click', close);

    modal.querySelectorAll('.wallet-option').forEach(btn => {
      btn.addEventListener('click', async () => {
        const name = btn.dataset.wallet;
        const chain = btn.dataset.chain;
        btn.disabled = true;
        btn.querySelector('span').textContent = 'Connecting...';
        try {
          await connectWallet(name, chain);
          backdrop.remove();
          resolve({ name, chain });
        } catch (err) {
          btn.disabled = false;
          btn.querySelector('span').textContent = name;
          const errEl = modal.querySelector('.wallet-error');
          if (errEl) errEl.remove();
          const errDiv = document.createElement('div');
          errDiv.className = 'wallet-error';
          errDiv.style.cssText = 'color:var(--error);font-size:var(--text-sm);margin-top:var(--space-2)';
          errDiv.textContent = err.message;
          modal.appendChild(errDiv);
        }
      });
    });
  });
}

function esc(str) {
  if (!str) return '';
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
