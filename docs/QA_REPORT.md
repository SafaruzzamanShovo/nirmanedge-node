# QA report

## 2026-12-26: Security and speed review

| Check | Result |
| --- | --- |
| `npm test` (56 tests) and `npm audit` | Pass, 0 vulnerabilities |
| Paths to .env, .git, source, node_modules, media and static folders (with ../ and %2f) | 404 |
| Form post without token, with token from another Origin, login without token | 403 |
| 3 MB form post | 413 |
| Script and HTML in search boxes | Escaped |
| Unknown Host in production | 400 |
| Error pages | No code details |
| Visitor pages set no cookie; session cookie HttpOnly, SameSite=Lax, Secure in production | Pass |
| SQL review: only fixed table/column names are inserted into queries, values are parameters | Pass |
| Production headers: HSTS 1 year, CSP, X-Frame-Options, immutable cache for ?v= files and photos | Pass |
| Crawl of 95 internal addresses | No broken links |
| Sitemap with ALLOW_INDEXING on the real host | 23 pages, no hidden samples; filtered pages noindex |
| axe WCAG 2.2 AA and sideways scrolling, 23 public pages at 320 and 1280 px | Clean (a fading hero label can be caught mid-animation) |
| Simulated phone, slow 4G, 4x slower CPU: LCP | 1.3 to 2.5 s on 7 of 8 pages, Kamal Palace 3.0 s; CLS at most 0.011 |

## 2026-12-26: Editable wording, lists and samples

| Check | Result |
| --- | --- |
| `npm test` (55 tests, 5 new) | Pass |
| HTML compared with Django for 15 pages, original wording | Same data; only JSON spacing and the share-image version tag differ |
| Visitor opens a sample project, with and without `?preview` | 404 |
| Staff preview | 200, banner, no-store, noindex |
| Wording with HTML characters | Shown as text |
| axe WCAG 2.2 AA and sideways scrolling at 320 and 1280 px: wording, groups, stage, project edit, preview, services, projects | No violations, no overflow |

## 2026-12-26: Roles

| Check | Result |
|---|---|
| `npm test` (50 tests, 5 new for roles) | Pass |
| axe WCAG 2.2 AA, Staff pages at 320 and 1280 px | No violations, no sideways scrolling (after fix) |

## 2026-12-26: Admin sign-up

| Check | Result |
|---|---|
| `npm test` (45 tests, 6 new for sign-up) | Pass |
| axe WCAG 2.2 AA, sign-up page empty and with errors, 320 and 1280 px | No violations, no sideways scrolling |

## 2026-12-26

| Check | Result |
|---|---|
| `npm test` (39 tests: public pages, forms, admin, units) | Pass |
| `npm audit` | 0 vulnerabilities |
| HTML compared with Django for 15 pages | Same, apart from JSON spacing |
| Chrome at 320, 390, 1280, 1920 px, 14 public pages | No script errors, no sideways scrolling |
| axe WCAG 2.2 AA, public pages at 390 and 1280 px | No violations |
| axe WCAG 2.2 AA, 12 admin pages at 320 and 1280 px | No violations |
| Keyboard: skip link first, menu opens, focus moves to errors after a failed save | Pass |
| Start in production without required settings | Refuses with the missing names |
| Import of a Django export on start | Pass |

Skipped
- Real PostgreSQL 13 server: not available locally.
- Deployment on cPanel: waits for the owner.
