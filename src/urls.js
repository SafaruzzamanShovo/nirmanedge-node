'use strict';
// Public page addresses by name, the same names and paths as the Django site.

const ROUTES = {
  home: '/',
  about: '/about',
  why: '/why-us',
  services: '/services',
  service: '/services/:slug',
  projects: '/project',
  project: '/project/:slug',
  team: '/team',
  advisor: '/advisor',
  blog: '/blog',
  article: '/blog/:slug',
  contact: '/contact-us',
  consultation: '/contact-us/consultation',
  sitemap: '/sitemap.xml',
  robots: '/robots.txt',
};

const NAV = [
  ['About', 'about'], ['Services', 'services'], ['Projects', 'projects'],
  ['Team', 'team'], ['Why us', 'why'], ['Blog', 'blog'],
];

function url(name, slug) {
  const pattern = ROUTES[name];
  if (!pattern) throw new Error(`Unknown page name: ${name}`);
  return slug === undefined ? pattern : pattern.replace(':slug', encodeURIComponent(slug));
}

module.exports = { ROUTES, NAV, url };
