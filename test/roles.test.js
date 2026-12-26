'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { start } = require('./helpers');

let app;
let owner;
let editor;
const token = (page) => (/name="csrfmiddlewaretoken" value="([^"]+)"/.exec(page.text) || [])[1];

before(async () => {
  app = await start();
  owner = app.client();
  await owner.signIn();
  const added = await owner.post('/admin/users/add', { username: 'editor.one', email: '', role: 'editor', password: 'editor-synthetic-55', password2: 'editor-synthetic-55' }, { from: '/admin/users/add' });
  assert.equal(added.status, 303);
  editor = app.client();
  assert.equal((await editor.signIn('editor.one', 'editor-synthetic-55')).status, 303);
});
after(() => app.close());

test('the first account from the settings is an owner', async () => {
  assert.equal((await app.db.one("SELECT role FROM admin_user WHERE username = 'staffer'")).role, 'owner');
  assert.match((await owner.get('/admin')).text, /href="\/admin\/users"/);
});

test('editors manage content and messages', async () => {
  for (const p of ['/admin', '/admin/m/project', '/admin/m/service/add', '/admin/m/article', '/admin/m/inquiry', '/admin/account']) {
    assert.equal((await editor.get(p)).status, 200, p);
  }
  const page = await editor.get('/admin');
  assert.doesNotMatch(page.text, /href="\/admin\/users"/);
  assert.doesNotMatch(page.text, /Contact details and texts/);
});

test('editors cannot open or change staff accounts or the site texts', async () => {
  for (const p of ['/admin/users', '/admin/users/add', '/admin/users/1', '/admin/m/site_settings', '/admin/m/site_settings/1']) {
    const page = await editor.get(p);
    assert.equal(page.status, 403, p);
    assert.match(page.text, /Only an owner can open this/);
  }
  const page = await editor.get('/admin');
  const csrfmiddlewaretoken = token(page);
  const me = await app.db.one("SELECT id FROM admin_user WHERE username = 'editor.one'");
  assert.equal((await editor.send('/admin/users/add', { csrfmiddlewaretoken, username: 'sneaky', password: 'sneaky-synthetic-11', password2: 'sneaky-synthetic-11', role: 'owner' })).status, 403);
  assert.equal((await editor.send(`/admin/users/${me.id}`, { csrfmiddlewaretoken, email: '', role: 'owner', is_active: '1' })).status, 403);
  assert.equal((await editor.send('/admin/users/1/delete', { csrfmiddlewaretoken })).status, 403);
  assert.equal((await editor.send('/admin/m/site_settings/1', { csrfmiddlewaretoken, footer_text: 'x' })).status, 403);
  assert.equal(await app.db.one("SELECT id FROM admin_user WHERE username = 'sneaky'"), null);
  assert.equal((await app.db.one('SELECT role FROM admin_user WHERE id = $1', [me.id])).role, 'editor');
});

test('editors cannot approve sign-ups', async () => {
  await app.db.query('DELETE FROM login_attempt');
  await app.client().post('/admin/signup', { username: 'waiting.one', email: 'w@example.test', password: 'waiting-synthetic-3', password2: 'waiting-synthetic-3' });
  const row = await app.db.one("SELECT id, role FROM admin_user WHERE username = 'waiting.one'");
  assert.equal(row.role, 'editor', 'sign-ups are editors');
  const page = await editor.get('/admin');
  assert.equal((await editor.send(`/admin/users/${row.id}/approve`, { csrfmiddlewaretoken: token(page) })).status, 403);
  assert.equal((await app.db.one('SELECT approved FROM admin_user WHERE id = $1', [row.id])).approved, false);
});

test('an owner can promote an editor, but not change their own role', async () => {
  const me = await app.db.one("SELECT id FROM admin_user WHERE username = 'staffer'");
  const own = await owner.get(`/admin/users/${me.id}`);
  assert.doesNotMatch(own.text, /id="u-role"/);
  await owner.send(`/admin/users/${me.id}`, { csrfmiddlewaretoken: token(own), email: '', role: 'editor' });
  assert.equal((await app.db.one('SELECT role FROM admin_user WHERE id = $1', [me.id])).role, 'owner');

  const target = await app.db.one("SELECT id FROM admin_user WHERE username = 'editor.one'");
  const page = await owner.get(`/admin/users/${target.id}`);
  const saved = await owner.send(`/admin/users/${target.id}`, { csrfmiddlewaretoken: token(page), email: '', role: 'owner', is_active: '1' });
  assert.equal(saved.status, 303);
  assert.equal((await editor.get('/admin/users')).status, 200, 'the promoted account now sees staff accounts');
});
