"""unkn0wntube - a retro, 2008-style video sharing site.

Run:  python app.py   (then open http://localhost:5000)
"""
import os
import secrets
import shutil
import sqlite3
import subprocess
import time
from functools import wraps

from flask import (Flask, abort, flash, g, redirect, render_template, request,
                   send_from_directory, session, url_for)
from werkzeug.security import check_password_hash, generate_password_hash
from werkzeug.utils import secure_filename

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.environ.get("UT_DATA_DIR", os.path.join(BASE_DIR, "data"))
VIDEO_DIR = os.path.join(DATA_DIR, "videos")
THUMB_DIR = os.path.join(DATA_DIR, "thumbs")
DB_PATH = os.path.join(DATA_DIR, "unkn0wntube.db")
MAX_UPLOAD_MB = int(os.environ.get("UT_MAX_UPLOAD_MB", "500"))
ALLOWED_VIDEO = {"mp4", "webm", "ogv", "ogg", "m4v", "mov", "avi", "mkv", "flv", "wmv", "3gp"}
BROWSER_SAFE = {"mp4", "webm", "ogv", "ogg", "m4v"}
ALLOWED_THUMB = {"jpg", "jpeg", "png", "gif", "webp"}
FFMPEG = shutil.which("ffmpeg")
FFPROBE = shutil.which("ffprobe")

for d in (DATA_DIR, VIDEO_DIR, THUMB_DIR):
    os.makedirs(d, exist_ok=True)


def load_secret_key():
    if os.environ.get("UT_SECRET_KEY"):
        return os.environ["UT_SECRET_KEY"]
    path = os.path.join(DATA_DIR, "secret.key")
    if not os.path.exists(path):
        with open(path, "w") as f:
            f.write(secrets.token_hex(32))
    with open(path) as f:
        return f.read().strip()


