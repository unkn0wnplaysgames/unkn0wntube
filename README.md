# unkn0wntube

A retro, 2008-style video sharing site. Anyone can sign up, upload videos, rate them with stars, comment, and subscribe to channels.

## Features

- Sign up / sign in, channel pages with an "about me"
- Upload videos with an upload progress bar, title, description, tags, and optional custom thumbnail
- Automatic thumbnails and durations (when ffmpeg is installed)
- Auto-converts .avi, .mkv, .flv, .wmv, .mov, .3gp to browser-playable .mp4 (when ffmpeg is installed)
- Watch page with seeking, view counter, 5-star ratings, comments, related videos
- Subscriptions feed, search, browse by most recent, most viewed, or top rated
- The **first account created becomes admin** and can delete any video or comment

Built with Python + Flask + SQLite. No external services needed.

## Run it locally

You need Python 3.10+ and, optionally, [ffmpeg](https://ffmpeg.org/) on your PATH.

```bash
python -m venv .venv
# Windows:  .venv\Scripts\activate      Mac/Linux:  source .venv/bin/activate
pip install -r requirements.txt
python app.py
```

Open http://localhost:5000 and create the first (admin) account.

## Put it online

GitHub stores the code, but GitHub Pages can't run it (it only serves static files, and this site needs a server to store accounts and uploads). Host it on any service that runs Docker or Python and has a **persistent disk**:

- **Docker (any VPS, Railway, Fly.io, Render with a disk):**
  ```bash
  docker build -t unkn0wntube .
  docker run -p 8000:8000 -v unkn0wntube-data:/data unkn0wntube
  ```
- Mount persistent storage at `/data`, or uploads and accounts are lost on every redeploy.

## Settings (environment variables)

| Variable | Default | What it does |
|---|---|---|
| `UT_DATA_DIR` | `./data` | Where the database, videos and thumbnails are stored |
| `UT_MAX_UPLOAD_MB` | `500` | Largest upload allowed |
| `UT_SECRET_KEY` | auto-generated | Session signing key (auto-saved in the data folder) |
| `PORT` | `5000` | Port for `python app.py` |

## Running a public site

If you open uploads to everyone, you're responsible for what gets posted. Watch your admin account, delete anything illegal or infringing, and answer copyright takedown requests. Uploads take disk space, so keep an eye on storage.

unkn0wntube is an independent project and isn't affiliated with any other video site.
