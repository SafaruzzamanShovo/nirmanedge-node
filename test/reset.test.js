'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { start } = require('./helpers');
const { prepare } = require('../src/setup');

let app;
const messages = [];
const log = (m) => messages.push(m);

before(async () => { app = await start(); });
after(() => {
  delete process.env.ADMIN_RESET;
  return app.close();
});

const restart = async (env) => {
  Object.assign(process.env, env);
  messages.length = 0;
  await prepare({ log });
};

test('without ADMIN_RESET, a changed ADMIN_PASSWORD changes nothing', async () => {
  await restart({ ADMIN_PASSWORD: 'another-synthetic-77' });
  assert.equal(messages.filter((m) => /owner account/.test(m)).length, 0);
  assert.equal((await app.client().signIn('staffer', 'another-synthetic-77')).status, 200);
});

test('ADMIN_RESET sets the password again, lifts lockouts and makes an active owner', async () => {
  await app.db.query("UPDATE admin_user SET is_active = false, role = 'editor' WHERE username = 'staffer'");
  await app.db.query("INSERT INTO login_attempt (key, expires_at, count) VALUES ('x', now() + interval '1 hour', 99)");
  await restart({ ADMIN_RESET: 'true', ADMIN_PASSWORD: 'reset-synthetic-88' });
  assert.match(messages.join('\n'), /Set a new password for the owner account staffer/);
  assert.doesNotMatch(messages.join('\n'), /reset-synthetic-88/);
  const user = await app.db.one("SELECT role, is_active FROM admin_user WHERE username = 'staffer'");
  assert.deepEqual([user.role, user.is_active], ['owner', true]);
  assert.equal((await app.db.one('SELECT count(*)::int AS n FROM login_attempt')).n, 0);
  assert.equal((await app.client().signIn('staffer', 'reset-synthetic-88')).status, 303);
});

test('ADMIN_RESET with a weak password changes nothing and says why', async () => {
  await restart({ ADMIN_RESET: 'true', ADMIN_PASSWORD: 'short1' });
  assert.match(messages.join('\n'), /ADMIN_PASSWORD was not accepted: Use at least 12 characters\. No account was changed\./);
  assert.equal((await app.client().signIn('staffer', 'reset-synthetic-88')).status, 303);
});
