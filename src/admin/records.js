'use strict';
// Reading, checking and saving admin records, driven by the definitions in models.js.
// Table and column names only ever come from those definitions; values are parameters.

const { MODELS } = require('../models');
const { query, rows, one, tx } = require('../db');
const uploads = require('../uploads');

const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000; // Bangladesh has no daylight saving time.
const PAGE_SIZE = 50;

function model(key) {
  const found = Object.prototype.hasOwnProperty.call(MODELS, key) ? MODELS[key] : null;
  if (!found) {
    const error = new Error('Unknown section');
    error.status = 404;
    throw error;
  }
  return found;
}

// Django's slugify: ASCII letters, numbers, hyphens and underscores.
function slugify(text) {
  return String(text).normalize('NFKD').replace(/[^\x00-\x7f]/g, '').toLowerCase()
    .replace(/[^\w\s-]/g, '').replace(/[-\s]+/g, '-').replace(/^[-_]+|[-_]+$/g, '');
}

async function freeSlug(table, title, id) {
  const base = slugify(title).slice(0, 160) || require('node:crypto').randomBytes(5).toString('hex');
  let slug = base;
  for (let n = 2; await one(`SELECT 1 FROM ${table} WHERE slug = $1 AND id IS DISTINCT FROM $2`, [slug, id || null]); n += 1) {
    slug = `${base}-${n}`;
  }
  return slug;
}

const toLocalInput = (date) => (date ? new Date(new Date(date).getTime() + DHAKA_OFFSET_MS).toISOString().slice(0, 16) : '');
function fromLocalInput(text) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(text || '');
  if (!match) return null;
  const [, y, mo, d, h, mi] = match.map(Number);
  const date = new Date(Date.UTC(y, mo - 1, d, h, mi) - DHAKA_OFFSET_MS);
  return Number.isNaN(date.getTime()) ? null : date;
}
const showDate = (date) => (date ? `${toLocalInput(date).replace('T', ' ')}` : '');

const titleColumn = (m) => (m.inbox ? 'name' : m.singleton ? 'title' : 'title');

// Options for links to other records (a project's building type, an article's tags...).
async function options(m) {
  const result = {};
  for (const field of m.fields) {
    if (field.type === 'fk' || field.type === 'm2m') {
      result[field.name] = await rows(`SELECT id, title FROM ${field.ref} ORDER BY ${MODELS[field.ref].content ? 'position, ' : ''}title, id`);
    }
  }
  return result;
}

async function list(m, { q = '', shown = '', status = '', unread = '', page = 1 } = {}) {
  const where = [];
  const params = [];
  const term = String(q).trim().slice(0, 100);
  if (term) {
    params.push(`%${term.replace(/[\\%_]/g, (c) => `\\${c}`)}%`);
    where.push(m.inbox ? `(name ILIKE $1 OR email ILIKE $1 OR message ILIKE $1)` : `title ILIKE $1`);
  }
  if (m.byName.is_published && (shown === 'yes' || shown === 'no')) where.push(shown === 'yes' ? 'is_published' : 'NOT is_published');
  if (m.inbox && status && m.byName.status.choices.some(([key]) => key === status)) {
    params.push(status);
    where.push(`status = $${params.length}`);
  }
  if (m.inbox && unread === 'yes') where.push('NOT is_read');
  const filter = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const { count } = await one(`SELECT count(*)::int AS count FROM ${m.key} ${filter}`, params);
  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const number = Math.min(Math.max(1, Number.parseInt(page, 10) || 1), pages);
  const order = m.inbox ? 'created_at DESC, id DESC' : 'position, id';
  const items = await rows(`SELECT * FROM ${m.key} ${filter} ORDER BY ${order} LIMIT ${PAGE_SIZE} OFFSET ${(number - 1) * PAGE_SIZE}`, params);
  // Show the names of linked records instead of their numbers.
  for (const field of m.fields.filter((f) => f.type === 'fk' && f.list)) {
    const ids = [...new Set(items.map((r) => r[field.name]).filter(Boolean))];
    const names = ids.length ? await rows(`SELECT id, title FROM ${field.ref} WHERE id = ANY($1::int[])`, [ids]) : [];
    for (const item of items) item[`${field.name}_title`] = (names.find((n) => n.id === item[field.name]) || {}).title || '';
  }
  return { items, count, number, pages };
}

async function get(m, id) {
  const record = await one(`SELECT * FROM ${m.key} WHERE id = $1`, [id]);
  if (!record) return null;
  for (const field of m.fields.filter((f) => f.type === 'm2m')) {
    record[field.name] = (await rows(`SELECT ${field.other} AS id FROM ${field.through} WHERE ${field.own} = $1`, [id])).map((r) => r.id);
  }
  return record;
}

