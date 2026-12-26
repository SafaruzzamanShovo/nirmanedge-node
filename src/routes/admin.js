'use strict';
// The staff admin at /admin: sign-in, every section's list, add, edit and delete,
// the message inbox, photo uploads and staff accounts.

const express = require('express');
const multer = require('multer');
const auth = require('../auth');
const { MODELS, MENU, STATUS } = require('../models');
const { query, rows, one } = require('../db');
const records = require('../admin/records');
const { clientAddress } = require('../inquiries');
const { render } = require('../render');
const session = require('../session');
const uploads = require('../uploads');
const { ASSETS } = require('../images');
const { config } = require('../config');
const words = require('../wording');
const { tellOffice } = require('../mail');

// A small preview of a built-in picture. Portraits are a single file.
const preview = (key) => (ASSETS[key] ? `/static/${ASSETS[key].single ? ASSETS[key].src : ASSETS[key].small}` : '');

const router = express.Router({ strict: false, caseSensitive: true });
const form = express.urlencoded({ extended: false, limit: '2mb', parameterLimit: 500 });
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: uploads.MAX_BYTES + 1, files: 30, fields: 300, fieldSize: 1024 * 1024 },
});

// Multipart forms: a file over the limit becomes a form error, not a crash.
function multipart(req, res, next) {
  upload.any()(req, res, (error) => {
    if (error instanceof multer.MulterError) {
      req.body = req.body || {};
      req.files = [];
      req.uploadError = error.code === 'LIMIT_FILE_SIZE' ? 'Images must be at most 8 MB.' : 'The upload could not be read. Try fewer files at once.';
      return next();
    }
    return next(error);
  });
}

const wrap = (handler) => async (req, res, next) => {
  try {
    await handler(req, res, next);
  } catch (error) {
    next(error);
  }
};

router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  res.set('X-Robots-Tag', 'noindex, nofollow');
  next();
});

// What only owners may open: staff accounts and the contact details and page texts.
const OWNER_SECTIONS = new Set(['site_settings']);
const ownerOnly = (path) => /^\/(users|wording)(\/|$)/.test(path) || /^\/m\/site_settings(\/|$)/.test(path);
const ROLES = [['editor', 'Editor: content and messages'], ['owner', 'Owner: everything, including staff accounts']];

async function menu(role) {
  const unread = {};
  for (const key of ['inquiry', 'consultation_request']) {
    unread[key] = (await one(`SELECT count(*)::int AS count FROM ${key} WHERE NOT is_read`)).count;
  }
  return MENU.map(([label, keys]) => {
    const items = keys.filter((key) => role === 'owner' || !OWNER_SECTIONS.has(key))
      .map((key) => ({ key, href: `/m/${key}`, title: MODELS[key].title, unread: unread[key] || 0 }));
    if (label === 'Website' && role === 'owner') items.splice(1, 0, { key: 'wording', href: '/wording', title: 'Page wording', unread: 0 });
    return { label, items };
  });
}

async function show(req, res, template, context = {}, status = 200) {
  const values = {
    ...context,
    user: req.user, path: req.path, base: '/admin',
    csrf: session.csrfToken(req), messages: session.takeMessages(req),
    menu: req.user ? await menu(req.user.role) : [],
    owner: Boolean(req.user && req.user.role === 'owner'),
    roles: ROLES,
    waiting: req.user && req.user.role === 'owner' ? (await one('SELECT count(*)::int AS count FROM admin_user WHERE NOT approved')).count : 0,
    current: context.current || (context.m ? context.m.key : ''),
  };
  await session.save(req, res);
  res.status(status).type('html').send(render(`admin/${template}.njk`, values));
}

async function back(req, res, path, message) {
  if (message) session.flash(req, message);
  await session.save(req, res);
  res.redirect(303, path);
}

function checkCsrf(req, res, next) {
  if (session.csrfValid(req)) return next();
  return res.status(403).type('html').send(render('403.njk', {}));
}

