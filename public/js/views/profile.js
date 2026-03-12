import { api } from '../api.js';
import { navigate } from '../router.js';

export function renderProfile(container, params) {
  let handle = params.handle || params.param || '';

  // If from /@:handle route, prefix with @
  if (params.handle && !params.handle.includes('.')) {
    handle = '@' + params.handle;
  }

  if (!handle) {
    container.innerHTML = '<div class="empty-state"><p>No profile specified.</p></div>';
    return;
  }

  container.innerHTML = '<div class="loading">Loading...</div>';

  async function load() {
    try {
      const data = await api.get('/contacts/resolve/' + encodeURIComponent(handle));

      container.innerHTML = `
        <div style="padding:var(--space-6);max-width:500px;margin:0 auto">
          <div class="profile-card">
            <div class="profile-avatar">${(data.handle || '?')[0].toUpperCase()}</div>
            <div class="profile-handle">${esc(data.handle)}</div>
            ${data.wallet
              ? `<div class="profile-wallet">${data.wallet}</div>
                 <div class="profile-chain">${esc(data.chain)}</div>`
              : '<div style="color:var(--text-tertiary);font-size:var(--text-sm)">No wallet linked</div>'}
            <div style="margin-top:var(--space-3)">
              ${data.verified
                ? '<span class="badge badge--verified">Verified</span>'
                : '<span class="badge badge--unverified">Not Verified</span>'}
            </div>
            ${data.verified ? `
              <button class="btn btn-primary" id="profile-msg-btn" style="margin-top:var(--space-4);width:100%">Send Message</button>
            ` : `
              <p style="color:var(--text-tertiary);font-size:var(--text-sm);margin-top:var(--space-4)">
                This user hasn't verified their wallet yet. Messaging unavailable.
              </p>
            `}
          </div>
        </div>
      `;

      container.querySelector('#profile-msg-btn')?.addEventListener('click', async () => {
        const btn = container.querySelector('#profile-msg-btn');
        btn.disabled = true;
        btn.textContent = 'Starting...';

        try {
          const convData = await api.post('/conversations', { recipient: data.handle });
          navigate('/c/' + convData.conversation.id);
        } catch (err) {
          showToast(err.message, 'error');
          btn.disabled = false;
          btn.textContent = 'Send Message';
        }
      });
    } catch (err) {
      container.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">?</div>
          <p>${esc(err.message)}</p>
        </div>
      `;
    }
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
