'use strict';

const { Pool } = require('pg');
const env = require('../lib/env');

const pool = new Pool({
  connectionString: env.DATABASE_URL,
  ssl: env.DATABASE_SSL
    ? { rejectUnauthorized: env.DATABASE_SSL_REJECT_UNAUTHORIZED }
    : false,
  max: env.PG_POOL_MAX,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
  maxUses: 7_500,
  application_name: 'billai-api',
});

pool.on('error', (error) => {
  // Idle client errors should never crash the process.
  console.error('[db] Unexpected idle client error:', error.message);
});

async function query(text, params) {
  return pool.query(text, params);
}

/**
 * Runs `work` inside a transaction using a dedicated client.
 * The callback receives the client and must use it for every query.
 */
async function withTransaction(work) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      console.error('[db] Rollback failed:', rollbackError.message);
    }
    throw error;
  } finally {
    client.release();
  }
}

module.exports = {
  query,
  pool,
  withTransaction,
};
