const { Pool } = require('pg');

const pool = new Pool({
  host: process.env.DATABASE_HOST || 'localhost',
  port: process.env.DATABASE_PORT || 5432,
  database: process.env.DATABASE_NAME || 'tpt_smartcity',
  user: process.env.DATABASE_USER || 'postgres',
  password: process.env.DATABASE_PASSWORD || 'development_password_123',
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});

pool.on('error', (err) => {
  console.error('Unexpected database error', err);
  process.exit(-1);
});

/**
 * Tracked query function that records metrics if a metrics registry is provided
 * @param {string} text - SQL query text
 * @param {Array} params - Query parameters
 * @param {Object} metrics - Optional metrics registry with dbQueryDuration and dbQueryTotal
 * @param {string} queryName - Optional name for the query for metrics labeling
 */
async function query(text, params, metrics = null, queryName = 'unnamed') {
  const start = process.hrtime.bigint();
  try {
    const result = await pool.query(text, params);
    const durationNs = Number(process.hrtime.bigint() - start);
    const durationSec = durationNs / 1e9;

    if (metrics) {
      metrics.dbQueryDuration.observe({ query_name: queryName }, durationSec);
      metrics.dbQueryTotal.inc({ query_name: queryName, status: 'success' });
      metrics.dbPoolSize.set(pool.totalCount);
    }

    return result;
  } catch (err) {
    const durationNs = Number(process.hrtime.bigint() - start);
    const durationSec = durationNs / 1e9;

    if (metrics) {
      metrics.dbQueryDuration.observe({ query_name: queryName }, durationSec);
      metrics.dbQueryTotal.inc({ query_name: queryName, status: 'error' });
      metrics.dbPoolSize.set(pool.totalCount);
    }

    throw err;
  }
}

module.exports = {
  query: (text, params, metrics, queryName) => query(text, params, metrics, queryName),
  getClient: () => pool.connect(),
  pool
};
