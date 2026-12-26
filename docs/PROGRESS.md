# Progress

## 2026-12-26: Live on nirmanedge.bd, handover

Completed
- Deployed on ExonHost cPanel (LiteSpeed, Node 22, PostgreSQL 13) at https://nirmanedge.bd;
  www forwards to it. The old PHP site was moved to /home/nirmaned/old-site.
- Startup messages go to stderr.log; ADMIN_RESET added for owner password recovery.
- docs/NirmanEdge-Website-Guide.pdf: a 13-page guide for office staff (admin tasks with
  screenshots, hosting tasks, troubleshooting).

Remaining (owner)
- Replace or delete the two sample projects; submit the sitemap in Search Console.
- Monthly backups (database and nirmanedge-media).

## 2026-12-26: Security and speed review before cPanel

Completed
- Rate limits (sign-in, sign-up, contact form) now use the visitor address that Passenger
  passes in its `!~Passenger-Client-Address` header, which visitors cannot send. Before,
  every visitor on cPanel could have shared one local address and one limit.
- HSTS raised from one hour to one year (no subdomains, no preload).
- Files with a ?v= content hash and uploaded photos are cached for a year (immutable).
- Fonts were downloaded twice on every page (the preload address had ?v=, the stylesheet
  did not): 117 KB saved per page.
- The first project picture on the projects list loads first instead of last; a project
  page no longer gives a small gallery picture the same priority as the main picture.
- The homepage slider handle no longer makes the page wider than the screen while it
  sweeps on load (`.cinema{overflow-x:clip}` added at the end of public/build/main.css).

Decisions
- The Django site is left as it is; the font, priority and slider fixes are Node-only, so
  the Node HTML now differs from Django in those places.
- The Kamal Palace main photo (165 KB) is kept; LCP is about 3 s on simulated slow 4G.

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
