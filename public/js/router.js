const routes = [];
let currentCleanup = null;

export function route(pattern, handler) {
  const paramNames = [];
  const regex = new RegExp(
    '^' + pattern.replace(/:([^/]+)/g, (_, name) => {
      paramNames.push(name);
      return '([^/]+)';
    }) + '$'
  );
  routes.push({ regex, paramNames, handler });
}

export function navigate(path) {
  history.pushState(null, '', path);
  resolve();
}

function resolve() {
  const pathname = location.pathname;
  const search = location.search;
  const params = {};

  const query = {};
  if (search) {
    new URLSearchParams(search).forEach((v, k) => { query[k] = v; });
  }

  for (const r of routes) {
    const match = pathname.match(r.regex);
    if (match) {
      r.paramNames.forEach((name, i) => { params[name] = decodeURIComponent(match[i + 1]); });

      if (currentCleanup) {
        currentCleanup();
        currentCleanup = null;
      }

      const content = document.getElementById('content');
      content.innerHTML = '';
      currentCleanup = r.handler(content, params, query) || null;
      return;
    }
  }

  // 404
  const content = document.getElementById('content');
  content.innerHTML = '<div class="empty-state"><p>Page not found</p></div>';
}

export function initRouter() {
  window.addEventListener('popstate', resolve);

  document.addEventListener('click', (e) => {
    const link = e.target.closest('a[href]');
    if (!link) return;
    const href = link.getAttribute('href');

    if (!href || href.startsWith('http') || href.startsWith('//') || href.startsWith('#') ||
        href.startsWith('javascript:') || href.startsWith('mailto:') ||
        link.target === '_blank' || e.ctrlKey || e.metaKey || e.shiftKey) {
      return;
    }

    if (href.startsWith('/')) {
      e.preventDefault();
      navigate(href);
    }
  });

  resolve();
}
