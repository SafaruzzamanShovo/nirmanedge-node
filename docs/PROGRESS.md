# Progress

## 2026-12-26: Everything editable, sample projects

Completed
- Page wording (owners): about 130 fixed words and titles on the website (menu, buttons,
  headings, form labels, empty-list messages, error pages, Google titles and descriptions)
  can be changed in the admin. An empty field brings back the original.
- Service groups (Design, Review, Site) and project stages (Proposed, Ongoing, Completed)
  are now admin lists: rename, reorder, add, and change their button labels. One that is
  still in use cannot be deleted.
- Staff can preview hidden or scheduled projects, services and blog posts (Preview button
  on the edit page). Previews show a banner, are not cached and are not indexed.
- Two hidden sample projects ("Sample project 1" and "2") show the layout with the
  bundled AI study pictures. They are labelled as samples and are never shown to visitors
  until someone replaces the text and ticks Show on website.

Decisions
- With the original wording the public HTML stays the same as the Django site.
- Samples are added once (marker in schema_migration); deleting them keeps them deleted.

Remaining
- Create the GitHub repository and push (needs the owner's go-ahead).

## 2026-12-26: Owner and editor roles

Completed
- Owners manage everything, including staff accounts and the contact details and page texts.
- Editors manage content and messages; owner pages show a short explanation instead.
- Sign-ups start as editors; only owners approve them. Nobody changes their own role.
- Fixed a 27 px sideways scroll on the Staff list at 320 px.

## 2026-12-26: Admin sign-up

Completed
- Sign-up page at /admin/signup. New accounts wait until an admin approves them on the
  Staff page (Approve or Reject); a badge shows waiting requests; optional office email.
- Protection: anti-forgery token, hidden spam field, 5 requests per address per 15 minutes,
  only someone with the right password learns an account is waiting.
- Stronger passwords for every account: at least 12 characters, letters and a number or symbol.
- ADMIN_SIGNUP=false removes the page.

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
