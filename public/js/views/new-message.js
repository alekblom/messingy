import { api } from '../api.js';
import * as state from '../state.js';
import { navigate } from '../router.js';

export function renderNewMessage(container) {
  const user = state.get('user');

  if (!user) {
    container.innerHTML = '<div class="empty-state"><p>Sign in to send messages.</p></div>';
    return;
  }

  container.innerHTML = `
    <div style="padding:var(--space-6);max-width:500px;margin:0 auto">
      <h2 class="page-title">New Message</h2>
      <div class="form-group">
        <label class="form-label">Recipient</label>
        <input type="text" class="form-input" id="recipient-input"
          placeholder="@username, name.sol, or name.eth" autocomplete="off">
        <div id="resolve-status" style="margin-top:var(--space-2);font-size:var(--text-sm)"></div>
      </div>
      <div id="recipient-info" style="display:none">
        <div id="recipient-card" style="margin-bottom:var(--space-4)"></div>
        <button class="btn btn-primary" id="start-conv-btn" style="width:100%">Start Conversation</button>
      </div>
    </div>
  `;

  const input = container.querySelector('#recipient-input');
  const statusEl = container.querySelector('#resolve-status');
  const infoEl = container.querySelector('#recipient-info');
  const cardEl = container.querySelector('#recipient-card');
  const startBtn = container.querySelector('#start-conv-btn');

  let resolvedData = null;
  let debounceTimer = null;

  input.addEventListener('input', () => {
    clearTimeout(debounceTimer);
    infoEl.style.display = 'none';
    resolvedData = null;

    const val = input.value.trim();
    if (!val || val.length < 2) {
      statusEl.textContent = '';
      return;
    }

    statusEl.innerHTML = '<span style="color:var(--text-tertiary)">Resolving...</span>';

    debounceTimer = setTimeout(async () => {
      try {
        const data = await api.get('/contacts/resolve/' + encodeURIComponent(val));
        resolvedData = data;

        cardEl.innerHTML = `
          <div class="recipient-chip">
            <span>${esc(data.handle)}</span>
            ${data.verified
              ? '<span class="verified" title="Blockinity verified">&#x2713;</span>'
              : '<span class="unverified" title="Not verified">&#x2717;</span>'}
          </div>
          ${data.wallet ? `<div style="font-size:var(--text-xs);color:var(--text-tertiary);margin-top:var(--space-1)">${data.chain}: ${data.wallet.slice(0, 12)}...${data.wallet.slice(-6)}</div>` : ''}
        `;
        infoEl.style.display = 'block';
        statusEl.textContent = '';

        if (!data.verified) {
          statusEl.innerHTML = '<span style="color:var(--warning)">Recipient wallet not verified. They must verify before you can message them.</span>';
        }
      } catch (err) {
        statusEl.innerHTML = `<span style="color:var(--error)">${esc(err.message)}</span>`;
      }
    }, 500);
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && resolvedData) {
      e.preventDefault();
      startConversation();
    }
  });

  startBtn.addEventListener('click', startConversation);

  async function startConversation() {
    if (!resolvedData) return;

    startBtn.disabled = true;
    startBtn.textContent = 'Starting...';

    try {
      const data = await api.post('/conversations', { recipient: resolvedData.handle });
      const convId = data.conversation.id;

      // Refresh conversation list
      const convData = await api.get('/conversations');
      state.update('conversations', convData.conversations || []);

      navigate('/c/' + convId);
    } catch (err) {
      showToast(err.message, 'error');
      startBtn.disabled = false;
      startBtn.textContent = 'Start Conversation';
    }
  }

  input.focus();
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
