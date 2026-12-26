'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { start } = require('./helpers');
const { todayInDhaka } = require('../src/forms');

let app;
before(async () => { app = await start(); });
after(() => app.close());

const valid = { name: 'Test Visitor', email: 'visitor@example.test', service: 'structural-design', message: 'A four storey home on a 5 katha plot.' };

test('a valid enquiry is saved, then the visitor sees a thank-you', async () => {
  const visitor = app.client();
  const sent = await visitor.post('/contact-us', valid);
  assert.equal(sent.status, 302);
  assert.equal(sent.headers.get('location'), '/contact-us#result');
  const thanks = await visitor.get('/contact-us');
  assert.match(thanks.text, /Thank you\. We received your enquiry\./);
  assert.doesNotMatch((await visitor.get('/contact-us')).text, /Thank you\./, 'shown once');
  const saved = await app.db.one('SELECT i.*, s.slug FROM inquiry i JOIN service s ON s.id = i.service_id WHERE email = $1', [valid.email]);
  assert.equal(saved.name, 'Test Visitor');
  assert.equal(saved.slug, 'structural-design');
  assert.equal(saved.status, 'new');
  assert.equal(saved.is_read, false);
});

test('mistakes are explained next to each field and nothing is saved', async () => {
  const visitor = app.client();
  const page = await visitor.post('/contact-us', { name: '', email: 'not-an-email', service: 'no-such', message: 'short' });
  assert.equal(page.status, 200);
  assert.match(page.text, /<div role="alert">/);
  assert.match(page.text, /<a class="error" href="#id_name">Your name — This field is required\.<\/a>/);
  assert.match(page.text, /Email address — Enter a valid email address\./);
  assert.match(page.text, /Select a valid choice\./);
  assert.match(page.text, /Ensure this value has at least 10 characters \(it has 5\)\./);
  assert.match(page.text, /aria-invalid="true" aria-describedby="id_message_helptext id_message_error"/);
  assert.match(page.text, /value="not-an-email"/, 'keeps what was typed');
  const { count } = await app.db.one("SELECT count(*)::int AS count FROM inquiry WHERE email = 'not-an-email'");
  assert.equal(count, 0);
});

test('spam signs are refused', async () => {
  const visitor = app.client();
  const trap = await visitor.post('/contact-us', { ...valid, email: 'trap@example.test', website: 'http://spam.test' });
  assert.match(trap.text, /Please remove links and try again\./);
  const links = await visitor.post('/contact-us', { ...valid, email: 'links@example.test', message: 'a://b c://d e://f g://h and more' });
  assert.match(links.text, /Please remove links and try again\./);
  const { count } = await app.db.one("SELECT count(*)::int AS count FROM inquiry WHERE email IN ('trap@example.test', 'links@example.test')");
  assert.equal(count, 0);
});

test('a form posted without its token is refused', async () => {
  const visitor = app.client();
  await visitor.get('/contact-us');
  const forged = await visitor.send('/contact-us', { ...valid, csrfmiddlewaretoken: 'wrong' });
  assert.equal(forged.status, 403);
  const other = app.client();
  assert.equal((await other.send('/contact-us', valid)).status, 403);
});

test('a consultation needs a date from today on', async () => {
  const visitor = app.client();
  const past = await visitor.post('/contact-us/consultation', { ...valid, email: 'date@example.test', preferred_date: '2020-01-01' });
  assert.match(past.text, /Preferred date — Choose today or a later date\./);
  const bad = await visitor.post('/contact-us/consultation', { ...valid, email: 'date@example.test', preferred_date: '2026-02-30' });
  assert.match(bad.text, /Enter a valid date\./);
  const ok = await visitor.post('/contact-us/consultation', { ...valid, email: 'date@example.test', preferred_date: todayInDhaka() });
  assert.equal(ok.status, 302);
  assert.match((await visitor.get('/contact-us/consultation')).text, /The date is not yet confirmed\./);
  const saved = await app.db.one("SELECT preferred_date FROM consultation_request WHERE email = 'date@example.test'");
  assert.equal(saved.preferred_date, todayInDhaka());
});

test('the service from the address is chosen in the form', async () => {
  const page = await app.client().get('/contact-us?service=land-surveying');
  assert.match(page.text, /<option value="land-surveying" selected>/);
  assert.match(page.text, /href="\/contact-us\/consultation\?service=land-surveying"/);
});

test('one email may send five messages in fifteen minutes', async () => {
  const visitor = app.client();
  const email = 'limit@example.test';
  await app.db.query('DELETE FROM submission_window'); // earlier tests used this address's allowance
  for (let i = 0; i < 5; i += 1) {
    const sent = await visitor.post('/contact-us', { ...valid, email, message: `Message number ${i} about a plot.` });
    assert.equal(sent.status, 302, `message ${i + 1}`);
  }
  const blocked = await visitor.post('/contact-us', { ...valid, email, message: 'Message number six about a plot.' });
  assert.equal(blocked.status, 429);
  assert.match(blocked.text, /Too many requests\. Please try again in 15 minutes\./);
  const { count } = await app.db.one('SELECT count(*)::int AS count FROM inquiry WHERE email = $1', [email]);
  assert.equal(count, 5);
  // The counter never stores the email itself.
  const keys = await app.db.rows('SELECT key FROM submission_window');
  assert.ok(keys.every((k) => /^[0-9a-f]{64}$/.test(k.key)));
});
