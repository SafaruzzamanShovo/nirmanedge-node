'use strict';
// Page titles, descriptions, sharing tags and structured data, as on the Django site.

const { config } = require('./config');
const { staticUrl } = require('./render');
const { url } = require('./urls');
const { DEFAULTS } = require('./wording');

const PAGES = {
  home: ['Engineering consultancy in Cumilla, Bangladesh',
    'Discuss structural design, architecture, site investigation and construction management with NirmanEdge Engineering Consultants in Cumilla.'],
  about: ['About NirmanEdge Engineering Consultants',
    'Learn how our Cumilla practice connects land surveying, soil investigation, architecture and structural design.'],
  services: ['Engineering and architectural services',
    'Compare design, assessment and site services in Cumilla and find out what to bring to your first discussion.'],
  projects: ['Engineering projects and proposals',
    'Explore the project portfolio by category and stage. Review locations, proposal images and project details.'],
  team: ['Our engineering and architecture team',
    'Meet the people working in management, engineering, building services, architecture and quality control at NirmanEdge.'],
  why: ['How we approach a building project',
    'Find out where to begin with a building project, from reviewing the site to choosing the right design services.'],
  blog: ['Building design and project guides',
    'Read practical guides to preparing a project brief and understanding a building design proposal.'],
  contact: ['Contact our Cumilla office',
    'Find the NirmanEdge office in Kandirpar, Cumilla. Call, email, use WhatsApp or send an engineering enquiry.'],
  consultation: ['Request an engineering consultation',
    'Tell the Cumilla team about your project, choose a service and suggest a consultation date.'],
};
const PARENTS = {
  service: ['services', 'Services'], project: ['projects', 'Projects'],
  article: ['blog', 'Blog'], advisor: ['team', 'Team'], consultation: ['contact', 'Contact'],
};
const FILTERS = ['q', 'category', 'tag', 'status'];
// A staff preview of a hidden page is never indexed.
const PRIVATE = [...FILTERS, 'service', 'preview'];
const PUBLIC_ROUTES = new Set([...Object.keys(PAGES), 'service', 'project', 'article', 'advisor']);

const absolute = (path) => config.publicOrigin + path;
const publicHost = (req) => config.allowIndexing && req.headers.host === new URL(config.publicOrigin).host;

function indexable(req, route) {
  return publicHost(req) && ['GET', 'HEAD'].includes(req.method) && PUBLIC_ROUTES.has(route)
    && !PRIVATE.some((key) => key in req.query);
}

// Django's Truncator.chars: at most n characters, ending in an ellipsis when cut.
function truncate(text, n) {
  const clean = text.split(/\s+/).filter(Boolean).join(' ');
  return clean.length > n ? `${clean.slice(0, n - 1)}…` : clean;
}

function metadata(req, { route, slug, site, record, title: pageTitle, page, w = DEFAULTS }) {
  const brand = site ? site.brand : 'NirmanEdge';
  const company = site ? site.title : 'NirmanEdge Engineering Consultants';
  const source = route === 'home' ? site : record;
  let [title, summary] = PAGES[route] ? [w[`seo_${route}_title`], w[`seo_${route}_text`]] : [pageTitle, ''];
  if (source) {
    if (route === 'service') title = `${source.title} in Cumilla`;
    if (route === 'advisor') summary = `Meet ${source.title}, ${source.role} at ${company} in Cumilla.`;
    if (route !== 'home') {
      const description = route === 'project' ? source.summary : source.description;
      summary = description || summary || `Explore ${title} from ${company}.`;
    }
    title = source.seo_title || title;
    summary = source.meta_description || summary;
  }

  let path = url(route, slug);
  if (page && page.number > 1 && !FILTERS.some((key) => key in req.query)) {
    path += `?page=${page.number}`;
    title += ` · Page ${page.number}`;
    summary = `Page ${page.number}. ${summary}`;
  }
  const pageUrl = absolute(path);
  let image = absolute(staticUrl('images/share.jpg'));
  let alt = `${company}, Cumilla, Bangladesh`;
  if (route === 'project' && record.gallery.length && record.gallery[0].asset) {
    const cover = record.gallery[0];
    image = cover.image_url.startsWith('/') ? absolute(cover.image_url) : cover.image_url;
    alt = cover.image_alt;
  }

  const graph = [];
  if (route !== 'home') {
    const crumbs = [['Home', absolute(url('home'))]];
    if (PARENTS[route]) crumbs.push([PARENTS[route][1], absolute(url(PARENTS[route][0]))]);
    crumbs.push([title, pageUrl]);
    graph.push({
      '@type': 'BreadcrumbList',
      itemListElement: crumbs.map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })),
    });
  }
  if (site && ['home', 'contact', 'about'].includes(route)) {
    graph.push({
      '@type': 'LocalBusiness', '@id': absolute('/#business'),
      name: company, url: absolute('/'), image,
      email: site.email, telephone: site.phones.split('\n')[0].trim().replace(/ /g, ''),
      address: { '@type': 'PostalAddress', streetAddress: site.address, addressLocality: 'Cumilla', addressCountry: 'BD' },
    });
  }
  return {
    title: title.toLowerCase().includes(brand.toLowerCase()) ? title : `${title} | ${brand}`,
    description: truncate(summary, 170),
    url: pageUrl, image, alt, site: company,
    type: route === 'article' ? 'article' : 'website',
    index: indexable(req, route),
    structured: { '@context': 'https://schema.org', '@graph': graph },
  };
}

module.exports = { PAGES, metadata, indexable, publicHost, absolute };
