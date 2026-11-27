# Portfolio Admin — Setup & Deployment

The site stays plain HTML/CSS/JS on **GitHub Pages**. Editable content
(About text, Skills, Experience, Featured Projects) lives in a **Supabase**
database. The private dashboard is at **`/admin/`**.

| Section | Source |
|---|---|
| Hero, profile picture, Get In Touch | Static, in `index.html` (not editable in the dashboard) |
| About text, Skills, Experience, Projects | Supabase database, loaded by `js/content.js` |

---

## 1. Create the Supabase project (≈10 minutes, free tier)

1. Sign up at <https://supabase.com> and click **New project**. Pick a region
   close to you (e.g. *Canada Central*) and save the database password somewhere safe.
2. Open **SQL Editor → New query**, paste the contents of
   [`supabase/01_schema.sql`](supabase/01_schema.sql) and click **Run**.
3. New query again: paste [`supabase/02_seed.sql`](supabase/02_seed.sql) and **Run**.
   This copies your current website content into the database. Both scripts are
   safe to re-run; the seed never overwrites edits.

## 2. Create your admin login

1. **Authentication → Sign In / Providers**: keep **Email** enabled and turn
   **off** "Allow new users to sign up". This means nobody can register.
2. **Authentication → Users → Add user → Create new user**: enter your email and a
   strong password, and tick **Auto Confirm User**.
3. In the **SQL Editor**, run this with your email to grant that account admin rights:

   ```sql
   insert into public.admins (user_id)
   select id from auth.users where email = 'adiyatjubair90@gmail.com';
   ```

   Only accounts in `public.admins` can change anything, even if another
   account somehow exists.

## 3. Connect the website

In **Project Settings → API** (or **API Keys**), copy:

- **Project URL**, e.g. `https://abcdefgh.supabase.co`
- **anon public** key (or the newer **publishable** key, `sb_publishable_…`)

Paste both into [`js/config.js`](js/config.js):

```js
window.PORTFOLIO_CONFIG = {
    supabaseUrl: 'https://abcdefgh.supabase.co',
    supabaseAnonKey: 'eyJ…'   // or 'sb_publishable_…'
};
```

> **Is it safe to commit this key?** Yes. The anon/publishable key is designed
> to be public: by itself it can only *read* portfolio content. Every write is
> checked by the database's Row-Level Security rules.
> **Never** put the `service_role` / secret key in any file in this repo.

### About "environment variables"

GitHub Pages serves static files only, so there is no server environment. The two
values above are the only configuration, and both are public by design. Secrets
such as the database password and service-role key stay inside Supabase and are
never needed by the site.

## 4. Deploy

Commit and push to the branch GitHub Pages publishes from. No build step is
needed. Then:

- Public site: `https://<your-username>.github.io/<repo>/`
- Dashboard: `https://<your-username>.github.io/<repo>/admin/`

Optional: in Supabase **Authentication → URL Configuration**, set **Site URL**
to your GitHub Pages address.

---

## Using the dashboard

- **About Me**: edit the text. A blank line starts a new paragraph, and
  `**double asterisks**` make words bold (blue on the site).
- **Skills**: type a name, pick its group (Languages / Frameworks & Tools /
  Relevant Coursework) and click **Add Skill**. Click **×** on a tag to remove it.
  Duplicates are blocked regardless of capitalisation.
- **Experience**: **Add / Edit / Delete**. Each line of the description becomes
  its own point on the site. The logo is optional (PNG, JPG, WebP, SVG; up to 2 MB).
- **Featured Projects**: **Add / Edit / Delete**. Banner (PNG/JPG/WebP, up to 5 MB),
  repository URL, PDF report (up to 20 MB) and technologies are all optional; empty
  ones simply don't appear on the card.
- Replaced or deleted uploads are removed from storage automatically. Your
  original images in `assets/` are never touched.

Changes appear on the public site as soon as you save; no redeploy is needed.

---

## How security works

| Layer | What it does |
|---|---|
| Supabase Auth | Email + password login. Sign-ups are disabled, sessions refresh automatically, and Supabase rate-limits login attempts. |
| `public.admins` + `is_admin()` | Only listed user IDs count as admin. The table can't be read or changed through the API. |
| Row-Level Security | Everyone can **read** content. **Insert / update / delete** require `is_admin()`. Hiding `/admin/` isn't what protects the data; the database rejects writes from anyone else. |
| Database constraints | Length limits, required fields, case-insensitive unique skills, and only `https://` or `assets/` links (no `javascript:` URLs). Text is trimmed server-side. |
| Storage policies | Uploads, replacements and deletions are admin-only. Each bucket enforces file size and MIME type, and the policies also check file extensions. |
| Rendering | The public site and dashboard insert all content as text (never as HTML), so stored content can't inject scripts. |

The `/admin/` pages themselves are public static files (with `noindex`), but
they contain no data or secrets until a verified admin signs in.

## Things to know

- **Free-tier pausing:** Supabase pauses free projects after about a week of low
  database activity, and emails you first. Normal visitor traffic counts as
  activity. If it does pause, the public site shows a "couldn't load" message in
  the dynamic sections until you click **Resume project** in the Supabase dashboard.
  Your data is kept.
- **Order:** new experiences and projects are added at the end. To reorder,
  change `display_order` in Supabase's Table Editor.
- **Backups:** Supabase **Table Editor → Export to CSV** is an easy manual backup.

## Files added or changed

```
admin/                  Dashboard (separate from public site)
  index.html            Dashboard shell + sidebar
  login.html, login.js  Login page
  admin.js              Dashboard views (About, Skills, Experience, Projects)
  components.js         Reusable modal, confirm dialog, upload field, toasts, fields
  supabase-client.js    Shared Supabase client + admin check
  admin.css             Dashboard styles (same colours/font as the site)
supabase/
  01_schema.sql         Tables, triggers, Row-Level Security, storage buckets
  02_seed.sql           Current website content
js/config.js            Supabase URL + public key (edit this)
js/content.js           Loads and renders dynamic sections
index.html              Dynamic sections now filled from the database
js/script.js            Scroll animation exposed for late-loaded content
css/style.css           A few new classes appended (existing rules untouched)
```
