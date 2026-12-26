# Progress

## 2026-12-26: Node.js conversion

Completed
- Converted the Django site to Node.js (Express 5, Nunjucks, PostgreSQL through `pg`).
- Public pages produce the same HTML as Django for the same content (compared page by
  page; only JSON spacing in structured data differs, the data is identical).
- Full admin: list, search, add, edit, delete for every section; photo uploads with checks;
  several project photos at once; message inbox; contact details and page texts; staff
  accounts and password changes.
- Same rules as Django: publishing and scheduling, hidden groups hide their records,
  photo permission and description, client name only with permission, enquiry limits,
  spam checks, sitemap, robots, legacy redirects, search-engine indexing rules.
- Starts on cPanel without a terminal: tables, starting content and first staff account
  are created on start.

Decisions
- PostgreSQL 13 compatible schema, for the hosting's PostgreSQL.
- Own small session and anti-forgery code instead of extra packages.
- Photo checks read the file header (no native image library); the team "plain
  background" look is a tick box instead of automatic detection.
- One staff role with full access.

Remaining
- Create the GitHub repository and push (needs the owner's go-ahead).
- Deploy on cPanel by following docs/CPANEL.md.

Known issues
- Not yet run against a real PostgreSQL 13 server; tests use PGlite (PostgreSQL 17 in
  WebAssembly). The schema avoids features newer than 13.
- Uploaded photos keep their embedded metadata (such as camera location). Remove it
  before upload if needed.
