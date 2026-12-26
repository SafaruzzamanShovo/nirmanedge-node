# Putting the site on ExonHost cPanel

This uses cPanel's **Setup Node.js App** and the hosting's own **PostgreSQL**. No terminal
is needed: the app creates its tables and first staff account by itself when it starts.

Never paste passwords or secret keys into chats, tickets or files in Git. Type them only
into cPanel.

## Before you start: one home for the domain

nirmanedge.bd can point to only one place. If it points to Vercel (the Django site), this
Node site can still run on a subdomain such as `new.nirmanedge.bd` for testing. To make
this Node site the main site, the domain must stay on the ExonHost hosting, not Vercel.

## 1. Database

1. cPanel > **PostgreSQL Databases**. Create a database, for example `nirmaned_nodesite`.
2. Create a user with a **different** name, for example `nirmaned_nodeuser`, and a strong
   password (use cPanel's password generator). Keep the password somewhere safe.
3. Add the user to the database with **all privileges**.

PostgreSQL 13 on the hosting is fine for this app.

## 2. Get the code onto the hosting

1. cPanel > **Git Version Control** > **Create**.
2. Clone URL: the GitHub address of this repository.
   Repository path: `/home/YOUR_CPANEL_USER/nirmanedge-node`.
3. Create. Later updates: open it in Git Version Control > **Pull or Deploy** > **Update from Remote**.

(Instead of Git you can upload a ZIP of the repository in **File Manager** and extract it to
that folder.)

## 3. Create the Node.js app

1. cPanel > **Setup Node.js App** > **Create Application**.
2. Node.js version: **20** or newer (the highest offered).
3. Application mode: **Production**.
4. Application root: `nirmanedge-node`.
5. Application URL: the domain or subdomain.
6. Application startup file: `app.js`.
7. Add these **environment variables** (button "Add Variable"):

| Name | Value |
|---|---|
| `NODE_ENV` | `production` |
| `DATABASE_URL` | `postgresql://nirmaned_nodeuser:THE_PASSWORD@localhost:5432/nirmaned_nodesite` |
| `SESSION_SECRET` | A long random text (see below) |
| `ALLOWED_HOSTS` | `nirmanedge.bd,www.nirmanedge.bd` (or the subdomain while testing) |
| `PUBLIC_ORIGIN` | `https://nirmanedge.bd` |
| `ALLOW_INDEXING` | `true` on the real site, `false` on a test subdomain |
| `MEDIA_ROOT` | `/home/YOUR_CPANEL_USER/nirmanedge-media` |
| `ADMIN_USERNAME` | Your staff username |
| `ADMIN_PASSWORD` | A new password: at least 12 characters, letters and a number or symbol |

If the database password contains `@ : / ? #` or spaces, choose another password without
them, or ask for help to encode it.

Make `SESSION_SECRET` on your own computer and paste it only into cPanel:

```sh
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

8. **Create**, then **Run NPM Install**, then **Restart**.

## 4. HTTPS

1. cPanel > **SSL/TLS Status**: run AutoSSL for the domain (free).
2. cPanel > **Domains**: turn on **Force HTTPS Redirect**.

Sign-in needs HTTPS: the admin cookie is sent only over secure connections.

## 5. Check it

- Open the site. The homepage should show.
- Open `/admin`, sign in with `ADMIN_USERNAME` and `ADMIN_PASSWORD`.
- Then delete the `ADMIN_PASSWORD` variable in Setup Node.js App and **Restart**. The
  account stays. Change passwords later in the admin under **Password**.

## Owners and editors

- **Owner**: everything, including staff accounts (add, approve, block, delete, change
  roles), the contact details, page texts and page wording. The account from `ADMIN_USERNAME` is an owner.
- **Editor**: projects and photos, services, team, advisors, homepage pictures, principles,
  steps, client reasons, blog and messages. Cannot see staff accounts or the site texts.

Accounts from the sign-up page start as editors. An owner can make someone an owner on
the **Staff** page. Nobody can change their own role, so there is always an owner.

## Changing the words on the website

Owners can open **Page wording** (under Website) to change the menu names, buttons,
headings, form labels and Google titles. Empty a field to bring back the original.
**Service groups** and **Project stages** can be renamed and reordered like any other list.
Hidden projects, services and blog posts have a **Preview hidden page** button.

The two **Sample project** entries are hidden examples. Replace their text and photos with a
real project and tick **Show on website**, or delete them.

## Moving from the test address to nirmanedge.bd

nirmanedge.bd and new.nirmanedge.bd both point to this hosting, so no DNS change is needed.
The old PHP site in the main domain's folder is replaced, so back it up first.

1. Backup: cPanel > **Backup** > download the home directory and every MySQL and
   PostgreSQL database (or File Manager > compress `public_html` and download it).
2. File Manager: move everything in `public_html` (the main domain's folder, hidden files
   included) into a new folder outside it, such as `/home/USER/old-site`.
3. Setup Node.js App > edit the app > Application URL: `nirmanedge.bd`. If the URL cannot
   be changed, delete only the app entry (not the files), create it again with the same
   root and startup file, and enter the variables again.
4. Variables: `ALLOWED_HOSTS` = `nirmanedge.bd,www.nirmanedge.bd`,
   `PUBLIC_ORIGIN` = `https://nirmanedge.bd`, `ALLOW_INDEXING` = `true`. Save, Restart.
5. Domains: Force HTTPS Redirect for nirmanedge.bd. www forwards to nirmanedge.bd by itself.
6. Check the pages, the admin and `/sitemap.xml`, then add the sitemap in Google Search Console.

The old site's page addresses (/about, /services, /project, /project/kamal-palace,
/why-us, /contact-us) are the same on the new site.

