const express = require('express');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const config = require('./config');

const authRoutes = require('./routes/auth');
const conversationsRoutes = require('./routes/conversations');
const messagesRoutes = require('./routes/messages');
const contactsRoutes = require('./routes/contacts');
const settingsRoutes = require('./routes/settings');
const { startBatcher } = require('./services/merkle-batcher');
const ssrMeta = require('./middleware/ssr-meta');

const app = express();

app.use(cors({
  origin: [
    'https://messingy.com',
    'https://www.messingy.com',
    'http://localhost:3104',
  ],
  credentials: true,
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

app.use(express.json({ limit: '100kb' }));

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api', apiLimiter);

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'messingy-v2' });
});

app.use('/api/auth', authRoutes);
app.use('/api/conversations', conversationsRoutes);
app.use('/api/messages', messagesRoutes);
app.use('/api/contacts', contactsRoutes);
app.use('/api/settings', settingsRoutes);

// SSR meta injection for crawler/social sharing (proxied from Apache /_render/*)
app.use('/_render', ssrMeta);

app.use((err, req, res, _next) => {
  console.error('[ERROR]', err.message);
  res.status(500).json({ error: { message: 'Internal server error.', code: 'INTERNAL' } });
});

app.listen(config.port, '127.0.0.1', () => {
  console.log(`[Messingy v2] Listening on 127.0.0.1:${config.port}`);
  startBatcher();
});
