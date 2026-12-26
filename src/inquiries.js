'use strict';
// Saving a website enquiry, with a limit on how often one address or email may send.

const crypto = require('node:crypto');
const net = require('node:net');
const { config } = require('./config');
const { tx } = require('./db');
const { tellOffice } = require('./mail');

class RateLimited extends Error {}

// The visitor's address, used only for the rate limits.
// - Passenger (5.0.21+) gives it in a header visitors cannot send: Passenger refuses
//   requests that carry "!~" headers.
// - LiteSpeed (cPanel "Setup Node.js App" on LiteSpeed hosting, lsnode.js) and other
//   web servers on the same machine reach the app over a local socket and add the
//   visitor to X-Forwarded-For. The last entry is the one they added.
// - TRUST_PROXY=true trusts that header from any single proxy in front.
// Without this, every visitor would share one local address and one limit.
const LOCAL = /^(127\.|::1$|::ffff:127\.)/;
let reported = false;

function clientAddress(req) {
  const passenger = String(req.headers['!~passenger-client-address'] || '').trim();
  if (net.isIP(passenger)) return report('Passenger', passenger);
  const peer = req.socket.remoteAddress || '';
  const recorded = String(req.headers['x-forwarded-for'] || '').split(',').pop().trim();
  const local = !peer || LOCAL.test(peer);
  if ((local || config.trustProxy) && net.isIP(recorded)) return report('X-Forwarded-For', recorded);
  return report(peer ? 'the connection' : 'nothing (all visitors share one limit)', peer || 'unknown');
}

// Say once in the log where visitor addresses come from, so a hosting setup can be checked.
function report(source, address) {
  if (!reported && config.production) {
    reported = true;
    console.error(`Visitor addresses come from ${source}.`);
  }
  return address;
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
