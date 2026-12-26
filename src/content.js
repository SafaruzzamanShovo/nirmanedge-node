'use strict';
// What visitors may see, and the derived values the page templates use.
// The rules match the Django site: a record shows when it is ticked "Show on website"
// and its "Show from" time has passed; its parent group must be visible too.

const { rows, one } = require('./db');
const { ASSETS, DRAWINGS } = require('./images');
const { staticUrl } = require('./render');

const VISIBLE = (alias = '') => `${alias}is_published AND ${alias}publish_at <= now()`;
const ORDER = 'ORDER BY position, id';

// Picture details shared by every illustrated record.
function illustrate(record) {
  if (!record) return record;
  let asset = null;
  if (record.rights_confirmed && record.image_alt) {
    if (record.image) asset = { upload: true, width: record.image_width, height: record.image_height };
    else asset = ASSETS[record.bundled_image] || null;
  }
  record.asset = asset;
  record.image_url = !asset ? '' : record.image ? `/media/${record.image}` : staticUrl(asset.src);
  return record;
}

const initials = (title) => title.split(/\s+/).filter(Boolean).slice(-2).map((p) => p[0].toUpperCase()).join('');
const lines = (text) => (text || '').split(/\r?\n/);

function person(record) {
  if (!record) return record;
  illustrate(record);
  record.initials = initials(record.title);
  return record;
}

function decorateProject(project) {
  const suffix = ` The project page lists ${project.year}.`;
  project.summary = project.description.endsWith(suffix) ? project.description.slice(0, -suffix.length) : project.description;
  project.public_client = project.client_permission ? project.client_name : '';
  project.category = project.category_title ? { title: project.category_title, slug: project.category_slug } : null;
  return project;
}

function sections(body) {
  const result = [];
  for (const paragraph of body.replace(/\r\n/g, '\n').split('\n\n')) {
    const text = paragraph.trim();
    if (!text) continue;
    const at = text.indexOf('\n');
    result.push(at === -1 ? ['', text] : [text.slice(0, at), text.slice(at + 1)]);
  }
  return result;
}

async function site() {
  return one(`SELECT * FROM site_settings WHERE is_published LIMIT 1`);
}

async function list(table) {
  return rows(`SELECT * FROM ${table} WHERE ${VISIBLE()} ${ORDER}`);
}

async function heroSlides() {
  const slides = (await list('hero_slide')).map(illustrate);
  // Built-in studies carry their linework. An uploaded replacement has none.
  for (const slide of slides) {
    const size = slide.image ? null : DRAWINGS[slide.bundled_image];
    slide.drawing = size ? [`images/drawings/${slide.bundled_image}.webp`, ...size] : null;
  }
  return slides;
}

// A service carries its group's name as "category", the name the templates use.
const SERVICE_SELECT = `SELECT s.*, g.title AS category FROM service s JOIN service_group g ON g.id = s.group_id`;

async function services() {
  return rows(`${SERVICE_SELECT} WHERE ${VISIBLE('s.')} ORDER BY s.position, s.id`);
}

// The buttons on the Services page: groups that have a visible service.
async function serviceGroups() {
  return rows(`SELECT g.* FROM service_group g WHERE EXISTS (SELECT 1 FROM service s WHERE s.group_id = g.id AND ${VISIBLE('s.')})
    ORDER BY g.position, g.id`);
}

// preview: staff may see a hidden page before it goes public.
async function service(slug, { preview = false } = {}) {
  const item = await one(`${SERVICE_SELECT} WHERE s.slug = $1${preview ? '' : ` AND ${VISIBLE('s.')}`}`, [slug]);
  if (!item) return null;
  item.gallery = (await rows(`SELECT * FROM service_image WHERE service_id = $1 AND ${VISIBLE()} ${ORDER}`, [item.id])).map(illustrate);
  item.related = await rows(`SELECT id, title, slug, seed_key FROM service WHERE group_id = $1 AND id <> $2 AND ${VISIBLE()} ${ORDER}`, [item.group_id, item.id]);
  return item;
}

// A project carries its stage as status (the stage's web name), status_label and button_label.
const PROJECT_FROM = `SELECT p.*, c.title AS category_title, c.slug AS category_slug,
    st.slug AS status, st.title AS status_label, st.button_label
  FROM project p JOIN project_stage st ON st.id = p.stage_id
  LEFT JOIN project_category c ON c.id = p.category_id`;
const PROJECT_SELECT = `${PROJECT_FROM}
  WHERE ${VISIBLE('p.')} AND (p.category_id IS NULL OR (${VISIBLE('c.')}))`;

async function withGalleries(projects) {
  if (!projects.length) return projects;
  const images = (await rows(
    `SELECT * FROM project_image WHERE project_id = ANY($1::int[]) AND ${VISIBLE()} ${ORDER}`,
    [projects.map((p) => p.id)],
  )).map(illustrate);
  for (const project of projects) {
    decorateProject(project);
    project.gallery = images.filter((i) => i.project_id === project.id);
  }
  return projects;
}

// Search and filters for the project list, with the page of results.
async function projects({ q = '', status = '', category = '', page = 1, size = 6 } = {}) {
  const where = [];
  const params = [];
  const term = q.trim().slice(0, 100);
  if (term) {
    params.push(`%${likeEscape(term)}%`);
    const n = `$${params.length}`;
    where.push(`(p.title ILIKE ${n} OR p.description ILIKE ${n} OR p.location ILIKE ${n} OR p.project_type ILIKE ${n})`);
  }
  if (status) { params.push(status); where.push(`st.slug = $${params.length}`); }
  if (category) { params.push(category); where.push(`c.slug = $${params.length}`); }
  const filter = where.length ? ` AND ${where.join(' AND ')}` : '';
  return paginate(`${PROJECT_SELECT}${filter}`, 'ORDER BY p.position, p.id', params, page, size, withGalleries);
}

