import * as state from '../state.js';
import { navigate } from '../router.js';

export function renderHome(container) {
  const user = state.get('user');

  if (!user) {
    container.innerHTML = `
      <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;padding:var(--space-8)">
        <h1 style="font-size:var(--text-3xl);font-weight:700;margin-bottom:var(--space-4)">
          <span style="color:var(--accent)">Messingy</span>
        </h1>
        <p style="color:var(--text-secondary);text-align:center;max-width:400px;margin-bottom:var(--space-6)">
          Wallet-to-wallet encrypted messaging with anti-spam protection and on-chain proof. Sign in to start messaging.
        </p>
        <button class="btn btn-primary" id="home-login">Sign In with Buidlings</button>
      </div>
    `;

    container.querySelector('#home-login')?.addEventListener('click', () => {
      if (typeof BuidlingsAuth !== 'undefined') BuidlingsAuth.login();
    });
    return;
  }

  // Logged in — show welcome + quick actions
  container.innerHTML = `
    <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;padding:var(--space-8)">
      <h2 style="font-size:var(--text-2xl);font-weight:600;margin-bottom:var(--space-2)">
        Welcome, ${esc(user.username)}
      </h2>
      <p style="color:var(--text-secondary);text-align:center;max-width:400px;margin-bottom:var(--space-6)">
        ${user.blockinityVerified
          ? 'Select a conversation or start a new message.'
          : 'Link and verify your wallet in <a href="/settings">Settings</a> to start messaging.'}
      </p>
      <button class="btn btn-primary" id="home-new-msg">New Message</button>
    </div>
  `;

  container.querySelector('#home-new-msg')?.addEventListener('click', () => {
    navigate('/new');
  });
}

function esc(str) {
  if (!str) return '';
  const el = document.createElement('span');
  el.textContent = str;
  return el.innerHTML;
}