function blank(m, preset = {}) {
  const record = { id: null };
  for (const field of m.fields) {
    if (field.type === 'bool') record[field.name] = field.name === 'is_published';
    else if (field.type === 'int') record[field.name] = field.name === 'position' ? 0 : '';
    else if (field.type === 'm2m') record[field.name] = [];
    else if (field.type === 'datetime') record[field.name] = new Date();
    else if (field.type === 'select') record[field.name] = field.default || '';
    else if (field.type === 'fk') record[field.name] = null;
    else record[field.name] = '';
  }
  if (m.illustrated) { record.image_width = null; record.image_height = null; }
  for (const [key, value] of Object.entries(preset)) {
    const field = m.byName[key];
    if (field && field.type === 'fk' && /^\d+$/.test(String(value))) record[key] = Number(value);
  }
  return record;
}

const asText = (value) => (Array.isArray(value) ? String(value[0] ?? '') : typeof value === 'string' ? value : '');
const asList = (value) => (Array.isArray(value) ? value : value === undefined ? [] : [value]).map(String);

// Read the posted form into a record and check it. Returns { record, errors, nonField, file }.
async function parse(m, body, files, existing) {
  const record = existing ? { ...existing } : blank(m);
  const errors = {};
  const nonField = [];
  const opts = await options(m);
  let file = null;
  let fileInfo = null;

  for (const field of m.fields) {
    if (field.readonly) continue;
    const name = field.name;
    const raw = asText(body[name]).trim();
    switch (field.type) {
      case 'text': case 'email': case 'slug': case 'textarea':
        record[name] = field.type === 'textarea' ? asText(body[name]).replace(/\r\n/g, '\n').trim() : raw;
        if (field.max && record[name].length > field.max) errors[name] = `Use at most ${field.max} characters (now ${record[name].length}).`;
        else if (field.required && !record[name]) errors[name] = 'This field is required.';
        else if (field.type === 'email' && record[name] && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(record[name])) errors[name] = 'Enter a valid email address.';
        else if (field.pattern && record[name] && !new RegExp(field.pattern).test(record[name])) errors[name] = field.patternMessage;
        else if (field.type === 'slug' && record[name] && !/^[-a-zA-Z0-9_]+$/.test(record[name])) errors[name] = 'Use only letters, numbers, hyphens and underscores.';
        break;
      case 'int': {
        if (!/^\d+$/.test(raw)) { record[name] = raw; errors[name] = raw ? 'Enter a whole number.' : 'This field is required.'; break; }
        record[name] = Number(raw);
        const min = field.min ?? 0;
        if (record[name] < min || (field.maxValue && record[name] > field.maxValue)) {
          errors[name] = field.maxValue ? `Enter a number from ${min} to ${field.maxValue}.` : `Enter ${min} or more.`;
        }
        break;
      }
      case 'bool':
        record[name] = body[name] !== undefined;
        break;
      case 'datetime': {
        const date = fromLocalInput(raw);
        if (!date) errors[name] = 'Enter a date and time.';
        else record[name] = date;
        break;
      }
      case 'select':
        record[name] = raw;
        if (!raw && field.required) errors[name] = 'This field is required.';
        else if (raw && !field.choices.some(([key]) => key === raw)) errors[name] = 'Choose one of the options.';
        break;
      case 'fk':
        record[name] = /^\d+$/.test(raw) ? Number(raw) : null;
        if (!record[name] && field.required) errors[name] = 'This field is required.';
        else if (record[name] && !opts[name].some((o) => o.id === record[name])) errors[name] = 'Choose one of the options.';
        break;
      case 'm2m':
        record[name] = asList(body[name]).filter((v) => /^\d+$/.test(v)).map(Number)
          .filter((v) => opts[name].some((o) => o.id === v));
        break;
      case 'image': {
        const upload = (files || []).find((f) => f.fieldname === 'image');
        if (upload && upload.size) {
          try {
            fileInfo = uploads.inspect(upload);
            file = upload;
          } catch (error) {
            if (!(error instanceof uploads.UploadError)) throw error;
            errors.image = error.message;
          }
        } else if (body['image-clear'] !== undefined) {
          record.image = '';
          record.image_width = null;
          record.image_height = null;
        }
        break;
      }
      default:
        throw new Error(`Unhandled field type ${field.type}`);
    }
  }

  if (m.content && !m.singleton && !errors.title && !record.slug) record.slug = await freeSlug(m.key, record.title, record.id);
  if (m.byName.slug && record.slug && !errors.slug
      && await one(`SELECT 1 FROM ${m.key} WHERE slug = $1 AND id IS DISTINCT FROM $2`, [record.slug, record.id])) {
    errors.slug = 'Another entry already uses this web address name.';
  }

  if (m.illustrated) {
    const hasImage = Boolean(file || record.image);
    if ((hasImage || record.bundled_image) && !record.image_alt) record.image_alt = (record.title || '').slice(0, 250);
    if (hasImage && !record.rights_confirmed) errors.rights_confirmed = 'Tick this box to confirm you may use the photo.';
    else if (record.is_published) {
      if ((hasImage || record.bundled_image) && !record.rights_confirmed) {
        nonField.push('Confirm you may use the photo and describe it before showing it on the website.');
      } else if (!hasImage && !record.bundled_image && m.imageRequired) {
        nonField.push('Upload a photo or choose a built-in picture before showing this on the website.');
      }
    }
  }
  if (m.key === 'site_settings') {
    const bad = (record.phones || '').split('\n').map((l) => l.trim()).filter(Boolean)
      .some((line) => !/^\+?[0-9 ]{7,24}$/.test(line));
    if (bad) errors.phones = 'Use digits and spaces, one number on each line.';
  }
  if (m.key === 'project' && record.client_permission && !record.client_name) {
    errors.client_name = 'Add the client name, or untick the permission box below.';
  }
  return { record, errors, nonField, file, fileInfo };
}

