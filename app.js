/* unkn0wntube - static front end (GitHub Pages) backed by Supabase. */
(function () {
  "use strict";

  const CFG = window.UT_CONFIG || {};
  const MAX_MB = 50; // Supabase free plan upload limit
  const $content = document.getElementById("content");
  const $flash = document.getElementById("flash");
  let sb = null;
  let me = null; // { id, username, is_admin, about }

  // ------------------------------------------------------------ helpers
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const enc = encodeURIComponent;
  const commas = (n) => Number(n || 0).toLocaleString("en-US");
  const truncate = (s, n) => (s = String(s || ""), s.length > n ? s.slice(0, n - 3) + "..." : s);
  function ago(ts) {
    const s = Math.floor((Date.now() - new Date(ts)) / 1000);
    for (const [u, n] of [["year", 31536000], ["month", 2592000], ["week", 604800], ["day", 86400], ["hour", 3600], ["minute", 60]]) {
      if (s >= n) { const k = Math.floor(s / n); return `${k} ${u}${k !== 1 ? "s" : ""} ago`; }
    }
    return "just now";
  }
  function dur(sec) {
    sec = Math.floor(sec || 0);
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
  }
  const fmtDate = (ts) => new Date(ts).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  const mediaUrl = (bucket, path) => path ? sb.storage.from(bucket).getPublicUrl(path).data.publicUrl : "";
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  let flashAt = 0;
  function flash(msg) { $flash.textContent = msg || ""; flashAt = Date.now(); }
  // Messages survive the page change they cause, then clear on the next one.
  function ageFlash() { if (Date.now() - flashAt > 1500) $flash.textContent = ""; }
  function setContent(html) { $content.innerHTML = html; window.scrollTo(0, 0); }
  function need(res) { if (res.error) throw res.error; return res.data; }
  function go(hash) { if (location.hash === hash) route(); else location.hash = hash; }

  function stars(rating, count) {
    let h = `<span class="stars" title="${rating ? rating.toFixed(1) : "No"} rating${count != null ? ` (${count})` : ""}">`;
    for (let i = 1; i <= 5; i++) {
      const cls = rating && rating >= i - 0.25 ? "full" : rating && rating >= i - 0.75 ? "half" : "";
      h += `<span class="star ${cls}">&#9733;</span>`;
    }
    return h + "</span>";
  }
  function thumb(v, size = "") {
    return `<a href="#watch/${enc(v.id)}" class="thumb ${size}">` +
      (v.thumb_path ? `<img src="${esc(mediaUrl("thumbs", v.thumb_path))}" alt="" loading="lazy">` : `<span class="nothumb">&#9654;</span>`) +
      (v.duration ? `<span class="dur">${dur(v.duration)}</span>` : "") + `</a>`;
  }
  const userLink = (name) => `<a href="#user/${enc(name)}">${esc(name)}</a>`;
  function videoCell(v) {
    return `<div class="vcell">${thumb(v)}
      <div class="vtitle"><a href="#watch/${enc(v.id)}">${esc(truncate(v.title, 48))}</a></div>
      <div class="vmeta">${ago(v.created_at)}</div>
      <div class="vmeta">${commas(v.views)} views</div>
      <div class="vmeta">${userLink(v.username)}</div>${stars(v.rating)}</div>`;
  }
  function videoRow(v) {
    return `<div class="vrow">${thumb(v)}<div class="vrow-info">
      <div class="vtitle big"><a href="#watch/${enc(v.id)}">${esc(v.title)}</a></div>
      <div class="vdesc">${esc(truncate(v.description, 200))}</div>
      <div class="vmeta">Added: ${ago(v.created_at)} &nbsp; From: ${userLink(v.username)}</div>
      <div class="vmeta">Views: ${commas(v.views)} &nbsp; ${stars(v.rating, v.rating_count)}</div></div></div>`;
  }
  function mini(v) {
    return `<div class="mini">${thumb(v, "sm")}<div><a href="#watch/${enc(v.id)}">${esc(truncate(v.title, 40))}</a>
      <div class="vmeta">From: ${esc(v.username)}</div><div class="vmeta">Views: ${commas(v.views)}</div></div></div>`;
  }
  const grid = (vs, cols = 4, empty = "No videos yet.") =>
    vs.length ? `<div class="grid g${cols}">${vs.map(videoCell).join("")}</div>` : `<div class="empty">${empty}</div>`;
  const box = (title, inner, extra = "") => `<div class="box"><div class="box-h">${title}${extra}</div>${inner}</div>`;

  function requireLogin() {
    if (me) return true;
    flash("Please sign in first.");
    sessionStorage.setItem("ut_next", location.hash);
    go("#login");
    return false;
  }

  // ------------------------------------------------------------ header
  function renderUserbar() {
    const ub = document.getElementById("userbar");
    ub.innerHTML = me
      ? `<b>${userLink(me.username)}</b> | <a href="#subscriptions">Subscriptions</a> | <a href="#account">Account</a> | <button class="linkbtn" id="signout">Sign Out</button>`
      : `<a href="#signup"><b>Sign Up</b></a> | <a href="#login">Sign In</a>`;
    const so = document.getElementById("signout");
    if (so) so.onclick = async () => { await sb.auth.signOut(); me = null; renderUserbar(); go("#home"); };
  }
  async function loadMe(session) {
    if (!session) { me = null; return; }
    const { data } = await sb.from("profiles").select("*").eq("id", session.user.id).maybeSingle();
    me = data || null;
  }

  // ------------------------------------------------------------ pages
  const pages = {};

  pages.home = async () => {
    const [recent, popular, pool, vc, uc] = await Promise.all([
      sb.from("video_list").select("*").order("created_at", { ascending: false }).limit(12),
      sb.from("video_list").select("*").order("views", { ascending: false }).limit(8),
      sb.from("video_list").select("*").order("created_at", { ascending: false }).limit(60),
      sb.from("videos").select("id", { count: "exact", head: true }),
      sb.from("profiles").select("id", { count: "exact", head: true }),
    ]);
    const featured = shuffle(need(pool)).slice(0, 4);
    const welcome = me ? "" : `<div class="box welcome"><div class="box-h">What is unkn0wntube?</div>
      <p>unkn0wntube is a place to <b>watch</b> and <b>share</b> your videos with the world, old-school style.</p>
      <ul><li>Upload videos in seconds</li><li>Rate &amp; comment</li><li>Subscribe to channels</li></ul>
      <a href="#signup" class="btn btn-big">Sign Up Now!</a>
      <div class="small">Already a member? <a href="#login">Sign in</a></div></div>`;
    setContent(`<div class="cols"><div class="main">
      ${featured.length ? box("Featured Videos", grid(featured)) : ""}
      ${box("Recently Added", grid(need(recent), 4, `No videos yet! <a href="#upload">Be the first to upload one.</a>`), ` <a href="#browse" class="more">see more</a>`)}
      </div><div class="side">${welcome}
      ${box("Most Viewed", need(popular).map(mini).join("") || `<div class="empty">Nothing here yet.</div>`)}
      <div class="box stats"><div class="box-h">Site Stats</div><div><b>${commas(vc.count)}</b> videos</div><div><b>${commas(uc.count)}</b> members</div></div>
      </div></div>`);
  };

  pages.browse = async (sort = "recent", page = "1") => {
    page = Math.max(1, parseInt(page, 10) || 1);
    let q = sb.from("video_list").select("*");
    if (sort === "views") q = q.order("views", { ascending: false });
    else if (sort === "rated") q = q.order("rating", { ascending: false, nullsFirst: false }).order("rating_count", { ascending: false });
    else { sort = "recent"; q = q.order("created_at", { ascending: false }); }
    const rows = need(await q.range((page - 1) * 20, page * 20));
    const s = (k, label) => `<a href="#browse/${k}" class="${sort === k ? "on" : ""}">${label}</a>`;
    setContent(box("Videos", grid(rows.slice(0, 20), 5, "No videos here.") +
      `<div class="pager">${page > 1 ? `<a href="#browse/${sort}/${page - 1}">&laquo; Previous</a>` : ""}<b>Page ${page}</b>${rows.length > 20 ? `<a href="#browse/${sort}/${page + 1}">Next &raquo;</a>` : ""}</div>`,
      `<span class="sorts">${s("recent", "Most Recent")} | ${s("views", "Most Viewed")} | ${s("rated", "Top Rated")}</span>`));
  };

  pages.search = async (term = "") => {
    term = term.trim();
    document.getElementById("q").value = term;
    let rows = [];
    if (term) {
      const safe = term.replace(/[,()%*\\"]/g, " ").trim();
      if (safe) {
        const like = `%${safe}%`;
        const ids = need(await sb.from("profiles").select("id").ilike("username", like).limit(20)).map((p) => p.id);
        let filter = `title.ilike.${like},description.ilike.${like},tags.ilike.${like}`;
        if (ids.length) filter += `,user_id.in.(${ids.join(",")})`;
        rows = need(await sb.from("video_list").select("*").or(filter).order("views", { ascending: false }).limit(50));
      }
    }
    setContent(box(`Search results for <i>${esc(term)}</i>`,
      rows.map(videoRow).join("") || `<div class="empty">No videos found${term ? ` for "${esc(term)}"` : ""}.</div>`,
      ` <span class="more">${rows.length} result${rows.length === 1 ? "" : "s"}</span>`));
  };

  pages.watch = async (id) => {
    if (!id) return notFound();
    const seen = JSON.parse(sessionStorage.getItem("ut_seen") || "[]");
    if (!seen.includes(id)) {
      await sb.rpc("add_view", { vid: id });
      sessionStorage.setItem("ut_seen", JSON.stringify(seen.concat(id).slice(-200)));
    }
    const v = need(await sb.from("video_list").select("*").eq("id", id).maybeSingle());
    if (!v) return notFound();
    const [comments, related, subsC, upC, mine, sub] = await Promise.all([
      sb.from("comments").select("*, profiles(username)").eq("video_id", id).order("created_at", { ascending: false }).limit(200),
      sb.from("video_list").select("*").neq("id", id).order("created_at", { ascending: false }).limit(40),
      sb.from("subscriptions").select("channel_id", { count: "exact", head: true }).eq("channel_id", v.user_id),
      sb.from("videos").select("id", { count: "exact", head: true }).eq("user_id", v.user_id),
      me ? sb.from("ratings").select("stars").eq("video_id", id).eq("user_id", me.id).maybeSingle() : { data: null },
      me ? sb.from("subscriptions").select("channel_id").eq("subscriber_id", me.id).eq("channel_id", v.user_id).maybeSingle() : { data: null },
    ]);
    const cs = need(comments);
    const rel = need(related);
    const relSorted = rel.filter((r) => r.user_id === v.user_id).concat(shuffle(rel.filter((r) => r.user_id !== v.user_id))).slice(0, 10);
    const myRating = mine.data ? mine.data.stars : 0;
    const subscribed = !!sub.data;
    const canManage = me && (me.id === v.user_id || me.is_admin);
    let rateHtml = `<span class="label"><a href="#login" data-next>Sign in</a> to rate</span>`;
    if (me) {
      rateHtml = `<span class="rate-form"><span class="label">Rate:</span>` +
        [1, 2, 3, 4, 5].map((i) => `<button data-rate="${i}" class="star-btn ${myRating >= i ? "full" : ""}" title="${i} star${i > 1 ? "s" : ""}">&#9733;</button>`).join("") + `</span>`;
    }
    const commentForm = me
      ? `<form class="comment-form" id="cform"><textarea name="body" maxlength="500" rows="3" placeholder="Leave a comment..." required></textarea><button class="btn">Post Comment</button></form>`
      : `<div class="small"><a href="#login" data-next>Sign in</a> or <a href="#signup">Sign up</a> to post a comment.</div>`;
    const commentsHtml = cs.map((c) => {
      const name = c.profiles ? c.profiles.username : "?";
      const del = me && (me.id === c.user_id || me.id === v.user_id || me.is_admin)
        ? `<button class="linkbtn small right" data-delc="${c.id}">remove</button>` : "";
      return `<div class="comment"><div class="c-head"><a href="#user/${enc(name)}"><b>${esc(name)}</b></a> <span class="vmeta">(${ago(c.created_at)})</span>${del}</div><div class="c-body">${esc(c.body)}</div></div>`;
    }).join("");
    const tags = v.tags ? `<div class="tags">Tags: ${v.tags.replace(/,/g, " ").split(/\s+/).filter(Boolean).map((t) => `<a href="#search/${enc(t)}">${esc(t)}</a>`).join(" ")}</div>` : "";
    const subBtn = !me || me.id !== v.user_id
      ? `<div class="sub-form"><button class="btn ${subscribed ? "" : "btn-sub"}" id="subbtn">${subscribed ? "Unsubscribe" : "Subscribe"}</button></div>` : "";

    setContent(`<h1 class="watch-title">${esc(v.title)}</h1>
      <div class="cols"><div class="main watch-main">
        <div class="player"><video controls autoplay preload="metadata" ${v.thumb_path ? `poster="${esc(mediaUrl("thumbs", v.thumb_path))}"` : ""} src="${esc(mediaUrl("videos", v.video_path))}">Your browser can't play this video.</video></div>
        <div class="actions box"><div class="rate">${rateHtml}<div class="small">${stars(v.rating)} ${v.rating_count} rating${v.rating_count === 1 ? "" : "s"}</div></div>
          <div class="views">Views: <b>${commas(v.views)}</b></div></div>
        <div class="box" id="comments"><div class="box-h">Comments &amp; Responses (${cs.length})</div>${commentForm}${commentsHtml}</div>
      </div><div class="side">
        <div class="box uploader">
          <div><a href="#user/${enc(v.username)}" class="avatar">${esc(v.username[0].toUpperCase())}</a>
          From: <a href="#user/${enc(v.username)}"><b>${esc(v.username)}</b></a><br>
          <span class="vmeta">${upC.count || 0} videos &middot; ${subsC.count || 0} subscribers</span></div>
          ${subBtn}
          <div class="added">Added: ${fmtDate(v.created_at)}</div>
          <div class="desc">${esc(v.description || "No description.")}</div>${tags}
          <div class="urlbox">URL <input readonly value="${esc(location.href)}" onclick="this.select()"></div>
          ${canManage ? `<button class="btn btn-danger" id="delvid">Delete Video</button>` : ""}
        </div>
        ${box("Related Videos", relSorted.map(mini).join("") || `<div class="empty">No other videos yet.</div>`)}
      </div></div>`);

    $content.querySelectorAll("[data-next]").forEach((a) => a.addEventListener("click", () => sessionStorage.setItem("ut_next", location.hash)));
    $content.querySelectorAll("[data-rate]").forEach((b) => b.onclick = async () => {
      const { error } = await sb.from("ratings").upsert({ video_id: id, user_id: me.id, stars: +b.dataset.rate });
      flash(error ? "Couldn't save rating: " + error.message : "Thanks for rating!"); if (!error) route();
    });
    const cf = document.getElementById("cform");
    if (cf) cf.onsubmit = async (e) => {
      e.preventDefault();
      const body = cf.body.value.trim(); if (!body) return;
      const { error } = await sb.from("comments").insert({ video_id: id, body });
      if (error) flash("Couldn't post comment: " + error.message); else route();
    };
    $content.querySelectorAll("[data-delc]").forEach((b) => b.onclick = async () => {
      const { error } = await sb.from("comments").delete().eq("id", b.dataset.delc);
      if (error) flash(error.message); else route();
    });
    const sb_ = document.getElementById("subbtn");
    if (sb_) sb_.onclick = () => toggleSub(v.user_id, subscribed);
    const dv = document.getElementById("delvid");
    if (dv) dv.onclick = async () => {
      if (!confirm("Delete this video forever?")) return;
      const { error } = await sb.from("videos").delete().eq("id", id);
      if (error) return flash("Couldn't delete: " + error.message);
      await sb.storage.from("videos").remove([v.video_path]);
      if (v.thumb_path) await sb.storage.from("thumbs").remove([v.thumb_path]);
      flash("Video deleted."); go("#user/" + enc(v.username));
    };
  };

  async function toggleSub(channelId, subscribed) {
    if (!requireLogin()) return;
    const res = subscribed
      ? await sb.from("subscriptions").delete().eq("subscriber_id", me.id).eq("channel_id", channelId)
      : await sb.from("subscriptions").insert({ subscriber_id: me.id, channel_id: channelId });
    if (res.error) flash(res.error.message); else route();
  }

  pages.user = async (name = "") => {
    const user = need(await sb.from("profiles").select("*").eq("username", name).maybeSingle());
    if (!user) return notFound();
    const [vids, subsC, sub] = await Promise.all([
      sb.from("video_list").select("*").eq("user_id", user.id).order("created_at", { ascending: false }),
      sb.from("subscriptions").select("channel_id", { count: "exact", head: true }).eq("channel_id", user.id),
      me ? sb.from("subscriptions").select("channel_id").eq("subscriber_id", me.id).eq("channel_id", user.id).maybeSingle() : { data: null },
    ]);
    const vs = need(vids);
    const total = vs.reduce((a, v) => a + v.views, 0);
    const subscribed = !!sub.data;
    const btn = me && me.id === user.id
      ? `<a href="#account" class="btn right">Edit Channel</a>`
      : `<button class="btn right ${subscribed ? "" : "btn-sub"}" id="subbtn">${subscribed ? "Unsubscribe" : "Subscribe"}</button>`;
    setContent(`<div class="channel-banner"><span class="avatar big">${esc(user.username[0].toUpperCase())}</span>
      <div><h1>${esc(user.username)}'s Channel</h1>
      <div class="vmeta">Joined: ${fmtDate(user.created_at)} &middot; Videos: ${vs.length} &middot; Video views: ${commas(total)} &middot; Subscribers: ${subsC.count || 0}</div></div>${btn}</div>
      <div class="cols"><div class="side">${box("Profile", `<div class="desc">${esc(user.about || "This user has not written anything yet.")}</div>`)}</div>
      <div class="main">${box(`Uploaded Videos (${vs.length})`, grid(vs, 4, "No videos uploaded yet."))}</div></div>`);
    const b = document.getElementById("subbtn");
    if (b) b.onclick = () => toggleSub(user.id, subscribed);
  };

  pages.subscriptions = async () => {
    if (!requireLogin()) return;
    const subs = need(await sb.from("subscriptions").select("channel_id, profiles!subscriptions_channel_id_fkey(username)").eq("subscriber_id", me.id));
    const ids = subs.map((s) => s.channel_id);
    const vids = ids.length ? need(await sb.from("video_list").select("*").in("user_id", ids).order("created_at", { ascending: false }).limit(50)) : [];
    setContent(`<div class="cols"><div class="side">${box("My Subscriptions",
      subs.map((s) => `<div>${userLink(s.profiles.username)}</div>`).join("") || `<div class="empty">You're not subscribed to anyone yet.</div>`)}</div>
      <div class="main">${box("New Videos From Your Subscriptions", grid(vids, 4, "Nothing yet. Subscribe to some channels!"))}</div></div>`);
  };

  pages.account = async () => {
    if (!requireLogin()) return;
    setContent(`<div class="box form-box wide"><div class="box-h">My Account &mdash; ${esc(me.username)}${me.is_admin ? ` <span class="badge">admin</span>` : ""}</div>
      <form id="acc"><label>About Me / Channel Description</label><textarea name="about" rows="5" maxlength="1000">${esc(me.about)}</textarea>
      <fieldset><legend>Change Password (optional)</legend><label>New Password</label><input type="password" name="pw" minlength="6"></fieldset>
      <button class="btn btn-big">Save Changes</button></form>
      <p><a href="#user/${enc(me.username)}">View my channel &raquo;</a></p></div>`);
    const f = document.getElementById("acc");
    f.onsubmit = async (e) => {
      e.preventDefault();
      const r = await sb.from("profiles").update({ about: f.about.value.trim() }).eq("id", me.id);
      if (r.error) return flash(r.error.message);
      me.about = f.about.value.trim();
      if (f.pw.value) {
        const p = await sb.auth.updateUser({ password: f.pw.value });
        if (p.error) return flash("Password not changed: " + p.error.message);
      }
      flash("Account saved."); f.pw.value = "";
    };
  };

  pages.signup = async () => {
    setContent(`<div class="box form-box"><div class="box-h">Create Your unkn0wntube Account</div>
      <form id="sf"><label>Username</label><input type="text" name="username" maxlength="20" required autofocus>
      <label>Email</label><input type="text" name="email" required>
      <label>Password</label><input type="password" name="password" minlength="6" required>
      <label>Confirm Password</label><input type="password" name="confirm" minlength="6" required>
      <div class="err" id="err"></div><button class="btn btn-big">Sign Up</button></form>
      <div class="small">Already have an account? <a href="#login">Sign in</a></div></div>`);
    const f = document.getElementById("sf"), err = document.getElementById("err");
    f.onsubmit = async (e) => {
      e.preventDefault(); err.textContent = "";
      const username = f.username.value.trim();
      if (!/^[A-Za-z0-9_-]{3,20}$/.test(username)) return err.textContent = "Username must be 3-20 letters, numbers, _ or -.";
      if (f.password.value !== f.confirm.value) return err.textContent = "Passwords don't match.";
      const taken = need(await sb.from("profiles").select("id").ilike("username", username.replace(/[_%\\]/g, "\\$&")).maybeSingle());
      if (taken) return err.textContent = "That username is taken.";
      const { data, error } = await sb.auth.signUp({ email: f.email.value.trim(), password: f.password.value, options: { data: { username } } });
      if (error) return err.textContent = error.message;
      if (!data.session) { flash("Almost done! Check your email to confirm your account, then sign in."); return go("#login"); }
      await loadMe(data.session); renderUserbar();
      flash(`Welcome to unkn0wntube, ${username}!` + (me && me.is_admin ? " You're the site admin." : ""));
      go("#home");
    };
  };

  pages.login = async () => {
    setContent(`<div class="box form-box"><div class="box-h">Sign In to unkn0wntube</div>
      <form id="lf"><label>Email</label><input type="text" name="email" required autofocus>
      <label>Password</label><input type="password" name="password" required>
      <div class="err" id="err"></div><button class="btn btn-big">Sign In</button></form>
      <div class="small">New here? <a href="#signup">Sign up for free</a></div></div>`);
    const f = document.getElementById("lf");
    f.onsubmit = async (e) => {
      e.preventDefault();
      const { data, error } = await sb.auth.signInWithPassword({ email: f.email.value.trim(), password: f.password.value });
      if (error) return document.getElementById("err").textContent = error.message === "Invalid login credentials" ? "Wrong email or password." : error.message;
      await loadMe(data.session); renderUserbar(); flash("");
      const next = sessionStorage.getItem("ut_next"); sessionStorage.removeItem("ut_next");
      go(next && next.startsWith("#") && !next.startsWith("#login") ? next : "#home");
    };
  };

  pages.upload = async () => {
    if (!requireLogin()) return;
    setContent(`<div class="box form-box wide"><div class="box-h">Video Upload</div>
      <form id="uf"><label>Video File <span class="small">(max ${MAX_MB} MB &middot; mp4, webm, ogg, mov)</span></label>
      <input type="file" name="video" accept="video/mp4,video/webm,video/ogg,video/quicktime,.mp4,.webm,.ogv,.mov,.m4v" required>
      <div class="upload-preview" id="prev"></div>
      <label>Title</label><input type="text" name="title" maxlength="100" required>
      <label>Description</label><textarea name="description" rows="5" maxlength="5000"></textarea>
      <label>Tags <span class="small">(separate with spaces)</span></label><input type="text" name="tags" maxlength="200">
      <label>Thumbnail <span class="small">(optional, we'll grab one from the video otherwise)</span></label>
      <input type="file" name="thumb" accept="image/jpeg,image/png,image/webp,image/gif">
      <div class="progress" id="prog" hidden><div id="bar"></div><span id="pct">0%</span></div>
      <div class="err" id="err"></div><button class="btn btn-big" id="upbtn">Upload Video</button>
      <p class="small">Only upload videos you made or have the right to share.</p></form></div>`);
    const f = document.getElementById("uf"), err = document.getElementById("err");
    let probe = null; // { duration, thumbBlob }
    f.video.onchange = async () => {
      err.textContent = ""; probe = null; document.getElementById("prev").innerHTML = "";
      const file = f.video.files[0]; if (!file) return;
      if (file.size > MAX_MB * 1024 * 1024) { err.textContent = `That file is ${(file.size / 1048576).toFixed(1)} MB. The limit is ${MAX_MB} MB.`; return; }
      if (!f.title.value) f.title.value = file.name.replace(/\.[^.]+$/, "").slice(0, 100);
      try {
        probe = await probeVideo(file);
        if (probe.thumbBlob) document.getElementById("prev").innerHTML = `<img src="${URL.createObjectURL(probe.thumbBlob)}"><span class="small">Length: ${dur(probe.duration)}</span>`;
      } catch (e) { err.textContent = "Your browser can't play this file. Try an .mp4 (H.264) or .webm video."; }
    };
    f.onsubmit = async (e) => {
      e.preventDefault(); err.textContent = "";
      const file = f.video.files[0];
      if (!file || !probe) return err.textContent = err.textContent || "Pick a playable video file first.";
      if (file.size > MAX_MB * 1024 * 1024) return err.textContent = `The limit is ${MAX_MB} MB.`;
      const btn = document.getElementById("upbtn"); btn.disabled = true;
      document.getElementById("prog").hidden = false;
      try {
        const stamp = Date.now() + "_" + Math.random().toString(36).slice(2, 8);
        const ext = (file.name.split(".").pop() || "mp4").toLowerCase().replace(/[^a-z0-9]/g, "") || "mp4";
        const videoPath = `${me.id}/${stamp}.${ext}`;
        const type = file.type || ({ webm: "video/webm", ogv: "video/ogg", ogg: "video/ogg", mov: "video/quicktime" }[ext] || "video/mp4");
        await uploadWithProgress("videos", videoPath, file, type, (p) => {
          document.getElementById("bar").style.width = p + "%";
          document.getElementById("pct").textContent = p < 100 ? p + "%" : "Processing...";
        });
        let thumbPath = null, tb = f.thumb.files[0] || probe.thumbBlob;
        if (tb) {
          const te = tb.type === "image/png" ? "png" : tb.type === "image/webp" ? "webp" : tb.type === "image/gif" ? "gif" : "jpg";
          thumbPath = `${me.id}/${stamp}.${te}`;
          const tr = await sb.storage.from("thumbs").upload(thumbPath, tb, { contentType: tb.type || "image/jpeg" });
          if (tr.error) thumbPath = null;
        }
        const row = need(await sb.from("videos").insert({
          title: f.title.value.trim().slice(0, 100) || "Untitled",
          description: f.description.value.trim().slice(0, 5000),
          tags: f.tags.value.trim().slice(0, 200),
          video_path: videoPath, thumb_path: thumbPath, duration: Math.floor(probe.duration || 0),
        }).select("id").single());
        flash("Your video was uploaded!");
        go("#watch/" + row.id);
      } catch (ex) {
        err.textContent = "Upload failed: " + (ex.message || ex);
        btn.disabled = false;
      }
    };
  };

  function probeVideo(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const v = document.createElement("video");
      v.preload = "metadata"; v.muted = true; v.playsInline = true; v.src = url;
      const fail = () => { URL.revokeObjectURL(url); reject(new Error("unplayable")); };
      const timer = setTimeout(fail, 15000);
      v.onerror = () => { clearTimeout(timer); fail(); };
      v.onloadedmetadata = () => {
        const duration = isFinite(v.duration) ? v.duration : 0;
        if (!v.videoWidth) { clearTimeout(timer); URL.revokeObjectURL(url); return resolve({ duration, thumbBlob: null }); }
        v.currentTime = Math.min(duration / 3 || 1, 30);
      };
      v.onseeked = () => {
        clearTimeout(timer);
        const c = document.createElement("canvas");
        c.width = 320; c.height = Math.round(320 * v.videoHeight / v.videoWidth) || 240;
        c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
        c.toBlob((b) => { URL.revokeObjectURL(url); resolve({ duration: isFinite(v.duration) ? v.duration : 0, thumbBlob: b }); }, "image/jpeg", 0.85);
      };
    });
  }

  async function uploadWithProgress(bucket, path, file, type, onProgress) {
    const { data } = await sb.auth.getSession();
    if (!data.session) throw new Error("You're signed out. Sign in again.");
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", `${CFG.SUPABASE_URL}/storage/v1/object/${bucket}/${path.split("/").map(enc).join("/")}`);
      xhr.setRequestHeader("Authorization", "Bearer " + data.session.access_token);
      xhr.setRequestHeader("apikey", CFG.SUPABASE_ANON_KEY);
      xhr.setRequestHeader("Content-Type", type);
      xhr.setRequestHeader("x-upsert", "false");
      xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round(e.loaded / e.total * 100));
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) return resolve();
        let msg = xhr.statusText; try { msg = JSON.parse(xhr.responseText).message || msg; } catch (_) {}
        reject(new Error(msg || "HTTP " + xhr.status));
      };
      xhr.onerror = () => reject(new Error("network error"));
      xhr.send(file);
    });
  }

  function notFound() {
    setContent(`<div class="box errorbox"><h2>Oops! (404)</h2><p>This page isn't available.</p><p><a href="#home">Go back home</a></p></div>`);
  }

  // ------------------------------------------------------------ router
  async function route() {
    const parts = (location.hash.replace(/^#\/?/, "") || "home").split("/").map((p) => { try { return decodeURIComponent(p); } catch (_) { return p; } });
    const name = parts[0];
    ageFlash();
    document.querySelectorAll("#navtabs .tab").forEach((t) => t.classList.toggle("on", t.dataset.tab === name));
    const page = pages[name];
    if (!page) return notFound();
    const titles = { home: "Watch the Unknown", browse: "Videos", upload: "Upload", login: "Sign In", signup: "Sign Up", account: "My Account", subscriptions: "Subscriptions" };
    document.title = `unkn0wntube - ${titles[name] || parts[1] || "Watch the Unknown"}`;
    try {
      await page(...parts.slice(1));
      if (name === "watch") { const t = document.querySelector(".watch-title"); if (t) document.title = t.textContent + " - unkn0wntube"; }
    } catch (e) {
      console.error(e);
      setContent(`<div class="box errorbox"><h2>Something went wrong</h2><p>${esc(e.message || e)}</p><p><a href="#home">Go back home</a></p></div>`);
    }
  }

  async function start() {
    document.getElementById("searchform").onsubmit = (e) => {
      e.preventDefault();
      const q = document.getElementById("q").value.trim();
      if (q) go("#search/" + enc(q));
    };
    if (!CFG.SUPABASE_URL || !CFG.SUPABASE_ANON_KEY || !window.supabase) {
      setContent(`<div class="setup"><h2>unkn0wntube isn't connected yet</h2>
        <p>Open <code>config.js</code> and fill in your Supabase project URL and anon key. See the README for setup steps.</p></div>`);
      return;
    }
    sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY);
    const { data } = await sb.auth.getSession();
    await loadMe(data.session);
    renderUserbar();
    sb.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || event === "SIGNED_IN") setTimeout(async () => { await loadMe(session); renderUserbar(); }, 0);
    });
    window.addEventListener("hashchange", route);
    route();
  }

  start();
})();
