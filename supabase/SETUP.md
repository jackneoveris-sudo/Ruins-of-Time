# Connecting the campaign portal to Supabase

The portal at `/play/` runs entirely in the browser. Accounts, campaigns, the map, tokens,
uploaded images and chat live in a free Supabase project. Until it is connected, the
portal shows only the demo board.

Setup takes about 15 minutes, plus waiting for email DNS (step 5).

## 1. Create the project

1. Sign up at <https://supabase.com> and create a new project (the free plan is enough).
2. Pick a region near your players and save the database password somewhere safe.
   The site never uses this password.

## 2. Create the tables and rules

1. Open **SQL Editor** → **New query**.
2. Paste the whole of [`schema.sql`](schema.sql) and click **Run**.

This creates the tables, the security rules, the `campaign-files` image bucket, and
live updates. It is safe to run again after changes.

## 3. Allow sign-in links back to the site

Open **Authentication → URL Configuration**:

- **Site URL:** `https://ruinsoftime.org/play/`
- **Redirect URLs:** add `https://ruinsoftime.org/play/` and, for local testing,
  `http://localhost:8000/play/`

Email sign-in is on by default (**Authentication → Sign In / Providers → Email**).
The portal uses email links only, so no other provider needs to be turned on.

## 4. Put the keys in the site

Open **Project Settings → API Keys** (or **Data API**) and copy:

- the **Project URL**, like `https://abcdefghijkl.supabase.co`
- the **publishable** (or **anon / public**) key

Paste them into [`play/js/config.js`](../play/js/config.js):

```js
export const SUPABASE_URL = 'https://abcdefghijkl.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_...';
```

These two values are designed to be public, so committing them is fine. **Never** put
the `service_role` / secret key in the site.

## 5. Send sign-in emails from your own domain (needed for real players)

Supabase's built-in email sender is for testing only. It sends a handful of emails per
hour, and only to addresses on your Supabase team. Before inviting players, connect an
email service. [Resend](https://resend.com) is a free option (100 emails a day):

1. Create a Resend account and add the domain `ruinsoftime.org`. Resend shows DNS records
   to add at your domain registrar. Add them and wait for Resend to mark the domain verified.
2. In Resend, create an API key.
3. In Supabase, open **Authentication → Emails → SMTP Settings**, turn on custom SMTP and enter:
   - Host `smtp.resend.com`, port `465`, username `resend`, password = the Resend API key
   - Sender email such as `play@ruinsoftime.org`, sender name `Ruins of Time`
4. Optionally, under **Authentication → Emails → Templates → Magic Link**, change the email
   wording.

## 6. Publish

Commit `play/js/config.js` and push. GitHub Pages redeploys and the sign-in form replaces
the "not connected" notice.

## How it works

| Thing | Who can do it |
| --- | --- |
| Create a campaign | Anyone signed in; they become its GM |
| Join a campaign | Anyone with its six-letter join code |
| Upload the map background | The GM |
| Add monsters and NPCs | The GM |
| Add a character token | Any member, for themselves |
| Move or remove a token | The GM moves anything; players only their own |
| Public chat | Everyone in the campaign sees it |
| Private message | Only the sender and the recipient see it, not even the GM |
| Remove players, delete the campaign | The GM |

These rules are enforced by the database (row-level security in `schema.sql`), not just
the page, so editing the page in a browser can't get around them.

Uploaded images are shrunk in the browser before upload: maps to 2560 px and tokens to
320 px, with a 5 MB cap. The bucket is public-read: anyone with an image's exact link can
view it, but the links are random and only members can upload.

The free plan's limits are 500 MB of database, 1 GB of image storage, and 200 simultaneous
live connections. That is plenty for a hobby community. Free projects pause after a week
with no visits and resume when you open the dashboard.
