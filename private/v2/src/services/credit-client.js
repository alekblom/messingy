const http = require('http');

const BUIDLINGS_BASE = 'http://127.0.0.1:3200';

function request(method, path, token, body) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, BUIDLINGS_BASE);
    const payload = body ? JSON.stringify(body) : null;

    const opts = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname,
      method,
      headers: {
        'Authorization': `Bearer ${token}`,
        ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {}),
      },
    };

    const req = http.request(opts, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          resolve({ status: res.statusCode, data: parsed });
        } catch {
          reject(new Error('Invalid JSON from Buidlings gateway'));
        }
      });
    });

    req.on('error', (err) => reject(err));
    req.setTimeout(5000, () => { req.destroy(); reject(new Error('Buidlings gateway timeout')); });
    if (payload) req.write(payload);
    req.end();
  });
}

async function checkBalance(token) {
  const { status, data } = await request('GET', '/api/credits/balance', token);
  if (status !== 200) throw new Error(data?.error?.message || 'Failed to check balance');
  return data;
}

async function deductCredit(token, action) {
  const { status, data } = await request('POST', '/api/credits/deduct', token, { action });
  if (status === 402) {
    const err = new Error(data?.error?.message || 'Insufficient credits');
    err.code = 'INSUFFICIENT_CREDITS';
    err.status = 402;
    err.buyCreditsUrl = data?.buy_credits_url || 'https://alexiuz.com/credits';
    err.requiredCents = data?.error?.required_cents;
    throw err;
  }
  if (status !== 200) throw new Error(data?.error?.message || 'Credit deduction failed');
  return data;
}

module.exports = { checkBalance, deductCredit };
