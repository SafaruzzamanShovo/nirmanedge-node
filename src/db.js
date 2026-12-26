'use strict';
// One small interface over two engines: PostgreSQL through "pg" on the hosting, and
// PGlite (PostgreSQL compiled to WebAssembly) for local work and tests.
//   DATABASE_URL=postgresql://user:password@localhost:5432/name
//   DATABASE_URL=pglite:memory   or   pglite:./local-data

const path = require('node:path');
const { config } = require('./config');

let engine = null;

async function open(url = config.databaseUrl) {
  if (url.startsWith('pglite:')) {
    const { PGlite } = require('@electric-sql/pglite');
    const where = url.slice('pglite:'.length);
    // Dates stay as text "YYYY-MM-DD", the same as with pg below.
    const options = { parsers: { 1082: (value) => value } };
    const lite = where === 'memory' ? new PGlite(options) : new PGlite(path.resolve(config.root, where), options);
    await lite.waitReady;
    return {
      kind: 'pglite',
      query: (text, params = []) => lite.query(text, params),
      exec: (text) => lite.exec(text),
      async tx(work) {
        return lite.transaction((tx) => work({ query: (text, params = []) => tx.query(text, params) }));
      },
      close: () => lite.close(),
    };
  }
  const { Pool, types } = require('pg');
  // Dates stay as text "YYYY-MM-DD" so a calendar day never shifts with time zones.
  types.setTypeParser(1082, (value) => value);
  const pool = new Pool({ connectionString: url, max: 5, idleTimeoutMillis: 30000 });
  return {
    kind: 'pg',
    query: (text, params = []) => pool.query(text, params),
    exec: (text) => pool.query(text),
    async tx(work) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await work({ query: (text, params = []) => client.query(text, params) });
        await client.query('COMMIT');
        return result;
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    },
    close: () => pool.end(),
  };
}

async function db() {
  if (!engine) engine = open();
  return engine;
}

async function query(text, params) {
  return (await db()).query(text, params);
}

async function rows(text, params) {
  return (await query(text, params)).rows;
}

async function one(text, params) {
  return (await query(text, params)).rows[0] || null;
}

async function tx(work) {
  return (await db()).tx(work);
}

async function close() {
  if (engine) {
    const handle = await engine;
    engine = null;
    await handle.close();
  }
}

// Tests swap in a fresh database.
function use(url) {
  engine = open(url);
  return engine;
}

module.exports = { db, query, rows, one, tx, close, use };
