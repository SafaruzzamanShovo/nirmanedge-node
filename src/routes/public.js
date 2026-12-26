'use strict';
// The public website. Each page gathers its records and renders the matching template.

const express = require('express');
const content = require('../content');
const forms = require('../forms');
const { submit, clientAddress, RateLimited } = require('../inquiries');
const { render, staticUrl } = require('../render');
const seo = require('../seo');
const session = require('../session');
const { NAV, url } = require('../urls');

const router = express.Router({ strict: true, caseSensitive: true });
const SLUG = /^[-a-zA-Z0-9_]+$/;

// Render a page with the shared layout values and its metadata.
async function show(req, res, template, context, { status = 200, route, slug, record } = {}) {
  const site = await content.site();
  const values = {
    ...context,
    site, nav: NAV, route,
    path: req.path, query: req.query, rawQuery: req.originalUrl.split('?')[1] || '',
    year: new Date().getFullYear(),
  };
  values.meta = seo.metadata(req, { route, slug, site, record, title: context.title, page: context.page });
  if (values.meta.index && status < 400) res.removeHeader('X-Robots-Tag');
  await session.save(req, res);
  res.status(status).type('html').send(render(template, values));
}

async function notFound(req, res) {
  const site = await content.site().catch(() => null);
  res.status(404).type('html').send(render('error.njk', {
    status: '404', heading: 'Page not found.', message: 'Check the address or start again from the homepage.', site,
  }));
}

const page = (handler) => async (req, res, next) => {
  try {
    await handler(req, res, next);
  } catch (error) {
    next(error);
  }
};

router.get('/favicon.ico', (req, res) => res.redirect(302, staticUrl('mark.svg')));

// Addresses from the old website end in a slash. Send them to the current page.
function permanent(req, res, path) {
  const query = req.originalUrl.split('?')[1];
  res.redirect(301, path + (query ? `?${query}` : ''));
}
for (const old of ['about', 'services', 'project', 'why-us', 'contact-us']) {
  router.get(`/${old}/`, (req, res) => permanent(req, res, `/${old}`));
}
router.get('/project/kamal-palace/', page(async (req, res) => {
  const item = await content.projectBySeed('kamal-palace');
  if (!item) return notFound(req, res);
  return permanent(req, res, url('project', item.slug));
}));

router.get('/', page(async (req, res) => {
  const studies = await content.heroSlides();
  // The animated drawing belongs to the built-in dusk study.
  const dusk = studies.find((s) => s.bundled_image === 'dusk' && !s.image) || null;
  const [services, projects, articles, values, strengths, members, advisor] = await Promise.all([
    content.services(), content.firstProjects(1), content.firstArticles(2),
    content.list('core_value'), content.list('strength'), content.team(), content.advisor(),
  ]);
  await show(req, res, 'core/home.njk', {
    title: 'Engineering Consultants',
    studies, show_cover: Boolean(dusk), drawn: Boolean(dusk) || studies.some((s) => s.drawing),
    practice_image: dusk || studies[0] || null,
    services, projects, articles, values, strengths, members, advisor,
  }, { route: 'home' });
}));

router.get('/about', page(async (req, res) => {
  const slides = await content.heroSlides();
  await show(req, res, 'core/about.njk', {
    title: 'About us', values: await content.list('core_value'),
    image: slides.find((s) => s.seed_key === 'court') || null,
  }, { route: 'about' });
}));

router.get('/why-us', page(async (req, res) => {
  const slides = await content.heroSlides();
  await show(req, res, 'core/why.njk', {
    title: 'Why choose us', steps: await content.list('process_step'), strengths: await content.list('strength'),
    image: slides.find((s) => s.seed_key === 'concrete') || null,
  }, { route: 'why' });
}));

router.get('/services', page(async (req, res) => {
  await show(req, res, 'services/list.njk', { title: 'Engineering services', services: await content.services() }, { route: 'services' });
}));

router.get('/services/:slug', page(async (req, res) => {
  const service = SLUG.test(req.params.slug) ? await content.service(req.params.slug) : null;
  if (!service) return notFound(req, res);
  return show(req, res, 'services/detail.njk', { title: service.title, service }, { route: 'service', slug: service.slug, record: service });
}));

const text = (value) => (typeof value === 'string' ? value : '');

router.get('/project', page(async (req, res) => {
  const found = await content.projects({
    q: text(req.query.q), status: text(req.query.status), category: text(req.query.category), page: text(req.query.page),
  });
  await show(req, res, 'projects/list.njk', {
    title: 'Projects', projects: found.items, page: found,
    categories: await content.list('project_category'),
    statuses: Object.entries(content.STATUS_LABELS),
  }, { route: 'projects' });
}));

router.get('/project/:slug', page(async (req, res) => {
  const { slug } = req.params;
  const project = SLUG.test(slug) ? await content.project(slug) : null;
  if (!project) {
    if (slug === 'kamal-palace') {
      const moved = await content.projectBySeed(slug);
      if (moved) return permanent(req, res, url('project', moved.slug));
    }
    return notFound(req, res);
  }
  return show(req, res, 'projects/detail.njk', {
    title: `${project.title} (${project.status_label})`, project,
  }, { route: 'project', slug: project.slug, record: project });
}));

