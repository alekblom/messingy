import { api } from '../api.js';
import * as state from '../state.js';
import * as wallet from '../lib/wallet.js';
import { showWalletModal } from '../components/wallet-modal.js';

export function renderSettings(container) {
  const user = state.get('user');

  if (!user) {
    container.innerHTML = '<div class="empty-state"><p>Sign in to manage settings.</p></div>';
    return;
  }

  container.innerHTML = '<div class="loading">Loading...</div>';

  async function load() {
    try {
      const data = await api.get('/settings');
      const settings = data.settings || {};
      render(settings);
    } catch (err) {
      container.innerHTML = `<div class="empty-state"><p>${esc(err.message)}</p></div>`;
    }
  }

  function render(settings) {
    const chainOptions = ['', 'sui', 'solana', 'ethereum', 'polygon', 'base']
      .map(c => `<option value="${c}" ${c === (settings.wallet_chain || '') ? 'selected' : ''}>${c || '-- None --'}</option>`)
      .join('');

    const minChainOptions = ['', 'sui', 'solana', 'ethereum', 'polygon', 'base']
      .map(c => `<option value="${c}" ${c === (settings.min_balance_chain || '') ? 'selected' : ''}>${c || '-- None --'}</option>`)
      .join('');

    const paidChainOptions = ['', 'sui', 'solana', 'ethereum', 'polygon', 'base']
      .map(c => `<option value="${c}" ${c === (settings.paid_dm_chain || '') ? 'selected' : ''}>${c || '-- None --'}</option>`)
      .join('');

    container.innerHTML = `
      <div style="padding:var(--space-6);max-width:600px;margin:0 auto">
        <h2 class="page-title">Settings</h2>

        <!-- Wallet Section -->
        <div class="settings-section">
          <div class="settings-title">Wallet</div>
          <div class="settings-desc">Link and verify your wallet to enable messaging.</div>
          ${settings.wallet_address
            ? `<div style="margin-bottom:var(--space-3)">
                <span class="badge badge--verified">Verified</span>
                <span style="font-size:var(--text-xs);color:var(--text-tertiary);margin-left:var(--space-2)">${settings.wallet_chain}: ${settings.wallet_address.slice(0, 12)}...${settings.wallet_address.slice(-6)}</span>
              </div>`
            : `<p style="color:var(--text-tertiary);font-size:var(--text-sm);margin-bottom:var(--space-3)">No wallet linked.</p>`}
          <button class="btn btn-secondary" id="link-wallet-btn">${settings.wallet_address ? 'Change Wallet' : 'Connect Wallet'}</button>
        </div>

        <!-- Anti-Spam Section -->
        <div class="settings-section">
          <div class="settings-title">Anti-Spam: Balance Threshold</div>
          <div class="settings-desc">Require senders to hold a minimum token balance.</div>
          <div class="form-group">
            <label class="form-label">Chain</label>
            <select class="form-select" id="min-chain">${minChainOptions}</select>
          </div>
          <div class="form-group">
            <label class="form-label">Minimum Amount</label>
            <input type="number" class="form-input" id="min-amount" step="0.00000001"
              value="${settings.min_balance_amount || ''}" placeholder="e.g. 0.01">
          </div>
          <div class="form-group">
            <label class="form-label">Token (blank for native)</label>
            <input type="text" class="form-input" id="min-token"
              value="${settings.min_balance_token || ''}" placeholder="Token address or leave blank">
          </div>
        </div>

        <!-- Paid DM Section -->
        <div class="settings-section">
          <div class="settings-title">Paid DMs</div>
          <div class="settings-desc">Charge senders per message. Payment goes directly to your wallet.</div>
          <div class="form-group">
            <label class="form-label">Chain</label>
            <select class="form-select" id="paid-chain">${paidChainOptions}</select>
          </div>
          <div class="form-group">
            <label class="form-label">Price per Message</label>
            <input type="number" class="form-input" id="paid-amount" step="0.00000001"
              value="${settings.paid_dm_amount || ''}" placeholder="e.g. 0.001">
          </div>
          <div class="form-group">
            <label class="form-label">Payment Wallet Address</label>
            <input type="text" class="form-input" id="paid-wallet"
              value="${settings.paid_dm_wallet || ''}" placeholder="Your receiving wallet address">
          </div>
        </div>

        <button class="btn btn-primary" id="save-settings-btn" style="width:100%">Save Settings</button>
        <div id="save-status" style="margin-top:var(--space-2);font-size:var(--text-sm);text-align:center"></div>
      </div>
    `;

    // Link wallet
    container.querySelector('#link-wallet-btn').addEventListener('click', async () => {
      try {
        const { name, chain } = await showWalletModal();
        const address = wallet.getAddress();
        const message = `Verify wallet for Messingy: ${user.id}`;
        const msgBytes = new TextEncoder().encode(message);
        const signature = await wallet.signMessage(msgBytes);

        await api.post('/auth/link-wallet', { address, chain, signature, message });

        // Refresh user + settings
        const userData = await api.post('/auth/ensure', {});
        state.update('user', userData.user);
        load(); // re-render
        showToast('Wallet linked and verified!', 'success');
      } catch (err) {
        if (err.message !== 'cancelled') {
          showToast(err.message, 'error');
        }
      }
    });

    // Save settings
    container.querySelector('#save-settings-btn').addEventListener('click', async () => {
      const statusEl = container.querySelector('#save-status');
      const btn = container.querySelector('#save-settings-btn');
      btn.disabled = true;
      statusEl.textContent = '';

      try {
        await api.put('/settings', {
          min_balance_chain: container.querySelector('#min-chain').value || null,
          min_balance_amount: container.querySelector('#min-amount').value || null,
          min_balance_token: container.querySelector('#min-token').value || null,
          paid_dm_chain: container.querySelector('#paid-chain').value || null,
          paid_dm_amount: container.querySelector('#paid-amount').value || null,
          paid_dm_wallet: container.querySelector('#paid-wallet').value || null,
        });
        statusEl.innerHTML = '<span style="color:var(--success)">Settings saved.</span>';
      } catch (err) {
        statusEl.innerHTML = `<span style="color:var(--error)">${esc(err.message)}</span>`;
      } finally {
        btn.disabled = false;
      }
    });
  }

  load();
}

function esc(str) {
  if (!str) return '';
  const el = document.createElement('span');
  el.textContent = str;
  return el.innerHTML;
}

function showToast(message, type = 'error') {
  const tc = document.getElementById('toast-container');
  if (!tc) return;
  const toast = document.createElement('div');
  toast.className = `toast toast--${type}`;
  toast.textContent = message;
  tc.appendChild(toast);
  setTimeout(() => toast.remove(), 4000);
}