// --- Sign-in -----------------------------------------------------------------

router.get('/login', wrap(async (req, res) => {
  if (await auth.currentUser(req)) return res.redirect(303, '/admin');
  return show(req, res, 'login', { next: safeNext(req.query.next), signup: config.adminSignup });
}));

router.post('/login', form, checkCsrf, wrap(async (req, res) => {
  const result = await auth.signIn(req.body.username, req.body.password, clientAddress(req));
  if (result.error) {
    return show(req, res, 'login', { error: result.error, username: String(req.body.username || '').slice(0, 150), next: safeNext(req.body.next), signup: config.adminSignup }, 200);
  }
  await session.renew(req);
  req.session = { userId: result.user.id, passwordStamp: await auth.passwordStamp(result.user.id) };
  return back(req, res, safeNext(req.body.next) || '/admin');
}));

// Only a path inside the admin, so a link cannot send someone elsewhere after sign-in.
function safeNext(value) {
  const text = typeof value === 'string' ? value : '';
  return /^\/admin(\/[\w\-/]*)?(\?[\w=&%-]*)?$/.test(text) ? text : '';
}

router.post('/logout', form, checkCsrf, wrap(async (req, res) => {
  await session.renew(req);
  req.session = {};
  session.flash(req, 'You are signed out.');
  return back(req, res, '/admin/login');
}));

// --- Sign-up -----------------------------------------------------------------
// Anyone may ask for an account, but it stays locked until an admin approves it.

const USERNAME = /^[\w.@+-]{3,150}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function signupOpen(req, res, next) {
  if (config.adminSignup) return next();
  return res.status(404).type('html').send(render('admin/signup-closed.njk', {}));
}

router.get('/signup', signupOpen, wrap(async (req, res) => show(req, res, 'signup', { person: {} })));

router.post('/signup', signupOpen, form, checkCsrf, wrap(async (req, res) => {
  const person = {
    username: String(req.body.username || '').trim(),
    email: String(req.body.email || '').trim().toLowerCase(),
  };
  // A field people cannot see: only automated sign-ups fill it in.
  if (String(req.body.website || '').trim()) return show(req, res, 'signup-done', {});
  if (!await auth.signupAllowed(clientAddress(req))) {
    return show(req, res, 'signup', { person, problem: 'Too many sign-up attempts from this network. Wait 15 minutes and try again.' }, 429);
  }
  const errors = {};
  if (!USERNAME.test(person.username)) errors.username = 'Use 3 to 150 letters, numbers and @ . + - _ only.';
  else if (await one('SELECT 1 FROM admin_user WHERE lower(username) = lower($1)', [person.username])) errors.username = 'This username is taken. Choose another.';
  if (!EMAIL.test(person.email) || person.email.length > 254) errors.email = 'Enter a valid email address.';
  const password = String(req.body.password || '');
  const problem = auth.passwordProblem(password, person.username);
  if (problem) errors.password = problem;
  else if (password !== req.body.password2) errors.password2 = 'The two passwords are different.';
  if (Object.keys(errors).length) return show(req, res, 'signup', { person, errors }, 200);
  await query(
    "INSERT INTO admin_user (username, email, password_hash, approved, signed_up, role) VALUES ($1, $2, $3, false, true, 'editor')",
    [person.username, person.email, await auth.hashPassword(password)],
  );
  tellOffice('NirmanEdge | New admin sign-up waiting', `${person.username} asked for admin access. Approve or reject it under Staff in the admin.`);
  return show(req, res, 'signup-done', {});
}));

// Every page below needs a signed-in staff member.
router.use(wrap(async (req, res, next) => {
  req.user = await auth.currentUser(req);
  if (req.user) return next();
  if (req.method !== 'GET') return res.status(403).type('html').send(render('403.njk', {}));
  return res.redirect(303, `/admin/login?next=${encodeURIComponent(req.originalUrl)}`);
}));

