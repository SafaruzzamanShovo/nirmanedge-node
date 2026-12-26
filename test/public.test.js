'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { start } = require('./helpers');

let app;
let visitor;
before(async () => {
  app = await start();
  visitor = app.client();
});
after(() => app.close());

test('every public page opens', async () => {
  for (const path of ['/', '/about', '/why-us', '/services', '/services/structural-design', '/project',
    '/project/kamal-palace', '/team', '/advisor', '/blog', '/blog/writing-a-project-brief', '/contact-us',
    '/contact-us/consultation']) {
    const page = await visitor.get(path);
    assert.equal(page.status, 200, path);
    assert.match(page.text, /<h1/, path);
    assert.match(page.text, /<a class="skip" href="#main">/, path);
  }
});

test('the homepage shows the starting content', async () => {
  const page = await visitor.get('/');
  assert.match(page.text, /class="cinema"/);
  assert.match(page.text, /Md\.Nazmul Shakib/);
  assert.match(page.text, /Kamal Palace/);
  assert.match(page.text, /<title>Engineering consultancy in Cumilla, Bangladesh \| NirmanEdge<\/title>/);
});

test('unknown addresses get the error page', async () => {
  for (const path of ['/nope', '/services/not-a-service', '/blog/missing', '/project/%3Cscript%3E', '/About']) {
    const page = await visitor.get(path);
    assert.equal(page.status, 404, path);
    assert.match(page.headers.get('x-robots-tag'), /noindex/);
  }
});

test('old addresses with a slash move permanently, keeping the query', async () => {
  for (const [old, now] of [['/about/', '/about'], ['/services/?a=1', '/services?a=1'], ['/project/', '/project'],
    ['/why-us/', '/why-us'], ['/contact-us/', '/contact-us'], ['/project/kamal-palace/', '/project/kamal-palace']]) {
    const page = await visitor.get(old);
    assert.equal(page.status, 301, old);
    assert.equal(page.headers.get('location'), now, old);
  }
});

test('Google may index public pages on the public address only', async () => {
  const onPublic = await visitor.get('/about', { headers: { host: 'nirmanedge.bd' } });
  assert.equal(onPublic.headers.get('x-robots-tag'), null);
  assert.doesNotMatch(onPublic.text, /name="robots"/);
  const elsewhere = await visitor.get('/about');
  assert.equal(elsewhere.headers.get('x-robots-tag'), 'noindex, nofollow');
  const filtered = await visitor.get('/project?q=palace', { headers: { host: 'nirmanedge.bd' } });
  assert.equal(filtered.headers.get('x-robots-tag'), 'noindex, nofollow');
});

test('robots.txt and the sitemap', async () => {
  const robots = await visitor.get('/robots.txt', { headers: { host: 'nirmanedge.bd' } });
  assert.match(robots.text, /Sitemap: https:\/\/nirmanedge\.bd\/sitemap\.xml/);
  const map = await visitor.get('/sitemap.xml', { headers: { host: 'nirmanedge.bd' } });
  assert.equal(map.status, 200);
  assert.match(map.text, /<loc>https:\/\/nirmanedge\.bd\/services\/structural-design<\/loc>/);
  assert.match(map.text, /<loc>https:\/\/nirmanedge\.bd\/advisor<\/loc>/);
  assert.equal((await visitor.get('/sitemap.xml')).status, 404);
});

