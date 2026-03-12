import { route, navigate, initRouter } from './router.js';
import { api } from './api.js';
import * as state from './state.js';
import { renderNav } from './components/nav.js';
import { renderConversationList } from './components/conversation-list.js';
import { renderHome } from './views/home.js';
import { renderConversation } from './views/conversation.js';
import { renderNewMessage } from './views/new-message.js';
import { renderSettings } from './views/settings.js';
import { renderProfile } from './views/profile.js';

// Initialize Buidlings auth
if (typeof BuidlingsAuth !== 'undefined') {
  BuidlingsAuth.init({ service: 'messingy' });
}

// Routes
route('/', renderHome);
route('/new', renderNewMessage);
route('/settings', renderSettings);
route('/c/:id', renderConversation);
route('/@:handle', renderProfile);

// Catch-all: if contains '.', treat as domain profile (name.sol, name.eth)
route('/:param', (container, params) => {
  if (params.param.includes('.')) {
    return renderProfile(container, { handle: params.param });
  }
  container.innerHTML = '<div class="empty-state"><p>Page not found</p></div>';
});

// Boot
async function init() {
  renderNav();
  renderConversationList();

  const BA = typeof BuidlingsAuth !== 'undefined' ? BuidlingsAuth : null;
  if (BA && BA.isLoggedIn()) {
    try {
      const data = await api.post('/auth/ensure', {});
      state.update('user', data.user);
    } catch (err) {
      console.error('[AUTH] User sync failed:', err.message);
    }
  }

  initRouter();
}

init();
