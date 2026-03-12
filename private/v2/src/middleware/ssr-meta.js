const fs = require('fs');
const path = require('path');
const { Router } = require('express');
const { getPool } = require('../db');

const router = Router();

const INDEX_PATH = path.resolve(__dirname, '../../../../public/index.html');
let templateCache = null;

function getTemplate() {
  if (!templateCache) {
    templateCache = fs.readFileSync(INDEX_PATH, 'utf-8');
  }
  return templateCache;
}

if (process.env.NODE_ENV !== 'production') {
  setInterval(() => { templateCache = null; }, 30000);
}

function escAttr(str) {
  if (!str) return '';
  return String(str).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function injectMeta(template, { title, description, ogType, ogUrl, statusCode }) {
  const metaTags = `<title>${escAttr(title)}</title>
    <meta name="description" content="${escAttr(description)}">
    <meta property="og:title" content="${escAttr(title)}">
    <meta property="og:description" content="${escAttr(description)}">
    <meta property="og:type" content="${ogType || 'website'}">
    <meta property="og:url" content="${escAttr(ogUrl)}">
    <meta property="og:site_name" content="Messingy">
    <meta name="twitter:card" content="summary">
    <meta name="twitter:title" content="${escAttr(title)}">
    <meta name="twitter:description" content="${escAttr(description)}">`;

  return template.replace('<title>Messingy</title>', metaTags);
}

// Handle root
router.get('/', async (req, res) => {
  const html = injectMeta(getTemplate(), {
    title: 'Messingy — Web3 Private Messaging',
    description: 'Wallet-to-wallet encrypted messaging with anti-spam and on-chain proof.',
    ogType: 'website',
    ogUrl: 'https://messingy.com/',
  });
  res.type('html').send(html);
});

// Handle all paths
router.get('/*', async (req, res) => {
  const urlPath = req.params[0] || '';
  const segment = urlPath.split('/')[0];

  let meta = {
    title: 'Messingy',
    description: 'Wallet-to-wallet encrypted messaging with anti-spam and on-chain proof.',
    ogType: 'website',
    ogUrl: `https://messingy.com/${urlPath}`,
    statusCode: 200,
  };

  try {
    if (segment.startsWith('@')) {
      const username = segment.slice(1);
      meta.title = `@${escAttr(username)} | Messingy`;
      meta.description = `Message @${escAttr(username)} on Messingy.`;
    } else if (segment.includes('.')) {
      // Domain name like name.sol or name.eth
      meta.title = `${escAttr(segment)} | Messingy`;
      meta.description = `Message ${escAttr(segment)} on Messingy.`;
    }
  } catch (err) {
    console.error('[SSR-META] Error:', err.message);
  }

  const html = injectMeta(getTemplate(), meta);
  res.status(meta.statusCode).type('html').send(html);
});

module.exports = router;
