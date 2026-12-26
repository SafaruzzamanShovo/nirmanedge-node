'use strict';
// The Express application: security headers, files, the public site and the admin.

const path = require('node:path');
const compression = require('compression');
const express = require('express');
const { config } = require('./config');
const content = require('./content');
const { wording, DEFAULTS } = require('./wording');
const { render } = require('./render');
const session = require('./session');
const publicSite = require('./routes/public');
const admin = require('./routes/admin');

const POLICY = [
  "default-src 'self'", "img-src 'self' data:", "style-src 'self' 'unsafe-inline'", "script-src 'self'",
  "font-src 'self'", "connect-src 'self'", "object-src 'none'", "base-uri 'self'",
  "form-action 'self'", "frame-ancestors 'none'",
].join('; ');

function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('strict routing', true);
  app.set('case sensitive routing', true);
  app.set('query parser', 'simple');
  app.set('trust proxy', config.trustProxy ? 1 : false);

  // Only answer for the site's own addresses, as Django's ALLOWED_HOSTS does.
  app.use((req, res, next) => {
    const host = String(req.headers.host || '').toLowerCase().replace(/:\d+$/, '');
    const local = !config.production && ['localhost', '127.0.0.1', '[::1]'].includes(host);
    if (config.allowedHosts.length && !local && !config.allowedHosts.includes(host)) {
      return res.status(400).type('text/plain').send('Bad Request (400)');
    }
    // www.<site> forwards to the site's one public address, so search engines see one site.
    const main = new URL(config.publicOrigin);
    if (host === `www.${main.hostname}` && ['GET', 'HEAD'].includes(req.method)) {
      return res.redirect(301, main.origin + req.originalUrl);
    }
    return next();
  });

  app.use((req, res, next) => {
    res.set({
      'Content-Security-Policy': POLICY,
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'same-origin',
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
      // Pages say "index" only where seo.metadata allows it.
      'X-Robots-Tag': 'noindex, nofollow',
      Vary: 'Host',
    });
    // Browsers keep to HTTPS for a year. Subdomains are left out: some (such as cPanel's
    // own) may have no certificate.
    if (config.production) res.set('Strict-Transport-Security', 'max-age=31536000');
    next();
  });

  app.use(compression());
  // Page links carry ?v=<content hash>, so a changed file gets a new address and the
  // browser may keep each version for a year without asking again.
  const YEAR = 'public, max-age=31536000, immutable';
  app.use('/static', express.static(path.join(config.root, 'public'), {
    maxAge: config.production ? '1d' : 0, index: false, dotfiles: 'ignore', redirect: false,
    setHeaders(res) {
      if (config.production && res.req.query.v) res.setHeader('Cache-Control', YEAR);
    },
  }));
  // Uploaded photos. Only stored picture files, never a folder listing.
  app.use('/media', (req, res, next) => (/^\/editorial\/[a-f0-9]{32}\.(jpg|png|webp)$/.test(req.path) ? next() : next('route')),
    express.static(config.mediaRoot, {
      index: false, dotfiles: 'deny', redirect: false, fallthrough: true,
      // Every upload gets a new random name and is never changed in place.
      setHeaders(res) { res.setHeader('Cache-Control', YEAR); },
    }));

  app.use(session.load);
  app.use('/admin', admin.router);
  app.use(publicSite.router);

  app.use((req, res) => publicSite.notFound(req, res));

  // eslint-disable-next-line no-unused-vars
  app.use(async (error, req, res, next) => {
    const status = error.status || error.statusCode || 500;
    if (status === 404) return publicSite.notFound(req, res);
    if (status === 400 || status === 413) return res.status(status).type('html').send(render('400.njk', {}));
    console.error(`${req.method} ${req.path} failed: ${error.stack || error.message}`);
    const site = await content.site().catch(() => null);
    const w = await wording().catch(() => DEFAULTS);
    return res.status(500).type('html').send(render('error.njk', {
      status: '500', heading: w.e500_heading, message: w.e500_text, site, w,
    }));
  });
  return app;
}

module.exports = { createApp };
