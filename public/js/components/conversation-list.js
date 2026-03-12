import * as state from '../state.js';
import { navigate } from '../router.js';
import { api } from '../api.js';

export function renderConversationList() {
  const sidebar = document.getElementById('sidebar');

  function update() {
    const user = state.get('user');
    const conversations = state.get('conversations') || [];

    if (!user) {
      sidebar.innerHTML = `
        <div style="padding:var(--space-6);text-align:center;color:var(--text-tertiary);font-size:var(--text-sm)">
          <p>Sign in to start messaging.</p>
        </div>
      `;
      return;
    }

    sidebar.innerHTML = `
      <div class="sidebar-search">
        <input type="text" placeholder="Search conversations..." id="conv-search">
      </div>
      <div style="padding:var(--space-2) var(--space-4)">
        <button class="btn btn-primary btn-sm" id="new-msg-btn" style="width:100%">New Message</button>
      </div>
      <div id="conv-list">
        ${conversations.length === 0
          ? '<div style="padding:var(--space-6);text-align:center;color:var(--text-tertiary);font-size:var(--text-sm)">No conversations yet.</div>'
          : conversations.map(c => `
            <div class="conversation-item" data-conv-id="${c.id}">
              <div class="conversation-avatar">${(c.otherHandle || '?')[0].toUpperCase()}</div>
              <div class="conversation-info">
                <div class="conversation-handle">${esc(c.otherHandle)}</div>
                <div class="conversation-preview">${c.lastMessagePreview ? esc(c.lastMessagePreview).slice(0, 40) : 'No messages yet'}</div>
              </div>
              <div class="conversation-time">${c.lastMessageAt ? timeAgo(c.lastMessageAt) : ''}</div>
            </div>
          `).join('')}
      </div>
    `;

    sidebar.querySelector('#new-msg-btn')?.addEventListener('click', () => {
      navigate('/new');
    });

    sidebar.querySelectorAll('.conversation-item').forEach(el => {
      el.addEventListener('click', () => {
        const id = el.dataset.convId;
        navigate('/c/' + id);

        // Mobile: hide sidebar
        sidebar.classList.add('hidden');
      });
    });

    const searchInput = sidebar.querySelector('#conv-search');
    if (searchInput) {
      searchInput.addEventListener('input', () => {
        const q = searchInput.value.toLowerCase();
        sidebar.querySelectorAll('.conversation-item').forEach(el => {
          const handle = el.querySelector('.conversation-handle')?.textContent.toLowerCase() || '';
          el.style.display = handle.includes(q) ? '' : 'none';
        });
      });
    }
  }

  // Load conversations when user logs in
  state.subscribe('user', async (user) => {
    if (user) {
      try {
        const data = await api.get('/conversations');
        state.update('conversations', data.conversations || []);
      } catch (err) {
        console.error('[SIDEBAR] Failed to load conversations:', err.message);
      }
    }
    update();
  });

  state.subscribe('conversations', update);
  update();
}

function esc(str) {
  if (!str) return '';
  const el = document.createElement('span');
  el.textContent = str;
  return el.innerHTML;
}

function timeAgo(dateStr) {
  const d = new Date(dateStr);
  const diff = (Date.now() - d.getTime()) / 1000;
  if (diff < 60) return 'now';
  if (diff < 3600) return Math.floor(diff / 60) + 'm';
  if (diff < 86400) return Math.floor(diff / 3600) + 'h';
  if (diff < 604800) return Math.floor(diff / 86400) + 'd';
  return d.toLocaleDateString();
}
