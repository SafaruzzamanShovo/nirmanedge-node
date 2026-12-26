'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { start, png, file } = require('./helpers');

let app;
let staff;
before(async () => {
  app = await start();
  staff = app.client();
  const signedIn = await staff.signIn();
  assert.equal(signedIn.status, 303);
});
after(() => app.close());

const token = (page) => (/name="csrfmiddlewaretoken" value="([^"]+)"/.exec(page.text) || [])[1];

test('visitors who are not signed in cannot use the admin', async () => {
  const visitor = app.client();
  for (const p of ['/admin', '/admin/m/service', '/admin/m/inquiry/1', '/admin/users', '/admin/account']) {
    const page = await visitor.get(p);
    assert.equal(page.status, 303, p);
    assert.match(page.headers.get('location'), /^\/admin\/login\?next=/);
  }
  const post = await visitor.send('/admin/m/service/add', { title: 'Sneaky' });
  assert.equal(post.status, 403);
  const { count } = await app.db.one("SELECT count(*)::int AS count FROM service WHERE title = 'Sneaky'");
  assert.equal(count, 0);
});

test('a wrong password is refused, and many attempts are blocked', async () => {
  const visitor = app.client();
  const wrong = await visitor.signIn('staffer', 'not-the-password');
  assert.equal(wrong.status, 200);
  assert.match(wrong.text, /Enter a correct username and password/);
  for (let i = 0; i < 10; i += 1) await visitor.signIn('blocked-name', 'wrong-password');
  const blocked = await visitor.signIn('blocked-name', 'wrong-password');
  assert.match(blocked.text, /Too many failed sign-ins/);
});

test('sign-in goes back to the page asked for, but never off the admin', async () => {
  const visitor = app.client();
  const page = await visitor.post('/admin/login', { username: 'staffer', password: 'synthetic-pass-42', next: '/admin/m/service' }, { from: '/admin/login?next=/admin/m/service' });
  assert.equal(page.headers.get('location'), '/admin/m/service');
  const other = app.client();
  const offsite = await other.post('/admin/login', { username: 'staffer', password: 'synthetic-pass-42', next: '//evil.test/' });
  assert.equal(offsite.headers.get('location'), '/admin');
});

test('the overview lists every section', async () => {
  const page = await staff.get('/admin');
  assert.equal(page.status, 200);
  for (const title of ['Messages', 'Consultations', 'Projects', 'Project photos', 'Building types', 'Services', 'Team members',
    'Departments', 'Advisors', 'Contact details and texts', 'Homepage pictures', 'Principles', 'Articles', 'Tags']) {
    assert.match(page.text, new RegExp(`>${title}<`), title);
  }
  assert.equal(page.headers.get('cache-control'), 'no-store');
  assert.match(page.headers.get('x-robots-tag'), /noindex/);
});

test('every section list and every edit page opens', async () => {
  const { MODELS } = require('../src/models');
  for (const key of Object.keys(MODELS)) {
    const list = await staff.get(`/admin/m/${key}`);
    assert.ok([200, 303].includes(list.status), key);
    const first = await app.db.one(`SELECT id FROM ${key} ORDER BY id LIMIT 1`);
    if (first) assert.equal((await staff.get(`/admin/m/${key}/${first.id}`)).status, 200, `${key} edit`);
    if (!MODELS[key].inbox && !MODELS[key].singleton) assert.equal((await staff.get(`/admin/m/${key}/add`)).status, 200, `${key} add`);
  }
  assert.equal((await staff.get('/admin/m/not_a_table')).status, 404);
});

test('add, edit and delete a service', async () => {
  const review = await app.db.one("SELECT id FROM service_group WHERE title = 'Review'");
  const added = await staff.post('/admin/m/service/add', {
    title: 'Façade Review', slug: '', description: 'Checks facade drawings.', position: '20', is_published: '1',
    publish_at: '2025-01-01T09:00', seo_title: '', meta_description: '', group_id: String(review.id), brief: 'Bring the elevations.',
  }, { multipart: true, from: '/admin/m/service/add' });
  assert.equal(added.status, 303, added.text.slice(0, 300));
  const row = await app.db.one("SELECT * FROM service WHERE title = 'Façade Review'");
  assert.equal(row.slug, 'facade-review');
  assert.equal(row.publish_at.toISOString(), '2025-01-01T03:00:00.000Z', 'Bangladesh time is stored as UTC');
  assert.match((await app.client().get('/services')).text, /Façade Review/);

  const edited = await staff.post(`/admin/m/service/${row.id}`, {
    title: 'Façade Review', slug: 'facade-review', description: 'Changed.', position: '20',
    publish_at: '2025-01-01T09:00', seo_title: '', meta_description: '', group_id: String(review.id), brief: 'Bring the elevations.',
  }, { multipart: true, from: `/admin/m/service/${row.id}` });
  assert.equal(edited.status, 303);
  assert.equal((await app.db.one('SELECT is_published FROM service WHERE id = $1', [row.id])).is_published, false, 'unticked box hides it');
  assert.equal((await app.client().get('/services/facade-review')).status, 404);

  const confirm = await staff.get(`/admin/m/service/${row.id}/delete`);
  assert.match(confirm.text, /Yes, delete/);
  const gone = await staff.send(`/admin/m/service/${row.id}/delete`, { csrfmiddlewaretoken: token(confirm) });
  assert.equal(gone.status, 303);
  assert.equal(await app.db.one('SELECT id FROM service WHERE id = $1', [row.id]), null);
});

