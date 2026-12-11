'use strict';

/**
 * Friendly pre-flight check for the database configuration.
 * Run with: npm run check-db
 */

const env = require('../lib/env');
const { pool } = require('../db');

function describeError(error) {
  if (error && typeof error.message === 'string' && error.message.trim()) {
    return error.message;
  }
  if (error && error.errors && error.errors.length > 0) {
    const first = error.errors[0];
    return first.message || first.code || String(first);
  }
  return (error && error.code) || String(error);
}

function maskConnectionString(value) {
  try {
    const url = new URL(value);
    if (url.password) url.password = '***';
    return url.toString();
  } catch {
    return '(could not parse DATABASE_URL)';
  }
}

async function main() {
  console.log('[check-db] DATABASE_URL:', maskConnectionString(env.DATABASE_URL));
  console.log('[check-db] DATABASE_SSL:', env.DATABASE_SSL);
  console.log('[check-db] Connecting to the database...');

  await pool.query('SELECT 1');
  console.log('[check-db] Connection successful.');

  const { rows } = await pool.query(
    "SELECT to_regclass('public.users') AS users_table"
  );

  if (rows[0].users_table) {
    console.log('[check-db] BillAI tables found. You can start the server.');
  } else {
    console.log('[check-db] Connected, but the BillAI tables do not exist yet.');
    console.log('[check-db] Next step: npm run migrate');
  }
}

main()
  .catch((error) => {
    console.error('[check-db] Could not connect:', describeError(error));
    console.error(
      '[check-db] Check DATABASE_URL and DATABASE_SSL in server/.env.'
    );
    console.error('[check-db] Help: verify DATABASE_URL in server/.env (see README).');
    process.exitCode = 1;
  })
  .finally(() => {
    pool.end().catch(() => {});
  });