router.get('/team', page(async (req, res) => {
  const members = await content.team();
  // Consecutive members of one department form a group, as Django's regroup does.
  const groups = [];
  for (const person of members) {
    const last = groups[groups.length - 1];
    if (last && last.id === person.department_pk) last.list.push(person);
    else groups.push({ id: person.department_pk, title: person.department_title, list: [person] });
  }
  await show(req, res, 'team/list.njk', { title: 'Our team', members, groups, advisor: await content.advisor() }, { route: 'team' });
}));

const CREDENTIALS = [
  ['Education', 'education', 'M2 9l10-5 10 5-10 5zM6 11v5c3 2 9 2 12 0v-5'],
  ['Project experience', 'experience', 'M3 20h18M5 20V8l7-4 7 4v12M9 20v-6h6v6'],
  ['Specialization', 'specialization', 'M12 3v4M12 17v4M3 12h4M17 12h4M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8'],
  ['Training', 'training', 'M4 4h16v12H4zM8 20h8M12 16v4'],
  ['Memberships and enlistments', 'memberships', 'M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z'],
];

router.get('/advisor', page(async (req, res) => {
  const advisor = await content.advisor();
  if (!advisor) return notFound(req, res);
  const credentials = CREDENTIALS
    .filter(([, field]) => (advisor[field] || '').trim())
    .map(([heading, field, icon]) => [heading, icon, advisor[field].split(/\r?\n/).filter((line) => line.trim())]);
  return show(req, res, 'team/advisor.njk', {
    title: `${advisor.title} | ${advisor.role}`, advisor, credentials,
  }, { route: 'advisor', record: advisor });
}));

router.get('/blog', page(async (req, res) => {
  const found = await content.articles({
    q: text(req.query.q), category: text(req.query.category), tag: text(req.query.tag), page: text(req.query.page),
  });
  await show(req, res, 'blog/list.njk', {
    title: 'Blog', articles: found.items, page: found,
    categories: await content.list('blog_category'), tags: await content.list('blog_tag'),
  }, { route: 'blog' });
}));

router.get('/blog/:slug', page(async (req, res) => {
  const article = SLUG.test(req.params.slug) ? await content.article(req.params.slug) : null;
  if (!article) return notFound(req, res);
  return show(req, res, 'blog/detail.njk', { title: article.title, article }, { route: 'article', slug: article.slug, record: article });
}));

// The contact and consultation forms.
function contact(consultation) {
  const route = consultation ? 'consultation' : 'contact';
  return page(async (req, res) => {
    res.set('Cache-Control', 'max-age=0, no-cache, no-store, must-revalidate, private');
    const services = await content.services();
    let state = { data: { service: text(req.query.service) } };
    let status = 200;
    if (req.method === 'POST') {
      if (!session.csrfValid(req)) return forbidden(req, res);
      state = forms.validate(req.body || {}, services, consultation);
      if (!state.nonField.length && !Object.keys(state.errors).length) {
        const service = services.find((s) => s.slug === state.data.service);
        try {
          await submit(state.data, service ? service.id : null, consultation, clientAddress(req));
          session.flash(req, consultation
            ? 'Your consultation request was received. The date is not yet confirmed.'
            : 'Thank you. We received your enquiry.');
          await session.save(req, res);
          return res.redirect(302, `${url(route)}#result`);
        } catch (error) {
          if (!(error instanceof RateLimited)) throw error;
          state.nonField.push('Too many requests. Please try again in 15 minutes.');
          status = 429;
        }
      } else {
        status = 200;
      }
    }
    return show(req, res, 'inquiries/contact.njk', {
      title: consultation ? 'Request a consultation' : 'Contact',
      consultation, form: forms.present(state, services, consultation),
      csrf: session.csrfToken(req), messages: session.takeMessages(req),
    }, { status, route });
  });
}

function forbidden(req, res) {
  res.status(403).type('html').send(render('403.njk', {}));
}

const formBody = express.urlencoded({ extended: false, limit: '20kb', parameterLimit: 20 });
router.get('/contact-us', contact(false));
router.post('/contact-us', formBody, contact(false));
router.get('/contact-us/consultation', contact(true));
router.post('/contact-us/consultation', formBody, contact(true));

router.get('/robots.txt', (req, res) => {
  // Crawlers may read every page, so they can see noindex where it is set.
  let body = 'User-agent: *\nAllow: /\n';
  if (seo.publicHost(req)) body += `Sitemap: ${seo.absolute(url('sitemap'))}\n`;
  res.type('text/plain; charset=utf-8').send(body);
});

router.get('/sitemap.xml', page(async (req, res) => {
  if (!seo.publicHost(req)) return notFound(req, res);
  const paths = Object.keys(seo.PAGES).map((key) => url(key));
  if (await content.advisor()) paths.push(url('advisor'));
  for (const [route, table] of [['service', 'service'], ['project', 'project'], ['article', 'article']]) {
    for (const slug of await content.publishedSlugs(table)) paths.push(url(route, slug));
  }
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${
    paths.map((p) => `  <url><loc>${seo.absolute(p)}</loc></url>\n`).join('')}</urlset>`;
  return res.type('application/xml').send(body);
}));

module.exports = { router, notFound };