router.use(wrap(async (req, res, next) => {
  if (!ownerOnly(req.path) || req.user.role === 'owner') return next();
  return show(req, res, 'owner-only', {}, 403);
}));

router.get('/', wrap(async (req, res) => {
  const counts = {};
  for (const key of Object.keys(MODELS)) counts[key] = (await one(`SELECT count(*)::int AS count FROM ${key}`)).count;
  const latest = await rows(`
    (SELECT 'inquiry' AS kind, id, name, email, created_at, is_read FROM inquiry)
    UNION ALL
    (SELECT 'consultation_request', id, name, email, created_at, is_read FROM consultation_request)
    ORDER BY created_at DESC LIMIT 8`);
  return show(req, res, 'dashboard', { counts, latest: latest.map((m) => ({ ...m, when: records.showDate(m.created_at) })) });
}));

// --- Own account and staff accounts --------------------------------------------

router.get('/account', wrap(async (req, res) => show(req, res, 'account', {})));

router.post('/account', form, checkCsrf, wrap(async (req, res) => {
  const user = await one('SELECT * FROM admin_user WHERE id = $1', [req.user.id]);
  const errors = {};
  if (!await auth.checkPassword(String(req.body.current || ''), user.password_hash)) errors.current = 'This is not your current password.';
  const problem = auth.passwordProblem(String(req.body.password || ''), user.username);
  if (problem) errors.password = problem;
  else if (req.body.password !== req.body.password2) errors.password2 = 'The two new passwords are different.';
  if (Object.keys(errors).length) return show(req, res, 'account', { errors }, 200);
  await query('UPDATE admin_user SET password_hash = $1, updated_at = now() WHERE id = $2', [await auth.hashPassword(req.body.password), user.id]);
  await session.renew(req);
  req.session = { userId: user.id, passwordStamp: await auth.passwordStamp(user.id) };
  return back(req, res, '/admin', 'Your password is changed. Other devices are signed out.');
}));

router.get('/users', wrap(async (req, res) => {
  const users = await rows('SELECT id, username, email, role, is_active, approved, signed_up, last_login, created_at FROM admin_user ORDER BY approved, username');
  return show(req, res, 'users', { users: users.map((u) => ({ ...u, last: records.showDate(u.last_login), asked: records.showDate(u.created_at) })) });
}));

router.get('/users/add', wrap(async (req, res) => show(req, res, 'user', { person: { username: '', email: '', is_active: true, role: 'editor' } })));

router.post('/users/add', form, checkCsrf, wrap(async (req, res) => {
  const role = req.body.role === 'owner' ? 'owner' : 'editor';
  const person = { username: String(req.body.username || '').trim(), email: String(req.body.email || '').trim(), is_active: true, role };
  const errors = {};
  if (!/^[\w.@+-]{1,150}$/.test(person.username)) errors.username = 'Use up to 150 letters, numbers and @ . + - _ only.';
  else if (await one('SELECT 1 FROM admin_user WHERE lower(username) = lower($1)', [person.username])) errors.username = 'This username is taken.';
  if (person.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(person.email)) errors.email = 'Enter a valid email address.';
  const problem = auth.passwordProblem(String(req.body.password || ''), person.username);
  if (problem) errors.password = problem;
  else if (req.body.password !== req.body.password2) errors.password2 = 'The two passwords are different.';
  if (Object.keys(errors).length) return show(req, res, 'user', { person, errors }, 200);
  await query('INSERT INTO admin_user (username, email, password_hash, role) VALUES ($1, $2, $3, $4)', [person.username, person.email, await auth.hashPassword(req.body.password), role]);
  return back(req, res, '/admin/users', `${person.username} can now sign in.`);
}));

const userId = (req) => (/^\d+$/.test(req.params.id) ? Number(req.params.id) : 0);