test('mistakes in the admin form are shown and nothing is saved', async () => {
  const review = await app.db.one("SELECT id FROM service_group WHERE title = 'Review'");
  const page = await staff.post('/admin/m/service/add', {
    title: '', slug: 'Bad Slug!', position: 'x', publish_at: 'tomorrow', group_id: '99999', brief: '',
  }, { multipart: true, from: '/admin/m/service/add' });
  assert.equal(page.status, 200);
  assert.match(page.text, /Please correct the problems below/);
  assert.match(page.text, /Use only letters, numbers, hyphens and underscores\./);
  assert.match(page.text, /Enter a whole number\./);
  assert.match(page.text, /Enter a date and time\./);
  assert.match(page.text, /Choose one of the options\./);
  assert.match(page.text, /id="f-title" name="title"[^>]*aria-invalid="true"/);
  const dup = await staff.post('/admin/m/service/add', {
    title: 'Copy', slug: 'structural-design', position: '0', publish_at: '2025-01-01T09:00', group_id: String(review.id), brief: 'x',
  }, { multipart: true, from: '/admin/m/service/add' });
  assert.match(dup.text, /Another entry already uses this web address name\./);
});

test('photos: upload, rules for showing, replacement and removal', async () => {
  const project = await app.db.one('SELECT id FROM project LIMIT 1');
  const base = {
    project_id: String(project.id), title: 'Roof garden', slug: '', description: '', position: '9',
    publish_at: '2025-01-01T09:00', seo_title: '', meta_description: '', bundled_image: '', image_alt: '', image_credit: '',
  };
  const noRights = await staff.post('/admin/m/project_image/add', { ...base, is_published: '1', image: file(png(), 'roof.png') },
    { multipart: true, from: '/admin/m/project_image/add' });
  assert.match(noRights.text, /Tick this box to confirm you may use the photo\./);
  const noPhoto = await staff.post('/admin/m/project_image/add', { ...base, is_published: '1' }, { multipart: true, from: '/admin/m/project_image/add' });
  assert.match(noPhoto.text, /Upload a photo or choose a built-in picture/);
  const wrongType = await staff.post('/admin/m/project_image/add', { ...base, rights_confirmed: '1', image: file(Buffer.from('not an image'), 'roof.png') },
    { multipart: true, from: '/admin/m/project_image/add' });
  assert.match(wrongType.text, /The image is damaged or unreadable\./);
  const mismatch = await staff.post('/admin/m/project_image/add', { ...base, rights_confirmed: '1', image: file(png(), 'roof.jpg', 'image/jpeg') },
    { multipart: true, from: '/admin/m/project_image/add' });
  assert.match(mismatch.text, /Use a JPEG, PNG or WebP with a matching extension\./);

  const ok = await staff.post('/admin/m/project_image/add', { ...base, is_published: '1', rights_confirmed: '1', image: file(png(8, 5), 'roof.png') },
    { multipart: true, from: '/admin/m/project_image/add' });
  assert.equal(ok.status, 303, ok.text.slice(0, 400));
  const photo = await app.db.one("SELECT * FROM project_image WHERE title = 'Roof garden'");
  assert.match(photo.image, /^editorial\/[a-f0-9]{32}\.png$/);
  assert.deepEqual([photo.image_width, photo.image_height], [8, 5]);
  assert.equal(photo.image_alt, 'Roof garden', 'the title describes the photo when left empty');
  const served = await app.client().get(`/media/${photo.image}`);
  assert.equal(served.status, 200);
  assert.match((await app.client().get('/project/kamal-palace')).text, new RegExp(`/media/${photo.image}`));

  // Replacing the photo removes the old file.
  const first = path.join(app.media, photo.image);
  assert.ok(fs.existsSync(first));
  await staff.post(`/admin/m/project_image/${photo.id}`, { ...base, slug: photo.slug, is_published: '1', rights_confirmed: '1', image_alt: 'Roof garden', image: file(png(6, 6), 'new.png') },
    { multipart: true, from: `/admin/m/project_image/${photo.id}` });
  const replaced = await app.db.one('SELECT image FROM project_image WHERE id = $1', [photo.id]);
  assert.notEqual(replaced.image, photo.image);
  assert.ok(!fs.existsSync(first));

  const confirm = await staff.get(`/admin/m/project_image/${photo.id}/delete`);
  await staff.send(`/admin/m/project_image/${photo.id}/delete`, { csrfmiddlewaretoken: token(confirm) });
  assert.ok(!fs.existsSync(path.join(app.media, replaced.image)));
});

