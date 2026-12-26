'use strict';
// Two sample projects to show how the portfolio looks with more entries. They use only
// the site's built-in architectural studies, say clearly that they are samples, and stay
// hidden from visitors until staff replace them with a real project.

const NOTE = 'Sample entry to show the layout. Replace this text, the details and the photos with a real project, then tick "Show on website".';

const SAMPLES = [
  {
    seed_key: 'sample-project-1', title: 'Sample project 1', slug: 'sample-project-1', stage: 'ongoing', position: 10,
    location: 'Replace with the location', project_type: 'Replace with the building type',
    pictures: [
      ['dusk', 'Sample view: concrete gallery at dusk', 'A concrete gallery at dusk'],
      ['court', 'Sample view: courtyard light', 'Light through a brick screen'],
      ['concrete', 'Sample view: façade rhythm', 'Concrete fins in sunlight'],
    ],
  },
  {
    seed_key: 'sample-project-2', title: 'Sample project 2', slug: 'sample-project-2', stage: 'completed', position: 11,
    location: 'Replace with the location', project_type: 'Replace with the building type',
    pictures: [
      ['concrete', 'Sample view: façade rhythm', 'Concrete fins in sunlight'],
      ['dusk', 'Sample view: evening approach', 'A concrete gallery at dusk'],
      ['court', 'Sample view: shaded court', 'Light through a brick screen'],
    ],
  },
];

async function addSamples(q, log) {
  const marker = 'sample-projects';
  if ((await q.query('SELECT 1 FROM schema_migration WHERE name = $1', [marker])).rows.length) return;
  for (const sample of SAMPLES) {
    if ((await q.query('SELECT 1 FROM project WHERE seed_key = $1 OR slug = $2', [sample.seed_key, sample.slug])).rows.length) continue;
    const stage = (await q.query('SELECT id FROM project_stage WHERE slug = $1', [sample.stage])).rows[0];
    const { rows } = await q.query(
      `INSERT INTO project (seed_key, title, slug, description, position, is_published, stage_id, location, year, project_type)
       VALUES ($1, $2, $3, $4, $5, false, $6, $7, $8, $9) RETURNING id`,
      [sample.seed_key, sample.title, sample.slug, NOTE, sample.position, stage ? stage.id : null, sample.location,
        new Date().getFullYear(), sample.project_type],
    );
    for (const [i, [key, title, alt]] of sample.pictures.entries()) {
      await q.query(
        `INSERT INTO project_image (project_id, title, slug, position, is_published, bundled_image, image_alt, rights_confirmed, image_credit)
         VALUES ($1, $2, $3, $4, true, $5, $6, true, 'AI architectural study')`,
        [rows[0].id, title, `${sample.slug}-view-${i + 1}`, i, key, alt],
      );
    }
  }
  await q.query('INSERT INTO schema_migration (name) VALUES ($1)', [marker]);
  log('Added two hidden sample projects.');
}

module.exports = { addSamples, SAMPLES };