router.get('/users/:id', wrap(async (req, res, next) => {
  const person = await one('SELECT id, username, email, role, is_active FROM admin_user WHERE id = $1', [userId(req)]);
  if (!person) return next();
  return show(req, res, 'user', { person });
}));

router.post('/users/:id', form, checkCsrf, wrap(async (req, res, next) => {
  const person = await one('SELECT id, username, email, role, is_active FROM admin_user WHERE id = $1', [userId(req)]);
  if (!person) return next();
  const errors = {};
  person.email = String(req.body.email || '').trim();
  const self = person.id === req.user.id;
  person.is_active = self ? true : req.body.is_active !== undefined;
  // Nobody changes their own role, so the site always keeps at least one owner.
  if (!self) person.role = req.body.role === 'owner' ? 'owner' : 'editor';
  if (person.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(person.email)) errors.email = 'Enter a valid email address.';
  const password = String(req.body.password || '');
  if (password) {
    const problem = auth.passwordProblem(password, person.username);
    if (problem) errors.password = problem;
    else if (password !== req.body.password2) errors.password2 = 'The two passwords are different.';
  }
  if (Object.keys(errors).length) return show(req, res, 'user', { person, errors }, 200);
  await query('UPDATE admin_user SET email = $1, is_active = $2, role = $3, updated_at = now() WHERE id = $4', [person.email, person.is_active, person.role, person.id]);
  if (password) {
    await query('UPDATE admin_user SET password_hash = $1 WHERE id = $2', [await auth.hashPassword(password), person.id]);
    if (self) req.session.passwordStamp = await auth.passwordStamp(person.id);
  }
  return back(req, res, '/admin/users', `${person.username} is saved.`);
}));

router.post('/users/:id/approve', form, checkCsrf, wrap(async (req, res, next) => {
  const person = await one('SELECT id, username FROM admin_user WHERE id = $1 AND NOT approved', [userId(req)]);
  if (!person) return next();
  await query('UPDATE admin_user SET approved = true, approved_at = now(), updated_at = now() WHERE id = $1', [person.id]);
  return back(req, res, '/admin/users', `${person.username} is approved and can now sign in.`);
}));

router.post('/users/:id/delete', form, checkCsrf, wrap(async (req, res, next) => {
  const person = await one('SELECT id, username FROM admin_user WHERE id = $1', [userId(req)]);
  if (!person) return next();
  if (person.id === req.user.id) return back(req, res, '/admin/users', 'You cannot delete your own account.');
  await query('DELETE FROM admin_user WHERE id = $1', [person.id]);
  return back(req, res, '/admin/users', `${person.username} is deleted.`);
}));

// --- Page wording (owners) -------------------------------------------------------

router.get('/wording', wrap(async (req, res) => {
  const saved = Object.fromEntries((await rows('SELECT key, value FROM site_text')).map((r) => [r.key, r.value]));
  return show(req, res, 'wording', { groups: words.GROUPS, saved, current: 'wording' });
}));