test('several project photos at once', async () => {
  const project = await app.db.one('SELECT id FROM project LIMIT 1');
  const before = (await app.db.one('SELECT count(*)::int AS count FROM project_image WHERE project_id = $1', [project.id])).count;
  const refused = await staff.post(`/admin/m/project/${project.id}/photos`, { photos: [file(png(), 'a.png'), file(png(), 'b.png')] },
    { multipart: true, from: `/admin/m/project/${project.id}` });
  assert.equal(refused.status, 303);
  assert.match((await staff.get(`/admin/m/project/${project.id}`)).text, /Tick the box to confirm you may use these photos\./);
  const added = await staff.post(`/admin/m/project/${project.id}/photos`, { rights_confirmed: '1', photos: [file(png(), 'a.png'), file(png(), 'b.png')] },
    { multipart: true, from: `/admin/m/project/${project.id}` });
  assert.equal(added.status, 303);
  assert.match((await staff.get(`/admin/m/project/${project.id}`)).text, /2 photos added\./);
  const after = (await app.db.one('SELECT count(*)::int AS count FROM project_image WHERE project_id = $1', [project.id])).count;
  assert.equal(after, before + 2);
});

test('a group in use cannot be deleted', async () => {
  const category = await app.db.one('SELECT id FROM project_category LIMIT 1');
  const page = await staff.get(`/admin/m/project_category/${category.id}/delete`);
  assert.match(page.text, /cannot be deleted because 1 projects still use it/);
  const tried = await staff.send(`/admin/m/project_category/${category.id}/delete`, { csrfmiddlewaretoken: token(page) });
  assert.equal(tried.status, 303);
  assert.ok(await app.db.one('SELECT id FROM project_category WHERE id = $1', [category.id]));
});

test('tags and services can be linked to articles and projects', async () => {
  const article = await app.db.one("SELECT * FROM article WHERE slug = 'writing-a-project-brief'");
  const tag = await app.db.one('SELECT id, title FROM blog_tag LIMIT 1');
  const second = await staff.post('/admin/m/blog_tag/add', { title: 'Synthetic topic', position: '1', is_published: '1', publish_at: '2025-01-01T09:00' },
    { multipart: true, from: '/admin/m/blog_tag/add' });
  assert.equal(second.status, 303);
  const other = await app.db.one("SELECT id FROM blog_tag WHERE title = 'Synthetic topic'");
  const form = {
    title: article.title, slug: article.slug, description: article.description, position: String(article.position),
    is_published: '1', publish_at: '2025-01-01T09:00', category_id: String(article.category_id), body: article.body,
    tags: [String(tag.id), String(other.id)], bundled_image: article.bundled_image, image_alt: article.image_alt,
    rights_confirmed: article.rights_confirmed ? '1' : '', image_credit: article.image_credit,
  };
  if (!form.rights_confirmed) delete form.rights_confirmed;
  const saved = await staff.post(`/admin/m/article/${article.id}`, form, { multipart: true, from: `/admin/m/article/${article.id}` });
  assert.equal(saved.status, 303, saved.text.slice(0, 400));
  const links = await app.db.rows('SELECT tag_id FROM article_tag WHERE article_id = $1 ORDER BY tag_id', [article.id]);
  assert.deepEqual(links.map((l) => l.tag_id), [tag.id, other.id].sort((a, b) => a - b));
  assert.match((await app.client().get(`/blog/${article.slug}`)).text, /Synthetic topic/);
});

