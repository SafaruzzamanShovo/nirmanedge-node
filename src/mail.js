'use strict';
// Optional emails to the office. Sent only when the mail settings are filled in;
// a failure is logged and never stops the request.

const { config } = require('./config');

function tellOffice(subject, text) {
  const mail = config.mail;
  if (!mail.to || !mail.host) return;
  const nodemailer = require('nodemailer');
  const transport = nodemailer.createTransport({
    host: mail.host, port: mail.port, secure: mail.port === 465,
    auth: mail.user ? { user: mail.user, pass: mail.password } : undefined,
  });
  transport.sendMail({ from: mail.from || mail.user, to: mail.to, subject, text })
    .catch((error) => console.error(`Could not send an email to the office: ${error.message}`));
}

module.exports = { tellOffice };
