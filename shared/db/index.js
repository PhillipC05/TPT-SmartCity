/**
 * Shared database connection module.
 * All services import from here for a single PostgreSQL pool.
 */
const { Pool } = require('pg');

const poolConfig = {
  host: process.env.DATABASE_HOST || 'localhost',
  port: parseInt(process.env.DATABASE_PORT || '5432', 10),
  database: process.env.DATABASE_NAME || 'tpt_smartcity',
  user: process.env.DATABASE_USER || 'postgres',
  password: process.env.DATABASE_PASSWORD || 'development_password_123',
  ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : false,
  max: parseInt(process.env.DATABASE_POOL_MAX || '20', 10),
  idleTimeoutMillis: parseInt(process.env.DATABASE_IDLE_TIMEOUT || '30000', 10),
  connectionTimeoutMillis: parseInt(process.env.DATABASE_CONNECT_TIMEOUT || '5000', 10)
};

const pool = new Pool(poolConfig);

pool.on('error', (err) => {
  console.error('Unexpected database pool error:', err);
});

/**
 * Execute a query with parameterized values.
 * @param {string} text - SQL query text
 * @param {Array} [params] - Parameterized values
 * @returns {Promise<QueryResult>}
 */
async function query(text, params) {
  return pool.query(text, params);
}

/**
 * Get a client from the pool for transactions.
 * @returns {Promise<PoolClient>}
 */
async function getClient() {
  return pool.connect();
}

/**
 * Test database connectivity.
 * @returns {Promise<boolean>}
 */
async function testConnection() {
  try {
    await pool.query('SELECT 1');
    return true;
  } catch (err) {
    return false;
  }
}

module.exports = { query, getClient, testConnection, pool };