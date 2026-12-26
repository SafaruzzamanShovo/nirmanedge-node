'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

process.env.DATABASE_URL ||= 'pglite:memory';
process.env.NODE_ENV = 'test';
const { imageInfo, inspect, UploadError } = require('../src/uploads');
const { ASSETS } = require('../src/images');
const { slugify } = require('../src/admin/records');
const { env, urlencode } = require('../src/render');
const { fromDjango } = require('../src/seed/django');
const { png } = require('./images');

const PUBLIC = path.join(__dirname, '..', 'public');

test('the image reader agrees with the sizes recorded for the built-in pictures', () => {
  for (const asset of Object.values(ASSETS)) {
    const info = imageInfo(fs.readFileSync(path.join(PUBLIC, asset.src)));
    assert.ok(info, asset.src);
    assert.equal(info.format, 'webp', asset.src);
    assert.deepEqual([info.width, info.height], [asset.width, asset.height], asset.src);
    assert.equal(info.animated, false);
  }
  const jpeg = imageInfo(fs.readFileSync(path.join(PUBLIC, 'images', 'share.jpg')));
  assert.equal(jpeg.format, 'jpeg');
  assert.ok(jpeg.width > 0 && jpeg.height > 0);
  assert.deepEqual(imageInfo(png(7, 2)), { format: 'png', width: 7, height: 2, animated: false });
});

test('uploads that break the rules are refused', () => {
  const upload = (buffer, originalname) => ({ buffer, originalname, size: buffer.length });
  assert.throws(() => inspect(upload(Buffer.from('hello'), 'a.png')), UploadError);
  assert.throws(() => inspect(upload(png(), 'a.gif')), /matching extension/);
  assert.throws(() => inspect({ ...upload(png(), 'a.png'), size: 9 * 1024 * 1024 }), /at most 8 MB/);
  const huge = png(1, 1);
  huge.writeUInt32BE(6000, 16);
  huge.writeUInt32BE(5000, 20);
  assert.throws(() => inspect(upload(huge, 'a.png')), /under 24 megapixels/);
  // An animated PNG declares acTL before the image data.
  const animated = Buffer.concat([png().subarray(0, 33), Buffer.from([0, 0, 0, 8]), Buffer.from('acTL'), Buffer.alloc(12), png().subarray(33)]);
  assert.throws(() => inspect(upload(animated, 'a.png')), /still image/);
  assert.equal(inspect(upload(png(), 'photo.PNG')).extension, '.png');
});

test('web address names are made like Django makes them', () => {
  assert.equal(slugify('Façade Review'), 'facade-review');
  assert.equal(slugify('  MEP  & Design!! '), 'mep-design');
  assert.equal(slugify('নির্মাণ'), '');
  assert.equal(slugify('Under_score -- dash'), 'under_score-dash');
});

test('template filters behave like Django', () => {
  const out = env.renderString('{{ t | linebreaks }}', { t: 'One\nline <b>\n\nTwo' });
  assert.equal(out, '<p>One<br>line &lt;b&gt;</p>\n\n<p>Two</p>');
  assert.equal(urlencode('Kandirpar, Cumilla/1 (A)'), 'Kandirpar%2C%20Cumilla/1%20%28A%29');
  assert.equal(env.renderString('{% for l in t | splitlines %}[{{ l }}]{% endfor %}', { t: 'a\nb\n' }), '[a][b]');
  assert.equal(env.renderString('{{ 3 | pad2 }}'), '03');
});

test('a Django export becomes seed content', () => {
  const { content, warnings } = fromDjango([
    { model: 'services.service', pk: 4, fields: { title: 'S', slug: 's', category: 'Site', brief: 'b', description: '', position: 0, is_published: true, publish_at: '2025-01-01T00:00:00Z', seo_title: '', meta_description: '' } },
    { model: 'projects.project', pk: 2, fields: { title: 'P', category: 3, services: [4], status: 'ongoing' } },
    { model: 'projects.projectimage', pk: 9, fields: { title: 'I', project: 2, image: 'editorial/x.jpg', bundled_image: '', is_published: true } },
    { model: 'auth.user', pk: 1, fields: { username: 'ignored' } },
  ]);
  assert.equal(content.service[0].category, 'Site');
  assert.equal(content.project[0].category_id, 3);
  assert.deepEqual(content.project_service, [[2, 4]]);
  assert.equal(content.project_image[0].is_published, false, 'a photo-only record waits for a new upload');
  assert.equal(content.auth, undefined);
  assert.match(warnings[0], /1 uploaded photo/);
});

test('the visitor address comes from Passenger on cPanel, never from a header a visitor can fake', () => {
  const { clientAddress } = require('../src/inquiries');
  const req = (headers) => ({ headers, socket: { remoteAddress: '127.0.0.1' } });
  assert.equal(clientAddress(req({ '!~passenger-client-address': '203.0.113.7' })), '203.0.113.7');
  assert.equal(clientAddress(req({ '!~passenger-client-address': 'not an address' })), '127.0.0.1');
  // From a web server on the same machine (LiteSpeed): the last entry, the one it added.
  assert.equal(clientAddress(req({ 'x-forwarded-for': '10.9.9.9, 198.51.100.1' })), '198.51.100.1');
  const unix = { headers: { 'x-forwarded-for': '198.51.100.2' }, socket: {} };
  assert.equal(clientAddress(unix), '198.51.100.2');
  // A visitor connecting directly cannot choose an address with the header.
  assert.equal(clientAddress({ headers: { 'x-forwarded-for': '198.51.100.1' }, socket: { remoteAddress: '203.0.113.50' } }), '203.0.113.50');
});
