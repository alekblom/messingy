import * as state from '../state.js';
import { navigate } from '../router.js';
import { api } from '../api.js';
import { autoReconnect } from '../lib/wallet.js';

let creditsFetched = false;

export function renderNav() {
  const nav = document.getElementById('nav');

  function update() {
    const user = state.get('user');
    const BA = typeof BuidlingsAuth !== 'undefined' ? BuidlingsAuth : null;
    const loggedIn = BA && BA.isLoggedIn();
    const creditBalance = state.get('creditBalance');

    nav.innerHTML = `
      <a href="/" class="logo"><span>Messingy</span></a>
      <div class="nav-spacer"></div>
      <div class="nav-auth">
        ${loggedIn && user ? `
          ${creditBalance !== null && creditBalance !== undefined ? `<span class="nav-credits" style="font-size:var(--text-xs);color:var(--text-tertiary);margin-right:var(--space-2)">$${(creditBalance / 100).toFixed(2)}</span>` : ''}
          <a href="/@${user.username}" class="user-handle">${user.username}</a>
          <a href="/settings" class="btn btn-sm btn-secondary">Settings</a>
          <button class="btn-logout" id="nav-logout">Sign Out</button>
        ` : loggedIn ? `
          <span class="user-handle">Loading...</span>
        ` : `
          <button class="btn-login" id="nav-login">Sign In</button>
        `}
      </div>
    `;

    const loginBtn = nav.querySelector('#nav-login');
    if (loginBtn) {
      loginBtn.addEventListener('click', () => BA && BA.login());
    }

    const logoutBtn = nav.querySelector('#nav-logout');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', () => {
        if (BA) BA.logout();
        state.update('user', null);
        state.update('creditBalance', null);
        creditsFetched = false;
        navigate('/');
      });
    }

    if (loggedIn && user && !creditsFetched) {
      creditsFetched = true;
      fetchCreditBalance();
      autoReconnect().catch(() => {});
    }
  }

  async function fetchCreditBalance() {
    try {
      const data = await api.get('/auth/credits');
      state.update('creditBalance', data.balance_cents?.total ?? null);
    } catch {}
  }

  state.subscribe('user', update);
  state.subscribe('creditBalance', update);
  update();
}
