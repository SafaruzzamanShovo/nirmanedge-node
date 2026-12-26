'use strict';
// Starts the app on a fresh in-memory database for one test file, with a small
// browser-like client that keeps cookies. All data here is synthetic.

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const media = fs.mkdtempSync(path.join(os.tmpdir(), 'nirmanedge-test-'));
Object.assign(process.env, {
  NODE_ENV: 'test',
  DATABASE_URL: 'pglite:memory',
  SESSION_SECRET: 'test-secret-that-is-long-enough-for-checks-0123456789',
  ADMIN_USERNAME: 'staffer',
  ADMIN_PASSWORD: 'synthetic-pass-42',
  MEDIA_ROOT: media,
  PUBLIC_ORIGIN: 'https://nirmanedge.bd',
  ALLOWED_HOSTS: '',
  ALLOW_INDEXING: 'true',
  SECURE_COOKIES: 'false',
});

const { prepare } = require('../src/setup');
const { createApp } = require('../src/server');
const db = require('../src/db');

async function start() {
  await prepare({ log() {} });
  const server = createApp().listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  return {
    base, db, media,
    client: () => new Client(base),
    async close() {
      await new Promise((resolve) => server.close(resolve));
      await db.close();
      fs.rmSync(media, { recursive: true, force: true });
    },
  };
}

class Client {
  constructor(base) {
    this.base = base;
    this.cookies = new Map();
  }

  async request(pathname, { method = 'GET', body, headers = {} } = {}) {
    if (headers.host) return this.withHost(pathname, headers);
    const cookie = [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
    const response = await fetch(this.base + pathname, {
      method, body, redirect: 'manual',
      headers: { ...(cookie ? { cookie } : {}), ...headers },
    });
    for (const line of response.headers.getSetCookie()) {
      const [pair, ...attributes] = line.split(';');
      const [name, ...rest] = pair.split('=');
      const value = rest.join('=');
      if (attributes.some((a) => a.trim().toLowerCase() === 'max-age=0') || !value) this.cookies.delete(name.trim());
      else this.cookies.set(name.trim(), value);
    }
    response.text = await response.text();
    return response;
  }

  // fetch may not change the Host header, so use plain http for that.
  withHost(pathname, headers) {
    const http = require('node:http');
    return new Promise((resolve, reject) => {
      http.get(this.base + pathname, { headers }, (res) => {
        let text = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => { text += chunk; });
        res.on('end', () => resolve({
          status: res.statusCode, text,
          headers: { get: (name) => (res.headers[name.toLowerCase()] === undefined ? null : String(res.headers[name.toLowerCase()])) },
        }));
      }).on('error', reject);
    });
  }

  get(pathname, options) {
    return this.request(pathname, options);
  }

  // Post a form, first fetching the page for its anti-forgery token.
  async post(pathname, fields, { from = pathname, multipart = false } = {}) {
    const page = await this.get(from);
    const token = (/name="csrfmiddlewaretoken" value="([^"]+)"/.exec(page.text) || [])[1] || '';
    return this.send(pathname, { csrfmiddlewaretoken: token, ...fields }, multipart);
  }

  send(pathname, fields, multipart = false) {
    let body;
    if (multipart) {
      body = new FormData();
      for (const [key, value] of Object.entries(fields)) {
        for (const item of Array.isArray(value) ? value : [value]) {
          if (item && item.blob) body.append(key, item.blob, item.name); else body.append(key, String(item));
        }
      }
    } else {
      body = new URLSearchParams();
      for (const [key, value] of Object.entries(fields)) {
        for (const item of Array.isArray(value) ? value : [value]) body.append(key, String(item));
      }
    }
    return this.request(pathname, { method: 'POST', body });
  }

  async signIn(username = 'staffer', password = 'synthetic-pass-42') {
    return this.post('/admin/login', { username, password });
  }
}

const { png, file } = require('./images');

module.exports = { start, png, file };
