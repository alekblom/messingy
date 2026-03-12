import { api } from '../api.js';
import * as state from '../state.js';
import { navigate } from '../router.js';
import { encrypt, decrypt, makeSharedSecret } from '../lib/encryption.js';
import { hashMessage, signMessageContent } from '../lib/message-signer.js';
import * as wallet from '../lib/wallet.js';

export function renderConversation(container, params) {
  const convId = params.id;
  const user = state.get('user');

  if (!user) {
    container.innerHTML = '<div class="empty-state"><p>Sign in to view messages.</p></div>';
    return;
  }

  container.innerHTML = '<div class="loading">Loading...</div>';

  let conversation = null;
  let otherSettings = null;
  let sharedSecret = null;
  let pollTimer = null;

  async function load() {
    try {
      const convData = await api.get(`/conversations/${convId}`);
      conversation = convData.conversation;
      otherSettings = convData.otherUserSettings;

      const otherUserId = conversation.userAId === user.id ? conversation.userBId : conversation.userAId;
      const otherHandle = conversation.userAId === user.id ? conversation.userBHandle : conversation.userAHandle;
      sharedSecret = makeSharedSecret(convId, user.id, otherUserId);

      const msgData = await api.get(`/messages/${convId}`);
      render(otherHandle, msgData.messages);
      scrollToBottom();

      // Poll for new messages every 5s
      pollTimer = setInterval(pollMessages, 5000);
    } catch (err) {
      container.innerHTML = `<div class="empty-state"><p>${esc(err.message)}</p></div>`;
    }
  }

  async function pollMessages() {
    try {
      const msgData = await api.get(`/messages/${convId}`);
      const list = container.querySelector('.msg-list');
      if (list) {
        const wasAtBottom = list.scrollTop + list.clientHeight >= list.scrollHeight - 50;
        renderMessages(list, msgData.messages);
        if (wasAtBottom) scrollToBottom();
      }
    } catch {}
  }

  function render(otherHandle, messages) {
    const hasPaidDm = otherSettings?.paid_dm_amount && parseFloat(otherSettings.paid_dm_amount) > 0;

    container.innerHTML = `
      <div class="conv-header">
        <button class="back-btn" id="conv-back">&larr;</button>
        <div>
          <div class="conv-name">${esc(otherHandle)}</div>
          <div class="conv-status">Encrypted</div>
        </div>
      </div>
      ${hasPaidDm ? `
        <div class="paid-dm-notice">
          Paid DM: ${otherSettings.paid_dm_amount} on ${otherSettings.paid_dm_chain} required per message
        </div>
      ` : ''}
      <div class="msg-list" id="msg-list"></div>
      <div class="compose-bar">
        <input type="text" class="compose-input" id="compose-input" placeholder="Type a message..." autocomplete="off">
        <button class="compose-send" id="compose-send">Send</button>
      </div>
    `;

    const list = container.querySelector('#msg-list');
    renderMessages(list, messages);

    container.querySelector('#conv-back')?.addEventListener('click', () => {
      // Mobile: show sidebar again
      document.getElementById('sidebar')?.classList.remove('hidden');
      navigate('/');
    });

    const input = container.querySelector('#compose-input');
    const sendBtn = container.querySelector('#compose-send');

    async function send() {
      const plaintext = input.value.trim();
      if (!plaintext) return;

      sendBtn.disabled = true;
      input.disabled = true;

      try {
        const encrypted = await encrypt(plaintext, sharedSecret);
        const signed = await signMessageContent(plaintext);
        const body_hash = signed ? signed.hash : await hashMessage(plaintext);

        const payload = {
          body_encrypted: encrypted,
          body_hash,
          pvf_signature: signed?.signature || null,
        };

        // If paid DM is required, we'd need to handle on-chain payment here.
        // For MVP, we pass null and let the backend reject if needed.

        await api.post(`/messages/${convId}`, payload);
        input.value = '';
        await pollMessages();
        scrollToBottom();
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        sendBtn.disabled = false;
        input.disabled = false;
        input.focus();
      }
    }

    sendBtn.addEventListener('click', send);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        send();
      }
    });

    input.focus();
  }

  async function renderMessages(list, messages) {
    let html = '';
    for (const msg of messages) {
      const isSent = msg.sender_id === user.id;
      let body = msg.body_encrypted;

      // Try to decrypt
      try {
        body = await decrypt(msg.body_encrypted, sharedSecret);
      } catch {
        body = '[encrypted]';
      }

      const pvfHtml = msg.pvf_batch_id
        ? `<span class="msg-pvf" title="Provifier verified">&#x2713; verified</span>`
        : msg.pvf_signature
          ? `<span class="msg-pvf" title="Signed, pending batch">&#x2713; signed</span>`
          : '';

      html += `
        <div class="msg-bubble ${isSent ? 'sent' : 'received'}">
          <div>${esc(body)}</div>
          <div class="msg-time">${formatTime(msg.created_at)} ${pvfHtml}</div>
        </div>
      `;
    }
    list.innerHTML = html || '<div style="text-align:center;padding:var(--space-8);color:var(--text-tertiary)">No messages yet. Say hi!</div>';
  }

  function scrollToBottom() {
    const list = container.querySelector('#msg-list');
    if (list) list.scrollTop = list.scrollHeight;
  }

  load();

  // Return cleanup function
  return () => {
    if (pollTimer) clearInterval(pollTimer);
  };
}

function esc(str) {
  if (!str) return '';
  const el = document.createElement('span');
  el.textContent = str;
  return el.innerHTML;
}

function formatTime(dateStr) {
  const d = new Date(dateStr);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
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
