'use strict';
// Saving a website enquiry, with a limit on how often one address or email may send.

const crypto = require('node:crypto');
const net = require('node:net');
const { config } = require('./config');
const { tx } = require('./db');

class RateLimited extends Error {}

// The visitor's address. Behind one trusted proxy, the last hop it recorded.
function clientAddress(req) {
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

// An optional email to the office. A failure never stops the enquiry being saved.
function notify(kind, id) {
  const mail = config.mail;
  if (!mail.to || !mail.host) return;
  const nodemailer = require('nodemailer');
  const transport = nodemailer.createTransport({
    host: mail.host, port: mail.port, secure: mail.port === 465,
    auth: mail.user ? { user: mail.user, pass: mail.password } : undefined,
  });
  transport.sendMail({
    from: mail.from || mail.user, to: mail.to,
    subject: `NirmanEdge | New ${kind}`,
    text: `Review ${kind} #${id} in the staff admin.`,
  }).catch((error) => console.error(`Could not send the enquiry email: ${error.message}`));
}

module.exports = { submit, clientAddress, RateLimited };
