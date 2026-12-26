# NirmanEdge website (Node.js)

The NirmanEdge Engineering Consultants website and its staff admin, built with Node.js.
It is a conversion of the Django site: the public pages produce the same HTML, so they look
and behave the same, and the admin can add, change and delete every part of the site.

- Public site: home, about, why us, services, projects, team, advisor, blog, contact and
  consultation forms, sitemap and robots.txt.
- Admin at `/admin`: messages and consultations, projects and their photos (several at
  once), services, team, advisors, homepage pictures, principles, steps, client reasons,
  blog, contact details and page texts, and staff accounts.

## Run it on your computer

Needs Node.js 20 or newer. No database server is needed locally: it uses PGlite, a
PostgreSQL that runs inside Node.

```sh
npm install
cp .env.example .env    # then set DATABASE_URL=pglite:./local-data, NODE_ENV=development,
                        # ADMIN_USERNAME, ADMIN_PASSWORD and MEDIA_ROOT=./nirmanedge-media
npm run dev             # http://localhost:3000 and http://localhost:3000/admin
npm test                # all checks, on a fresh in-memory database each time
```

On start the app creates its tables, loads the starting content into an empty database
and creates the first staff account from `ADMIN_USERNAME` and `ADMIN_PASSWORD`.

## For office staff

[docs/NirmanEdge-Website-Guide.pdf](docs/NirmanEdge-Website-Guide.pdf): how to use the admin and look after the hosting.

## Put it on the hosting

See [docs/CPANEL.md](docs/CPANEL.md).

## How it is organised

| Path | What it holds |
|---|---|
| `app.js` | Start file the hosting runs |
| `src/models.js` | Every kind of record and its fields; drives the admin and checks |
| `src/migrations/` | Database tables (PostgreSQL 13 or newer) |
| `src/content.js` | What visitors may see, and in which order |
| `src/routes/public.js`, `src/routes/admin.js` | The pages |
| `views/` | Page templates (Nunjucks) |
| `public/` | Styles, scripts, fonts and built-in pictures from the Django site |
| `src/seed/content.json` | Starting content, from the Django site |
| `test/` | Automated checks |
