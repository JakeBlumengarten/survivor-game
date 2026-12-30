# Turning on accounts and cross-device sync

Do this once. About 10 minutes. It's free, and no credit card is asked for.

When it's done, your mom signs in with an email and password on any device — iPad,
laptop, the computer plugged into the TV — and they all show the same points, updating
live. Score on the iPad, the TV changes a second later.

Until you finish this, the app still works exactly as it does now: it saves in the
browser on whatever computer it's opened on.

---

## Step 1 — Make the project

1. Go to **https://supabase.com** and click **Start your project**. Sign in with GitHub.
2. Click **New project**.
   - **Name:** anything — `shark-mindset`
   - **Database Password:** click Generate, then **save it in your password manager**.
     You won't need it for this app, but it's painful to lose.
   - **Region:** whichever is closest to the school.
3. Click **Create new project** and wait ~2 minutes while it builds.

## Step 2 — Create the table

1. In the left sidebar click **SQL Editor**, then **New query**.
2. Open **`supabase-setup.sql`** from this repo, select all, paste it in, click **Run**.
   It is the same SQL as below, in a file by itself so there is nothing to trim.

> Paste **only** SQL into the SQL Editor. Pasting this whole page in — headings and
> all — gives `syntax error at or near "#"`, because `#` is Markdown, not SQL.

```sql
-- One row per teacher. The whole tracker lives in the data column as JSON.
-- rev is a version counter: a device may only overwrite the version it last
-- read, which is what stops two devices from flattening each other's scores.
create table if not exists public.tracker_state (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  data       jsonb   not null default '{}'::jsonb,
  rev        integer not null default 0,
  client_id  text,
  updated_at timestamptz not null default now()
);

-- Safe if you ran an earlier version of this script.
alter table public.tracker_state add column if not exists rev integer not null default 0;

-- Row Level Security: this is what actually keeps one teacher's data private.
-- Without it, anyone with the public key could read everybody's scores.
alter table public.tracker_state enable row level security;

drop policy if exists "own row read"   on public.tracker_state;
drop policy if exists "own row insert" on public.tracker_state;
drop policy if exists "own row update" on public.tracker_state;

create policy "own row read"   on public.tracker_state
  for select using (auth.uid() = user_id);

create policy "own row insert" on public.tracker_state
  for insert with check (auth.uid() = user_id);

create policy "own row update" on public.tracker_state
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Table privileges. Row Level Security decides WHICH rows a teacher may touch;
-- these grants decide whether the table may be touched at all. Without them even
-- a correctly signed-in teacher gets: permission denied for table tracker_state.
-- Note that `anon` (signed out) is granted nothing on purpose.
grant select, insert, update on public.tracker_state to authenticated;

-- Lets the TV screen update the instant the iPad scores, without refreshing.
-- Guarded so re-running this whole script never errors.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'tracker_state'
  ) then
    alter publication supabase_realtime add table public.tracker_state;
  end if;
end $$;
```

You should see **Success. No rows returned.** That's correct.

The whole script is safe to run again as many times as you like — useful if you're
not sure it finished the first time.

## Step 3 — Copy your URL and key into the app

1. Sidebar → **Project Settings** (gear icon) → **API** (or **API Keys**).
2. Copy the **Project URL**.
3. Copy the **publishable** key. Depending on how new your project is it is either:
   - `sb_publishable_...` — newer projects, or
   - a long `eyJhbGci...` string labelled **`anon` `public`** — older projects.

   Either one goes in the same slot. There is nothing to choose between them.

   > **Never copy the secret key** — `sb_secret_...`, or the one labelled
   > `service_role`. It bypasses every security rule and would expose every
   > teacher's data to anyone who viewed the page source. If one ever ends up
   > in the repo or in a chat, rotate it in **Project Settings → API Keys**.
   > The app refuses to sync if it finds a secret key, but don't rely on that.
4. Open `assets/supabase-config.js` in this repo and fill them in:

```js
window.SUPABASE_CONFIG = {
  url: 'https://abcdefghijk.supabase.co',
  anonKey: 'sb_publishable_....'
};
```

5. Commit and push.

**Is it safe to have those in a public repo?** Yes. The publishable key is meant to be
public — it ships in the page source of every Supabase app. The Row Level Security
policies from Step 2 are what protect the data: with them on, that key can only ever
read and write the row belonging to whoever is signed in.

## Step 4 — Publish the page, and tell Supabase its address

Sync needs the app at a real web address both devices can open — a file on one laptop
won't do.

1. In **this GitHub repo**: Settings → Pages → Source **Deploy from a branch** →
   branch `main`, folder `/ (root)` → Save. Wait a minute, then copy the address it
   gives you, e.g. `https://yourname.github.io/survivor-game/`.
2. In **Supabase**: Authentication → URL Configuration → set **Site URL** to that exact
   address, and add it under **Redirect URLs** too. Save.

Skip step 2 and confirmation emails will send her to `localhost` instead of the app.

## Step 5 — Decide about email confirmation

By default Supabase emails a confirmation link before a new account can sign in.

For two or three teachers that's fine. To skip it while you're testing:
**Authentication → Sign In / Providers → Email → turn off "Confirm email" → Save.**

If you leave it on and the confirmation email never arrives, check spam — Supabase's
built-in email sender is rate-limited and not very reliable. For real use with several
teachers, hook up a proper sender under **Authentication → Emails → SMTP Settings**.

## Step 6 — Try it

1. Open the app. A **Sign in to sync** button is now in the top-right corner.
2. Click it → **Create account** → her email and a password (6+ characters).
3. Anything already saved on that computer gets moved up into the new account.
4. The chip in the header changes from *Saved* to **Synced**.
5. Open the app on a second device, sign in with the same email, and score a point on
   one. The other updates within a second or two.

---

## Using it in class: iPad + TV

This is the setup you wanted, and it needs two devices, because AirPlay from an iPad
mirrors — it can only ever show the TV exactly what is on the iPad.

- **On the TV:** a laptop or Chromebook connected to the TV (HDMI, or AirPlay from a
  Mac). Open the app, sign in, press **TV View**.
- **In her hand:** the iPad. Open the app, sign in with the same account, stay on
  **Add Points**.

Tap +5 on the iPad; the TV updates. Switch to Period 3 on the iPad; the TV follows.
Press a TV Event button on the iPad and the animation plays full screen on the TV.

## If something goes wrong

| What you see | What it means |
|---|---|
| Chip says **Saved here · not synced** | Scores are safe on that device but the server isn't reachable. It retries by itself. Hover the chip for the reason. |
| *"The database table is missing"* | Step 2 didn't run. Re-run the SQL. |
| *"That email and password do not match an account"* | Wrong password, or the account was never confirmed (Step 5). |
| Sign-in button never appears | `assets/supabase-config.js` is still empty, or the push didn't go through. |
| TV doesn't follow the iPad | Both must be signed in to the **same** account. Also check the realtime block at the end of Step 2 ran. |

## What this costs

Supabase's free tier allows 50,000 monthly active users and 500 MB of database. This app
stores a few kilobytes per teacher. You will not get near the limits.

One thing to know: free projects **pause after about a week with no activity**. During a
school year it's used daily, so it won't pause. Over a long summer it might — you un-pause
it with one click in the dashboard, and no data is lost.
