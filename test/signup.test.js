'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { start } = require('./helpers');

const { beforeEach } = require('node:test');
let app;
before(async () => { app = await start(); });
// Each test starts with a fresh sign-up allowance for the test address.
beforeEach(async () => { if (app) await app.db.query('DELETE FROM login_attempt'); });
after(() => app.close());

const token = (page) => (/name="csrfmiddlewaretoken" value="([^"]+)"/.exec(page.text) || [])[1];
const request = { username: 'new.editor', email: 'Editor@Example.test', password: 'strong-synthetic-77', password2: 'strong-synthetic-77' };

test('the sign-in page links to sign-up', async () => {
  const page = await app.client().get('/admin/login');
  assert.match(page.text, /href="\/admin\/signup"/);
});

test('weak or wrong details are explained', async () => {
  const page = await app.client().post('/admin/signup', { username: 'x', email: 'nope', password: 'short1', password2: 'short1' });
  assert.equal(page.status, 200);
  assert.match(page.text, /Use 3 to 150 letters/);
  assert.match(page.text, /Enter a valid email address\./);
  assert.match(page.text, /Use at least 12 characters\./);
  const letters = await app.client().post('/admin/signup', { ...request, password: 'onlylettershere', password2: 'onlylettershere' });
  assert.match(letters.text, /at least one number or symbol/);
  const taken = await app.client().post('/admin/signup', { ...request, username: 'Staffer' });
  assert.match(taken.text, /This username is taken/);
  const mismatch = await app.client().post('/admin/signup', { ...request, password2: 'different-synthetic-1' });
  assert.match(mismatch.text, /The two passwords are different\./);
});

test('a new account waits for approval, then can sign in', async () => {
  const sent = await app.client().post('/admin/signup', request);
  assert.match(sent.text, /Request sent/);
  const row = await app.db.one("SELECT * FROM admin_user WHERE username = 'new.editor'");
  assert.equal(row.approved, false);
  assert.equal(row.email, 'editor@example.test');
  assert.match(row.password_hash, /^scrypt\$/);

  const editor = app.client();
  const early = await editor.signIn('new.editor', 'strong-synthetic-77');
  assert.match(early.text, /waiting for approval/);
  assert.equal((await editor.get('/admin')).status, 303);
  // A wrong password does not reveal that the account exists.
  const wrong = await app.client().signIn('new.editor', 'wrong-synthetic-00');
  assert.match(wrong.text, /Enter a correct username and password/);

  const staff = app.client();
  await staff.signIn();
  const users = await staff.get('/admin/users');
  assert.match(users.text, /Waiting for approval/);
  assert.match(users.text, /<span class="badge">1<span class="sr-only"> waiting for approval/);
  const approved = await staff.send(`/admin/users/${row.id}/approve`, { csrfmiddlewaretoken: token(users) });
  assert.equal(approved.status, 303);
  assert.equal((await editor.signIn('new.editor', 'strong-synthetic-77')).status, 303);
  assert.equal((await editor.get('/admin')).status, 200);
});

test('an admin can reject a request', async () => {
  await app.client().post('/admin/signup', { ...request, username: 'unknown.person', email: 'unknown@example.test' });
  const row = await app.db.one("SELECT id FROM admin_user WHERE username = 'unknown.person'");
  const staff = app.client();
  await staff.signIn();
  const users = await staff.get('/admin/users');
  assert.equal((await staff.send(`/admin/users/${row.id}/delete`, { csrfmiddlewaretoken: token(users) })).status, 303);
  assert.equal(await app.db.one("SELECT id FROM admin_user WHERE username = 'unknown.person'"), null);
});

test('approving needs a signed-in admin and a valid form', async () => {
  await app.client().post('/admin/signup', { ...request, username: 'self.approver', email: 'self@example.test' });
  const row = await app.db.one("SELECT id FROM admin_user WHERE username = 'self.approver'");
  assert.equal((await app.client().send(`/admin/users/${row.id}/approve`, {})).status, 403);
  assert.equal((await app.db.one('SELECT approved FROM admin_user WHERE id = $1', [row.id])).approved, false);
});

test('automated sign-ups are ignored and repeated attempts are limited', async () => {
  const bot = await app.client().post('/admin/signup', { ...request, username: 'bot.account', email: 'bot@example.test', website: 'http://spam.test' });
  assert.match(bot.text, /Request sent/);
  assert.equal(await app.db.one("SELECT id FROM admin_user WHERE username = 'bot.account'"), null);
  await app.db.query('DELETE FROM login_attempt');
  const visitor = app.client();
  for (let i = 0; i < 5; i += 1) await visitor.post('/admin/signup', { username: 'x' });
  const blocked = await visitor.post('/admin/signup', { ...request, username: 'late.person' });
  assert.equal(blocked.status, 429);
  assert.match(blocked.text, /Too many sign-up attempts/);
});
