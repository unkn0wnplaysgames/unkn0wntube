/* HEVTUBE - static front end (GitHub Pages) backed by Supabase. */
(function () {
  "use strict";

  const CFG = window.UT_CONFIG || {};
  const MAX_MB = 50; // Supabase free plan upload limit
  const CATEGORIES = ["Gaming", "Music", "Comedy", "Animation", "Sports", "Tech", "Vlogs", "Pets", "Other"];
  // Icon set (simple line icons, coloured orange by CSS).
  const ICONS = {
    home: "M3 11l9-8 9 8 M5 10v10h5v-6h4v6h5V10",
    videos: "M3 5h18v14H3z M10 9l5 3-5 3z",
    subs: "M4 8h16v12H4z M6 5h12 M8 2h8 M10 11l4 2.5-4 2.5z",
    upload: "M12 16V4 M7 9l5-5 5 5 M4 20h16",
    user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4 21c1-4 4-6 8-6s7 2 8 6",
    heart: "M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z",
    share: "M14 4h6v6 M20 4l-9 9 M18 14v6H4V6h6",
    flag: "M5 21V4 M5 4h12l-2 4 2 4H5",
    edit: "M4 20h4L19 9l-4-4L4 16z M14 6l4 4",
    trash: "M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13",
    shield: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z",
    search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z M16 16l5 5",
    menu: "M4 6h16 M4 12h16 M4 18h16",
    star: "M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z",
    signout: "M15 4h4v16h-4 M10 8l-4 4 4 4 M6 12h10",
    fire: "M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-3 2-4 2-6 1 1 2 2 3 2 0-2-1-4 0-6z",
    clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 7v5l3 3",
    tag: "M3 12V3h9l9 9-9 9z M7.5 7.5h.01",
    eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
    gear: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M19 12h2 M3 12h2 M12 3v2 M12 19v2 M5.6 5.6L7 7 M17 17l1.4 1.4 M5.6 18.4L7 17 M17 7l1.4-1.4",
    chat: "M4 5h16v11H9l-5 4z",
    megaphone: "M3 10v4h3l7 5V5L6 10z M17 9a4 4 0 0 1 0 6",
    check: "M5 12l5 5 9-10",
    moon: "M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z",
    sun: "M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10z M12 1v2 M12 21v2 M4.2 4.2l1.4 1.4 M18.4 18.4l1.4 1.4 M1 12h2 M21 12h2 M4.2 19.8l1.4-1.4 M18.4 5.6l1.4-1.4",
    history: "M3 12a9 9 0 1 0 3-6.7 M3 4v5h5 M12 7v5l3 2",
    later: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 7v5h4",
    shuffle: "M16 3h5v5 M4 20L21 3 M21 16v5h-5 M15 15l6 6 M4 4l5 5",
    trend: "M3 17l6-6 4 4 8-8 M15 7h6v6",
    pin: "M9 3h6l-1 6 4 4H6l4-4z M12 13v8",
    reply: "M9 14L4 9l5-5 M4 9h11a5 5 0 0 1 5 5v6",
    theater: "M2 6h20v12H2z",
    keyboard: "M3 6h18v12H3z M7 10h.01 M11 10h.01 M15 10h.01 M7 14h10",
    image: "M4 5h16v14H4z M4 15l4-4 4 4 3-3 5 5 M15 9h.01",
  };
  const icon = (name, cls = "") => `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`;
  const $content = document.getElementById("content");
  const $flash = document.getElementById("flash");
  let sb = null;
  let me = null; // my profile row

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
  const isAdmin = () => !!(me && me.is_admin && !me.banned);
  const store = {
    get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (_) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} },
  };
  const laterList = () => store.get("ut_later", []);
  const inLater = (id) => laterList().includes(id);
  function toggleLater(id) {
    const l = laterList(), has = l.includes(id);
    store.set("ut_later", has ? l.filter((x) => x !== id) : [id].concat(l).slice(0, 300));
    return !has;
  }
  function addHistory(id) {
    const h = store.get("ut_history", []).filter((x) => x.id !== id);
    h.unshift({ id, at: Date.now() });
    store.set("ut_history", h.slice(0, 300));
  }
  // Escape text, then turn links and timestamps (1:23 or 1:02:03) into clickable links.
  function richText(text) {
    return esc(text).split(/(https?:\/\/[^\s<]+)/g).map((part, i) => {
      if (i % 2) return `<a href="${part}" target="_blank" rel="noopener nofollow ugc">${part}</a>`;
      return part.replace(/\b(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\b/g, (m, h, mm, ss) =>
        +ss < 60 ? `<a class="ts" data-ts="${(+h || 0) * 3600 + (+mm) * 60 + (+ss)}">${m}</a>` : m);
    }).join("");
  }
  async function fetchVideosInOrder(ids) {
    if (!ids.length) return [];
    const rows = need(await sb.from("video_list").select("*").in("id", ids.slice(0, 150)));
    const byId = Object.fromEntries(rows.map((r) => [r.id, r]));
    return ids.map((i) => byId[i]).filter(Boolean);
  }
  const isOwner = () => !!(me && me.is_owner);

  let flashAt = 0;
  function flash(msg, kind = "") { $flash.textContent = msg || ""; $flash.className = "flash " + kind; flashAt = Date.now(); }
  function ageFlash() { if (Date.now() - flashAt > 1500) $flash.textContent = ""; }
  function setContent(html) { $content.innerHTML = html; window.scrollTo(0, 0); }
  function need(res) { if (res.error) throw res.error; return res.data; }
  function go(hash) { if (location.hash === hash) route(); else location.hash = hash; }
  const on = (id, ev, fn) => { const el = document.getElementById(id); if (el) el[ev] = fn; };

  // Simple modal dialog. fields: [{name, label, type: text|textarea|checkbox|select, value, options}]
  function ask({ title, text = "", fields = [], ok = "OK", danger = false }) {
    return new Promise((resolve) => {
      const wrap = document.createElement("div");
      wrap.className = "modal-bg";
      wrap.innerHTML = `<form class="modal"><div class="box-h">${esc(title)}</div><div class="modal-body">
        ${text ? `<p>${text}</p>` : ""}
        ${fields.map((f) => f.type === "checkbox"
          ? `<label class="check"><input type="checkbox" name="${f.name}" ${f.value ? "checked" : ""}> ${esc(f.label)}</label>`
          : f.type === "select"
          ? `<label>${esc(f.label)}</label><select name="${f.name}">${f.options.map((o) => `<option ${o === f.value ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>`
          : f.type === "textarea"
          ? `<label>${esc(f.label)}</label><textarea name="${f.name}" rows="4" maxlength="${f.max || 5000}">${esc(f.value || "")}</textarea>`
          : `<label>${esc(f.label)}</label><input type="text" name="${f.name}" value="${esc(f.value || "")}" maxlength="${f.max || 300}">`).join("")}
        </div><div class="modal-foot"><button type="button" class="btn" data-cancel>Cancel</button>
        <button class="btn ${danger ? "btn-red" : "btn-upload"}">${esc(ok)}</button></div></form>`;
      document.body.appendChild(wrap);
      const form = wrap.querySelector("form");
      const done = (v) => { wrap.remove(); resolve(v); };
      wrap.querySelector("[data-cancel]").onclick = () => done(null);
      wrap.onclick = (e) => { if (e.target === wrap) done(null); };
      form.onsubmit = (e) => {
        e.preventDefault();
        const out = {};
        fields.forEach((f) => { out[f.name] = f.type === "checkbox" ? form[f.name].checked : form[f.name].value; });
        done(out);
      };
      const first = form.querySelector("input,textarea,select"); (first || form.querySelector(".btn-upload,.btn-red")).focus();
    });
  }

  // ------------------------------------------------------------ small UI bits
  function stars(rating, count) {
    let h = `<span class="stars" title="${rating ? rating.toFixed(1) : "No"} rating${count != null ? ` (${count})` : ""}">`;
    for (let i = 1; i <= 5; i++) {
      const cls = rating && rating >= i - 0.25 ? "full" : rating && rating >= i - 0.75 ? "half" : "";
      h += `<span class="star ${cls}">&#9733;</span>`;
    }
    return h + "</span>";
  }
  function avatar(p, size = "") {
    const name = p.username || "?";
    return `<a href="#user/${enc(name)}" class="avatar ${size}">` +
      (p.avatar_path ? `<img src="${esc(mediaUrl("avatars", p.avatar_path))}" alt="">` : esc(name[0].toUpperCase())) + `</a>`;
  }
  function badges(p) {
    let h = "";
    if (p.is_owner) h += ` <span class="badge b-owner">OWNER</span>`;
    else if (p.is_admin) h += ` <span class="badge b-admin">ADMIN</span>`;
    if (p.verified) h += ` <span class="verified" title="Verified channel">&#10004;</span>`;
    if (p.banned || p.uploader_banned) h += ` <span class="badge b-banned">BANNED</span>`;
    return h;
  }
  function thumb(v, size = "") {
    return `<a href="#watch/${enc(v.id)}" class="thumb ${size}">` +
      (v.thumb_path ? `<img src="${esc(mediaUrl("thumbs", v.thumb_path))}" alt="" loading="lazy">` : `<span class="nothumb">&#9654;</span>`) +
      (v.duration ? `<span class="dur">${dur(v.duration)}</span>` : "") +
      (v.featured ? `<span class="feat">FEATURED</span>` : "") + `</a>`;
  }
  const userLink = (name) => `<a href="#user/${enc(name)}">${esc(name)}</a>`;
  function videoCell(v) {
    return `<div class="vcell">${thumb(v)}<div class="vcell-info">${avatar(v, "sm")}<div class="grow">
      <div class="vtitle"><a href="#watch/${enc(v.id)}" title="${esc(v.title)}">${esc(truncate(v.title, 60))}</a></div>
      <div class="vmeta">${userLink(v.username)}${v.verified ? ` <span class="verified">&#10004;</span>` : ""}</div>
      <div class="vmeta">${commas(v.views)} views &middot; ${ago(v.created_at)}</div>${stars(v.rating)}</div></div></div>`;
  }
  function videoRow(v) {
    return `<div class="vrow">${thumb(v)}<div class="vrow-info">
      <div class="vtitle big"><a href="#watch/${enc(v.id)}">${esc(v.title)}</a></div>
      <div class="vdesc">${esc(truncate(v.description, 200))}</div>
      <div class="vmeta">Added: ${ago(v.created_at)} &nbsp; From: ${userLink(v.username)} &nbsp; Category: <a href="#browse/recent/1/${enc(v.category)}">${esc(v.category)}</a></div>
      <div class="vmeta">Views: ${commas(v.views)} &nbsp; ${stars(v.rating, v.rating_count)} &nbsp; ${v.comment_count || 0} comments</div></div></div>`;
  }
  function mini(v) {
    return `<div class="mini">${thumb(v, "sm")}<div><a href="#watch/${enc(v.id)}" class="mini-t">${esc(truncate(v.title, 40))}</a>
      <div class="vmeta">From: ${esc(v.username)}</div><div class="vmeta">${commas(v.views)} views</div></div></div>`;
  }
  const grid = (vs, cols = 4, empty = "No videos yet.") =>
    vs.length ? `<div class="grid g${cols}">${vs.map(videoCell).join("")}</div>` : `<div class="empty">${empty}</div>`;
  const box = (title, inner, extra = "", cls = "") => `<div class="box ${cls}"><div class="box-h">${title}${extra}</div>${inner}</div>`;
  const catChips = (active) => `<div class="chips"><a href="#browse" class="chip ${!active ? "on" : ""}">All</a>${CATEGORIES.map((c) =>
    `<a href="#browse/recent/1/${enc(c)}" class="chip ${active === c ? "on" : ""}">${esc(c)}</a>`).join("")}</div>`;

  function requireLogin() {
    if (me) return true;
    flash("Please sign in first.");
    sessionStorage.setItem("ut_next", location.hash);
    go("#login");
    return false;
  }
  function requireCanPost() {
    if (!requireLogin()) return false;
    if (me.banned) { flash("Your account is banned, so you can't do that.", "bad"); return false; }
    return true;
  }

  // ------------------------------------------------------------ shared actions
  async function deleteVideo(v) {
    const { error } = await sb.from("videos").delete().eq("id", v.id);
    if (error) throw error;
    await sb.storage.from("videos").remove([v.video_path]);
    if (v.thumb_path) await sb.storage.from("thumbs").remove([v.thumb_path]);
  }
  async function banFlow(user) {
    if (user.banned) {
      if (!confirm(`Unban ${user.username}?`)) return false;
      need(await sb.rpc("admin_set_ban", { target: user.id, ban: false, reason: "" }));
      flash(`${user.username} is unbanned.`, "good");
      return true;
    }
    const r = await ask({
      title: `Ban ${user.username}`, ok: "Ban user", danger: true,
      text: "Banned users can still watch, but can't upload, comment, rate, subscribe or change their profile.",
      fields: [{ name: "reason", label: "Reason (shown to them)", value: "" },
               { name: "wipe", label: "Also delete all of their videos", type: "checkbox" }],
    });
    if (!r) return false;
    need(await sb.rpc("admin_set_ban", { target: user.id, ban: true, reason: r.reason }));
    let n = 0;
    if (r.wipe) {
      const vids = need(await sb.from("videos").select("*").eq("user_id", user.id));
      for (const v of vids) { await deleteVideo(v); n++; }
    }
    flash(`${user.username} is banned.` + (r.wipe ? ` Deleted ${n} video${n === 1 ? "" : "s"}.` : ""), "good");
    return true;
  }
  async function renameFlow(user) {
    const r = await ask({ title: `Rename ${user.username}`, ok: "Rename", fields: [{ name: "name", label: "New username", value: user.username, max: 20 }] });
    if (!r) return null;
    if (!/^[A-Za-z0-9_-]{3,20}$/.test(r.name)) { flash("Usernames are 3-20 letters, numbers, _ or -.", "bad"); return null; }
    need(await sb.rpc("admin_rename", { target: user.id, new_name: r.name }));
    return r.name;
  }

  // ------------------------------------------------------------ header
  function renderUserbar() {
    const ub = document.getElementById("userbar");
    ub.innerHTML = me
      ? `<a href="#upload" class="iconbtn" title="Upload">${icon("upload")}</a>` +
        (isAdmin() ? `<a href="#admin" class="iconbtn" title="Admin Panel">${icon("shield")}</a>` : "") +
        `<div class="me-menu"><button class="me-btn" id="mebtn">${avatar(me, "sm").replace(/^<a [^>]*>/, "<span class=\"avatar sm\">").replace(/<\/a>$/, "</span>")}</button>
         <div class="me-drop" id="medrop"><div class="me-head">${avatar(me)}<div><b>${esc(me.username)}</b>${badges(me)}</div></div>
         <a href="#user/${enc(me.username)}">${icon("user")} Your channel</a>
         <a href="#account">${icon("gear")} Account settings</a>
         ${isAdmin() ? `<a href="#admin">${icon("shield")} Admin Panel</a>` : ""}
         <button id="signout">${icon("signout")} Sign out</button></div></div>`
      : `<a href="#login" class="signin-btn">${icon("user")} Sign in</a>`;
    on("signout", "onclick", async () => { await sb.auth.signOut(); me = null; renderUserbar(); renderSidebar(); go("#home"); });
    on("mebtn", "onclick", (e) => { e.stopPropagation(); document.getElementById("medrop").classList.toggle("open"); });
    renderSidebar();
    document.getElementById("banbar").innerHTML = me && me.banned
      ? `<div class="banbar">Your account has been banned${me.ban_reason ? `: <b>${esc(me.ban_reason)}</b>` : "."} You can still watch videos.</div>` : "";
  }
  function renderSidebar() {
    const link = (tab, href, ic, label) => `<a href="${href}" data-tab="${tab}" class="side-link">${icon(ic)}<span>${label}</span></a>`;
    document.getElementById("sidebar").innerHTML =
      link("home", "#home", "home", "Home") +
      link("browse", "#browse", "videos", "Videos") +
      link("trending", "#trending", "trend", "Trending") +
      link("subscriptions", "#subscriptions", "subs", "Subscriptions") +
      link("random", "#random", "shuffle", "Random video") +
      `<hr><div class="side-h">You</div>` +
      link("history", "#history", "history", "History") +
      link("later", "#later", "later", "Watch later") +
      (me ? link("user", "#user/" + enc(me.username), "user", "Your channel") +
            link("favorites", "#user/" + enc(me.username) + "/favorites", "heart", "Favorites") +
            link("upload", "#upload", "upload", "Upload") : `<div class="side-cta">Sign in to upload, rate, comment and subscribe.<a href="#login" class="signin-btn">${icon("user")} Sign in</a></div>`) +
      (isAdmin() ? link("admin", "#admin", "shield", "Admin Panel") : "") +
      `<hr><div class="side-h">Explore</div>` +
      CATEGORIES.map((c) => `<a href="#browse/recent/1/${enc(c)}" data-cat="${esc(c)}" class="side-link">${icon("tag")}<span>${esc(c)}</span></a>`).join("") +
      `<hr><div class="side-foot">HEVTUBE &copy; ${new Date().getFullYear()}</div>`;
    markSidebar();
  }
  function markSidebar() {
    const h = location.hash.replace(/^#\/?/, "") || "home";
    const parts = h.split("/").map((p) => { try { return decodeURIComponent(p); } catch (_) { return p; } });
    let tab = parts[0];
    if (tab === "browse" && parts[3]) tab = "";
    if (tab === "user" && me && parts[1] === me.username) tab = parts[2] === "favorites" ? "favorites" : "user";
    document.querySelectorAll("#sidebar [data-tab]").forEach((a) => a.classList.toggle("on", a.dataset.tab === tab));
    document.querySelectorAll("#sidebar [data-cat]").forEach((a) => a.classList.toggle("on", parts[0] === "browse" && a.dataset.cat === parts[3]));
  }

  async function loadAnnouncement() {
    const { data } = await sb.from("site_settings").select("announcement").eq("id", 1).maybeSingle();
    const a = data && data.announcement;
    document.getElementById("announce").innerHTML = a ? `<div class="announce">${icon("megaphone")} <span>${esc(a)}</span></div>` : "";
  }
  async function loadMe(session) {
    if (!session) { me = null; return; }
    const { data } = await sb.from("profiles").select("*").eq("id", session.user.id).maybeSingle();
    me = data || null;
  }

  // ------------------------------------------------------------ pages
  const pages = {};

  pages.home = async () => {
    const [recent, popular, feat, pool, vc, uc, top] = await Promise.all([
      sb.from("video_list").select("*").order("created_at", { ascending: false }).limit(12),
      sb.from("video_list").select("*").order("views", { ascending: false }).limit(6),
      sb.from("video_list").select("*").eq("featured", true).order("created_at", { ascending: false }).limit(4),
      sb.from("video_list").select("*").order("created_at", { ascending: false }).limit(60),
      sb.from("videos").select("id", { count: "exact", head: true }),
      sb.from("profiles").select("id", { count: "exact", head: true }),
      sb.from("profiles").select("*").eq("banned", false).order("created_at", { ascending: true }).limit(40),
    ]);
    const featured = need(feat).concat(shuffle(need(pool).filter((v) => !v.featured))).slice(0, 4);
    // Top channels by subscriber count
    const subs = need(await sb.from("subscriptions").select("channel_id"));
    const subCount = {}; subs.forEach((s) => subCount[s.channel_id] = (subCount[s.channel_id] || 0) + 1);
    const topCh = need(top).sort((a, b) => (subCount[b.id] || 0) - (subCount[a.id] || 0)).slice(0, 5);
    const welcome = me ? "" : `<div class="box welcome"><div class="box-h">What is HEVTUBE?</div>
      <p>HEVTUBE is a place to <b>watch</b> and <b>share</b> your videos with the world, old-school style.</p>
      <ul><li>Upload videos in seconds</li><li>Rate, favorite &amp; comment</li><li>Subscribe to channels</li></ul>
      <a href="#signup" class="btn btn-big btn-upload">Sign Up Now!</a>
      <div class="small center">Already a member? <a href="#login">Sign in</a></div></div>`;
    setContent(`<div class="cols"><div class="main">
      ${catChips()}
      ${featured.length ? box(`${icon("star", "fill")} Featured`, grid(featured), "", "featured-box") : ""}
      ${box(`${icon("clock")} Recently Added`, grid(need(recent), 4, `No videos yet! <a href="#upload">Be the first to upload one.</a>`), ` <a href="#browse" class="more">see all &raquo;</a>`)}
      </div><div class="side">${welcome}
      ${box(`${icon("fire")} Most Viewed`, need(popular).map(mini).join("") || `<div class="empty">Nothing here yet.</div>`)}
      ${box(`${icon("star")} Top Channels`, topCh.map((p) => `<div class="chan-row">${avatar(p, "sm")}<div>${userLink(p.username)}${badges(p)}<div class="vmeta">${subCount[p.id] || 0} subscribers</div></div></div>`).join("") || `<div class="empty">No channels yet.</div>`)}
      <div class="box stats"><div class="box-h">${icon("eye")} Site Stats</div><div><b>${commas(vc.count)}</b> videos</div><div><b>${commas(uc.count)}</b> members</div></div>
      </div></div>`);
  };

  pages.browse = async (sort = "recent", page = "1", category = "") => {
    page = Math.max(1, parseInt(page, 10) || 1);
    if (!CATEGORIES.includes(category)) category = "";
    let q = sb.from("video_list").select("*");
    if (category) q = q.eq("category", category);
    if (sort === "views") q = q.order("views", { ascending: false });
    else if (sort === "rated") q = q.order("rating", { ascending: false, nullsFirst: false }).order("rating_count", { ascending: false });
    else if (sort === "discussed") q = q.order("comment_count", { ascending: false });
    else { sort = "recent"; q = q.order("created_at", { ascending: false }); }
    const rows = need(await q.range((page - 1) * 20, page * 20));
    const cat = category ? "/" + enc(category) : "";
    const s = (k, label) => `<a href="#browse/${k}/1${cat}" class="${sort === k ? "on" : ""}">${label}</a>`;
    setContent(catChips(category) + box(category ? esc(category) + " Videos" : "All Videos", grid(rows.slice(0, 20), 5, "No videos here yet.") +
      `<div class="pager">${page > 1 ? `<a href="#browse/${sort}/${page - 1}${cat}" class="btn">&laquo; Previous</a>` : ""}<b>Page ${page}</b>${rows.length > 20 ? `<a href="#browse/${sort}/${page + 1}${cat}" class="btn">Next &raquo;</a>` : ""}</div>`,
      `<span class="sorts">${s("recent", "Most Recent")} | ${s("views", "Most Viewed")} | ${s("rated", "Top Rated")} | ${s("discussed", "Most Discussed")}</span>`));
  };

  pages.search = async (term = "") => {
    term = term.trim();
    document.getElementById("q").value = term;
    let rows = [], users = [];
    const safe = term.replace(/[,()%*\\"]/g, " ").trim();
    if (safe) {
      const like = `%${safe}%`;
      users = need(await sb.from("profiles").select("*").ilike("username", like).limit(8));
      let filter = `title.ilike.${like},description.ilike.${like},tags.ilike.${like},category.ilike.${like}`;
      if (users.length) filter += `,user_id.in.(${users.map((u) => u.id).join(",")})`;
      rows = need(await sb.from("video_list").select("*").or(filter).order("views", { ascending: false }).limit(50));
    }
    setContent((users.length ? box("Channels", `<div class="chan-list">${users.map((p) => `<div class="chan-row">${avatar(p, "sm")}<div>${userLink(p.username)}${badges(p)}</div></div>`).join("")}</div>`) : "") +
      box(`Search results for <i>${esc(term)}</i>`,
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
    addHistory(id);
    const [comments, related, subsC, upC, mine, sub, fav, favC, uploader] = await Promise.all([
      sb.from("comments").select("*, profiles(username, avatar_path, is_owner, is_admin, verified, banned)").eq("video_id", id).order("created_at", { ascending: false }).limit(200),
      sb.from("video_list").select("*").neq("id", id).order("created_at", { ascending: false }).limit(40),
      sb.from("subscriptions").select("channel_id", { count: "exact", head: true }).eq("channel_id", v.user_id),
      sb.from("videos").select("id", { count: "exact", head: true }).eq("user_id", v.user_id),
      me ? sb.from("ratings").select("stars").eq("video_id", id).eq("user_id", me.id).maybeSingle() : { data: null },
      me ? sb.from("subscriptions").select("channel_id").eq("subscriber_id", me.id).eq("channel_id", v.user_id).maybeSingle() : { data: null },
      me ? sb.from("favorites").select("video_id").eq("user_id", me.id).eq("video_id", id).maybeSingle() : { data: null },
      sb.from("favorites").select("video_id", { count: "exact", head: true }).eq("video_id", id),
      sb.from("profiles").select("*").eq("id", v.user_id).maybeSingle(),
    ]);
    const cs = need(comments), rel = need(related), up = need(uploader) || { username: v.username };
    const relSorted = rel.filter((r) => r.user_id === v.user_id).concat(shuffle(rel.filter((r) => r.user_id !== v.user_id))).slice(0, 10);
    const myRating = mine.data ? mine.data.stars : 0;
    const subscribed = !!sub.data, faved = !!fav.data;
    const mineVid = me && me.id === v.user_id;
    const rateHtml = me
      ? `<span class="rate-form"><span class="label">Rate:</span>` + [1, 2, 3, 4, 5].map((i) =>
          `<button data-rate="${i}" class="star-btn ${myRating >= i ? "full" : ""}" title="${i} star${i > 1 ? "s" : ""}">&#9733;</button>`).join("") + `</span>`
      : `<span class="label"><a href="#login" data-next>Sign in</a> to rate</span>`;
    const commentForm = me && !me.banned
      ? `<form class="comment-form" id="cform">${avatar(me, "sm")}<div class="grow"><textarea name="body" maxlength="500" rows="3" placeholder="Leave a comment..." required></textarea><button class="btn">Post Comment</button></div></form>`
      : me ? "" : `<div class="small"><a href="#login" data-next>Sign in</a> or <a href="#signup">Sign up</a> to post a comment.</div>`;
    const canPost = me && !me.banned;
    const tops = cs.filter((c) => !c.parent_id);
    const repliesOf = (cid) => cs.filter((c) => c.parent_id === cid).sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
    if (v.pinned_comment) tops.sort((a, b) => (b.id === v.pinned_comment) - (a.id === v.pinned_comment));
    const renderComment = (c, isReply) => {
      const p = c.profiles || { username: "?" };
      const pinned = !isReply && c.id === v.pinned_comment;
      const acts = [];
      if (!isReply && canPost) acts.push(`<button data-reply="${c.id}">${icon("reply")} Reply</button>`);
      if (!isReply && mineVid) acts.push(`<button data-pin="${c.id}">${icon("pin")} ${pinned ? "Unpin" : "Pin"}</button>`);
      if (me && (me.id === c.user_id || mineVid || isAdmin())) acts.push(`<button data-delc="${c.id}">${icon("trash")} Remove</button>`);
      const reps = isReply ? "" : repliesOf(c.id);
      return `<div class="comment ${pinned ? "pinned" : ""}">${avatar(p, isReply ? "xs" : "sm")}<div class="grow">
        ${pinned ? `<div class="pin-label">${icon("pin")} Pinned by ${esc(v.username)}</div>` : ""}
        <div class="c-head"><a href="#user/${enc(p.username)}"><b>${esc(p.username)}</b></a>${badges(p)} <span class="vmeta">(${ago(c.created_at)})</span></div>
        <div class="c-body">${richText(c.body)}</div>
        ${acts.length ? `<div class="c-actions">${acts.join("")}</div>` : ""}
        <div class="reply-slot" id="rs-${c.id}"></div>
        ${reps && reps.length ? `<div class="replies">${reps.map((r) => renderComment(r, true)).join("")}</div>` : ""}</div></div>`;
    };
    const commentsHtml = tops.map((c) => renderComment(c, false)).join("");
    const autoplayOn = store.get("ut_autoplay", true);
    const later = inLater(id);
    const tags = v.tags ? `<div class="tags">Tags: ${v.tags.replace(/,/g, " ").split(/\s+/).filter(Boolean).map((t) => `<a href="#search/${enc(t)}">${esc(t)}</a>`).join(" ")}</div>` : "";
    const subBtn = !mineVid ? `<button class="btn ${subscribed ? "" : "btn-sub"}" id="subbtn">${subscribed ? "Unsubscribe" : "Subscribe"}</button>` : "";
    const adminTools = isAdmin() ? `<div class="box admin-tools"><div class="box-h">${icon("shield")} Admin Tools</div>
        <button class="btn" id="a-feat">${v.featured ? "Unfeature" : "Feature on homepage"}</button>
        <button class="btn btn-red" id="a-del">Remove video</button>
        ${!mineVid && !up.is_owner ? `<button class="btn btn-red" id="a-ban">${up.banned ? "Unban" : "Ban"} ${esc(v.username)}</button>` : ""}</div>` : "";

    setContent(`<div class="cols watch-layout"><div class="main watch-main"><h1 class="watch-title">${esc(v.title)}</h1>
        <div class="player"><video id="player" controls autoplay preload="metadata" ${v.thumb_path ? `poster="${esc(mediaUrl("thumbs", v.thumb_path))}"` : ""} src="${esc(mediaUrl("videos", v.video_path))}">Your browser can't play this video.</video></div>
        <div class="player-tools">
          <button class="tbtn" id="theaterbtn" title="Theater mode (t)">${icon("theater")} ${document.body.classList.contains("theater") ? "Default view" : "Theater mode"}</button>
          <label class="switch" title="Play the next video automatically"><input type="checkbox" id="autoplay" ${autoplayOn ? "checked" : ""}> Autoplay</label>
          <label class="switch">Speed <select id="speed" class="tbtn">${[0.5, 0.75, 1, 1.25, 1.5, 2].map((r) => `<option value="${r}" ${r === store.get("ut_speed", 1) ? "selected" : ""}>${r}x</option>`).join("")}</select></label>
          <button class="tbtn" id="keysbtn" title="Keyboard shortcuts">${icon("keyboard")} Shortcuts</button>
        </div>
        <div class="actions box">
          <div class="rate">${rateHtml}<div class="small">${stars(v.rating)} ${v.rating_count} rating${v.rating_count === 1 ? "" : "s"}</div></div>
          <div class="views">${icon("eye")} ${commas(v.views)} <span class="small">views</span></div>
        </div>
        <div class="action-bar">
          <button class="tbtn ${faved ? "on" : ""}" id="favbtn">${icon("heart", faved ? "fill" : "")} ${faved ? "Favorited" : "Favorite"} <span class="small">(${favC.count || 0})</span></button>
          <button class="tbtn ${later ? "on" : ""}" id="laterbtn">${icon("later")} ${later ? "Saved" : "Watch later"}</button>
          <button class="tbtn" id="sharebtn">${icon("share")} Share</button>
          ${!mineVid ? `<button class="tbtn" id="reportbtn">${icon("flag")} Report</button>` : ""}
          ${mineVid ? `<button class="tbtn" id="editbtn">${icon("edit")} Edit</button>` : ""}
          ${mineVid ? `<button class="tbtn" id="delbtn">${icon("trash")} Delete</button>` : ""}
        </div>
        <div class="box" id="comments"><div class="box-h">${icon("chat")} Comments (${cs.length})</div>${commentForm}${commentsHtml || `<div class="empty">No comments yet. Be the first!</div>`}</div>
      </div><div class="side">
        <div class="box uploader">
          <div class="up-head">${avatar(up)}<div>From: <a href="#user/${enc(v.username)}"><b>${esc(v.username)}</b></a>${badges(up)}<br>
          <span class="vmeta">${upC.count || 0} videos &middot; ${subsC.count || 0} subscribers</span></div></div>
          ${subBtn}
          <div class="added">Added: ${fmtDate(v.created_at)} &middot; <a href="#browse/recent/1/${enc(v.category)}">${esc(v.category)}</a></div>
          <div class="desc">${v.description ? richText(v.description) : "No description."}</div>${tags}
          <div class="urlbox">URL <input readonly value="${esc(location.href)}" onclick="this.select()"></div>
        </div>
        ${adminTools}
        ${box("Up next", relSorted.map(mini).join("") || `<div class="empty">No other videos yet.</div>`)}
      </div></div>`);

    const reload = () => route();
    $content.querySelectorAll("[data-next]").forEach((a) => a.addEventListener("click", () => sessionStorage.setItem("ut_next", location.hash)));
    $content.querySelectorAll("[data-rate]").forEach((b) => b.onclick = async () => {
      if (!requireCanPost()) return;
      const { error } = await sb.from("ratings").upsert({ video_id: id, user_id: me.id, stars: +b.dataset.rate });
      flash(error ? "Couldn't save rating: " + error.message : "Thanks for rating!", error ? "bad" : "good"); if (!error) reload();
    });
    on("cform", "onsubmit", async (e) => {
      e.preventDefault();
      const body = e.target.body.value.trim(); if (!body) return;
      const { error } = await sb.from("comments").insert({ video_id: id, body });
      if (error) flash("Couldn't post comment: " + error.message, "bad"); else reload();
    });
    $content.querySelectorAll("[data-delc]").forEach((b) => b.onclick = async () => {
      if (!confirm("Remove this comment?")) return;
      const { error } = await sb.from("comments").delete().eq("id", b.dataset.delc);
      if (error) flash(error.message, "bad"); else reload();
    });
    $content.querySelectorAll("[data-reply]").forEach((b) => b.onclick = () => {
      const slot = document.getElementById("rs-" + b.dataset.reply);
      if (slot.innerHTML) { slot.innerHTML = ""; return; }
      slot.innerHTML = `<form class="reply-form"><textarea name="body" rows="2" maxlength="500" placeholder="Write a reply..." required></textarea><button class="btn btn-upload btn-s">Reply</button></form>`;
      const form = slot.querySelector("form"); form.body.focus();
      form.onsubmit = async (e) => {
        e.preventDefault();
        const body = form.body.value.trim(); if (!body) return;
        const { error } = await sb.from("comments").insert({ video_id: id, body, parent_id: +b.dataset.reply });
        if (error) flash("Couldn't post reply: " + error.message, "bad"); else reload();
      };
    });
    $content.querySelectorAll("[data-pin]").forEach((b) => b.onclick = async () => {
      const cid = +b.dataset.pin;
      const { error } = await sb.from("videos").update({ pinned_comment: v.pinned_comment === cid ? null : cid }).eq("id", id);
      if (error) flash(error.message, "bad"); else reload();
    });
    // player extras
    const player = document.getElementById("player");
    player.playbackRate = store.get("ut_speed", 1);
    $content.querySelectorAll(".ts").forEach((a) => a.onclick = () => {
      player.currentTime = +a.dataset.ts; player.play(); window.scrollTo({ top: 0, behavior: "smooth" });
    });
    on("speed", "onchange", (e) => { player.playbackRate = +e.target.value; store.set("ut_speed", +e.target.value); });
    on("autoplay", "onchange", (e) => store.set("ut_autoplay", e.target.checked));
    on("theaterbtn", "onclick", toggleTheater);
    on("keysbtn", "onclick", showShortcuts);
    on("laterbtn", "onclick", () => { const now = toggleLater(id); flash(now ? "Saved to Watch later." : "Removed from Watch later.", "good"); reload(); });
    const next = relSorted[0];
    player.onended = () => {
      if (!next || !document.getElementById("autoplay").checked) return;
      let n = 5;
      const toast = document.createElement("div");
      toast.className = "upnext-toast";
      toast.innerHTML = `${thumb(next)}<div class="grow"><div class="small">Up next in <span class="count">${n}</span></div><b>${esc(truncate(next.title, 50))}</b>
        <div style="margin-top:6px"><button class="btn btn-s" data-x>Cancel</button> <button class="btn btn-s btn-upload" data-go>Play now</button></div></div>`;
      document.body.appendChild(toast);
      const stop = () => { clearInterval(timer); toast.remove(); window.removeEventListener("hashchange", stop); };
      const timer = setInterval(() => { n--; toast.querySelector(".count").textContent = n; if (n <= 0) { stop(); go("#watch/" + enc(next.id)); } }, 1000);
      toast.querySelector("[data-x]").onclick = stop;
      toast.querySelector("[data-go]").onclick = () => { stop(); go("#watch/" + enc(next.id)); };
      window.addEventListener("hashchange", stop);
    };
    on("subbtn", "onclick", () => toggleSub(v.user_id, subscribed));
    on("favbtn", "onclick", async () => {
      if (!requireCanPost()) return;
      const res = faved ? await sb.from("favorites").delete().eq("user_id", me.id).eq("video_id", id)
                        : await sb.from("favorites").insert({ user_id: me.id, video_id: id });
      if (res.error) flash(res.error.message, "bad"); else reload();
    });
    on("sharebtn", "onclick", async () => {
      try { await navigator.clipboard.writeText(location.href); flash("Link copied to clipboard!", "good"); }
      catch (_) { prompt("Copy this link:", location.href); }
    });
    on("reportbtn", "onclick", async () => {
      if (!requireCanPost()) return;
      const r = await ask({ title: "Report this video", ok: "Send report", danger: true,
        fields: [{ name: "why", label: "What's wrong?", type: "select", value: "Spam or scam",
                   options: ["Spam or scam", "Sexual content", "Violent or gross", "Hate or harassment", "Stolen / copyright", "Other"] },
                 { name: "more", label: "Details (optional)", type: "textarea", max: 250 }] });
      if (!r) return;
      const { error } = await sb.from("reports").insert({ video_id: id, reason: (r.why + (r.more ? ": " + r.more.trim() : "")).slice(0, 300) });
      flash(error ? "Couldn't send report: " + error.message : "Thanks, the admins will take a look.", error ? "bad" : "good");
    });
    on("editbtn", "onclick", async () => {
      const r = await ask({ title: "Edit video", ok: "Save", fields: [
        { name: "title", label: "Title", value: v.title, max: 100 },
        { name: "description", label: "Description", type: "textarea", value: v.description },
        { name: "tags", label: "Tags", value: v.tags, max: 200 },
        { name: "category", label: "Category", type: "select", value: v.category, options: CATEGORIES }] });
      if (!r) return;
      const { error } = await sb.from("videos").update({ title: r.title.trim().slice(0, 100) || v.title, description: r.description.trim(), tags: r.tags.trim(), category: r.category }).eq("id", id);
      flash(error ? error.message : "Video updated.", error ? "bad" : "good"); if (!error) reload();
    });
    const del = async () => {
      if (!confirm("Delete this video forever?")) return;
      try { await deleteVideo(v); flash("Video deleted.", "good"); go("#user/" + enc(v.username)); }
      catch (e) { flash("Couldn't delete: " + e.message, "bad"); }
    };
    on("delbtn", "onclick", del);
    on("a-del", "onclick", del);
    on("a-feat", "onclick", async () => {
      const { error } = await sb.rpc("admin_set_featured", { vid: id, on_: !v.featured });
      flash(error ? error.message : v.featured ? "Removed from featured." : "Featured on the homepage!", error ? "bad" : "good"); if (!error) reload();
    });
    on("a-ban", "onclick", async () => { try { if (await banFlow(up)) reload(); } catch (e) { flash(e.message, "bad"); } });
  };

  async function toggleSub(channelId, subscribed) {
    if (!requireCanPost()) return;
    const res = subscribed
      ? await sb.from("subscriptions").delete().eq("subscriber_id", me.id).eq("channel_id", channelId)
      : await sb.from("subscriptions").insert({ subscriber_id: me.id, channel_id: channelId });
    if (res.error) flash(res.error.message, "bad"); else route();
  }

  pages.user = async (name = "", tab = "videos") => {
    const user = need(await sb.from("profiles").select("*").eq("username", name).maybeSingle());
    if (!user) return notFound();
    const [vids, subsC, sub, favs] = await Promise.all([
      sb.from("video_list").select("*").eq("user_id", user.id).order("created_at", { ascending: false }),
      sb.from("subscriptions").select("channel_id", { count: "exact", head: true }).eq("channel_id", user.id),
      me ? sb.from("subscriptions").select("channel_id").eq("subscriber_id", me.id).eq("channel_id", user.id).maybeSingle() : { data: null },
      sb.from("favorites").select("video_id").eq("user_id", user.id).order("created_at", { ascending: false }).limit(60),
    ]);
    const vs = need(vids);
    const favIds = need(favs).map((f) => f.video_id);
    const favVids = tab === "favorites" && favIds.length ? need(await sb.from("video_list").select("*").in("id", favIds)) : [];
    const total = vs.reduce((a, v) => a + v.views, 0);
    const subscribed = !!sub.data;
    const self = me && me.id === user.id;
    const btn = self ? `<a href="#account" class="btn">Edit Channel</a>`
      : `<button class="btn ${subscribed ? "" : "btn-sub"}" id="subbtn">${subscribed ? "Unsubscribe" : "Subscribe"}</button>`;
    let adminBox = "";
    if (isAdmin() && !self && !user.is_owner) {
      adminBox = box(`${icon("shield")} Admin Tools`, `<div class="admin-tools">
        <button class="btn btn-red" id="a-ban">${user.banned ? "Unban" : "Ban"} user</button>
        <button class="btn" id="a-ver">${user.verified ? "Remove verified" : "Verify channel"}</button>
        <button class="btn" id="a-ren">Rename</button>
        ${isOwner() && !user.banned ? `<button class="btn" id="a-adm">${user.is_admin ? "Remove admin" : "Make admin"}</button>` : ""}</div>
        ${user.banned ? `<div class="small">Ban reason: ${esc(user.ban_reason || "none given")}</div>` : ""}`);
    }
    const shown = tab === "favorites" ? favVids : vs;
    const bannerStyle = user.banner_path ? ` style="--banner:url('${esc(mediaUrl("avatars", user.banner_path))}')"` : "";
    setContent(`<div class="channel-banner ${user.banner_path ? "has-img" : ""}"${bannerStyle}>${avatar(user, "big")}
      <div class="grow"><h1>${esc(user.username)}${badges(user)}</h1>
      <div class="vmeta">Joined ${fmtDate(user.created_at)} &middot; ${vs.length} videos &middot; ${commas(total)} video views &middot; ${subsC.count || 0} subscribers</div></div>${btn}</div>
      <div class="cols"><div class="side">${box("About " + esc(user.username), `<div class="desc">${esc(user.about || "This user has not written anything yet.")}</div>`)}${adminBox}</div>
      <div class="main"><div class="subtabs"><a href="#user/${enc(user.username)}" class="${tab !== "favorites" ? "on" : ""}">Uploads (${vs.length})</a><a href="#user/${enc(user.username)}/favorites" class="${tab === "favorites" ? "on" : ""}">Favorites (${favIds.length})</a></div>
      ${box(tab === "favorites" ? "Favorite Videos" : "Uploaded Videos", grid(shown, 4, tab === "favorites" ? "No favorites yet." : "No videos uploaded yet."))}</div></div>`);
    on("subbtn", "onclick", () => toggleSub(user.id, subscribed));
    const wrap = (fn) => async () => { try { await fn(); route(); } catch (e) { flash(e.message, "bad"); } };
    on("a-ban", "onclick", async () => { try { if (await banFlow(user)) route(); } catch (e) { flash(e.message, "bad"); } });
    on("a-ver", "onclick", wrap(async () => need(await sb.rpc("admin_set_verified", { target: user.id, on_: !user.verified }))));
    on("a-adm", "onclick", wrap(async () => {
      if (!confirm(user.is_admin ? `Take admin away from ${user.username}?` : `Make ${user.username} an admin? They'll be able to ban users and remove videos.`)) return;
      need(await sb.rpc("admin_set_admin", { target: user.id, make_admin: !user.is_admin }));
    }));
    on("a-ren", "onclick", async () => {
      try { const n = await renameFlow(user); if (n) go("#user/" + enc(n)); } catch (e) { flash(e.message, "bad"); }
    });
  };

  pages.subscriptions = async () => {
    if (!requireLogin()) return;
    const subs = need(await sb.from("subscriptions").select("channel_id, profiles!subscriptions_channel_id_fkey(*)").eq("subscriber_id", me.id));
    const ids = subs.map((s) => s.channel_id);
    const vids = ids.length ? need(await sb.from("video_list").select("*").in("user_id", ids).order("created_at", { ascending: false }).limit(50)) : [];
    setContent(`<div class="cols"><div class="side">${box("My Subscriptions",
      subs.map((s) => `<div class="chan-row">${avatar(s.profiles, "sm")}<div>${userLink(s.profiles.username)}${badges(s.profiles)}</div></div>`).join("") || `<div class="empty">You're not subscribed to anyone yet.</div>`)}</div>
      <div class="main">${box("New Videos From Your Subscriptions", grid(vids, 4, "Nothing yet. Subscribe to some channels!"))}</div></div>`);
  };

  pages.account = async () => {
    if (!requireLogin()) return;
    setContent(`<div class="box form-box wide"><div class="box-h">My Account &mdash; ${esc(me.username)}${badges(me)}</div>
      <form id="acc">
      <label>Channel Banner</label>
      <div class="banner-edit">${me.banner_path ? `<img src="${esc(mediaUrl("avatars", me.banner_path))}" alt="">` : ""}<input type="file" name="banner" accept="image/png,image/jpeg,image/webp"><div class="small">Wide images work best. It's cropped to 1280&times;256.</div></div>
      <label>Profile Picture</label>
      <div class="avatar-edit">${avatar(me, "big")}<div><input type="file" name="pic" accept="image/png,image/jpeg,image/webp,image/gif"><div class="small">Square images look best. It's resized to 160&times;160.</div></div></div>
      <label>About Me / Channel Description</label><textarea name="about" rows="5" maxlength="1000">${esc(me.about)}</textarea>
      <fieldset><legend>Change Password (optional)</legend><label>New Password</label><input type="password" name="pw" minlength="6"></fieldset>
      <div class="err" id="err"></div><button class="btn btn-big btn-upload">Save Changes</button></form>
      <p><a href="#user/${enc(me.username)}">View my channel &raquo;</a></p></div>`);
    const f = document.getElementById("acc");
    f.onsubmit = async (e) => {
      e.preventDefault();
      const err = document.getElementById("err"); err.textContent = "";
      try {
        if (me.banned) throw new Error("Banned accounts can't change their profile.");
        const upd = { about: f.about.value.trim() };
        const ban = f.banner.files[0];
        if (ban) {
          const blob = await resizeImage(ban, 1280, 256);
          const path = `${me.id}/banner_${Date.now()}.jpg`;
          need(await sb.storage.from("avatars").upload(path, blob, { contentType: "image/jpeg" }));
          if (me.banner_path) sb.storage.from("avatars").remove([me.banner_path]);
          upd.banner_path = path;
        }
        const pic = f.pic.files[0];
        if (pic) {
          const blob = await resizeImage(pic, 160);
          const path = `${me.id}/avatar_${Date.now()}.jpg`;
          need(await sb.storage.from("avatars").upload(path, blob, { contentType: "image/jpeg" }));
          if (me.avatar_path) sb.storage.from("avatars").remove([me.avatar_path]);
          upd.avatar_path = path;
        }
        need(await sb.from("profiles").update(upd).eq("id", me.id));
        if (f.pw.value) {
          const p = await sb.auth.updateUser({ password: f.pw.value });
          if (p.error) throw new Error("Password not changed: " + p.error.message);
        }
        Object.assign(me, upd); renderUserbar();
        flash("Account saved.", "good"); route();
      } catch (ex) { err.textContent = ex.message || ex; }
    };
  };

  function resizeImage(file, w, h = w) {
    return new Promise((resolve, reject) => {
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => {
        const c = document.createElement("canvas"); c.width = w; c.height = h;
        const scale = Math.max(w / img.width, h / img.height), sw = w / scale, sh = h / scale;
        c.getContext("2d").drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 0, 0, w, h);
        URL.revokeObjectURL(url);
        c.toBlob((b) => b ? resolve(b) : reject(new Error("Couldn't read that image")), "image/jpeg", 0.88);
      };
      img.onerror = () => reject(new Error("Couldn't read that image"));
      img.src = url;
    });
  }

  pages.signup = async () => {
    setContent(`<div class="box form-box"><div class="box-h">Create Your HEVTUBE Account</div>
      <form id="sf"><label>Username</label><input type="text" name="username" maxlength="20" required autofocus>
      <label>Email</label><input type="text" name="email" required>
      <label>Password</label><input type="password" name="password" minlength="6" required>
      <label>Confirm Password</label><input type="password" name="confirm" minlength="6" required>
      <div class="err" id="err"></div><button class="btn btn-big btn-upload">Sign Up</button></form>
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
      flash(`Welcome to HEVTUBE, ${username}!`, "good");
      go("#home");
    };
  };

  pages.login = async () => {
    setContent(`<div class="box form-box"><div class="box-h">Sign In to HEVTUBE</div>
      <form id="lf"><label>Email</label><input type="text" name="email" required autofocus>
      <label>Password</label><input type="password" name="password" required>
      <div class="err" id="err"></div><button class="btn btn-big btn-upload">Sign In</button></form>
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
    if (!requireCanPost()) return;
    setContent(`<div class="box form-box wide"><div class="box-h">${icon("upload")} Upload a video</div>
      <form id="uf"><label>Video File <span class="small">(max ${MAX_MB} MB &middot; mp4, webm, ogg, mov)</span></label>
      <div class="dropzone" id="drop"><input type="file" name="video" accept="video/mp4,video/webm,video/ogg,video/quicktime,.mp4,.webm,.ogv,.mov,.m4v" required>
      <div class="drop-hint">Drag a video here, or click to choose one</div></div>
      <div class="upload-preview" id="prev"></div>
      <label>Title</label><input type="text" name="title" maxlength="100" required>
      <label>Description</label><textarea name="description" rows="5" maxlength="5000"></textarea>
      <div class="two"><div><label>Category</label><select name="category">${CATEGORIES.map((c) => `<option ${c === "Other" ? "selected" : ""}>${c}</option>`).join("")}</select></div>
      <div><label>Tags <span class="small">(separate with spaces)</span></label><input type="text" name="tags" maxlength="200"></div></div>
      <label>Custom Thumbnail <span class="small">(optional, we'll grab one from the video otherwise)</span></label>
      <input type="file" name="thumb" accept="image/jpeg,image/png,image/webp,image/gif">
      <div class="progress" id="prog" hidden><div id="bar"></div><span id="pct">0%</span></div>
      <div class="err" id="err"></div><button class="btn btn-big btn-upload" id="upbtn">Upload Video</button>
      <p class="small">Only upload videos you made or have the right to share. Videos that break the rules will be removed.</p></form></div>`);
    const f = document.getElementById("uf"), err = document.getElementById("err"), drop = document.getElementById("drop");
    ["dragenter", "dragover"].forEach((ev) => drop.addEventListener(ev, () => drop.classList.add("over")));
    ["dragleave", "drop"].forEach((ev) => drop.addEventListener(ev, () => drop.classList.remove("over")));
    let probe = null;
    f.video.onchange = async () => {
      err.textContent = ""; probe = null; document.getElementById("prev").innerHTML = "";
      const file = f.video.files[0]; if (!file) return;
      drop.querySelector(".drop-hint").textContent = file.name;
      if (file.size > MAX_MB * 1024 * 1024) { err.textContent = `That file is ${(file.size / 1048576).toFixed(1)} MB. The limit is ${MAX_MB} MB.`; return; }
      if (!f.title.value) f.title.value = file.name.replace(/\.[^.]+$/, "").slice(0, 100);
      try {
        probe = await probeVideo(file);
        if (probe.thumbBlob) document.getElementById("prev").innerHTML = `<img src="${URL.createObjectURL(probe.thumbBlob)}"><span class="small">Length: ${dur(probe.duration)} &middot; ${(file.size / 1048576).toFixed(1)} MB</span>`;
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
        let thumbPath = null; const tb = f.thumb.files[0] || probe.thumbBlob;
        if (tb) {
          const te = tb.type === "image/png" ? "png" : tb.type === "image/webp" ? "webp" : tb.type === "image/gif" ? "gif" : "jpg";
          thumbPath = `${me.id}/${stamp}.${te}`;
          const tr = await sb.storage.from("thumbs").upload(thumbPath, tb, { contentType: tb.type || "image/jpeg" });
          if (tr.error) thumbPath = null;
        }
        const row = need(await sb.from("videos").insert({
          title: f.title.value.trim().slice(0, 100) || "Untitled",
          description: f.description.value.trim().slice(0, 5000),
          tags: f.tags.value.trim().slice(0, 200), category: f.category.value,
          video_path: videoPath, thumb_path: thumbPath, duration: Math.floor(probe.duration || 0),
        }).select("id").single());
        flash("Your video was uploaded!", "good");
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

  // ------------------------------------------------------------ history / watch later / trending / random
  pages.history = async () => {
    const h = store.get("ut_history", []);
    const vids = await fetchVideosInOrder(h.map((x) => x.id));
    const when = Object.fromEntries(h.map((x) => [x.id, x.at]));
    setContent(`<h1 class="page-title list-head">${icon("history")} Watch history ${h.length ? `<button class="btn" id="clearh">${icon("trash")} Clear history</button>` : ""}</h1>
      ${box(`${vids.length} video${vids.length === 1 ? "" : "s"} <span class="small">&nbsp;saved in this browser only</span>`,
        vids.map((v) => videoRow(v).replace('<div class="vrow-info">', `<div class="vrow-info"><div class="small">Watched ${ago(when[v.id])}</div>`)
          .replace(/<\/div><\/div>$/, `</div><button class="btn btn-s rm" data-rmh="${esc(v.id)}">Remove</button></div>`)).join("") || `<div class="empty">${icon("history")} Videos you watch will show up here.</div>`)}`);
    on("clearh", "onclick", () => { if (confirm("Clear your whole watch history?")) { store.set("ut_history", []); route(); } });
    $content.querySelectorAll("[data-rmh]").forEach((b) => b.onclick = () => { store.set("ut_history", store.get("ut_history", []).filter((x) => x.id !== b.dataset.rmh)); route(); });
  };

  pages.later = async () => {
    const ids = laterList();
    const vids = await fetchVideosInOrder(ids);
    setContent(`<h1 class="page-title list-head">${icon("later")} Watch later ${vids.length ? `<a class="btn btn-upload" href="#watch/${enc(vids[0].id)}">${icon("videos")} Play first</a>` : ""}</h1>
      ${box(`${vids.length} video${vids.length === 1 ? "" : "s"} <span class="small">&nbsp;saved in this browser only</span>`,
        vids.map((v) => videoRow(v).replace(/<\/div><\/div>$/, `</div><button class="btn btn-s rm" data-rml="${esc(v.id)}">Remove</button></div>`)).join("")
        || `<div class="empty">${icon("later")} Press "Watch later" under any video to save it here.</div>`)}`);
    $content.querySelectorAll("[data-rml]").forEach((b) => b.onclick = () => { toggleLater(b.dataset.rml); route(); });
  };

  pages.trending = async () => {
    const week = new Date(Date.now() - 7 * 86400000).toISOString();
    let rows = need(await sb.from("video_list").select("*").gte("created_at", week).order("views", { ascending: false }).limit(30));
    if (rows.length < 6) rows = need(await sb.from("video_list").select("*").order("views", { ascending: false }).limit(30));
    // Score: views per hour since upload, with a little help for ratings and comments.
    const score = (v) => (v.views + 3 * (v.comment_count || 0) + 2 * (v.rating_count || 0) * (v.rating || 0)) / Math.pow((Date.now() - new Date(v.created_at)) / 3600000 + 2, 0.8);
    rows.sort((a, b) => score(b) - score(a));
    setContent(`<h1 class="page-title">${icon("trend")} Trending</h1>` + box(`What people are watching this week`,
      rows.map((v, i) => `<div class="trend-row"><div class="trend-n">#${i + 1}</div>${videoRow(v)}</div>`).join("") || `<div class="empty">Nothing trending yet.</div>`));
  };

  pages.random = async () => {
    const { count } = await sb.from("videos").select("id", { count: "exact", head: true });
    if (!count) return setContent(box("Random video", `<div class="empty">No videos yet.</div>`));
    const r = Math.floor(Math.random() * count);
    const pick = need(await sb.from("videos").select("id").order("created_at").range(r, r));
    const v = pick[0] || need(await sb.from("videos").select("id").limit(1))[0];
    location.replace("#watch/" + enc(v.id));
  };

  function toggleTheater() {
    document.body.classList.toggle("theater");
    store.set("ut_theater", document.body.classList.contains("theater"));
    const b = document.getElementById("theaterbtn");
    if (b) b.innerHTML = `${icon("theater")} ${document.body.classList.contains("theater") ? "Default view" : "Theater mode"}`;
  }
  function showShortcuts() {
    const k = (key, what) => `<span class="kbd">${key}</span><span>${what}</span>`;
    ask({ title: "Keyboard shortcuts", ok: "Got it", text: `<div class="shortcuts">
      ${k("K / Space", "Play or pause")}${k("J", "Back 10 seconds")}${k("L", "Forward 10 seconds")}${k("&larr; / &rarr;", "Back / forward 5 seconds")}
      ${k("&uarr; / &darr;", "Volume up / down")}${k("M", "Mute")}${k("F", "Fullscreen")}${k("T", "Theater mode")}${k("0-9", "Jump to 0%-90%")}
      ${k("N", "Next video")}${k("/", "Search")}</div>` });
  }
  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = (e.target.tagName || "").toLowerCase();
    if (["input", "textarea", "select"].includes(tag) || e.target.isContentEditable || document.querySelector(".modal-bg")) return;
    if (e.key === "/") { e.preventDefault(); document.getElementById("q").focus(); return; }
    const p = document.getElementById("player");
    if (!p) return;
    const k = e.key.toLowerCase();
    const acts = {
      " ": () => (p.paused ? p.play() : p.pause()), k: () => (p.paused ? p.play() : p.pause()),
      j: () => (p.currentTime -= 10), l: () => (p.currentTime += 10),
      arrowleft: () => (p.currentTime -= 5), arrowright: () => (p.currentTime += 5),
      arrowup: () => (p.volume = Math.min(1, p.volume + 0.1)), arrowdown: () => (p.volume = Math.max(0, p.volume - 0.1)),
      m: () => (p.muted = !p.muted), t: toggleTheater,
      f: () => (document.fullscreenElement ? document.exitFullscreen() : p.requestFullscreen && p.requestFullscreen()),
      n: () => { const nx = document.querySelector(".side .mini a"); if (nx) location.hash = nx.getAttribute("href"); },
    };
    if (/^[0-9]$/.test(k) && p.duration) { e.preventDefault(); p.currentTime = p.duration * (+k / 10); return; }
    if (acts[k]) { e.preventDefault(); acts[k](); }
  });

  // ------------------------------------------------------------ admin panel
  pages.admin = async (tab = "overview") => {
    if (!requireLogin()) return;
    if (!isAdmin()) return setContent(`<div class="box errorbox"><h2>Admins only</h2><p>You need to be an admin to see this page.</p></div>`);
    const tabs = [["overview", "Overview"], ["reports", "Reports"], ["users", "Users"], ["videos", "Videos"], ["comments", "Comments"], ["site", "Site Settings"]];
    const nav = `<div class="subtabs">${tabs.map(([k, l]) => `<a href="#admin/${k}" class="${tab === k ? "on" : ""}">${l}</a>`).join("")}</div>`;
    const shell = (inner) => setContent(`<h1 class="page-title">${icon("shield")} Admin Panel <span class="small">signed in as ${esc(me.username)}${badges(me)}</span></h1>${nav}${inner}`);
    const reload = () => route();
    const err = (e) => flash(e.message || String(e), "bad");

    if (tab === "overview") {
      const day = new Date(Date.now() - 86400000).toISOString();
      const [v, u, c, r, b, v24, u24] = await Promise.all([
        sb.from("videos").select("id", { count: "exact", head: true }),
        sb.from("profiles").select("id", { count: "exact", head: true }),
        sb.from("comments").select("id", { count: "exact", head: true }),
        sb.from("reports").select("id", { count: "exact", head: true }),
        sb.from("profiles").select("id", { count: "exact", head: true }).eq("banned", true),
        sb.from("videos").select("id", { count: "exact", head: true }).gte("created_at", day),
        sb.from("profiles").select("id", { count: "exact", head: true }).gte("created_at", day),
      ]);
      const tile = (n, label, href) => `<a class="tile" href="${href}"><b>${commas(n)}</b><span>${label}</span></a>`;
      shell(`<div class="tiles">${tile(r.count, "open reports", "#admin/reports")}${tile(v.count, "videos", "#admin/videos")}${tile(u.count, "members", "#admin/users")}
        ${tile(c.count, "comments", "#admin/comments")}${tile(b.count, "banned users", "#admin/users")}${tile(v24.count, "videos today", "#admin/videos")}${tile(u24.count, "new members today", "#admin/users")}</div>
        ${box("Quick guide", `<ul class="guide"><li><b>Reports</b>: videos people flagged. Remove the video or dismiss the report.</li>
        <li><b>Users</b>: ban/unban people (optionally wiping their videos), verify channels, rename${isOwner() ? ", make admins" : ""}.</li>
        <li><b>Videos</b>: remove any video or feature it on the homepage.</li><li><b>Comments</b>: delete any comment.</li>
        <li><b>Site Settings</b>: post an announcement at the top of every page.</li></ul>`)}`);
      return;
    }

    if (tab === "reports") {
      const reps = need(await sb.from("reports").select("*, profiles(username)").order("created_at", { ascending: false }).limit(200));
      const ids = [...new Set(reps.map((r) => r.video_id))];
      const vids = ids.length ? need(await sb.from("video_list").select("*").in("id", ids)) : [];
      const byId = Object.fromEntries(vids.map((v) => [v.id, v]));
      const groups = ids.map((id) => ({ v: byId[id], reps: reps.filter((r) => r.video_id === id) })).filter((g) => g.v);
      shell(box(`Open Reports (${reps.length})`, groups.map((g) => `<div class="adm-row">${thumb(g.v, "sm")}<div class="grow">
          <a href="#watch/${enc(g.v.id)}"><b>${esc(g.v.title)}</b></a> by ${userLink(g.v.username)}${badges(g.v)}
          <ul class="rep-list">${g.reps.map((r) => `<li>${esc(r.reason)} <span class="vmeta">&mdash; ${esc(r.profiles ? r.profiles.username : "?")}, ${ago(r.created_at)}</span></li>`).join("")}</ul></div>
          <div class="adm-actions"><button class="btn btn-red" data-rmv="${esc(g.v.id)}">Remove video</button>
          <button class="btn" data-dismiss="${esc(g.v.id)}">Dismiss</button>
          ${!g.v.uploader_banned ? `<button class="btn" data-banu="${esc(g.v.user_id)}">Ban uploader</button>` : ""}</div></div>`).join("") || `<div class="empty">${icon("check")} No open reports.</div>`));
      $content.querySelectorAll("[data-rmv]").forEach((b) => b.onclick = async () => {
        if (!confirm("Remove this video?")) return;
        try { await deleteVideo(byId[b.dataset.rmv]); flash("Video removed.", "good"); reload(); } catch (e) { err(e); }
      });
      $content.querySelectorAll("[data-dismiss]").forEach((b) => b.onclick = async () => {
        const { error } = await sb.from("reports").delete().eq("video_id", b.dataset.dismiss);
        if (error) err(error); else { flash("Reports dismissed.", "good"); reload(); }
      });
      $content.querySelectorAll("[data-banu]").forEach((b) => b.onclick = async () => {
        try { const u = need(await sb.from("profiles").select("*").eq("id", b.dataset.banu).single()); if (await banFlow(u)) reload(); } catch (e) { err(e); }
      });
      return;
    }

    if (tab === "users") {
      const term = sessionStorage.getItem("ut_admin_q") || "";
      let q = sb.from("profiles").select("*").order("created_at", { ascending: false }).limit(200);
      if (term) q = q.ilike("username", `%${term.replace(/[%_\\]/g, "\\$&")}%`);
      const users = need(await q);
      const counts = {};
      need(await sb.from("videos").select("user_id")).forEach((v) => counts[v.user_id] = (counts[v.user_id] || 0) + 1);
      shell(box(`Users (${users.length})`, `<form id="uq" class="adm-search"><input type="text" name="q" value="${esc(term)}" placeholder="Search usernames..."><button class="btn">Search</button></form>
        <table class="adm-table"><tr><th></th><th>User</th><th>Joined</th><th>Videos</th><th>Status</th><th>Actions</th></tr>
        ${users.map((u) => `<tr class="${u.banned ? "row-banned" : ""}"><td>${avatar(u, "xs")}</td><td>${userLink(u.username)}${badges(u)}</td><td>${ago(u.created_at)}</td><td>${counts[u.id] || 0}</td>
          <td>${u.banned ? `<span class="small">Banned${u.ban_reason ? ": " + esc(u.ban_reason) : ""}</span>` : "OK"}</td>
          <td class="nowrap">${u.is_owner || u.id === me.id ? `<span class="small">&mdash;</span>` : `
            <button class="btn btn-s ${u.banned ? "" : "btn-red"}" data-ban="${u.id}">${u.banned ? "Unban" : "Ban"}</button>
            <button class="btn btn-s" data-ver="${u.id}">${u.verified ? "Unverify" : "Verify"}</button>
            <button class="btn btn-s" data-ren="${u.id}">Rename</button>
            ${isOwner() && !u.banned ? `<button class="btn btn-s" data-adm="${u.id}">${u.is_admin ? "Remove admin" : "Make admin"}</button>` : ""}`}</td></tr>`).join("")}</table>`));
      const byId = Object.fromEntries(users.map((u) => [u.id, u]));
      document.getElementById("uq").onsubmit = (e) => { e.preventDefault(); sessionStorage.setItem("ut_admin_q", e.target.q.value.trim()); reload(); };
      $content.querySelectorAll("[data-ban]").forEach((b) => b.onclick = async () => { try { if (await banFlow(byId[b.dataset.ban])) reload(); } catch (e) { err(e); } });
      $content.querySelectorAll("[data-ver]").forEach((b) => b.onclick = async () => {
        const u = byId[b.dataset.ver]; const { error } = await sb.rpc("admin_set_verified", { target: u.id, on_: !u.verified });
        if (error) err(error); else reload();
      });
      $content.querySelectorAll("[data-ren]").forEach((b) => b.onclick = async () => { try { if (await renameFlow(byId[b.dataset.ren])) reload(); } catch (e) { err(e); } });
      $content.querySelectorAll("[data-adm]").forEach((b) => b.onclick = async () => {
        const u = byId[b.dataset.adm];
        if (!confirm(u.is_admin ? `Take admin away from ${u.username}?` : `Make ${u.username} an admin? They'll be able to ban users and remove videos.`)) return;
        const { error } = await sb.rpc("admin_set_admin", { target: u.id, make_admin: !u.is_admin });
        if (error) err(error); else reload();
      });
      return;
    }

    if (tab === "videos") {
      const vids = need(await sb.from("video_list").select("*").order("created_at", { ascending: false }).limit(200));
      shell(box(`Videos (${vids.length})`, `<table class="adm-table"><tr><th></th><th>Title</th><th>Uploader</th><th>Views</th><th>Added</th><th>Actions</th></tr>
        ${vids.map((v) => `<tr><td>${thumb(v, "xs")}</td><td><a href="#watch/${enc(v.id)}">${esc(truncate(v.title, 50))}</a>${v.featured ? ` <span class="badge b-admin">FEATURED</span>` : ""}</td>
          <td>${userLink(v.username)}</td><td>${commas(v.views)}</td><td>${ago(v.created_at)}</td>
          <td class="nowrap"><button class="btn btn-s" data-feat="${esc(v.id)}">${v.featured ? "Unfeature" : "Feature"}</button>
          <button class="btn btn-s btn-red" data-rmv="${esc(v.id)}">Remove</button></td></tr>`).join("")}</table>`));
      const byId = Object.fromEntries(vids.map((v) => [v.id, v]));
      $content.querySelectorAll("[data-feat]").forEach((b) => b.onclick = async () => {
        const v = byId[b.dataset.feat]; const { error } = await sb.rpc("admin_set_featured", { vid: v.id, on_: !v.featured });
        if (error) err(error); else reload();
      });
      $content.querySelectorAll("[data-rmv]").forEach((b) => b.onclick = async () => {
        if (!confirm(`Remove "${byId[b.dataset.rmv].title}"?`)) return;
        try { await deleteVideo(byId[b.dataset.rmv]); flash("Video removed.", "good"); reload(); } catch (e) { err(e); }
      });
      return;
    }

    if (tab === "comments") {
      const cs = need(await sb.from("comments").select("*, profiles(username, avatar_path), videos(title)").order("created_at", { ascending: false }).limit(200));
      shell(box(`Latest Comments (${cs.length})`, cs.map((c) => `<div class="comment">${avatar(c.profiles || {}, "sm")}<div class="grow">
          <div class="c-head">${userLink(c.profiles ? c.profiles.username : "?")} on <a href="#watch/${enc(c.video_id)}">${esc(truncate(c.videos ? c.videos.title : "?", 50))}</a>
          <span class="vmeta">(${ago(c.created_at)})</span><button class="btn btn-s btn-red right" data-delc="${c.id}">Delete</button></div>
          <div class="c-body">${esc(c.body)}</div></div></div>`).join("") || `<div class="empty">No comments yet.</div>`));
      $content.querySelectorAll("[data-delc]").forEach((b) => b.onclick = async () => {
        const { error } = await sb.from("comments").delete().eq("id", b.dataset.delc);
        if (error) err(error); else reload();
      });
      return;
    }

    if (tab === "site") {
      const s = need(await sb.from("site_settings").select("*").eq("id", 1).maybeSingle()) || { announcement: "" };
      shell(box("Site Settings", `<form id="sset" class="form-box wide flat"><label>Announcement banner <span class="small">(shown at the top of every page; leave empty to hide)</span></label>
        <input type="text" name="ann" maxlength="300" value="${esc(s.announcement)}"><button class="btn btn-upload btn-big">Save</button></form>`));
      document.getElementById("sset").onsubmit = async (e) => {
        e.preventDefault();
        const { error } = await sb.from("site_settings").update({ announcement: e.target.ann.value.trim() }).eq("id", 1);
        if (error) err(error); else { flash("Saved.", "good"); loadAnnouncement(); }
      };
      return;
    }
    notFound();
  };

  function notFound() {
    setContent(`<div class="box errorbox"><h2>Oops! (404)</h2><p>This page isn't available.</p><p><a href="#home">Go back home</a></p></div>`);
  }

  // ------------------------------------------------------------ router
  async function route() {
    const parts = (location.hash.replace(/^#\/?/, "") || "home").split("/").map((p) => { try { return decodeURIComponent(p); } catch (_) { return p; } });
    const name = parts[0];
    ageFlash();
    markSidebar();
    document.body.classList.remove("nav-open");
    const md = document.getElementById("medrop"); if (md) md.classList.remove("open");
    const page = pages[name];
    if (!page) return notFound();
    const titles = { home: "Watch the Unknown", browse: "Videos", upload: "Upload", login: "Sign In", signup: "Sign Up", account: "My Account", subscriptions: "Subscriptions", admin: "Admin Panel", history: "History", later: "Watch later", trending: "Trending" };
    document.title = `HEVTUBE - ${titles[name] || parts[1] || "Watch the Unknown"}`;
    $content.classList.add("busy");
    try {
      await page(...parts.slice(1));
      if (name === "watch") { const t = document.querySelector(".watch-title"); if (t) document.title = t.textContent + " - HEVTUBE"; }
    } catch (e) {
      console.error(e);
      setContent(`<div class="box errorbox"><h2>Something went wrong</h2><p>${esc(e.message || e)}</p><p><a href="#home">Go back home</a></p></div>`);
    }
    $content.classList.remove("busy");
  }

  function paintThemeBtn() {
    const dark = document.documentElement.classList.contains("dark");
    const b = document.getElementById("themebtn");
    b.innerHTML = icon(dark ? "sun" : "moon");
    b.title = dark ? "Light mode" : "Dark mode";
  }
  async function start() {
    paintThemeBtn();
    document.getElementById("themebtn").onclick = () => {
      const dark = document.documentElement.classList.toggle("dark");
      try { localStorage.setItem("ut_theme", dark ? "dark" : "light"); } catch (_) {}
      paintThemeBtn();
    };
    if (store.get("ut_theater", false)) document.body.classList.add("theater");
    document.getElementById("menubtn").innerHTML = icon("menu");
    document.getElementById("searchbtn").innerHTML = icon("search");
    document.querySelector("#logo .logo-mark").innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="1" y="3" width="22" height="18" rx="5" fill="#ff8c00"/><path d="M10 8.5l6 3.5-6 3.5z" fill="#1a1a1a"/></svg>`;
    document.getElementById("menubtn").onclick = () => {
      if (window.innerWidth <= 900) document.body.classList.toggle("nav-open");
      else document.body.classList.toggle("nav-mini");
    };
    document.getElementById("scrim").onclick = () => document.body.classList.remove("nav-open");
    document.addEventListener("click", (e) => {
      const md = document.getElementById("medrop");
      if (md && !e.target.closest(".me-menu")) md.classList.remove("open");
    });
    renderSidebar();
    document.getElementById("searchform").onsubmit = (e) => {
      e.preventDefault();
      const q = document.getElementById("q").value.trim();
      if (q) go("#search/" + enc(q));
    };
    if (!CFG.SUPABASE_URL || !CFG.SUPABASE_ANON_KEY || !window.supabase) {
      setContent(`<div class="setup"><h2>HEVTUBE isn't connected yet</h2>
        <p>Open <code>config.js</code> and fill in your Supabase project URL and anon key. See the README for setup steps.</p></div>`);
      return;
    }
    sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY);
    const { data } = await sb.auth.getSession();
    await Promise.all([loadMe(data.session), loadAnnouncement()]);
    renderUserbar();
    sb.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || event === "SIGNED_IN") setTimeout(async () => { await loadMe(session); renderUserbar(); }, 0);
    });
    window.addEventListener("hashchange", route);
    route();
  }

  start();
})();
