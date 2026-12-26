'use strict';
// Saving a website enquiry, with a limit on how often one address or email may send.

const crypto = require('node:crypto');
const net = require('node:net');
const { config } = require('./config');
const { tx } = require('./db');
const { tellOffice } = require('./mail');

class RateLimited extends Error {}

// The visitor's address. On cPanel, Passenger (5.0.21+) gives it in a header that
// visitors cannot send themselves: Passenger refuses requests carrying "!~" headers.
// Without it every visitor would share one local address and one rate limit.
// Elsewhere, behind one trusted proxy (TRUST_PROXY), the last hop it recorded.
function clientAddress(req) {
  const passenger = String(req.headers['!~passenger-client-address'] || '').trim();
  if (net.isIP(passenger)) return passenger;
  const peer = req.socket.remoteAddress || 'unknown';
  if (!config.trustProxy) return peer;
  const recorded = String(req.headers['x-forwarded-for'] || '').split(',').pop().trim();
  return net.isIP(recorded) ? recorded : peer;
}

// One counter per identity per fixed window. The key is a keyed hash, so the table
// never holds an address or an email.
async function reserve(q, identity, now) {
  const seconds = config.inquiryWindowSeconds;
  const period = Math.floor(now.getTime() / 1000 / seconds);
  const key = crypto.createHmac('sha256', `${config.secret}:inquiries.limit`).update(`${period}:${identity}`).digest('hex');
  await q.query(
    `INSERT INTO submission_window (key, expires_at, count) VALUES ($1, $2, 0) ON CONFLICT (key) DO NOTHING`,
    [key, new Date(now.getTime() + seconds * 1000)],
  );
  const updated = await q.query(
    'UPDATE submission_window SET count = count + 1 WHERE key = $1 AND count < $2 RETURNING key',
    [key, config.inquiryLimit],
  );
  if (!updated.rows.length) throw new RateLimited();
}

async function submit(data, serviceId, consultation, address) {
  const now = new Date();
  const entry = await tx(async (q) => {
    await q.query('DELETE FROM submission_window WHERE expires_at <= now()');
    await reserve(q, `ip:${address}`, now);
    await reserve(q, `email:${data.email.toLowerCase()}`, now);
    const table = consultation ? 'consultation_request' : 'inquiry';
    const columns = ['name', 'email', 'service_id', 'message'];
    const values = [data.name, data.email, serviceId, data.message];
    if (consultation) { columns.push('preferred_date'); values.push(data.preferred_date); }
    const placeholders = values.map((_, i) => `$${i + 1}`).join(', ');
    const { rows } = await q.query(`INSERT INTO ${table} (${columns.join(', ')}) VALUES (${placeholders}) RETURNING id`, values);
    return rows[0];
  });
  notify(consultation ? 'consultation request' : 'inquiry', entry.id);
  return entry;
}

function notify(kind, id) {
  tellOffice(`NirmanEdge | New ${kind}`, `Review ${kind} #${id} in the staff admin.`);
}

module.exports = { submit, clientAddress, RateLimited };
