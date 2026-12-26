'use strict';
// npm run setup: prepare the database without starting the website.
// With --from-django FILE it loads content exported from the Django site instead of the
// starting content (only into an empty database):
//   python manage.py dumpdata core services projects team blog --indent 1 > export.json

const fs = require('node:fs');
const { checkConfig } = require('../src/config');
const { close } = require('../src/db');
const { prepare, startingContent } = require('../src/setup');
const { fromDjango } = require('../src/seed/django');

async function main() {
  checkConfig();
  const at = process.argv.indexOf('--from-django');
  let content = startingContent();
  if (at !== -1) {
    const file = process.argv[at + 1];
    if (!file) throw new Error('Give the export file after --from-django.');
    const converted = fromDjango(JSON.parse(fs.readFileSync(file, 'utf8')));
    content = converted.content;
    for (const warning of converted.warnings) console.log(`Note: ${warning}`);
  }
  await prepare({ content });
  console.log('The database is ready.');
}

main().then(close, async (error) => {
  console.error(`Setup failed: ${error.message}`);
  await close();
  process.exit(1);
});
