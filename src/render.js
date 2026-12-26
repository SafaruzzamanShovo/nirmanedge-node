'use strict';
// Nunjucks set up to behave like the Django templates it replaces: automatic escaping,
// the same filters, and part("name", {...}) in place of {% include ... with ... %}.

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const nunjucks = require('nunjucks');
const { config } = require('./config');
const { url } = require('./urls');

const VIEWS = path.join(config.root, 'views');
const PUBLIC = path.join(config.root, 'public');

const env = new nunjucks.Environment(new nunjucks.FileSystemLoader(VIEWS, { noCache: !config.production }), {
  autoescape: true,
  throwOnUndefined: false,
});
const safe = (html) => new nunjucks.runtime.SafeString(html);
const esc = (value) => nunjucks.lib.escape(String(value ?? ''));

// A short content hash on each file address, so browsers fetch a changed file at once.
const hashes = new Map();
function staticUrl(file) {
  if (!hashes.has(file) || !config.production) {
    let version = '';
    try {
      version = crypto.createHash('sha256').update(fs.readFileSync(path.join(PUBLIC, file))).digest('hex').slice(0, 10);
    } catch { /* a missing file keeps its plain address */ }
    hashes.set(file, version);
  }
  const version = hashes.get(file);
  return `/static/${file}${version ? `?v=${version}` : ''}`;
}

// Python's urllib.parse.quote with "/" kept, as Django's urlencode filter does.
function urlencode(value) {
  return encodeURIComponent(String(value ?? '')).replace(/%2F/g, '/')
    .replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

env.addFilter('static', staticUrl);
env.addGlobal('url', url);
env.addFilter('djurlencode', urlencode);
// Django's linebreaks: paragraphs on blank lines, <br> on single line breaks.
env.addFilter('linebreaks', (value) => safe(String(value ?? '').replace(/\r\n?/g, '\n').split(/\n{2,}/)
  .map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('\n\n')));
env.addFilter('splitlines', (value) => String(value ?? '').split(/\r?\n/).filter((line, i, all) => !(i === all.length - 1 && line === '')));
env.addFilter('cut', (value, text) => String(value ?? '').split(text).join(''));
env.addFilter('pad2', (value) => String(value).padStart(2, '0'));
env.addFilter('lastchar', (value) => String(value ?? '').slice(-1));
env.addFilter('json', (value) => safe(JSON.stringify(value)
  .replace(/</g, '\\u003C').replace(/>/g, '\\u003E').replace(/&/g, '\\u0026')));

// Render a part with the page's variables plus the ones given, like Django's include ... with.
env.addGlobal('part', function part(name, extra = {}) {
  return safe(env.render(`parts/${name}.njk`, { ...this.ctx, ...extra }));
});

// Django's {% querystring page=2 %}: the current query with some values replaced.
env.addGlobal('querystring', function querystring(changes = {}) {
  const params = new URLSearchParams(this.ctx.rawQuery || '');
  for (const [key, value] of Object.entries(changes)) {
    if (value === null || value === undefined) params.delete(key); else params.set(key, String(value));
  }
  const text = params.toString();
  return text ? `?${text}` : '?';
});

function render(name, context) {
  return env.render(name, context);
}

module.exports = { env, render, staticUrl, urlencode, safe, esc };