// Write a checked record. A newly uploaded photo is stored first and removed again
// if the database refuses the change.
async function save(m, parsed) {
  const { record, file, fileInfo } = parsed;
  const oldImage = record.id && m.illustrated ? (await one(`SELECT image FROM ${m.key} WHERE id = $1`, [record.id]) || {}).image : '';
  let stored = '';
  if (file) {
    stored = await uploads.store(file, fileInfo);
    record.image = stored;
    record.image_width = fileInfo.width;
    record.image_height = fileInfo.height;
  }
  const columns = m.fields.filter((f) => !f.readonly && f.type !== 'm2m' && f.type !== 'image').map((f) => f.name);
  if (m.illustrated) columns.push('image', 'image_width', 'image_height');
  try {
    const id = await tx(async (q) => {
      let id = record.id;
      const values = columns.map((c) => record[c]);
      if (id) {
        const sets = columns.map((c, i) => `${c} = $${i + 1}`).join(', ');
        await q.query(`UPDATE ${m.key} SET ${sets}, updated_at = now() WHERE id = $${columns.length + 1}`, [...values, id]);
      } else {
        const marks = columns.map((_, i) => `$${i + 1}`).join(', ');
        id = (await q.query(`INSERT INTO ${m.key} (${columns.join(', ')}) VALUES (${marks}) RETURNING id`, values)).rows[0].id;
      }
      for (const field of m.fields.filter((f) => f.type === 'm2m')) {
        await q.query(`DELETE FROM ${field.through} WHERE ${field.own} = $1`, [id]);
        for (const other of record[field.name]) {
          await q.query(`INSERT INTO ${field.through} (${field.own}, ${field.other}) VALUES ($1, $2)`, [id, other]);
        }
      }
      return id;
    });
    if (oldImage && oldImage !== record.image) await uploads.discard(oldImage);
    return id;
  } catch (error) {
    if (stored) await uploads.discard(stored);
    throw error;
  }
}

// What stops a delete: other records that still use this one.
async function blockers(m, id) {
  const found = [];
  for (const [table, column, label] of m.protectedBy || []) {
    const { count } = await one(`SELECT count(*)::int AS count FROM ${table} WHERE ${column} = $1`, [id]);
    if (count) found.push(`${count} ${label}`);
  }
  return found;
}

async function remove(m, id) {
  // Photos of this record and of the photos listed under it go too.
  const files = [];
  if (m.illustrated) files.push(...(await rows(`SELECT image FROM ${m.key} WHERE id = $1`, [id])).map((r) => r.image));
  if (m.children) {
    const child = MODELS[m.children.model];
    files.push(...(await rows(`SELECT image FROM ${child.key} WHERE ${m.children.key} = $1`, [id])).map((r) => r.image));
  }
  await query(`DELETE FROM ${m.key} WHERE id = $1`, [id]);
  for (const name of files) await uploads.discard(name);
}

module.exports = {
  model, list, get, blank, parse, save, remove, blockers, options, slugify, freeSlug,
  toLocalInput, showDate, titleColumn, PAGE_SIZE,
};
