'use strict';

const fs = require('fs');
const path = require('path');
const { pool } = require('./index');

const INITIAL_VERSION = '001_init';
const MIGRATIONS_DIR = path.join(__dirname, 'migrations');

async function applySql(client, version, sql) {
  await client.query('BEGIN');
  try {
    await client.query(sql);
    await client.query('INSERT INTO schema_migrations (version) VALUES ($1)', [version]);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

async function migrate() {
  const client = await pool.connect();

  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    const appliedResult = await client.query('SELECT version FROM schema_migrations');
    const applied = new Set(appliedResult.rows.map((row) => row.version));

    if (!applied.has(INITIAL_VERSION)) {
      console.log('[migrate] Applying clean base schema (drops legacy BillAI tables)...');
      const sql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
      await applySql(client, INITIAL_VERSION, sql);
      applied.add(INITIAL_VERSION);
      console.log('[migrate] Base schema applied.');
    } else {
      console.log('[migrate] Base schema already applied.');
    }

    if (fs.existsSync(MIGRATIONS_DIR)) {
      const files = fs
        .readdirSync(MIGRATIONS_DIR)
        .filter((file) => file.endsWith('.sql'))
        .sort((a, b) => a.localeCompare(b));

      for (const file of files) {
        const version = file.replace(/\.sql$/i, '');
        if (applied.has(version)) continue;

        console.log(`[migrate] Applying ${version}...`);
        const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
        await applySql(client, version, sql);
        applied.add(version);
        console.log(`[migrate] Applied ${version}.`);
      }
    }

    console.log('[migrate] Database is up to date.');
  } finally {
    client.release();
  }
}

migrate()
  .then(() => pool.end())
  .catch(async (error) => {
    console.error('[migrate] Migration failed:', error.message);
    if (error.detail) console.error('[migrate] Detail:', error.detail);
    try {
      await pool.end();
    } finally {
      process.exitCode = 1;
    }
  });
