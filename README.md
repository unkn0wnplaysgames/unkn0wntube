# HEVTUBE

A retro, 2008-style video sharing site. Anyone can sign up, upload videos, rate them with stars, comment, and subscribe to channels.

**Live site:** https://unkn0wnplaysgames.github.io/unkn0wntube/

It's a static site hosted free on GitHub Pages. Accounts, comments and video files are stored in a free [Supabase](https://supabase.com) project.

## Features

- Sign up / sign in, channel pages with an "about me"
- Upload videos with a progress bar. The thumbnail and length are read from the video in your browser, or you can pick your own thumbnail
- Watch page with view counter, 5-star ratings, comments, related videos
- Subscriptions feed, search, browse by most recent, most viewed or top rated
- Categories, favorites, sharing, reporting, profile pictures, editing your own videos
- Dark mode button (remembers your choice), Trending, Random video, watch History and Watch later (saved in your browser)
- Theater mode, autoplay next video, playback speed, keyboard shortcuts (K, J, L, F, M, T, 0-9, N, /)
- Comment replies, pinned comments, clickable timestamps and links in descriptions and comments
- Channel banners
- **Owner & admin tools**: the first account is the **owner**. The Admin Panel (top right when signed in) has:
  - **Reports**: videos people flagged; remove the video, dismiss, or ban the uploader
  - **Users**: ban / unban (optionally deleting all their videos), verify channels, rename, and (owner only) make or remove admins
  - **Videos**: remove any video or feature it on the homepage
  - **Comments**: delete any comment
  - **Site Settings**: an announcement banner across the top of every page
- Banned users can still watch, but can't upload, comment, rate, favorite, subscribe or edit their profile. This is enforced by the database, not just the page.

## Setting up the database (one time)

1. Make a free account at [supabase.com](https://supabase.com) and create a new project.
2. In the project, open **SQL Editor**, paste in all of [`supabase/setup.sql`](supabase/setup.sql) and click **Run**. Then do the same with [`supabase/002_owner_tools.sql`](supabase/002_owner_tools.sql) and [`supabase/003_replies_pins_banners.sql`](supabase/003_replies_pins_banners.sql).
3. Go to **Authentication > Sign In / Providers > Email** and turn off **Confirm email**. The free plan can only send a few emails an hour, so new users would get stuck otherwise.
4. Click **Connect** (or **Project Settings > API**) and copy the **Project URL** and the **anon / publishable key** into [`config.js`](config.js). The anon key is meant to be public.
5. Push. GitHub Pages serves the site from the `main` branch.

Sign up first so you become the owner.

## Limits on the free plans

- Videos up to **50 MB** each (Supabase free plan limit). Browsers can play .mp4 (H.264), .webm and .ogg.
- **1 GB** of total file storage and 5 GB of downloads a month on Supabase free. Upgrade the Supabase project if the site gets popular.

## Running a public site

If you open uploads to everyone, you're responsible for what gets posted. Watch your admin account, delete anything illegal or infringing, and answer copyright takedown requests.

## Self-hosted version

[`self-hosted/`](self-hosted/) has an older version of the site as a Python/Flask server with its own database and storage (no Supabase, no 50 MB limit, converts .avi/.mkv with ffmpeg). It needs a server to run on. See the Dockerfile in that folder.

HEVTUBE is an independent project and isn't affiliated with any other video site.
