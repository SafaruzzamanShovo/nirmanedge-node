'use strict';
// Settings come from environment variables, or from a .env file next to app.js.
// The .env file holds secrets: it is never committed.

const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
require('dotenv').config({ path: process.env.APP_ENV_FILE || path.join(ROOT, '.env'), quiet: true });

const env = process.env;
const list = (value) => (value || '').split(',').map((s) => s.trim()).filter(Boolean);
const flag = (value) => /^(1|true|yes|on)$/i.test(value || '');

const production = (env.NODE_ENV || 'production') === 'production';

const config = {
  root: ROOT,
  production,
  port: Number(env.PORT) || 3000,
  secret: env.SESSION_SECRET || '',
  databaseUrl: env.DATABASE_URL || '',
  allowedHosts: list(env.ALLOWED_HOSTS),
  allowIndexing: flag(env.ALLOW_INDEXING),
  publicOrigin: (env.PUBLIC_ORIGIN || 'https://nirmanedge.bd').replace(/\/$/, ''),
  // Uploaded photos live outside the code folder, so updates never touch them.
  mediaRoot: path.resolve(env.MEDIA_ROOT || path.join(ROOT, '..', 'nirmanedge-media')),
  trustProxy: flag(env.TRUST_PROXY),
  // Cookies only over HTTPS. Turn off only for a local test over plain http.
  secureCookies: env.SECURE_COOKIES === undefined ? production : flag(env.SECURE_COOKIES),
  // The admin sign-up page. ADMIN_SIGNUP=false removes it.
  adminSignup: env.ADMIN_SIGNUP === undefined ? true : flag(env.ADMIN_SIGNUP),
  inquiryLimit: 5,
  inquiryWindowSeconds: 900,
  mail: {
    to: env.INQUIRY_NOTIFY_TO || '',
    from: env.DEFAULT_FROM_EMAIL || '',
    host: env.EMAIL_HOST || '',
    port: Number(env.EMAIL_PORT) || 587,
    user: env.EMAIL_HOST_USER || '',
    password: env.EMAIL_HOST_PASSWORD || '',
  },
};

// Refuse to start in production without the settings that keep it safe.
function checkConfig() {
  const missing = [];
  if (!config.databaseUrl) missing.push('DATABASE_URL');
  if (config.production) {
    if (config.secret.length < 32) missing.push('SESSION_SECRET (at least 32 characters)');
    if (!config.allowedHosts.length) missing.push('ALLOWED_HOSTS');
  }
  if (missing.length) throw new Error(`Missing settings: ${missing.join(', ')}. See docs/CPANEL.md.`);
}

module.exports = { config, checkConfig };
