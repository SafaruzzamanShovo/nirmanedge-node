'use strict';
// A small signed-cookie session kept in the database (table web_session).
// A row is written only when something is stored, so most visitors never get one.

const crypto = require('node:crypto');
const { config } = require('./config');
const { query, one } = require('./db');

const COOKIE = 'ne_session';
const LIFETIME_MS = 14 * 24 * 60 * 60 * 1000;

const sign = (id) => crypto.createHmac('sha256', config.secret || 'local-only').update(id).digest('base64url');

function readCookie(req, name) {
  for (const part of (req.headers.cookie || '').split(';')) {
    const at = part.indexOf('=');
    if (at > 0 && part.slice(0, at).trim() === name) return decodeURIComponent(part.slice(at + 1).trim());
  }
  return '';
}

function unsign(value) {
  const at = value.lastIndexOf('.');
  if (at <= 0) return '';
  const id = value.slice(0, at);
  const expected = Buffer.from(sign(id));
  const given = Buffer.from(value.slice(at + 1));
  return expected.length === given.length && crypto.timingSafeEqual(expected, given) ? id : '';
}

function setCookie(res, value, maxAgeSeconds) {
  const parts = [`${COOKIE}=${value}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${maxAgeSeconds}`];
  if (config.secureCookies) parts.push('Secure');
  const existing = res.getHeader('Set-Cookie');
  res.setHeader('Set-Cookie', [...(Array.isArray(existing) ? existing : existing ? [existing] : []), parts.join('; ')]);
}

async function load(req, res, next) {
  try {
    const id = unsign(readCookie(req, COOKIE));
    let data = {};
    if (id) {
      const row = await one('SELECT sess FROM web_session WHERE sid = $1 AND expire > now()', [id]);
      if (row) data = JSON.parse(row.sess);
    }
    req.sessionId = data && id && Object.keys(data).length ? id : '';
    req.session = data || {};
    req.sessionSnapshot = JSON.stringify(req.session);
    next();
  } catch (error) {
    next(error);
  }
}

// Write the session if it changed. Call before sending a response.
async function save(req, res) {
  const text = JSON.stringify(req.session);
  if (text === req.sessionSnapshot && !req.sessionRenewed) return;
  const empty = text === '{}';
  if (empty) {
    if (req.sessionId) {
      await query('DELETE FROM web_session WHERE sid = $1', [req.sessionId]);
      setCookie(res, '', 0);
    }
  } else {
    if (!req.sessionId) req.sessionId = crypto.randomBytes(32).toString('base64url');
    await query(
      `INSERT INTO web_session (sid, sess, expire) VALUES ($1, $2, $3)
       ON CONFLICT (sid) DO UPDATE SET sess = EXCLUDED.sess, expire = EXCLUDED.expire`,
      [req.sessionId, text, new Date(Date.now() + LIFETIME_MS)],
    );
    setCookie(res, `${req.sessionId}.${sign(req.sessionId)}`, LIFETIME_MS / 1000);
  }
  req.sessionSnapshot = text;
  req.sessionRenewed = false;
  // Remove old sessions now and then.
  if (Math.random() < 0.02) await query('DELETE FROM web_session WHERE expire <= now()');
}

// A new session id on sign-in and sign-out, so an id seen before then is worthless.
async function renew(req) {
  if (req.sessionId) await query('DELETE FROM web_session WHERE sid = $1', [req.sessionId]);
  req.sessionId = '';
  req.sessionRenewed = true;
}

function csrfToken(req) {
  if (!req.session.csrf) req.session.csrf = crypto.randomBytes(32).toString('base64url');
  return req.session.csrf;
}

function csrfValid(req) {
  const expected = req.session.csrf;
  const given = req.body && typeof req.body.csrfmiddlewaretoken === 'string' ? req.body.csrfmiddlewaretoken : '';
  if (!expected || !given || expected.length !== given.length) return false;
  if (!crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(given))) return false;
  // A browser also says where the form came from. It must be this site.
  const origin = req.headers.origin;
  if (origin && origin !== 'null') {
    try {
      if (new URL(origin).host !== req.headers.host) return false;
    } catch {
      return false;
    }
  }
  return true;
}

function flash(req, message) {
  (req.session.messages ||= []).push(message);
}

function takeMessages(req) {
  const messages = req.session.messages || [];
  delete req.session.messages;
  return messages;
}

module.exports = { load, save, renew, csrfToken, csrfValid, flash, takeMessages, readCookie };
