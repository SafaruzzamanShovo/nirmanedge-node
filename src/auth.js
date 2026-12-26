'use strict';
// Staff accounts: password hashing, sign-in with a limit on failed attempts, and the
// check that guards every admin page.

const crypto = require('node:crypto');
const { promisify } = require('node:util');
const { config } = require('./config');
const { query, one } = require('./db');

const scrypt = promisify(crypto.scrypt);
const COST = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
// Failed sign-ins allowed per 15 minutes: per username, and (higher, as an office
// shares one address) per network address.
const ATTEMPTS = { user: 10, ip: 30 };
const WINDOW_SECONDS = 15 * 60;
const MIN_PASSWORD = 12;

async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(password.normalize('NFKC'), salt, 64, COST);
  return `scrypt$${COST.N}$${COST.r}$${COST.p}$${salt.toString('base64')}$${key.toString('base64')}`;
}

async function checkPassword(password, stored) {
  const [kind, N, r, p, salt, hash] = String(stored || '').split('$');
  if (kind !== 'scrypt' || !hash) return false;
  const expected = Buffer.from(hash, 'base64');
  const key = await scrypt(password.normalize('NFKC'), Buffer.from(salt, 'base64'), expected.length, {
    N: Number(N), r: Number(r), p: Number(p), maxmem: COST.maxmem,
  });
  return crypto.timingSafeEqual(key, expected);
}

// The same rules for every new password, in plain words.
function passwordProblem(password, username = '') {
  if (password.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters.`;
  if (!/[A-Za-z]/.test(password) || !/[^A-Za-z]/.test(password)) return 'Use letters and at least one number or symbol.';
  if (username && password.toLowerCase().includes(username.toLowerCase())) return 'Do not include the username.';
  if (['password123', 'nirmanedge', '1234567890', 'qwertyuiop'].some((w) => password.toLowerCase().includes(w))) {
    return 'This password is too easy to guess.';
  }
  return '';
}

const attemptKey = (identity) => crypto.createHmac('sha256', `${config.secret}:login`).update(identity).digest('hex');

async function tooManyAttempts(identities) {
  await query('DELETE FROM login_attempt WHERE expires_at <= now()');
  const { rows } = await query('SELECT key, count FROM login_attempt WHERE key = ANY($1::varchar[])', [identities.map(attemptKey)]);
  return identities.some((identity) => {
    const row = rows.find((r) => r.key === attemptKey(identity));
    return row && row.count >= ATTEMPTS[identity.startsWith('ip:') ? 'ip' : 'user'];
  });
}

async function recordFailure(identities) {
  for (const key of identities.map(attemptKey)) {
    await query(
      `INSERT INTO login_attempt (key, expires_at, count) VALUES ($1, now() + make_interval(secs => $2), 1)
       ON CONFLICT (key) DO UPDATE SET count = login_attempt.count + 1`,
      [key, WINDOW_SECONDS],
    );
  }
}

async function clearFailures(identities) {
  await query('DELETE FROM login_attempt WHERE key = ANY($1::varchar[])', [identities.map(attemptKey)]);
}

// Returns the user, or a message to show.
async function signIn(username, password, address) {
  const name = String(username || '').trim();
  const identities = [`ip:${address}`, `user:${name.toLowerCase()}`];
  if (await tooManyAttempts(identities)) {
    return { error: 'Too many failed sign-ins. Wait 15 minutes and try again.' };
  }
  const user = await one('SELECT * FROM admin_user WHERE lower(username) = lower($1) AND is_active', [name]);
  // Hash even for an unknown name, so the reply takes as long either way.
  const ok = user ? await checkPassword(String(password || ''), user.password_hash) : (await hashPassword('x'), false);
  if (!ok) {
    await recordFailure(identities);
    return { error: 'Enter a correct username and password. Both are case-sensitive.' };
  }
  await clearFailures(identities);
  // Only someone who knows the password learns that the account is waiting.
  if (!user.approved) return { error: 'Your account is waiting for approval by an admin. Try again once they have approved it.' };
  await query('UPDATE admin_user SET last_login = now() WHERE id = $1', [user.id]);
  return { user };
}

async function currentUser(req) {
  if (!req.session.userId) return null;
  const user = await one('SELECT id, username, email, role, last_login FROM admin_user WHERE id = $1 AND is_active AND approved', [req.session.userId]);
  // A password change signs out every other session of that user.
  if (user && req.session.passwordStamp !== await passwordStamp(user.id)) return null;
  return user;
}

async function passwordStamp(id) {
  const row = await one('SELECT password_hash FROM admin_user WHERE id = $1', [id]);
  return row ? crypto.createHash('sha256').update(row.password_hash).digest('hex').slice(0, 16) : '';
}

// Sign-up requests allowed per network address in 15 minutes.
const SIGNUPS = 5;

async function signupAllowed(address) {
  await query('DELETE FROM login_attempt WHERE expires_at <= now()');
  const key = attemptKey(`signup:${address}`);
  const row = await one('SELECT count FROM login_attempt WHERE key = $1', [key]);
  if (row && row.count >= SIGNUPS) return false;
  await query(
    `INSERT INTO login_attempt (key, expires_at, count) VALUES ($1, now() + make_interval(secs => $2), 1)
     ON CONFLICT (key) DO UPDATE SET count = login_attempt.count + 1`,
    [key, WINDOW_SECONDS],
  );
  return true;
}

module.exports = {
  signupAllowed, hashPassword, checkPassword, passwordProblem, signIn, currentUser, passwordStamp, MIN_PASSWORD };
