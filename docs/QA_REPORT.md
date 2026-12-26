# QA report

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