test('opening a message marks it read; its status can change', async () => {
  await app.db.query("INSERT INTO inquiry (name, email, message) VALUES ('Synthetic Person', 'person@example.test', 'A message long enough.')");
  const message = await app.db.one("SELECT id FROM inquiry WHERE email = 'person@example.test'");
  assert.match((await staff.get('/admin')).text, /<strong>New · <\/strong>Synthetic Person/);
  const page = await staff.get(`/admin/m/inquiry/${message.id}`);
  assert.match(page.text, /A message long enough\./);
  assert.equal((await app.db.one('SELECT is_read FROM inquiry WHERE id = $1', [message.id])).is_read, true);
  const saved = await staff.send(`/admin/m/inquiry/${message.id}`, { csrfmiddlewaretoken: token(page), status: 'closed', is_read: '1', message: 'tampered', name: 'tampered' });
  assert.equal(saved.status, 303);
  const row = await app.db.one('SELECT * FROM inquiry WHERE id = $1', [message.id]);
  assert.equal(row.status, 'closed');
  assert.equal(row.message, 'A message long enough.', 'visitor text cannot be changed');
  assert.equal(row.name, 'Synthetic Person');
});

test('contact details: one record, phone numbers checked', async () => {
  const list = await staff.get('/admin/m/site_settings');
  assert.equal(list.status, 303);
  const page = await staff.get(list.headers.get('location'));
  const site = await app.db.one('SELECT * FROM site_settings');
  const { MODELS } = require('../src/models');
  const form = {};
  for (const field of MODELS.site_settings.fields) form[field.name] = site[field.name];
  form.phones = '01712 345678\nnot a phone';
  const bad = await staff.send(`/admin/m/site_settings/${site.id}`, { csrfmiddlewaretoken: token(page), ...form });
  assert.match(bad.text, /Use digits and spaces, one number on each line\./);
  form.phones = '+880 1712 345678';
  form.footer_text = 'Synthetic footer line';
  const good = await staff.send(`/admin/m/site_settings/${site.id}`, { csrfmiddlewaretoken: token(page), ...form });
  assert.equal(good.status, 303);
  assert.match((await app.client().get('/')).text, /Synthetic footer line/);
  assert.equal((await staff.get('/admin/m/site_settings/add')).status, 303, 'no second record');
});

test('staff accounts: add, cannot delete yourself, password change signs out elsewhere', async () => {
  const weak = await staff.post('/admin/users/add', { username: 'helper', email: '', password: '123456789012', password2: '123456789012' }, { from: '/admin/users/add' });
  assert.match(weak.text, /Use letters and at least one number or symbol\./);
  const added = await staff.post('/admin/users/add', { username: 'helper', email: 'helper@example.test', password: 'another-synthetic-9', password2: 'another-synthetic-9' }, { from: '/admin/users/add' });
  assert.equal(added.status, 303);

  const helper = app.client();
  assert.equal((await helper.signIn('helper', 'another-synthetic-9')).status, 303);
  assert.equal((await helper.get('/admin')).status, 200);

  const me = await app.db.one("SELECT id FROM admin_user WHERE username = 'staffer'");
  const users = await staff.get('/admin/users');
  const selfDelete = await staff.send(`/admin/users/${me.id}/delete`, { csrfmiddlewaretoken: token(users) });
  assert.equal(selfDelete.status, 303);
  assert.ok(await app.db.one('SELECT id FROM admin_user WHERE id = $1', [me.id]));

  // The helper changes their password on another device: the first session ends.
  const second = app.client();
  await second.signIn('helper', 'another-synthetic-9');
  const changed = await second.post('/admin/account', { current: 'another-synthetic-9', password: 'changed-synthetic-7', password2: 'changed-synthetic-7' }, { from: '/admin/account' });
  assert.equal(changed.status, 303);
  assert.equal((await helper.get('/admin')).status, 303, 'old session signed out');
  assert.equal((await second.get('/admin')).status, 200, 'this session stays');

  const helperRow = await app.db.one("SELECT id FROM admin_user WHERE username = 'helper'");
  const removed = await staff.send(`/admin/users/${helperRow.id}/delete`, { csrfmiddlewaretoken: token(users) });
  assert.equal(removed.status, 303);
  assert.equal((await second.get('/admin')).status, 303, 'deleted account is signed out');
});

test('sign out ends the session', async () => {
  const visitor = app.client();
  await visitor.signIn();
  const page = await visitor.get('/admin');
  const out = await visitor.send('/admin/logout', { csrfmiddlewaretoken: token(page) });
  assert.equal(out.status, 303);
  assert.equal((await visitor.get('/admin')).status, 303);
});
