const mysql = require('mysql2/promise');
const config = require('./config');

let pool = null;
let alexiuzPool = null;

function getPool() {
  if (!pool) {
    pool = mysql.createPool({
      host: config.db.host,
      user: config.db.user,
      password: config.db.password,
      database: config.db.database,
      waitForConnections: true,
      connectionLimit: 10,
      charset: 'utf8mb4',
    });
  }
  return pool;
}

function getAlexiuzPool() {
  if (!alexiuzPool) {
    alexiuzPool = mysql.createPool({
      host: config.alexiuzDb.host,
      user: config.alexiuzDb.user,
      password: config.alexiuzDb.password,
      database: config.alexiuzDb.database,
      waitForConnections: true,
      connectionLimit: 3,
      charset: 'utf8mb4',
    });
  }
  return alexiuzPool;
}

module.exports = { getPool, getAlexiuzPool };