## Locked out or forgot the owner password

1. Setup Node.js App > edit the app. Set `ADMIN_USERNAME` to the owner's username and
   `ADMIN_PASSWORD` to a new password (12+ characters, letters and a number or symbol,
   not containing the username).
2. Add the variable `ADMIN_RESET` = `true`. **Save**, **Restart**, then open the site once.
3. `stderr.log` says "Set a new password for the owner account …" (or why not).
4. Sign in, then delete `ADMIN_RESET` and `ADMIN_PASSWORD`, **Save** and **Restart**.

Changing `ADMIN_PASSWORD` without `ADMIN_RESET` does nothing once an account exists.

## Admin sign-up

Other staff can ask for an account at `/admin/signup` (also linked from the sign-in page).
Their account stays locked until an owner opens **Staff** and clicks **Approve**; **Reject**
deletes the request. A red number beside **Staff** shows waiting requests. If the email
settings are filled in, the office also gets an email for each request.

To turn the sign-up page off, add the variable `ADMIN_SIGNUP` = `false` and Restart.

## Updating the site

Git Version Control > **Update from Remote**, then Setup Node.js App > **Restart** (and
**Run NPM Install** if `package.json` changed). New database changes apply on restart.

## Backups

- Database: cPanel > **Backup** > PostgreSQL database download.
- Uploaded photos: the `nirmanedge-media` folder (File Manager > Compress > Download).

## If something is wrong

- The page shows "Index of /" or the old site: the Node.js app is not attached to this
  domain. Check the Application URL, then Restart. Remove an old Python app or old files
  for the same domain. If it stays, ask ExonHost support to check the Node.js app (LiteSpeed or Passenger).
- "Bad Request (400)": the address you opened is missing from `ALLOWED_HOSTS`.
- The app does not start: open the log file named in Setup Node.js App (often
  `stderr.log` in the application root). Missing settings are listed there by name.
- Cannot stay signed in: open the site with `https://`, see step 4.
- `Cannot find module 'dotenv'` (or another name) in the log: the packages are not
  installed. In Setup Node.js App, click **Run NPM Install**, wait for the success message,
  then **Restart**. If it fails, use the "Enter to the virtual environment" command shown at
  the top of the app page in cPanel **Terminal**, then run `npm ci --omit=dev` and Restart.
- After the first visit the log says `Visitor addresses come from …`. "nothing" there
  means all visitors share one sign-in and contact limit: tell whoever maintains the site.

## Moving content from the Django site

Content typed into the Django admin can replace the starting content, but only while the
new database is still empty (before the first start, or after emptying it).

1. On the computer with the Django project:
   `python manage.py dumpdata core services projects team blog --indent 1 > export.json`
2. Upload `export.json` with File Manager to `/home/YOUR_CPANEL_USER/` (not inside
   `public_html`).
3. Add the variable `IMPORT_DJANGO_FILE` = `/home/YOUR_CPANEL_USER/export.json`, then Restart.
4. Check the site, then delete the variable and the uploaded file.

Uploaded photos are not copied; upload them again in the admin. Keep `export.json` out of Git.