async function firstProjects(limit) {
  return withGalleries(await rows(`${PROJECT_SELECT} ORDER BY p.position, p.id LIMIT ${Number(limit)}`));
}

async function project(slug, { preview = false } = {}) {
  const select = preview ? `${PROJECT_FROM} WHERE true` : PROJECT_SELECT;
  const [item] = await withGalleries(await rows(`${select} AND p.slug = $1`, [slug]));
  if (!item) return null;
  item.public_services = await rows(
    `SELECT s.title, s.slug FROM service s JOIN project_service ps ON ps.service_id = s.id
     WHERE ps.project_id = $1 AND ${VISIBLE('s.')} ORDER BY s.position, s.id`, [item.id]);
  return item;
}

async function projectBySeed(seedKey) {
  return one(`${PROJECT_SELECT} AND p.seed_key = $1`, [seedKey]);
}

async function team() {
  return (await rows(
    `SELECT m.*, d.title AS department_title, d.id AS department_pk FROM team_member m
     JOIN department d ON d.id = m.department_id
     WHERE ${VISIBLE('m.')} AND ${VISIBLE('d.')}
     ORDER BY d.position, m.department_id, m.position, m.id`,
  )).map(person);
}

async function advisor() {
  return person(await one(`SELECT * FROM advisor WHERE ${VISIBLE()} ${ORDER} LIMIT 1`));
}

const ARTICLE_FROM = `SELECT a.*, c.title AS category_title, c.slug AS category_slug
  FROM article a JOIN blog_category c ON c.id = a.category_id`;
const ARTICLE_SELECT = `${ARTICLE_FROM}
  WHERE ${VISIBLE('a.')} AND ${VISIBLE('c.')}`;
const ARTICLE_ORDER = 'ORDER BY a.position, a.publish_at DESC, a.id DESC';

function decorateArticle(article) {
  illustrate(article);
  article.category = { title: article.category_title, slug: article.category_slug };
  return article;
}

async function articles({ q = '', category = '', tag = '', page = 1, size = 6 } = {}) {
  const where = [];
  const params = [];
  const term = q.trim().slice(0, 100);
  if (term) {
    params.push(`%${likeEscape(term)}%`);
    const n = `$${params.length}`;
    where.push(`(a.title ILIKE ${n} OR a.description ILIKE ${n} OR a.body ILIKE ${n})`);
  }
  if (category) { params.push(category); where.push(`c.slug = $${params.length}`); }
  if (tag) {
    params.push(tag);
    where.push(`a.id IN (SELECT at.article_id FROM article_tag at JOIN blog_tag t ON t.id = at.tag_id
      WHERE t.slug = $${params.length} AND ${VISIBLE('t.')})`);
  }
  const filter = where.length ? ` AND ${where.join(' AND ')}` : '';
  return paginate(`${ARTICLE_SELECT}${filter}`, ARTICLE_ORDER, params, page, size, async (r) => r.map(decorateArticle));
}

async function firstArticles(limit) {
  return (await rows(`${ARTICLE_SELECT} ${ARTICLE_ORDER} LIMIT ${Number(limit)}`)).map(decorateArticle);
}

async function article(slug, { preview = false } = {}) {
  const item = await one(`${preview ? `${ARTICLE_FROM} WHERE true` : ARTICLE_SELECT} AND a.slug = $1`, [slug]);
  if (!item) return null;
  decorateArticle(item);
  item.sections = sections(item.body);
  item.public_tags = await rows(
    `SELECT t.title, t.slug FROM blog_tag t JOIN article_tag at ON at.tag_id = t.id
     WHERE at.article_id = $1 AND ${VISIBLE('t.')} ORDER BY t.position, t.id`, [item.id]);
  return item;
}

// Django's paginator: an invalid page number shows page 1, a page past the end the last page.
async function paginate(select, order, params, requested, size, decorate) {
  const { count } = await one(`SELECT count(*)::int AS count FROM (${select}) AS matched`, params);
  const pages = Math.max(1, Math.ceil(count / size));
  let number = Number.parseInt(requested, 10);
  if (!Number.isFinite(number) || number < 1) number = 1;
  if (number > pages) number = pages;
  const items = await decorate(await rows(`${select} ${order} LIMIT ${size} OFFSET ${(number - 1) * size}`, params));
  return {
    items, number, pages, count,
    has_previous: number > 1, has_next: number < pages, has_other_pages: pages > 1,
  };
}

const likeEscape = (text) => text.replace(/[\\%_]/g, (c) => `\\${c}`);

async function stages() {
  return rows('SELECT slug, title FROM project_stage ORDER BY position, id');
}

async function publishedSlugs(table) {
  if (table === 'project') return (await rows(`SELECT p.slug FROM (${PROJECT_SELECT}) p ORDER BY p.position, p.id`)).map((r) => r.slug);
  if (table === 'article') return (await rows(`SELECT a.slug FROM (${ARTICLE_SELECT}) a ORDER BY a.position, a.id`)).map((r) => r.slug);
  if (table === 'service') return (await services()).map((r) => r.slug);
  return (await rows(`SELECT slug FROM ${table} WHERE ${VISIBLE()} ${ORDER}`)).map((r) => r.slug);
}

module.exports = {
  VISIBLE, site, list, heroSlides, services, service, projects, firstProjects, project, projectBySeed,
  team, advisor, articles, firstArticles, article, publishedSlugs, illustrate, lines, serviceGroups, stages,
};