test('security headers are sent', async () => {
  const page = await visitor.get('/');
  assert.match(page.headers.get('content-security-policy'), /script-src 'self'/);
  assert.equal(page.headers.get('x-frame-options'), 'DENY');
  assert.equal(page.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(page.headers.get('x-powered-by'), null);
});

test('site files are served, folder listings and other files are not', async () => {
  assert.equal((await visitor.get('/static/build/main.css')).status, 200);
  assert.equal((await visitor.get('/static/images/')).status, 404);
  assert.equal((await visitor.get('/media/')).status, 404);
  assert.equal((await visitor.get('/media/../package.json')).status, 404);
  const icon = await visitor.get('/favicon.ico');
  assert.equal(icon.status, 302);
  assert.match(icon.headers.get('location'), /^\/static\/mark\.svg\?v=/);
});

test('hidden and scheduled content stays off the website', async () => {
  await app.db.query("UPDATE service SET is_published = false WHERE slug = 'mep-design'");
  await app.db.query("UPDATE article SET publish_at = now() + interval '1 day' WHERE slug = 'writing-a-project-brief'");
  await app.db.query('UPDATE department SET is_published = false WHERE id = (SELECT department_id FROM team_member WHERE title = $1)', ['Md.Nazmul Shakib']);
  assert.equal((await visitor.get('/services/mep-design')).status, 404);
  assert.doesNotMatch((await visitor.get('/services')).text, /MEP Design/);
  assert.equal((await visitor.get('/blog/writing-a-project-brief')).status, 404);
  assert.doesNotMatch((await visitor.get('/team')).text, /Md\.Nazmul Shakib/);
  // A project in a hidden building type is hidden too.
  await app.db.query('UPDATE project_category SET is_published = false');
  assert.equal((await visitor.get('/project/kamal-palace')).status, 404);
  assert.match((await visitor.get('/project')).text, /No matching projects/);
  await app.db.query('UPDATE project_category SET is_published = true');
  await app.db.query("UPDATE service SET is_published = true WHERE slug = 'mep-design'");
  await app.db.query("UPDATE article SET publish_at = now() - interval '1 minute'");
  await app.db.query('UPDATE department SET is_published = true');
});

test('project and blog search and filters', async () => {
  assert.match((await visitor.get('/project?q=palace')).text, /Kamal Palace/);
  assert.match((await visitor.get('/project?q=zzz-no-match')).text, /No matching projects/);
  assert.match((await visitor.get('/project?status=completed')).text, /No matching projects/);
  assert.match((await visitor.get('/project?q=%25')).text, /No matching projects/);
  assert.match((await visitor.get('/project?page=99')).text, /Kamal Palace/);
  const tagged = await visitor.get('/blog?tag=no-such-tag');
  assert.match(tagged.text, /No matching articles/);
  const open = await visitor.get('/blog?q=brief');
  assert.match(open.text, /<details class="refine" open>/);
});

test('the client name shows only with permission', async () => {
  await app.db.query("UPDATE project SET client_name = 'Synthetic Client Ltd', client_permission = false");
  assert.doesNotMatch((await visitor.get('/project/kamal-palace')).text, /Synthetic Client/);
  await app.db.query('UPDATE project SET client_permission = true');
  assert.match((await visitor.get('/project/kamal-palace')).text, /Client · Synthetic Client Ltd/);
  await app.db.query("UPDATE project SET client_name = '', client_permission = false");
});

test('text from the admin is escaped on the page', async () => {
  await app.db.query(`UPDATE site_settings SET closing_heading = '<script>alert(1)</script>', address = 'Road 1 </script><b>'`);
  const page = await visitor.get('/');
  assert.doesNotMatch(page.text, /<script>alert/);
  assert.match(page.text, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  const contact = await visitor.get('/contact-us');
  assert.doesNotMatch(contact.text, /<\/script><b>/);
});

test('www forwards to the main address', async () => {
  const visitor = app.client();
  const page = await visitor.request('/about?x=1', { headers: { host: 'www.nirmanedge.bd' } });
  assert.equal(page.status, 301);
  assert.equal(page.headers.get('location'), 'https://nirmanedge.bd/about?x=1');
});

test('the advisor card shows the office photo in the framed layout', async () => {
  const page = (await app.client().get('/team')).text;
  assert.match(page, /class="counsel framed"/);
  assert.match(page, /images\/people\/sharifullah-ahmed-office\.webp/);
  assert.match(page, /alt="Sharifullah Ahmed at his office desk"/);
  assert.match((await app.client().get('/advisor')).text, /class="advisor-hero framed"/);
});