router.post('/wording', form, checkCsrf, wrap(async (req, res) => {
  let changed = 0;
  for (const entry of words.ENTRIES) {
    const raw = typeof req.body[entry.key] === 'string' ? req.body[entry.key] : '';
    const value = raw.replace(/\r\n/g, '\n').trim().slice(0, words.MAX_LENGTH);
    // Empty or the same as the original: keep the original wording.
    if (!value || value === entry.value) {
      changed += (await query('DELETE FROM site_text WHERE key = $1', [entry.key])).rowCount || 0;
    } else {
      await query(
        `INSERT INTO site_text (key, value) VALUES ($1, $2)
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
        [entry.key, value],
      );
      changed += 1;
    }
  }
  return back(req, res, '/admin/wording', changed ? 'The page wording is saved.' : 'Nothing was changed.');
}));

// --- Website sections ----------------------------------------------------------

function section(req) {
  return records.model(req.params.model);
}

const recordId = (req) => (/^\d+$/.test(req.params.id) ? Number(req.params.id) : 0);

const PREVIEWABLE = new Set(['project', 'service', 'article']);

async function pageFor(m, record) {
  if (!m.page || !record.id || !record.is_published) return '';
  return m.page(record);
}

router.get('/m/:model', wrap(async (req, res) => {
  const m = section(req);
  if (m.singleton) {
    const only = await one(`SELECT id FROM ${m.key} ORDER BY id LIMIT 1`);
    return res.redirect(303, only ? `/admin/m/${m.key}/${only.id}` : `/admin/m/${m.key}/add`);
  }
  const filters = {
    q: String(req.query.q || ''), shown: String(req.query.shown || ''),
    status: String(req.query.status || ''), unread: String(req.query.unread || ''), page: req.query.page,
  };
  const found = await records.list(m, filters);
  return show(req, res, 'list', {
    m, found, filters, statuses: STATUS,
    columns: m.fields.filter((f) => f.list),
    created: (item) => records.showDate(item.created_at),
    query: new URLSearchParams(Object.entries(filters).filter(([k, v]) => v && k !== 'page')).toString(),
  });
}));

async function editPage(req, res, m, record, extra = {}, status = 200) {
  const children = [];
  if (m.children && record.id) {
    const child = MODELS[m.children.model];
    children.push(...(await rows(`SELECT * FROM ${child.key} WHERE ${m.children.key} = $1 ORDER BY position, id`, [record.id]))
      .map((c) => ({ ...c, thumb: c.image ? `/media/${c.image}` : preview(c.bundled_image) })));
  }
  const groups = [];
  // Messages from visitors are shown above the form, not as fields.
  for (const field of m.fields.filter((f) => !f.readonly)) {
    const label = field.group || '';
    let group = groups.find((g) => g.label === label);
    if (!group) groups.push(group = { label, fields: [] });
    group.fields.push(field);
  }
  return show(req, res, 'form', {
    m, record, groups, children, opts: await records.options(m),
    errors: {}, nonField: [], statuses: STATUS,
    local: records.toLocalInput, showDate: records.showDate,
    viewUrl: await pageFor(m, record),
    // Hidden or scheduled pages can be checked before they go public.
    previewUrl: PREVIEWABLE.has(m.key) && record.id && record.slug && !(record.is_published && new Date(record.publish_at) <= new Date())
      ? `${m.page(record)}?preview` : '',
    imageUrl: record.image ? `/media/${record.image}` : '',
    builtIn: preview(record.bundled_image),
    ...extra,
  }, status);
}

router.get('/m/:model/add', wrap(async (req, res) => {
  const m = section(req);
  if (m.inbox) return res.redirect(303, `/admin/m/${m.key}`);
  if (m.singleton && await one(`SELECT 1 FROM ${m.key}`)) return res.redirect(303, `/admin/m/${m.key}`);
  return editPage(req, res, m, records.blank(m, req.query));
}));

router.get('/m/:model/:id', wrap(async (req, res, next) => {
  const m = section(req);
  const record = await records.get(m, recordId(req));
  if (!record) return next();
  // Opening a message marks it read.
  if (m.inbox && !record.is_read) {
    await query(`UPDATE ${m.key} SET is_read = true, updated_at = now() WHERE id = $1`, [record.id]);
    record.is_read = true;
  }
  if (m.inbox && record.service_id) record.service_title = (await one('SELECT title FROM service WHERE id = $1', [record.service_id]) || {}).title;
  return editPage(req, res, m, record);
}));

async function saveRecord(req, res, m, existing) {
  const parsed = await records.parse(m, req.body, req.files, existing);
  if (req.uploadError) parsed.errors.image = req.uploadError;
  if (Object.keys(parsed.errors).length || parsed.nonField.length) {
    return editPage(req, res, m, parsed.record, { errors: parsed.errors, nonField: parsed.nonField }, 200);
  }
  const id = await records.save(m, parsed);
  const name = m.inbox ? `The ${m.singular}` : `“${parsed.record.title}”`;
  const target = req.body._continue !== undefined || m.singleton ? `/admin/m/${m.key}/${id}` : `/admin/m/${m.key}`;
  return back(req, res, target, `${name} is saved.`);
}

router.post('/m/:model/add', multipart, form, checkCsrf, wrap(async (req, res) => {
  const m = section(req);
  if (m.inbox) return res.status(405).send('Messages come from the website.');
  return saveRecord(req, res, m, null);
}));

router.post('/m/:model/:id', multipart, form, checkCsrf, wrap(async (req, res, next) => {
  const m = section(req);
  const existing = await records.get(m, recordId(req));
  if (!existing) return next();
  return saveRecord(req, res, m, existing);
}));

router.get('/m/:model/:id/delete', wrap(async (req, res, next) => {
  const m = section(req);
  const record = await records.get(m, recordId(req));
  if (!record || m.singleton) return next();
  const children = m.children ? (await one(`SELECT count(*)::int AS count FROM ${m.children.model} WHERE ${m.children.key} = $1`, [record.id])).count : 0;
  return show(req, res, 'delete', { m, record, blockers: await records.blockers(m, record.id), children });
}));

router.post('/m/:model/:id/delete', form, checkCsrf, wrap(async (req, res, next) => {
  const m = section(req);
  const record = await records.get(m, recordId(req));
  if (!record || m.singleton) return next();
  if ((await records.blockers(m, record.id)).length) return res.redirect(303, `/admin/m/${m.key}/${record.id}/delete`);
  await records.remove(m, record.id);
  const name = m.inbox ? `The ${m.singular} from ${record.name}` : `“${record.title}”`;
  return back(req, res, `/admin/m/${m.key}`, `${name} is deleted.`);
}));

// Several photos for one project at once. Each becomes its own photo entry.
router.post('/m/project/:id/photos', multipart, form, checkCsrf, wrap(async (req, res, next) => {
  const project = await one('SELECT id, title FROM project WHERE id = $1', [recordId(req)]);
  if (!project) return next();
  const files = (req.files || []).filter((f) => f.fieldname === 'photos' && f.size);
  const rights = req.body.rights_confirmed !== undefined;
  const problems = [];
  if (req.uploadError) problems.push(req.uploadError);
  if (!files.length && !problems.length) problems.push('Choose one or more photos first.');
  if (files.length && !rights) problems.push('Tick the box to confirm you may use these photos.');
  const checked = [];
  if (!problems.length) {
    for (const file of files) {
      try {
        checked.push([file, uploads.inspect(file)]);
      } catch (error) {
        if (!(error instanceof uploads.UploadError)) throw error;
        problems.push(`${file.originalname}: ${error.message}`);
      }
    }
  }
  if (problems.length) {
    for (const problem of problems) session.flash(req, problem);
    return back(req, res, `/admin/m/project/${project.id}#photos`);
  }
  const m = MODELS.project_image;
  let { position } = await one('SELECT coalesce(max(position) + 1, 0)::int AS position FROM project_image WHERE project_id = $1', [project.id]);
  for (const [file, info] of checked) {
    const number = position + 1;
    const record = {
      ...records.blank(m), project_id: project.id, position,
      title: `${project.title} view ${number}`, image_alt: `${project.title}, view ${number}`,
      rights_confirmed: true, is_published: true,
    };
    record.slug = await records.freeSlug('project_image', record.title, null);
    await records.save(m, { record, file, fileInfo: info });
    position += 1;
  }
  return back(req, res, `/admin/m/project/${project.id}#photos`, `${checked.length} photo${checked.length === 1 ? '' : 's'} added. Edit each one to change its caption.`);
}));

module.exports = { router };
