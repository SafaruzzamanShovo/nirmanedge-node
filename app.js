'use strict';
// Start file. The hosting's "Setup Node.js App" runs this file; so does "npm start".
// On start it prepares the database (tables, starting content, first staff account).

const { config, checkConfig } = require('./src/config');
const fs = require('node:fs');
const { prepare, startingContent } = require('./src/setup');
const { fromDjango } = require('./src/seed/django');
const { createApp } = require('./src/server');

async function main() {
  checkConfig();
  // IMPORT_DJANGO_FILE: a Django export to load instead of the starting content.
  // Used only while the database is still empty.
  let content = startingContent();
  if (process.env.IMPORT_DJANGO_FILE) {
    const converted = fromDjango(JSON.parse(fs.readFileSync(process.env.IMPORT_DJANGO_FILE, 'utf8')));
    content = converted.content;
    for (const warning of converted.warnings) console.log(`Note: ${warning}`);
  }
  await prepare({ content });
  const app = createApp();
  app.listen(config.port, () => console.log(`NirmanEdge is running on port ${config.port}.`));
}

main().catch((error) => {
  console.error(`NirmanEdge could not start: ${error.message}`);
  process.exit(1);
});
