require('dotenv').config();

module.exports = {
  port: parseInt(process.env.PORT, 10) || 3104,
  nodeEnv: process.env.NODE_ENV || 'development',
  jwtSecret: process.env.JWT_SECRET || 'change-me-in-production',

  db: {
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || '',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'internetieruser_messingydb',
  },

  alexiuzDb: {
    host: process.env.ALEXIUZ_DB_HOST || 'localhost',
    user: process.env.ALEXIUZ_DB_USER || '',
    password: process.env.ALEXIUZ_DB_PASSWORD || '',
    database: process.env.ALEXIUZ_DB_NAME || 'internetieruser_alexiuzdb',
  },

  provifier: {
    baseUrl: process.env.PROVIFIER_BASE_URL || 'http://127.0.0.1:3002',
    apiKey: process.env.PROVIFIER_API_KEY || '',
  },

  blockinity: {
    baseUrl: process.env.BLOCKINITY_BASE_URL || 'http://127.0.0.1:3003',
    apiKey: process.env.BLOCKINITY_API_KEY || '',
  },

  sui: {
    blockinityPackageId: process.env.BLOCKINITY_PACKAGE_ID || '',
  },

  buidlings: {
    baseUrl: process.env.BUIDLINGS_BASE_URL || 'http://127.0.0.1:3200',
  },

  dailyMessageLimit: parseInt(process.env.DAILY_MESSAGE_LIMIT, 10) || 100,
  batchIntervalMs: parseInt(process.env.BATCH_INTERVAL_MS, 10) || 3600000,
};
