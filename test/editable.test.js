'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { start } = require('./helpers');
const { ENTRIES } = require('../src/wording');

let app;
let owner;
let editor;

before(async () => {
  app = await start();
  owner = app.client();
  await owner.signIn();
  await owner.post('/admin/users/add', { username: 'editor.two', email: '', role: 'editor', password: 'editor-synthetic-66', password2: 'editor-synthetic-66' }, { from: '/admin/users/add' });
  editor = app.client();
  await editor.signIn('editor.two', 'editor-synthetic-66');
});
after(() => app.close());

const allWording = (changes) => Object.fromEntries(ENTRIES.map((e) => [e.key, changes[e.key] ?? e.value]));

test('the two sample projects are added hidden and stay out of public pages', async () => {
  const samples = await app.db.rows("SELECT slug, is_published FROM project WHERE slug LIKE 'sample-project-%' ORDER BY slug");
  assert.deepEqual(samples.map((s) => [s.slug, s.is_published]), [['sample-project-1', false], ['sample-project-2', false]]);
  assert.equal((await app.db.one("SELECT count(*)::int AS n FROM project_image i JOIN project p ON p.id = i.project_id WHERE p.slug LIKE 'sample-project-%'")).n, 6);
  const visitor = app.client();
  assert.equal((await visitor.get('/project/sample-project-1')).status, 404);
  assert.doesNotMatch((await visitor.get('/project')).text, /sample-project/);
  assert.doesNotMatch((await visitor.get('/sitemap.xml')).text, /sample-project/);
});

test('hidden pages can be previewed only by signed-in staff', async () => {
  assert.equal((await app.client().get('/project/sample-project-2?preview')).status, 404);
  const page = await editor.get('/project/sample-project-2?preview');
  assert.equal(page.status, 200);
  assert.match(page.text, /class="demo-notice"/);
  assert.match(page.headers.get('x-robots-tag'), /noindex/);
  const id = (await app.db.one("SELECT id FROM project WHERE slug = 'sample-project-2'")).id;
  assert.match((await editor.get(`/admin/m/project/${id}`)).text, /Preview hidden page/);
});

test('owners change page wording and an empty field brings back the original', async () => {
  const saved = await owner.post('/admin/wording', allWording({ nav_projects: 'Our work', start_project: '' }));
  assert.equal(saved.status, 303);
  assert.deepEqual(await app.db.rows('SELECT key, value FROM site_text'), [{ key: 'nav_projects', value: 'Our work' }]);
  assert.match((await app.client().get('/')).text, />Our work</);
  await owner.post('/admin/wording', allWording({}));
  assert.equal((await app.db.one('SELECT count(*)::int AS n FROM site_text')).n, 0);
  assert.doesNotMatch((await app.client().get('/')).text, />Our work</);
});

test('wording is escaped and editors cannot change it', async () => {
  await owner.post('/admin/wording', allWording({ e404_heading: '<b>Gone</b>' }));
  const missing = await app.client().get('/nope');
  assert.match(missing.text, /&lt;b&gt;Gone&lt;\/b&gt;/);
  assert.doesNotMatch(missing.text, /<b>Gone<\/b>/);
  await owner.post('/admin/wording', allWording({}));
  assert.equal((await editor.get('/admin/wording')).status, 403);
  assert.doesNotMatch((await editor.get('/admin')).text, /href="\/admin\/wording"/);
});

test('service groups and project stages can be renamed, added and protected from deletion', async () => {
  const group = await app.db.one("SELECT * FROM service_group WHERE title = 'Review'");
  const renamed = await owner.post(`/admin/m/service_group/${group.id}`, { title: 'Checking', slug: group.slug, button_label: 'Checking work', description: 'Independent checks.', position: String(group.position) });
  assert.equal(renamed.status, 303);
  const services = (await app.client().get('/services')).text;
  assert.match(services, /Checking work/);
  const blocked = await owner.post(`/admin/m/service_group/${group.id}/delete`, {}, { from: `/admin/m/service_group/${group.id}/delete` });
  assert.ok(await app.db.one('SELECT id FROM service_group WHERE id = $1', [group.id]), `delete answered ${blocked.status}`);

  const added = await owner.post('/admin/m/project_stage/add', { title: 'On hold', slug: 'on-hold', button_label: 'View project', position: '9' }, { from: '/admin/m/project_stage/add' });
  assert.equal(added.status, 303);
  const stage = await app.db.one("SELECT id FROM project_stage WHERE slug = 'on-hold'");
  await owner.post(`/admin/m/project_stage/${stage.id}/delete`, {}, { from: `/admin/m/project_stage/${stage.id}/delete` });
  assert.equal((await app.db.rows("SELECT id FROM project_stage WHERE slug = 'on-hold'")).length, 0);
});