app = Flask(__name__)
app.config.update(
    SECRET_KEY=load_secret_key(),
    MAX_CONTENT_LENGTH=MAX_UPLOAD_MB * 1024 * 1024,
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="Lax",
)

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    about TEXT NOT NULL DEFAULT '',
    is_admin INTEGER NOT NULL DEFAULT 0,
    created INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS videos (
    id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    tags TEXT NOT NULL DEFAULT '',
    filename TEXT NOT NULL,
    thumb TEXT,
    duration INTEGER NOT NULL DEFAULT 0,
    views INTEGER NOT NULL DEFAULT 0,
    created INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    video_id TEXT NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    body TEXT NOT NULL,
    created INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS ratings (
    video_id TEXT NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    stars INTEGER NOT NULL,
    PRIMARY KEY (video_id, user_id)
);
CREATE TABLE IF NOT EXISTS subscriptions (
    subscriber_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    channel_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    PRIMARY KEY (subscriber_id, channel_id)
);
"""


# ---------------------------------------------------------------- database
def db():
    if "db" not in g:
        g.db = sqlite3.connect(DB_PATH)
        g.db.row_factory = sqlite3.Row
        g.db.execute("PRAGMA foreign_keys = ON")
    return g.db


@app.teardown_appcontext
def close_db(_exc):
    conn = g.pop("db", None)
    if conn is not None:
        conn.close()


def init_db():
    conn = sqlite3.connect(DB_PATH)
    conn.executescript(SCHEMA)
    conn.close()


init_db()

VIDEO_SELECT = """
SELECT v.*, u.username,
       (SELECT AVG(stars) FROM ratings r WHERE r.video_id = v.id) AS rating,
       (SELECT COUNT(*) FROM ratings r WHERE r.video_id = v.id) AS rating_count
FROM videos v JOIN users u ON u.id = v.user_id
"""


# ---------------------------------------------------------------- helpers
def current_user():
    if "user" not in g:
        uid = session.get("uid")
        g.user = db().execute("SELECT * FROM users WHERE id = ?", (uid,)).fetchone() if uid else None
    return g.user


def login_required(view):
    @wraps(view)
    def wrapped(*a, **kw):
        if not current_user():
            flash("Please sign in first.")
            return redirect(url_for("login", next=request.path))
        return view(*a, **kw)
    return wrapped


def csrf_token():
    if "csrf" not in session:
        session["csrf"] = secrets.token_urlsafe(24)
    return session["csrf"]


@app.before_request
def check_csrf():
    if request.method == "POST":
        sent = request.form.get("csrf") or request.headers.get("X-CSRF")
        if not sent or sent != session.get("csrf"):
            abort(400, "Bad or missing form token. Go back, refresh the page and try again.")


@app.context_processor
def inject_globals():
    return {"me": current_user(), "csrf_token": csrf_token, "site_name": "unkn0wntube"}


@app.template_filter("ago")
def ago(ts):
    s = int(time.time() - ts)
    for unit, n in (("year", 31536000), ("month", 2592000), ("week", 604800),
                    ("day", 86400), ("hour", 3600), ("minute", 60)):
        if s >= n:
            k = s // n
            return f"{k} {unit}{'s' if k != 1 else ''} ago"
    return "just now"


@app.template_filter("duration")
def fmt_duration(sec):
    sec = int(sec or 0)
    h, rem = divmod(sec, 3600)
    m, s = divmod(rem, 60)
    return f"{h}:{m:02d}:{s:02d}" if h else f"{m}:{s:02d}"


@app.template_filter("commas")
def commas(n):
    return f"{int(n or 0):,}"


@app.template_filter("date")
def fmt_date(ts):
    return time.strftime("%B %d, %Y", time.localtime(ts))


def ext_of(name):
    return name.rsplit(".", 1)[-1].lower() if "." in name else ""


def new_video_id():
    while True:
        vid = secrets.token_urlsafe(8)[:11]
        if not db().execute("SELECT 1 FROM videos WHERE id = ?", (vid,)).fetchone():
            return vid


def probe_duration(path):
    if not FFPROBE:
        return 0
    try:
        out = subprocess.run(
            [FFPROBE, "-v", "error", "-show_entries", "format=duration",
             "-of", "default=nw=1:nk=1", path],
            capture_output=True, text=True, timeout=60)
        return int(float(out.stdout.strip()))
    except Exception:
        return 0


def make_thumb(video_path, thumb_path, duration):
    if not FFMPEG:
        return False
    at = max(0, min(duration // 3, 30)) if duration else 1
    try:
        subprocess.run(
            [FFMPEG, "-y", "-loglevel", "error", "-ss", str(at), "-i", video_path,
             "-frames:v", "1", "-vf", "scale=320:-2", thumb_path],
            capture_output=True, timeout=120)
        return os.path.exists(thumb_path)
    except Exception:
        return False


def transcode_to_mp4(src, dst):
    """Convert formats browsers can't play (avi, mkv, flv...) to H.264 mp4."""
    if not FFMPEG:
        return False
    try:
        r = subprocess.run(
            [FFMPEG, "-y", "-loglevel", "error", "-i", src, "-c:v", "libx264",
             "-preset", "veryfast", "-crf", "26", "-c:a", "aac", "-b:a", "128k",
             "-movflags", "+faststart", dst],
            capture_output=True, timeout=3600)
        return r.returncode == 0 and os.path.exists(dst)
    except Exception:
        return False


def delete_video_files(video):
    for folder, name in ((VIDEO_DIR, video["filename"]), (THUMB_DIR, video["thumb"])):
        if name:
            try:
                os.remove(os.path.join(folder, name))
            except OSError:
                pass


# ---------------------------------------------------------------- pages
@app.route("/")
def home():
    recent = db().execute(VIDEO_SELECT + " ORDER BY v.created DESC LIMIT 12").fetchall()
    popular = db().execute(VIDEO_SELECT + " ORDER BY v.views DESC LIMIT 8").fetchall()
    featured = db().execute(VIDEO_SELECT + " ORDER BY RANDOM() LIMIT 4").fetchall()
    stats = db().execute(
        "SELECT (SELECT COUNT(*) FROM videos) AS videos, (SELECT COUNT(*) FROM users) AS users"
    ).fetchone()
    return render_template("home.html", recent=recent, popular=popular,
                           featured=featured, stats=stats)


@app.route("/browse")
def browse():
    sort = request.args.get("sort", "recent")
    order = {"recent": "v.created DESC", "views": "v.views DESC",
             "rated": "rating IS NULL, rating DESC, rating_count DESC"}.get(sort, "v.created DESC")
    page = max(1, request.args.get("page", 1, type=int))
    rows = db().execute(VIDEO_SELECT + f" ORDER BY {order} LIMIT 21 OFFSET ?",
                        ((page - 1) * 20,)).fetchall()
    return render_template("browse.html", videos=rows[:20], has_more=len(rows) > 20,
                           page=page, sort=sort)


@app.route("/results")
def search():
    q = request.args.get("search_query", "").strip()
    rows = []
    if q:
        like = f"%{q}%"
        rows = db().execute(
            VIDEO_SELECT + " WHERE v.title LIKE ? OR v.description LIKE ? OR v.tags LIKE ? "
            "OR u.username LIKE ? ORDER BY v.views DESC LIMIT 50",
            (like, like, like, like)).fetchall()
    return render_template("search.html", q=q, videos=rows)


@app.route("/watch")
def watch():
    vid = request.args.get("v", "")
    video = db().execute(VIDEO_SELECT + " WHERE v.id = ?", (vid,)).fetchone()
    if not video:
        abort(404)
    seen = session.get("seen", [])
    if vid not in seen:
        db().execute("UPDATE videos SET views = views + 1 WHERE id = ?", (vid,))
        db().commit()
        session["seen"] = (seen + [vid])[-200:]
        video = db().execute(VIDEO_SELECT + " WHERE v.id = ?", (vid,)).fetchone()
    comments = db().execute(
        "SELECT c.*, u.username FROM comments c JOIN users u ON u.id = c.user_id "
        "WHERE c.video_id = ? ORDER BY c.created DESC", (vid,)).fetchall()
    related = db().execute(
        VIDEO_SELECT + " WHERE v.id != ? ORDER BY (v.user_id = ?) DESC, RANDOM() LIMIT 10",
        (vid, video["user_id"])).fetchall()
    me = current_user()
    my_rating, subscribed = None, False
    if me:
        r = db().execute("SELECT stars FROM ratings WHERE video_id = ? AND user_id = ?",
                         (vid, me["id"])).fetchone()
        my_rating = r["stars"] if r else None
        subscribed = bool(db().execute(
            "SELECT 1 FROM subscriptions WHERE subscriber_id = ? AND channel_id = ?",
            (me["id"], video["user_id"])).fetchone())
    subs = db().execute("SELECT COUNT(*) FROM subscriptions WHERE channel_id = ?",
                        (video["user_id"],)).fetchone()[0]
    uploader_count = db().execute("SELECT COUNT(*) FROM videos WHERE user_id = ?",
                                  (video["user_id"],)).fetchone()[0]
    return render_template("watch.html", v=video, comments=comments, related=related,
                           my_rating=my_rating, subscribed=subscribed, subs=subs,
                           uploader_count=uploader_count)


@app.route("/watch/<vid>/comment", methods=["POST"])
@login_required
def comment(vid):
    body = request.form.get("body", "").strip()[:500]
    if not db().execute("SELECT 1 FROM videos WHERE id = ?", (vid,)).fetchone():
        abort(404)
    if body:
        db().execute("INSERT INTO comments (video_id, user_id, body, created) VALUES (?,?,?,?)",
                     (vid, current_user()["id"], body, int(time.time())))
        db().commit()
    return redirect(url_for("watch", v=vid) + "#comments")


@app.route("/comment/<int:cid>/delete", methods=["POST"])
@login_required
def delete_comment(cid):
    c = db().execute("SELECT c.*, v.user_id AS owner FROM comments c JOIN videos v "
                     "ON v.id = c.video_id WHERE c.id = ?", (cid,)).fetchone()
    if not c:
        abort(404)
    me = current_user()
    if me["id"] not in (c["user_id"], c["owner"]) and not me["is_admin"]:
        abort(403)
    db().execute("DELETE FROM comments WHERE id = ?", (cid,))
    db().commit()
    return redirect(url_for("watch", v=c["video_id"]) + "#comments")


@app.route("/watch/<vid>/rate", methods=["POST"])
@login_required
def rate(vid):
    stars = request.form.get("stars", type=int)
    if not stars or not 1 <= stars <= 5:
        abort(400)
    if not db().execute("SELECT 1 FROM videos WHERE id = ?", (vid,)).fetchone():
        abort(404)
    db().execute("INSERT INTO ratings (video_id, user_id, stars) VALUES (?,?,?) "
                 "ON CONFLICT(video_id, user_id) DO UPDATE SET stars = excluded.stars",
                 (vid, current_user()["id"], stars))
    db().commit()
    flash("Thanks for rating!")
    return redirect(url_for("watch", v=vid))


@app.route("/watch/<vid>/delete", methods=["POST"])
@login_required
def delete_video(vid):
    video = db().execute("SELECT * FROM videos WHERE id = ?", (vid,)).fetchone()
    if not video:
        abort(404)
    me = current_user()
    if video["user_id"] != me["id"] and not me["is_admin"]:
        abort(403)
    db().execute("DELETE FROM videos WHERE id = ?", (vid,))
    db().commit()
    delete_video_files(video)
    flash("Video deleted.")
    return redirect(url_for("channel", username=me["username"]))


@app.route("/user/<username>")
def channel(username):
    user = db().execute("SELECT * FROM users WHERE username = ?", (username,)).fetchone()
    if not user:
        abort(404)
    videos = db().execute(VIDEO_SELECT + " WHERE v.user_id = ? ORDER BY v.created DESC",
                          (user["id"],)).fetchall()
    subs = db().execute("SELECT COUNT(*) FROM subscriptions WHERE channel_id = ?",
                        (user["id"],)).fetchone()[0]
    total_views = sum(v["views"] for v in videos)
    me = current_user()
    subscribed = bool(me and db().execute(
        "SELECT 1 FROM subscriptions WHERE subscriber_id = ? AND channel_id = ?",
        (me["id"], user["id"])).fetchone())
    return render_template("channel.html", user=user, videos=videos, subs=subs,
                           total_views=total_views, subscribed=subscribed)


@app.route("/user/<username>/subscribe", methods=["POST"])
@login_required
def subscribe(username):
    user = db().execute("SELECT * FROM users WHERE username = ?", (username,)).fetchone()
    if not user:
        abort(404)
    me = current_user()
    if user["id"] == me["id"]:
        flash("You can't subscribe to yourself!")
    elif db().execute("SELECT 1 FROM subscriptions WHERE subscriber_id = ? AND channel_id = ?",
                      (me["id"], user["id"])).fetchone():
        db().execute("DELETE FROM subscriptions WHERE subscriber_id = ? AND channel_id = ?",
                     (me["id"], user["id"]))
    else:
        db().execute("INSERT INTO subscriptions VALUES (?, ?)", (me["id"], user["id"]))
    db().commit()
    return redirect(request.form.get("next") or url_for("channel", username=username))


@app.route("/subscriptions")
@login_required
def subscriptions():
    videos = db().execute(
        VIDEO_SELECT + " WHERE v.user_id IN (SELECT channel_id FROM subscriptions "
        "WHERE subscriber_id = ?) ORDER BY v.created DESC LIMIT 50",
        (current_user()["id"],)).fetchall()
    channels = db().execute(
        "SELECT u.username FROM subscriptions s JOIN users u ON u.id = s.channel_id "
        "WHERE s.subscriber_id = ? ORDER BY u.username", (current_user()["id"],)).fetchall()
    return render_template("subscriptions.html", videos=videos, channels=channels)


@app.route("/account", methods=["GET", "POST"])
@login_required
def account():
    me = current_user()
    if request.method == "POST":
        about = request.form.get("about", "").strip()[:1000]
        db().execute("UPDATE users SET about = ? WHERE id = ?", (about, me["id"]))
        new_pw = request.form.get("new_password", "")
        if new_pw:
            if not check_password_hash(me["password_hash"], request.form.get("old_password", "")):
                flash("Current password is wrong, password not changed.")
            elif len(new_pw) < 6:
                flash("New password must be at least 6 characters.")
            else:
                db().execute("UPDATE users SET password_hash = ? WHERE id = ?",
                             (generate_password_hash(new_pw), me["id"]))
                flash("Password changed.")
        db().commit()
        flash("Account saved.")
        return redirect(url_for("account"))
    return render_template("account.html")


# ---------------------------------------------------------------- upload
@app.route("/upload", methods=["GET", "POST"])
@login_required
def upload():
    if request.method == "GET":
        return render_template("upload.html", max_mb=MAX_UPLOAD_MB, ffmpeg=bool(FFMPEG),
                               allowed=sorted(ALLOWED_VIDEO if FFMPEG else BROWSER_SAFE))
    f = request.files.get("video")
    title = request.form.get("title", "").strip()[:100]
    desc = request.form.get("description", "").strip()[:5000]
    tags = request.form.get("tags", "").strip()[:200]
    if not f or not f.filename:
        flash("Pick a video file to upload.")
        return redirect(url_for("upload"))
    ext = ext_of(secure_filename(f.filename) or f.filename)
    allowed = ALLOWED_VIDEO if FFMPEG else BROWSER_SAFE
    if ext not in allowed:
        flash(f"Sorry, .{ext or '?'} files aren't supported. Use: {', '.join(sorted(allowed))}")
        return redirect(url_for("upload"))
    if not title:
        title = os.path.splitext(f.filename)[0][:100] or "Untitled"

    vid = new_video_id()
    raw_path = os.path.join(VIDEO_DIR, f"{vid}.{ext}")
    f.save(raw_path)

    filename = f"{vid}.{ext}"
    if ext not in BROWSER_SAFE:
        mp4_path = os.path.join(VIDEO_DIR, f"{vid}.mp4")
        ok = transcode_to_mp4(raw_path, mp4_path)
        os.remove(raw_path)
        if not ok:
            flash("We couldn't convert that video. Try an .mp4 or .webm file.")
            return redirect(url_for("upload"))
        filename = f"{vid}.mp4"

    video_path = os.path.join(VIDEO_DIR, filename)
    duration = probe_duration(video_path)

    thumb = None
    tf = request.files.get("thumbnail")
    if tf and tf.filename and ext_of(tf.filename) in ALLOWED_THUMB:
        thumb = f"{vid}.{ext_of(tf.filename)}"
        tf.save(os.path.join(THUMB_DIR, thumb))
    elif make_thumb(video_path, os.path.join(THUMB_DIR, f"{vid}.jpg"), duration):
        thumb = f"{vid}.jpg"

    db().execute(
        "INSERT INTO videos (id, user_id, title, description, tags, filename, thumb, duration, created) "
        "VALUES (?,?,?,?,?,?,?,?,?)",
        (vid, current_user()["id"], title, desc, tags, filename, thumb, duration, int(time.time())))
    db().commit()
    flash("Your video was uploaded!")
    return redirect(url_for("watch", v=vid))


@app.route("/media/video/<path:name>")
def media_video(name):
    return send_from_directory(VIDEO_DIR, name, conditional=True)


@app.route("/media/thumb/<path:name>")
def media_thumb(name):
    return send_from_directory(THUMB_DIR, name, max_age=86400)


# ---------------------------------------------------------------- auth
@app.route("/signup", methods=["GET", "POST"])
def signup():
    if request.method == "POST":
        username = request.form.get("username", "").strip()
        password = request.form.get("password", "")
        confirm = request.form.get("confirm", "")
        error = None
        if not (3 <= len(username) <= 20) or not all(c.isalnum() or c in "_-" for c in username):
            error = "Username must be 3-20 letters, numbers, _ or -."
        elif len(password) < 6:
            error = "Password must be at least 6 characters."
        elif password != confirm:
            error = "Passwords don't match."
        elif db().execute("SELECT 1 FROM users WHERE username = ?", (username,)).fetchone():
            error = "That username is taken."
        if error:
            flash(error)
            return render_template("signup.html", username=username)
        first = db().execute("SELECT COUNT(*) FROM users").fetchone()[0] == 0
        cur = db().execute(
            "INSERT INTO users (username, password_hash, is_admin, created) VALUES (?,?,?,?)",
            (username, generate_password_hash(password), 1 if first else 0, int(time.time())))
        db().commit()
        session.clear()
        session["uid"] = cur.lastrowid
        flash(f"Welcome to unkn0wntube, {username}!" + (" You're the site admin." if first else ""))
        return redirect(url_for("home"))
    return render_template("signup.html", username="")


@app.route("/login", methods=["GET", "POST"])
def login():
    if request.method == "POST":
        user = db().execute("SELECT * FROM users WHERE username = ?",
                            (request.form.get("username", "").strip(),)).fetchone()
        if user and check_password_hash(user["password_hash"], request.form.get("password", "")):
            session.clear()
            session["uid"] = user["id"]
            nxt = request.args.get("next", "")
            return redirect(nxt if nxt.startswith("/") and not nxt.startswith("//") else url_for("home"))
        flash("Wrong username or password.")
    return render_template("login.html")


@app.route("/logout", methods=["POST"])
def logout():
    session.clear()
    return redirect(url_for("home"))


@app.errorhandler(404)
def not_found(_e):
    return render_template("error.html", code=404, msg="This page isn't available."), 404


@app.errorhandler(403)
def forbidden(_e):
    return render_template("error.html", code=403, msg="You're not allowed to do that."), 403


@app.errorhandler(413)
def too_big(_e):
    return render_template("error.html", code=413,
                           msg=f"That file is too big. The limit is {MAX_UPLOAD_MB} MB."), 413


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "5000"))
    print(f"unkn0wntube running on http://localhost:{port}")
    app.run(host="0.0.0.0", port=port, debug=os.environ.get("UT_DEBUG") == "1", threaded=True)
