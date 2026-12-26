'use strict';
// Getting a database ready: tables, starting content and the first staff account.
// It runs each time the app starts and does nothing that is already done, so the
// hosting needs no terminal. Several app processes starting together wait in turn.

const fs = require('node:fs');
const path = require('node:path');
const { config } = require('./config');
const { db } = require('./db');
const { MODELS } = require('./models');
const auth = require('./auth');
const { addSamples } = require('./seed/samples');

const LOCK = 7_274_201; // Any fixed number. It makes concurrent starts take turns.

function statements(sql) {
  return sql.split(/;\s*$/m).map((s) => s.replace(/^\s*--.*$/gm, '').trim()).filter(Boolean);
}

async function migrate(q, log) {
  await q.query(`CREATE TABLE IF NOT EXISTS schema_migration (
    name varchar(200) PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`);
  const done = new Set((await q.query('SELECT name FROM schema_migration')).rows.map((r) => r.name));
  const folder = path.join(__dirname, 'migrations');
  for (const file of fs.readdirSync(folder).filter((f) => f.endsWith('.sql')).sort()) {
    if (done.has(file)) continue;
    for (const statement of statements(fs.readFileSync(path.join(folder, file), 'utf8'))) await q.query(statement);
    await q.query('INSERT INTO schema_migration (name) VALUES ($1)', [file]);
    log(`Applied ${file}`);
  }
}

// Table order respects links: a record's group is created before the record.
const ORDER = ['site_settings', 'hero_slide', 'core_value', 'process_step', 'strength', 'service',
  'service_image', 'project_category', 'project', 'project_image', 'department', 'team_member', 'advisor',
  'blog_category', 'blog_tag', 'article', 'project_service', 'article_tag'];

// Starting content and Django exports name the service group and project stage in
// words; the tables now link to the editable lists instead.
async function upgradeRow(q, table, row) {
  const record = { ...row };
  if (table === 'service' && 'category' in record) {
    const found = (await q.query('SELECT id FROM service_group WHERE title = $1', [record.category])).rows[0]
      || (await q.query('SELECT id FROM service_group ORDER BY position, id LIMIT 1')).rows[0];
    delete record.category;
    record.group_id = found.id;
  }
  if (table === 'project' && 'status' in record) {
    const found = (await q.query('SELECT id FROM project_stage WHERE slug = $1', [record.status])).rows[0]
      || (await q.query('SELECT id FROM project_stage ORDER BY position, id LIMIT 1')).rows[0];
    delete record.status;
    record.stage_id = found.id;
  }
  return record;
}

async function seed(q, data, log) {
  const { rows } = await q.query('SELECT count(*)::int AS count FROM site_settings');
  if (rows[0].count) return false;
  for (const table of ORDER) {
    for (const row of data[table] || []) {
      let record = row;
      if (Array.isArray(row)) {
        const [field] = Object.values(table === 'project_service' ? MODELS.project.byName : MODELS.article.byName).filter((f) => f.through === table);
        record = { [field.own]: row[0], [field.other]: row[1] };
      }
      record = await upgradeRow(q, table, record);
      const columns = Object.keys(record);
      await q.query(
        `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map((_, i) => `$${i + 1}`).join(', ')})`,
        columns.map((c) => record[c]),
      );
    }
    if (MODELS[table]) {
      await q.query(`SELECT setval(pg_get_serial_sequence('${table}', 'id'), coalesce(max(id), 1), max(id) IS NOT NULL) FROM ${table}`);
    }
  }
  log('Loaded the starting website content.');
  return true;
}

// The first owner account comes from ADMIN_USERNAME and ADMIN_PASSWORD.
// ADMIN_RESET=true sets that account's password again (creating it if needed), makes it
// an active owner and lifts sign-in lockouts: the way back in for whoever controls the
// hosting settings. Remove ADMIN_RESET and ADMIN_PASSWORD afterwards.
async function ensureAdmin(q, log) {
  const username = (process.env.ADMIN_USERNAME || '').trim();
  const password = process.env.ADMIN_PASSWORD || '';
  const reset = /^(1|true|yes|on)$/i.test(process.env.ADMIN_RESET || '');
  const { rows } = await q.query('SELECT count(*)::int AS count FROM admin_user');
  if (rows[0].count && !reset) return false;
  if (!username || !password) {
    log(rows[0].count
      ? 'ADMIN_RESET is on, but ADMIN_USERNAME or ADMIN_PASSWORD is missing. Nothing was changed.'
      : 'No staff account yet. Set ADMIN_USERNAME and ADMIN_PASSWORD, then restart the app.');
    return false;
  }
  const problem = auth.passwordProblem(password, username);
  if (problem) {
    log(`ADMIN_PASSWORD was not accepted: ${problem} No account was ${reset ? 'changed' : 'created'}.`);
    return false;
  }
  const hash = await auth.hashPassword(password);
  const existing = (await q.query('SELECT id FROM admin_user WHERE username = $1', [username])).rows[0];
  if (existing) {
    await q.query(
      `UPDATE admin_user SET password_hash = $1, role = 'owner', is_active = true, approved = true,
         approved_at = COALESCE(approved_at, now()), updated_at = now() WHERE id = $2`,
      [hash, existing.id],
    );
    await q.query('DELETE FROM login_attempt');
    log(`Set a new password for the owner account ${username}. Now remove ADMIN_RESET and ADMIN_PASSWORD from the settings.`);
  } else {
    await q.query("INSERT INTO admin_user (username, password_hash, role) VALUES ($1, $2, 'owner')", [username, hash]);
    log(`Created the owner account ${username}. You can now remove ADMIN_PASSWORD${reset ? ' and ADMIN_RESET' : ''} from the settings.`);
  }
  return true;
}

function startingContent() {
  return JSON.parse(fs.readFileSync(path.join(__dirname, 'seed', 'content.json'), 'utf8'));
}

async function prepare({ log = console.log, content = startingContent(), seedContent = true } = {}) {
  const handle = await db();
  await handle.tx(async (q) => {
    await q.query('SELECT pg_advisory_xact_lock($1)', [LOCK]);
    await migrate(q, log);
    if (seedContent) {
      await seed(q, content, log);
      await addSamples(q, log);
    }
    await ensureAdmin(q, log);
  });
  fs.mkdirSync(config.mediaRoot, { recursive: true });
}

module.exports = { prepare, startingContent };
