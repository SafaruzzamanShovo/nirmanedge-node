'use strict';
// Turn a Django "dumpdata" export of the NirmanEdge site into this app's seed format.
// Uploaded photos lived on another service, so they are left out with a note; the
// built-in pictures carry over.

const { MODELS } = require('../models');

const TABLES = {
  'core.sitesettings': 'site_settings', 'core.heroslide': 'hero_slide', 'core.corevalue': 'core_value',
  'core.processstep': 'process_step', 'core.strength': 'strength', 'services.service': 'service',
  'services.serviceimage': 'service_image', 'projects.projectcategory': 'project_category',
  'projects.project': 'project', 'projects.projectimage': 'project_image', 'team.department': 'department',
  'team.teammember': 'team_member', 'team.advisor': 'advisor', 'blog.category': 'blog_category',
  'blog.tag': 'blog_tag', 'blog.article': 'article',
};
const RENAMED = { category: 'category_id', project: 'project_id', service: 'service_id', department: 'department_id' };

function fromDjango(items) {
  const content = { project_service: [], article_tag: [] };
  const warnings = [];
  let skippedPhotos = 0;
  for (const item of items) {
    const table = TABLES[item.model];
    if (!table) continue;
    const model = MODELS[table];
    const row = { id: item.pk };
    if (item.fields.seed_key) row.seed_key = item.fields.seed_key;
    for (const [key, value] of Object.entries(item.fields)) {
      // A service's group and a project's stage arrive as words; setup links them to the lists.
      if ((table === 'service' && key === 'category') || (table === 'project' && key === 'status')) { row[key] = value; continue; }
      const name = model.byName[key] ? key : (RENAMED[key] || key);
      const field = model.byName[name];
      if (!field) continue;
      if (field.type === 'm2m') {
        for (const other of value) content[field.through].push([item.pk, other]);
      } else if (field.type === 'image') {
        if (value) skippedPhotos += 1;
      } else {
        row[name] = value;
      }
    }
    // A record that relied on an uploaded photo stays hidden until a photo is added again.
    if (model.imageRequired && item.fields.image && !row.bundled_image) row.is_published = false;
    (content[table] ||= []).push(row);
  }
  if (skippedPhotos) warnings.push(`${skippedPhotos} uploaded photo(s) were not copied. Upload them again in the admin.`);
  return { content, warnings };
}

module.exports = { fromDjango };
