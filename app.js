/* Jise. Plain JavaScript, no build step, no network requests.
   Everything is kept in localStorage on this device. The Mac app also asks GitHub for its latest version number. */
"use strict";
(() => {
const KEY = "deliverables.data";
const VERSION = 1;
const DAY = 864e5;
const THEMES = ["editorial", "mac", "frost"];
const REPO_URL = "https://github.com/GTAsamlofty/jise";
const MAX_IMPORT_BYTES = 5e6;
const MAX_ITEMS = 30, MAX_PROJECTS = 5000, MAX_TYPES = 20; // a full form or list says so, and an import counts what did not fit
/* Optional email sign-up through a Google Form. Leave formAction empty to hide it everywhere.
   formAction: "https://docs.google.com/forms/d/e/<FORM_ID>/formResponse"; email/type/source: the entry IDs ("123" or "entry.123"). */
const SIGNUP = { formAction: "https://docs.google.com/forms/d/e/1FAIpQLSc-Yhyb_e8TGrldFM2R-9ha968rBdGqWTzCIbQGZTQgnBib5g/formResponse", email: "1811886002", type: "1302874928", source: "970626188" };
const SIGNUP_KEY = "jise.signup";
/* Set only inside the Mac app (see desktop/). Everything else is the same page as the website. */
const MAC = window.__JISE_APP__ || null;
const mac = (cmd, args) => window.__TAURI_INTERNALS__.invoke(cmd, args);

/* ---------- Presets: wording + default deliverables (days after the project date) ---------- */
const PRESETS = {
  films: {
    name: "Films", desc: "Highlights, full films, reels",
    nameLabel: "Couple or client", dateLabel: "Event date", after: "the event",
    types: [
      { label: "Highlight", from: 14, to: 21 },
      { label: "Reels", from: 7, to: 14, optional: true },
      { label: "Full film", from: 42, to: 56 },
    ],
  },
  photos: {
    name: "Photos", desc: "Sneak peeks, galleries, albums",
    nameLabel: "Client", dateLabel: "Shoot date", after: "the shoot",
    types: [
      { label: "Sneak peek", from: 2, to: 3 },
      { label: "Gallery", from: 14, to: 28 },
      { label: "Album", from: 56, to: 84, optional: true },
    ],
  },
  content: {
    name: "Content", desc: "Drafts, final cuts, posts",
    nameLabel: "Project", dateLabel: "Start date", after: "the start",
    types: [
      { label: "Draft", from: 2, to: 4 },
      { label: "Final cut", from: 5, to: 7 },
      { label: "Posted", from: 7, to: 10, optional: true },
    ],
  },
  anything: {
    name: "Anything else", desc: "Your own steps and dates",
    nameLabel: "Name", dateLabel: "Start date", after: "the start",
    types: [{ label: "Deliverable", from: null, to: null }],
  },
};
const ICONS = {
  films: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" aria-hidden="true"><rect x="1.5" y="3.5" width="9" height="9" rx="2"/><path d="M10.5 7l4-2.5v7l-4-2.5"/></svg>',
  photos: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 5.5a1.5 1.5 0 0 1 1.5-1.5h2l1-1.5h4l1 1.5h2a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 1-1.5 1.5H3a1.5 1.5 0 0 1-1.5-1.5z"/><circle cx="8" cy="8.5" r="2.6"/></svg>',
  content: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="1.5" width="8" height="13" rx="2"/><path d="M7 6v4l3-2z"/></svg>',
  anything: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 4.2l1.3 1.3L5.6 3M2 10.2l1.3 1.3 2.3-2.5M8 4.5h6M8 10.5h6"/></svg>',
};
const CHECK = '<svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.2 6.4l2.4 2.4 5.2-5.6"/></svg>';
const NOTE = '<svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="M3 3h10v7l-3.5 3.5H3z"/><path d="M9.5 13.5V10H13"/></svg>';
const CROSS = '<svg width="10" height="10" viewBox="0 0 10 10" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M2 2l6 6M8 2L2 8"/></svg>';
const CHEV = '<svg width="7" height="12" viewBox="0 0 7 12" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 1.5L6 6l-4.5 4.5"/></svg>';

/* ---------- Small helpers ---------- */
let doc = document; // the document Jise lives in: this window, or the floating window
const $ = id => doc.getElementById(id);
const pad = n => String(n).padStart(2, "0");
const ymd = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const parse = s => { if (!s) return null; const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const add = (d, days) => { const x = new Date(d); x.setDate(x.getDate() + days); return x; };
const diffDays = (a, b) => Math.round((a - b) / DAY);
const plural = (n, w) => n + " " + w + (n === 1 ? "" : "s");
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
let today = new Date(); today.setHours(0, 0, 0, 0);
const fmt = d => d.toLocaleDateString(undefined, Math.abs(d - today) < 270 * DAY ? { day: "numeric", month: "short" } : { day: "numeric", month: "short", year: "numeric" });
function daysText(from, to) {
  if (from == null) return "";
  if (to === 0) return "on the day";
  if (from >= 7 && from % 7 === 0 && to % 7 === 0) { const a = from / 7, b = to / 7; return a === b ? plural(a, "week") : a + " to " + b + " weeks"; }
  return from === to ? plural(from, "day") : from + " to " + to + " days";
}

/* ---------- Storage: versioned, tolerant of bad or old data ---------- */
const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const date = v => { if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null; const d = parse(v); return isNaN(d) || ymd(d) !== v ? null : v; };
const int = v => { if (v === null || v === undefined || v === "") return null; const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(0, Math.min(3650, n)) : null; };
function normDays(o) {
  let from = int(o.from), to = int(o.to);
  if (from == null && to != null) from = to;
  if (to == null && from != null) to = from;
  if (from != null && from > to) [from, to] = [to, from];
  return { from, to };
}
function normType(t) {
  if (!t || typeof t !== "object") return null;
  const label = str(t.label, 40); if (!label) return null;
  return { id: str(t.id, 40) || uid(), label, ...normDays(t), optional: !!t.optional };
}
function normItem(i) {
  if (!i || typeof i !== "object") return null;
  const done = !!i.done;
  return { id: str(i.id, 40) || uid(), label: str(i.label, 40) || "Deliverable", ...normDays(i), by: date(i.by), done, on: done ? date(i.on) : null };
}
/* cut, when given, counts what did not fit and what could not be read. */
function normProject(p, cut) {
  if (!p || typeof p !== "object") return null;
  const name = str(p.name, 120); if (!name) return null;
  const raw = Array.isArray(p.items) ? p.items : [], items = raw.map(normItem).filter(Boolean);
  if (cut) cut.badItems += raw.length - items.length;
  if (cut) cut.items += Math.max(0, items.length - MAX_ITEMS);
  return { id: str(p.id, 40) || uid(), name, date: date(p.date), note: str(p.note, 2000), sample: !!p.sample, items: items.slice(0, MAX_ITEMS) };
}
function presetSettings(key) {
  const p = PRESETS[key];
  return { nameLabel: p.nameLabel, dateLabel: p.dateLabel, after: p.after, types: p.types.map(t => ({ id: uid(), optional: false, ...t })) };
}
function fresh() { return { version: VERSION, theme: "editorial", alerts: true, setup: false, preset: "films", settings: presetSettings("films"), projects: [] }; }
function normalize(raw, cut) {
  const o = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const out = fresh();
  if (THEMES.includes(o.theme)) out.theme = o.theme;
  out.alerts = o.alerts !== false;
  if (typeof o.preset === "string" && Object.hasOwn(PRESETS, o.preset)) out.preset = o.preset;
  const base = presetSettings(out.preset), st = o.settings && typeof o.settings === "object" ? o.settings : {};
  const types = Array.isArray(st.types) ? st.types.map(normType).filter(Boolean).slice(0, MAX_TYPES) : null;
  out.settings = {
    nameLabel: str(st.nameLabel, 40) || base.nameLabel,
    dateLabel: str(st.dateLabel, 40) || base.dateLabel,
    after: str(st.after, 40) || base.after,
    types: types && types.length ? types : base.types,
  };
  const rawAll = Array.isArray(o.projects) ? o.projects : [], all = rawAll.map(p => normProject(p, cut)).filter(Boolean);
  if (cut) { cut.badProjects = rawAll.length - all.length; cut.projects = Math.max(0, all.length - MAX_PROJECTS); }
  out.projects = all.slice(0, MAX_PROJECTS);
  out.setup = !!o.setup || out.projects.length > 0;
  return out;
}
/* A saved list, or null when it can't be read as one. */
function readList(raw) {
  try {
    const o = JSON.parse(raw);
    if (!Array.isArray(o?.projects)) return null;
    const list = normalize(o);
    return o.projects.length && !list.projects.length ? null : list;
  } catch (_) { return null; }
}
function setAside(raw, name) { try { localStorage.setItem(KEY + name, raw); } catch (_) {} }
function load() {
  let raw = null;
  try { raw = localStorage.getItem(KEY); } catch (_) {}
  const list = raw ? readList(raw) : null;
  if (raw && !list) setAside(raw, ".unreadable");
  if (list?.setup || !MAC?.saved) return list || fresh();
  const file = readList(MAC.saved); // the Mac app also keeps the list as a file
  if (!file) setAside(MAC.saved, ".unreadable-file");
  return file || list || fresh();
}
let state = load();
let saveFailedAt = 0;
function save() {
  state.version = VERSION;
  if (MAC) { mac("mirror", { data: JSON.stringify(state) }).catch(() => {}); syncAlerts(); }
  try { localStorage.setItem(KEY, JSON.stringify(state)); return true; }
  catch (e) { saveFailedAt = Date.now(); toast("Couldn't save on this device. Storage may be full or turned off.", null, true); return false; }
}

/* ---------- Keeping the list safe: lasting storage and a backup reminder ---------- */
const BACKUP_KEY = "jise.backup"; // { since: first real project, at: last backup, sig: what it held, snooze: hide until }
const FIRST_BACKUP_DAYS = 3, NEXT_BACKUP_DAYS = 30, SNOOZE_DAYS = 14;
const backupMem = () => { try { return JSON.parse(localStorage.getItem(BACKUP_KEY) || "null") || {}; } catch (_) { return {}; } };
const setBackupMem = o => { try { localStorage.setItem(BACKUP_KEY, JSON.stringify(o)); } catch (_) {} };
const realProjects = () => state.projects.filter(p => !p.sample);
function listSig() { let h = 5381; for (const c of JSON.stringify(realProjects())) h = (h * 33 ^ c.charCodeAt(0)) >>> 0; return h; }
function markBackedUp(at = Date.now()) { setBackupMem({ ...backupMem(), at, sig: listSig(), snooze: 0 }); }
function backupDue() {
  if (!realProjects().length) return false;
  const m = backupMem(), now = Date.now();
  if (!m.since) { setBackupMem({ ...m, since: now }); return false; }
  if (now < (m.snooze || 0)) return false;
  return m.at ? now - m.at >= NEXT_BACKUP_DAYS * DAY && m.sig !== listSig() : now - m.since >= FIRST_BACKUP_DAYS * DAY;
}
function backupText() {
  const at = backupMem().at;
  if (!at) return "No backup yet.";
  return "Last backup: " + fmt(new Date(at)) + (backupMem().sig === listSig() ? "." : ". Your list has changed since.");
}
/* Asks the browser not to clear the list on its own. Most decide silently; some ask the person. */
async function keepStorage() {
  try { if (realProjects().length && navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist(); } catch (_) {}
}

/* ---------- Samples (invented, dated relative to today) ---------- */
function makeSamples(key) {
  const d = n => ymd(add(today, n));
  const types = state.settings.types;
  const pick = (label, extra = {}) => { const t = types.find(x => x.label === label) || { label, from: null, to: null }; return { id: uid(), label: t.label, from: t.from, to: t.to, by: null, done: false, on: null, ...extra }; };
  const P = (name, off, items, note = "") => ({ id: uid(), name, date: d(off), note, sample: true, items });
  const done = n => ({ done: true, on: d(n) });
  const S = {
    films: [
      P("Maya & Theo", -29, [pick("Highlight"), pick("Reels", done(-18)), pick("Full film")], "Wants the first dance song in the highlight."),
      P("Priya & Sam", -16, [pick("Highlight"), pick("Reels"), pick("Full film")]),
      P("Hannah & Luis", 9, [pick("Highlight"), pick("Full film")]),
      P("Elena & Marcus", -64, [pick("Highlight", done(-45)), pick("Full film", done(-10))]),
    ],
    photos: [
      P("Ava & Noah", -20, [pick("Sneak peek", done(-18)), pick("Gallery")]),
      P("Rivera family", -5, [pick("Sneak peek"), pick("Gallery")], "Print order after the gallery."),
      P("Studio Nine headshots", 4, [pick("Sneak peek"), pick("Gallery")]),
      P("June & Felix", -95, [pick("Sneak peek", done(-93)), pick("Gallery", done(-70)), pick("Album")]),
    ],
    content: [
      P("Spring launch video", -6, [pick("Draft", done(-3)), pick("Final cut"), pick("Posted")]),
      P("Café opening reel", -9, [pick("Draft", done(-6)), pick("Final cut"), pick("Posted")]),
      P("Podcast episode 12", 2, [pick("Draft"), pick("Final cut")]),
      P("Gym brand promo", -20, [pick("Draft", done(-17)), pick("Final cut", done(-14)), pick("Posted", done(-12))]),
    ],
    anything: [
      P("Logo for a bakery", -14, [pick("Sketches", { by: d(-9), done: true, on: d(-9) }), pick("Final logo", { by: d(-2) })]),
      P("Kitchen quote", -3, [pick("Deliverable", { label: "Quote", by: d(1) })]),
      P("Garden plan", 0, [pick("Deliverable", { label: "Layout", by: d(16) }), pick("Deliverable", { label: "Plant list", by: d(25) })]),
      P("Book chapter edit", -30, [pick("Deliverable", { label: "Edited chapter", by: d(-6), done: true, on: d(-4) })]),
    ],
  };
  return S[key] || [];
}

/* ---------- Status ---------- */
function status(p, it) {
  if (it.done) { const on = parse(it.on); return { cls: "ok", short: on ? fmt(on) : "delivered", txt: on ? "delivered " + fmt(on) : "delivered" }; }
  const d = parse(p.date), by = parse(it.by);
  let start = null, end = null;
  if (by) { end = by; start = add(by, -7); if (d && it.from != null) { const ws = add(d, it.from); if (ws < start) start = ws; } }
  else if (d && it.from != null) { start = add(d, it.from); end = add(d, it.to); }
  if (!end) return { cls: "wait", short: "no date", txt: "no due date yet", none: true };
  if (today > end) { const n = diffDays(today, end); return { cls: "late", end, short: lateShort(n) + " late", txt: plural(n, "day") + " late, was due " + fmt(end) }; }
  if (today >= start) { const n = diffDays(end, today); return { cls: "due", end, short: n ? "due " + fmt(end) : "due today", txt: n ? "due " + fmt(end) + ", in " + plural(n, "day") : "due today" }; }
  return by ? { cls: "wait", end, short: "due " + fmt(end), txt: "due " + fmt(end) } : { cls: "wait", end, short: "from " + fmt(start), txt: "due between " + fmt(start) + " and " + fmt(end) };
}
function lateShort(n) { return n < 60 ? n + "d" : n < 730 ? Math.round(n / 30.44) + "mo" : Math.floor(n / 365.25) + "y"; }
const RANK = { late: 0, due: 1, wait: 2, ok: 3 };
const parts = p => p.items.map(it => ({ it, ...status(p, it) }));

/* ---------- Deadline alerts (Mac app) ----------
   The day before a step is due, on the day, and the day after, at 9. The whole list is handed to macOS each time it
   changes, and macOS shows them even if Jise is closed. */
const ALERT_HOUR = 9, ALERT_MAX = 60, ALERTS_PER_DAY = 3, ALERT_NAMES = 3; // macOS keeps at most 64
function alertList(now = new Date()) {
  const days = new Map();
  const put = (day, a) => { const at = new Date(day); at.setHours(ALERT_HOUR); if (at <= now) return; const k = ymd(day); if (!days.has(k)) days.set(k, []); days.get(k).push(a); };
  for (const p of realProjects()) for (const it of p.items) {
    const end = !it.done && status(p, it).end; if (!end) continue;
    const id = p.id + "." + it.id;
    put(add(end, -1), { id: id + ".soon", kind: "soon", p, title: "Due tomorrow: " + p.name, body: it.label });
    put(end, { id: id + ".today", kind: "today", p, title: "Due today: " + p.name, body: it.label });
    put(add(end, 1), { id: id + ".late", kind: "late", p, title: "Overdue: " + p.name, body: it.label + " was due " + fmt(end), label: it.label });
  }
  return [...days].sort((a, b) => a[0].localeCompare(b[0])).flatMap(([k, list]) => {
    const [year, month, day] = k.split("-").map(Number), at = { year, month, day, hour: ALERT_HOUR };
    if (list.length <= ALERTS_PER_DAY) return list.map(({ id, title, body }) => ({ id, title, body, ...at }));
    const n = kind => list.filter(a => a.kind === kind).length, late = n("late"), now = n("today"), soon = n("soon");
    return [{ id: "day." + k, title: list.length + " things need you", body: [late && late + " overdue", now && now + " due today", soon && soon + " due tomorrow"].filter(Boolean).join(", ") + "\n" + alertNames(list), ...at }];
  }).slice(0, ALERT_MAX);
}
/* "Ada (Album, Reel), Kemi (Highlight) and 2 more projects", the most urgent first. */
function alertNames(list) {
  const by = new Map(), clip = (s, n) => { const c = [...s]; return c.length > n ? c.slice(0, n - 1).join("").trim() + "…" : s; };
  for (const kind of ["late", "today", "soon"]) for (const a of list) if (a.kind === kind) { if (!by.has(a.p)) by.set(a.p, []); by.get(a.p).push(a.label || a.body); }
  const room = 84 / Math.min(by.size, ALERT_NAMES), all = [...by].map(([p, labels]) => clip(p.name, 24) + " (" + clip(labels.join(", "), room) + ")"), more = all.length - ALERT_NAMES;
  return all.slice(0, ALERT_NAMES).join(", ") + (more > 0 ? " and " + plural(more, "more project") : "");
}
let alertsSent = "";
function syncAlerts() {
  if (!MAC) return;
  const list = state.alerts ? alertList() : [], key = JSON.stringify(list);
  if (key === alertsSent) return;
  alertsSent = key;
  if (list.length) mac("ask_alerts").catch(() => {}); // macOS asks the person once, then remembers
  mac("set_alerts", { list }).catch(() => { alertsSent = ""; });
}

/* ---------- Main render ---------- */
const SEARCH_FROM = 10; // projects
let query = "", filter = null, prevCounts = null, prevSt = {}, installReady = false; // search and filter are never saved: every launch shows everything
const FILTER_WORD = { late: "overdue", due: "due now", wait: "coming", ok: "delivered" };
const FILTER_EMPTY = { late: "Nothing overdue.", due: "Nothing due now.", wait: "Nothing coming.", ok: "Nothing delivered yet." };
function setQuery(q) { query = q; if ($("find").value !== q) $("find").value = q; }
const finds = p => { const text = [p.name, p.note, ...p.items.map(i => i.label)].join("\n").toLowerCase(); return query.toLowerCase().split(/\s+/).every(w => text.includes(w)); };
function showAll() { if (!filter && !query) return false; filter = null; setQuery(""); render(); $("list").scrollTop = 0; return true; }
function applyTheme() {
  document.documentElement.dataset.theme = state.theme; doc.documentElement.dataset.theme = state.theme;
  const bg = getComputedStyle(doc.documentElement).getPropertyValue("--ground").trim();
  document.querySelector('meta[name="theme-color"]').content = bg || "#1a1512";
  doc.querySelectorAll("[data-theme]").forEach(b => {
    if (b === doc.documentElement) return;
    const on = b.dataset.theme === state.theme;
    b.setAttribute("aria-checked", String(on));
    const chk = b.querySelector(".chk"); if (chk) chk.innerHTML = on ? CHECK : "";
  });
}
function render() {
  const setup = state.setup;
  $("welcome").hidden = setup;
  ["counts", "list", "footer", "addBtn"].forEach(id => ($(id).hidden = !setup));
  if (typeof updateInstallUI === "function" && installReady) updateInstallUI();
  $("today").textContent = today.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
  if (!setup) { setMacCount(0); renderWelcome(); return; }
  if (!state.projects.length) filter = null;
  if (state.projects.length < SEARCH_FROM) setQuery("");
  $("findBox").hidden = state.projects.length < SEARCH_FROM;
  const rows = state.projects.map(p => ({ p, x: parts(p) }));
  const tally = { late: 0, due: 0, wait: 0, ok: 0 };
  rows.forEach(r => r.x.forEach(s => tally[s.cls]++));
  for (const k in tally) {
    const el = $("c-" + k);
    if (el.textContent !== String(tally[k])) {
      el.textContent = tally[k];
      if (prevCounts) { el.classList.remove("bump"); void el.offsetWidth; el.classList.add("bump"); }
    }
  }
  prevCounts = tally;
  setMacCount(rows.reduce((n, r) => n + (r.p.sample ? 0 : r.x.filter(s => s.cls === "late").length), 0)); // samples are not work
  doc.querySelectorAll(".cnt").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.f === filter)));
  const rank = r => r.x.length ? Math.min(...r.x.map(s => RANK[s.cls])) : 2;
  // Soonest due date among the steps that put the project in its group (or that match the filter); no date goes last.
  const soonest = r => Math.min(...r.x.filter(s => s.end && (filter ? s.cls === filter : RANK[s.cls] === r.rank)).map(s => s.end.getTime()), Number.MAX_VALUE);
  const shown = rows.filter(r => (!filter || r.x.some(s => s.cls === filter)) && (!query || finds(r.p)));
  shown.forEach(r => { r.rank = filter ? 0 : rank(r); r.at = soonest(r); });
  shown.sort((a, b) => a.rank - b.rank || a.at - b.at || (a.p.date || "9999").localeCompare(b.p.date || "9999"));
  const hasSamples = state.projects.some(p => p.sample);
  $("mClearSamples").hidden = !hasSamples;
  const list = $("list");
  const banner = filter
    ? `<div class="samples filterline" role="status"><span>Showing ${FILTER_WORD[filter]}</span><button type="button" data-act="all">Show all</button></div>`
    : backupDue() ? '<div class="samples backup"><span>Keep a copy of your list.</span><span class="two-acts"><button type="button" data-act="backup">Back up</button><button type="button" data-act="backup-later">Later</button></span></div>'
    : hasSamples ? '<div class="samples"><span>These are samples.</span><button type="button" data-act="clear-samples">Clear samples</button></div>' : "";
  $("counts").classList.toggle("filtering", !!filter);
  if (!state.projects.length) { list.innerHTML = '<div class="empty">Nothing to track yet.<br><button type="button" data-act="add">Add your first project</button></div>'; return; }
  if (!shown.length) { list.innerHTML = banner + `<div class="empty">${esc(query ? "No project matches that." : FILTER_EMPTY[filter] || "Nothing here right now.")}${query ? '<br><button type="button" data-act="all">Show all</button>' : ""}</div>`; return; }
  const next = {};
  list.innerHTML = banner + shown.map(({ p, x }) => {
    const d = parse(p.date);
    const label = p.name + (p.sample ? ", sample" : "") + (d ? ", " + state.settings.dateLabel.toLowerCase() + " " + fmt(d) : "") + ". " + (x.length ? x.map(s => s.it.label + " " + s.txt).join(". ") : "No deliverables") + (p.note ? ". Has a note" : "") + ".";
    return `<div class="job" data-id="${esc(p.id)}"><button type="button" class="open" title="${esc(p.name)}" aria-label="${esc(label)}"></button>
    <span class="top" aria-hidden="true"><b><bdi>${esc(p.name)}</bdi>${p.sample ? '<span class="tag">sample</span>' : ""}${p.note ? NOTE : ""}</b><time>${d ? esc(fmt(d)) : ""}</time></span>
    <span class="items">${x.length ? x.map(s => {
      const key = p.id + s.it.id; next[key] = s.cls;
      const just = s.cls === "ok" && prevSt[key] && prevSt[key] !== "ok";
      return `<span class="it ${s.cls}${just ? " just" : ""}">${s.cls === "ok" ? CHECK : '<i class="dot"></i>'}<bdi aria-hidden="true">${esc(s.it.label)}</bdi> <em aria-hidden="true">${esc(s.short)}</em>${s.cls === "ok" ? "" : `<button type="button" class="do" data-item="${esc(s.it.id)}" aria-label="Mark ${esc(s.it.label)} for ${esc(p.name)} delivered" title="Mark delivered">${CHECK}</button>`}</span>`;
    }).join("") : '<span class="it none">No deliverables yet</span>'}</span></div>`;
  }).join("");
  prevSt = next;
}
let macCount = null;
function setMacCount(n) { if (MAC && n !== macCount) { macCount = n; mac("set_count", { late: n }).catch(() => {}); } }
function renderWelcome() {
  if ($("choices").childElementCount) return;
  $("choices").innerHTML = Object.entries(PRESETS).map(([k, p]) =>
    `<button type="button" class="choice" data-preset="${k}"><span class="mk">${ICONS[k]}</span><span class="tx"><b>${esc(p.name)}</b><span class="d">${esc(p.desc)}</span></span><span class="chev">${CHEV}</span></button>`).join("");
}

$("choices").addEventListener("click", e => {
  const b = e.target.closest(".choice"); if (!b) return;
  const key = b.dataset.preset;
  if (signupOn() && !signedUp()) { showStep2(key); return; }
  startWith(key);
});
function startWith(key) {
  if (state.setup) return;
  state.preset = key; state.settings = presetSettings(key); state.setup = true;
  state.projects = makeSamples(key);
  prevCounts = null; filter = null;
  save(); render();
  $("step2").hidden = true; $("step1").hidden = false;
  $("addBtn").focus({ preventScroll: true });
}
$("counts").addEventListener("click", e => { const b = e.target.closest(".cnt"); if (!b) return; filter = filter === b.dataset.f ? null : b.dataset.f; render(); });
$("list").addEventListener("click", e => {
  const a = e.target.closest("[data-act]");
  if (a) { const act = a.dataset.act; if (act === "clear-samples") clearSamples(); else if (act === "add") openSheet(null); else if (act === "backup") { exportBackup(); $("addBtn").focus({ preventScroll: true }); } else if (act === "backup-later") { setBackupMem({ ...backupMem(), snooze: Date.now() + SNOOZE_DAYS * DAY }); render(); $("addBtn").focus({ preventScroll: true }); toast("Back up any time in Settings"); } else if (act === "all") { showAll(); $("counts").querySelector(".cnt")?.focus({ preventScroll: true }); } return; }
  if (Date.now() - tickedAt < 400) return; // the rows just moved: a double click must not land on another one
  const b = e.target.closest(".job"), t = e.target.closest(".do");
  if (t) { deliver(b.dataset.id, t.dataset.item); return; }
  if (b) openSheet(state.projects.find(p => p.id === b.dataset.id));
});
let tickedAt = 0;
function deliver(pid, id) {
  const find = () => state.projects.find(p => p.id === pid)?.items.find(i => i.id === id);
  const it = find(); if (!it || it.done) return;
  tickedAt = Date.now();
  it.done = true; it.on = ymd(today);
  save(); render();
  ([...$("list").querySelectorAll(".job")].find(j => j.dataset.id === pid)?.querySelector(".open") || $("addBtn")).focus({ preventScroll: true });
  toast(it.label + " delivered", () => { const now = find(); if (now) { now.done = false; now.on = null; save(); render(); } });
}
$("addBtn").addEventListener("click", () => openSheet(null));
$("find").addEventListener("input", e => { query = e.target.value.trim(); render(); $("list").scrollTop = 0; });
$("homeBtn").addEventListener("click", () => { if (!state.setup) return; showAll(); $("list").scrollTop = 0; });

function clearSamples() {
  const before = state.projects;
  state.projects = state.projects.filter(p => !p.sample);
  save(); render(); setMenu(false);
  toast("Samples cleared", () => { state.projects = before; save(); render(); });
}

/* ---------- Toast ---------- */
let toastT;
function toast(msg, undo, force) {
  if (!force && Date.now() - saveFailedAt < 300) return; // keep the save error on screen
  $("toastMsg").textContent = msg; delete $("toast").dataset.forSheet;
  const a = $("toastAct"); a.hidden = !undo;
  a.onclick = () => { $("toast").classList.remove("on"); undo && undo(); toast("Put back"); };
  $("toast").classList.add("on"); clearTimeout(toastT);
  toastT = setTimeout(() => $("toast").classList.remove("on"), undo ? 8000 : 3000);
}

/* ---------- "..." menu ---------- */
const menu = $("menu"), moreBtn = $("moreBtn");
const menuItems = () => [...menu.querySelectorAll("button,a[href]")].filter(b => !b.hidden && !b.closest("[hidden]"));
function setMenu(on, focusFirst) {
  menu.classList.toggle("on", on); moreBtn.setAttribute("aria-expanded", String(on));
  if (on && focusFirst) menuItems()[0]?.focus();
}
moreBtn.addEventListener("click", e => { e.stopPropagation(); const on = !menu.classList.contains("on"); setMenu(on, on && e.detail === 0); });
moreBtn.addEventListener("keydown", e => { if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); setMenu(true, true); } });
menu.addEventListener("keydown", e => {
  const items = menuItems(), i = items.indexOf(doc.activeElement);
  if (e.key === "ArrowDown") { e.preventDefault(); items[(i + 1) % items.length].focus(); }
  else if (e.key === "ArrowUp") { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
  else if (e.key === "Escape") { setMenu(false); moreBtn.focus(); }
  else if (e.key === "Tab") setMenu(false);
});
function onDocClick(e) { if (!menu.contains(e.target)) setMenu(false); }
document.addEventListener("click", onDocClick);
menu.querySelectorAll("[data-theme]").forEach(b => b.addEventListener("click", () => { setTheme(b.dataset.theme); setMenu(false); moreBtn.focus(); }));
$("mClearSamples").addEventListener("click", clearSamples);
$("mSettings").addEventListener("click", () => { setMenu(false); openSettings(); });
$("mUpdates").addEventListener("click", () => { if (signedUp()) return; setMenu(false); openUpdates(); });
function setTheme(t) { if (!THEMES.includes(t)) return; state.theme = t; save(); applyTheme(); }

/* ---------- Dialog helpers: focus in, focus trap, Escape, focus back ---------- */
let openVeil = null, returnFocus = null;
function showVeil(v, focusEl) {
  returnFocus = doc.activeElement;
  if ($("toast").dataset.forSheet) $("toast").classList.remove("on"); // its Undo would replace what is being opened
  v.hidden = false; v.classList.remove("on"); void v.offsetWidth; v.classList.add("on");
  openVeil = v;
  $("panel").setAttribute("aria-hidden", "true"); $("panel").inert = true;
  (focusEl || v.querySelector("input,button"))?.focus({ preventScroll: true });
}
function hideVeil(v) {
  v.hidden = true; v.classList.remove("on"); openVeil = null;
  $("panel").removeAttribute("aria-hidden"); $("panel").inert = false;
  if (returnFocus && doc.contains(returnFocus) && !returnFocus.closest("[hidden]")) returnFocus.focus({ preventScroll: true });
  else (state.setup ? $("addBtn") : $("choices").querySelector("button"))?.focus({ preventScroll: true });
}
function onDocKey(e) {
  if (!openVeil) {
    if (e.key === "Escape") {
      if (menu.classList.contains("on")) { setMenu(false); return; }
      if (!$("step2").hidden) { e.preventDefault(); startWith(pendingPreset); return; }
      if (state.setup && showAll()) { e.preventDefault(); return; }
      if (MAC) { e.preventDefault(); mac("hide_panel"); }
    }
    return;
  }
  if (e.key === "Escape") { e.preventDefault(); openVeil === $("veil") ? dismissSheet() : openVeil === $("setVeil") ? closeSettings() : hideVeil(openVeil); return; }
  if (e.key !== "Tab") return;
  const f = [...openVeil.querySelectorAll("button,input,textarea,select,[tabindex]")].filter(x => !x.disabled && !x.hidden && x.offsetParent !== null && x.tabIndex >= 0);
  if (!f.length) return;
  const first = f[0], last = f[f.length - 1];
  if (e.shiftKey && doc.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && doc.activeElement === last) { e.preventDefault(); first.focus(); }
}
document.addEventListener("keydown", onDocKey);

/* ---------- Project sheet ---------- */
let draft = null, editingId = null, openedAs = "", sameName = { name: "", at: 0 }; // the repeated name already warned about
function whenText(it) {
  if (it.from == null) return it.by ? "" : "Pick a due date.";
  const base = "Due " + daysText(it.from, it.to) + " after " + state.settings.after;
  const d = parse(draft.date);
  if (!d || it.by) return base + (it.by ? ", but you promised a date." : ".");
  const a = add(d, it.from), b = add(d, it.to);
  return base + (it.from === it.to ? " (" + fmt(a) + ")." : " (" + fmt(a) + " to " + fmt(b) + ").");
}
function dlHTML(it, i) {
  const fixed = it.from == null;
  return `<div class="dl" data-i="${i}">
    <div class="hd"><input class="in" data-k="label" dir="auto" value="${esc(it.label)}" maxlength="40" placeholder="Deliverable name" aria-label="Deliverable name">
      <label class="tick"><input type="checkbox" data-k="done" ${it.done ? "checked" : ""}> Delivered</label>
      <button type="button" class="x" data-k="remove" aria-label="Remove ${esc(it.label || "this deliverable")}" title="Remove">${CROSS}</button></div>
    <div class="when">${esc(whenText(it))}</div>
    <div class="row2"><label class="fld">${fixed ? "Due on" : "Promised date"}<input type="date" data-k="by" value="${esc(it.by || "")}"></label>
      <label class="fld" ${it.done ? "" : "hidden"}>Delivered on<input type="date" data-k="on" max="${ymd(today)}" value="${esc(it.on || "")}"></label></div></div>`;
}
function drawDls(focusIndex) {
  $("dls").innerHTML = draft.items.map(dlHTML).join("") || '<p class="hint">No deliverables yet.</p>';
  const have = new Set(draft.items.map(i => i.label.toLowerCase()));
  const extra = state.settings.types.filter(t => !have.has(t.label.toLowerCase()));
  $("adds").innerHTML = draft.items.length >= MAX_ITEMS ? `<p class="hint" role="status">That's ${MAX_ITEMS}, the most one project can hold.</p>` : extra.map(t => `<button type="button" class="link" data-type="${esc(t.id)}">+ ${esc(t.label)}</button>`).join("") +
    '<button type="button" class="link" data-type="">+ Add deliverable</button>';
  drawNoAlert();
  if (focusIndex != null) $("dls").querySelector(`.dl[data-i="${focusIndex}"] [data-k=label]`)?.focus();
}
/* Without a date there is nothing to alert about: say so while the form is open. */
function drawNoAlert() {
  const left = draft.items.filter(i => !i.done), open = left.filter(i => status(draft, i).none), el = $("noAlert");
  const byEvent = !draft.date && open.some(i => i.from != null);
  el.textContent = byEvent ? `${open.length === left.length ? "No alerts" : "Some deliverables won't alert"} until you add the ${state.settings.dateLabel.toLowerCase()}.` : `No alert for ${open.map(i => i.label.trim() || "a deliverable").join(", ")} until you pick a due date.`;
  el.hidden = !MAC || !state.alerts || !open.length;
}
function refreshWhen() { drawNoAlert();  $("dls").querySelectorAll(".dl").forEach(el => { const it = draft.items[+el.dataset.i]; el.querySelector(".when").textContent = whenText(it); }); }
$("dls").addEventListener("input", e => {
  const el = e.target.closest(".dl"); if (!el) return;
  const it = draft.items[+el.dataset.i], k = e.target.dataset.k;
  if (k === "label") { it.label = e.target.value; el.querySelector("[data-k=remove]").setAttribute("aria-label", "Remove " + (it.label || "this deliverable")); drawNoAlert(); }
  else if (k === "by") { it.by = date(e.target.value); refreshWhen(); }
  else if (k === "on") { it.on = date(e.target.value); e.target.removeAttribute("aria-invalid"); }
});
$("dls").addEventListener("change", e => {
  const el = e.target.closest(".dl"); if (!el || e.target.dataset.k !== "done") return;
  const it = draft.items[+el.dataset.i]; it.done = e.target.checked;
  const onF = el.querySelector("[data-k=on]");
  if (it.done && !it.on) { it.on = ymd(today); onF.value = it.on; }
  onF.closest(".fld").hidden = !it.done; drawNoAlert();
});
$("dls").addEventListener("click", e => {
  const b = e.target.closest("[data-k=remove]"); if (!b) return;
  const i = +b.closest(".dl").dataset.i; draft.items.splice(i, 1); drawDls();
  ($("dls").querySelector(`.dl[data-i="${Math.min(i, draft.items.length - 1)}"] [data-k=remove]`) || $("adds").querySelector("button"))?.focus();
});
$("adds").addEventListener("click", e => {
  const b = e.target.closest("[data-type]"); if (!b || draft.items.length >= MAX_ITEMS) return;
  const t = state.settings.types.find(x => x.id === b.dataset.type);
  draft.items.push({ id: uid(), label: t ? t.label : "", from: t ? t.from : null, to: t ? t.to : null, by: null, done: false, on: null });
  drawDls(draft.items.length - 1);
});
$("fDate").addEventListener("input", e => { draft.date = date(e.target.value); refreshWhen(); });
function openSheet(p) {
  if (!p && state.projects.length >= MAX_PROJECTS) { toast(`Jise holds up to ${MAX_PROJECTS.toLocaleString()} projects. Remove one first.`); return; }
  editingId = p ? p.id : null;
  draft = p ? JSON.parse(JSON.stringify(p)) : {
    id: uid(), name: "", date: null, note: "", sample: false,
    items: state.settings.types.filter(t => !t.optional).map(t => ({ id: uid(), label: t.label, from: t.from, to: t.to, by: null, done: false, on: null })),
  };
  $("shTitle").textContent = p ? "Edit project" : "New project";
  $("nameLbl").textContent = state.settings.nameLabel;
  $("dateLbl").textContent = state.settings.dateLabel;
  $("fName").value = draft.name; $("fDate").value = draft.date || ""; $("fNote").value = draft.note;
  $("sheetErr").hidden = true; $("fName").removeAttribute("aria-invalid"); sameName = { name: "", at: 0 };
  $("delBtn").hidden = !p; disarm($("delBtn"), "Remove");
  drawDls();
  openedAs = sheetNow();
  showVeil($("veil"), p ? null : $("fName"));
}
function sheetNow() { return JSON.stringify([$("fName").value.trim(), date($("fDate").value), $("fNote").value.trim(), draft.items]); }
function closeSheet() { hideVeil($("veil")); draft = null; editingId = null; }
/* Closing without saving: if anything was changed, Undo opens the form again with the changes in it. */
function dismissSheet() {
  if (!draft) return;
  if (sheetNow() === openedAs) { closeSheet(); return; }
  const kept = { ...draft, name: $("fName").value, date: date($("fDate").value), note: $("fNote").value }, id = editingId, was = openedAs;
  closeSheet();
  toast("Changes not saved", () => {
    openSheet(kept); editingId = id; openedAs = was;
    if (!id) { $("shTitle").textContent = "New project"; $("delBtn").hidden = true; }
  });
  $("toast").dataset.forSheet = "1";
}
function sheetError(text) { const er = $("sheetErr"); er.textContent = text; er.hidden = false; er.scrollIntoView({ block: "nearest" }); }
$("cancelBtn").addEventListener("click", dismissSheet);
$("veil").addEventListener("click", e => { if (e.target === $("veil")) dismissSheet(); });
$("sheet").addEventListener("submit", e => {
  e.preventDefault();
  if (!draft) return;
  draft.name = $("fName").value.trim(); draft.date = date($("fDate").value); draft.note = $("fNote").value.trim();
  $("sheetErr").hidden = true;
  if (!draft.name) { sheetError("Add a name first."); $("fName").setAttribute("aria-invalid", "true"); $("fName").focus(); return; }
  const ahead = draft.items.findIndex(i => i.done && i.on > ymd(today));
  if (ahead >= 0) {
    sheetError(`${draft.items[ahead].label.trim() || "Deliverable"} can't be delivered on a day that hasn't come yet.`);
    $("dls").querySelector(`.dl[data-i="${ahead}"] [data-k=on]`).setAttribute("aria-invalid", "true"); return;
  }
  const key = draft.name.toLowerCase(), was = state.projects.find(p => p.id === editingId);
  if (was?.name.toLowerCase() !== key && state.projects.some(p => p !== was && !p.sample && p.name.toLowerCase() === key)) {
    if (sameName.name !== key) sameName = { name: key, at: Date.now() };
    if (Date.now() - sameName.at < 600) { sheetError(`${draft.name} is already in your list. Save again to keep both.`); return; } // a double click is not a yes
  }
  draft.items.forEach(i => { i.label = i.label.trim() || "Deliverable"; if (!i.done) i.on = null; });
  const clean = normProject({ ...draft, sample: editingId ? draft.sample : false });
  const idx = state.projects.findIndex(p => p.id === editingId);
  if (idx >= 0) state.projects[idx] = clean; else state.projects.push(clean);
  const wasNew = idx < 0;
  if (wasNew) setQuery(""); // so the new one is seen
  closeSheet(); save(); render();
  toast(wasNew ? "Project added" : "Saved");
  keepStorage();
});
function disarm(b, text) { b.dataset.arm = ""; b.textContent = text; clearTimeout(b._t); }
function armed(b, text, armText) {
  if (b.dataset.arm === "1") { disarm(b, text); return true; }
  b.dataset.arm = "1"; b.textContent = armText; clearTimeout(b._t); b._t = setTimeout(() => disarm(b, text), 4000); return false;
}
$("delBtn").addEventListener("click", () => {
  if (!armed($("delBtn"), "Remove", "Tap again to remove")) return;
  const idx = state.projects.findIndex(p => p.id === editingId); if (idx < 0) return;
  const [gone] = state.projects.splice(idx, 1);
  closeSheet(); save(); render();
  toast(gone.name + " removed", () => { state.projects.splice(Math.min(idx, state.projects.length), 0, gone); save(); render(); });
});

/* ---------- Settings ---------- */
function drawSettings() {
  $("presetSeg").innerHTML = Object.entries(PRESETS).map(([k, p]) => `<button type="button" role="radio" data-preset="${k}" aria-checked="${k === state.preset}">${esc(k === "anything" ? "Anything" : p.name)}</button>`).join("");
  $("types").innerHTML = state.settings.types.map((t, i) => `<div class="ty" data-i="${i}">
    <div class="hd"><input class="in" data-k="label" dir="auto" value="${esc(t.label)}" maxlength="40" aria-label="Deliverable name">
      <label class="tick"><input type="checkbox" data-k="optional" ${t.optional ? "checked" : ""}> Optional</label>
      <button type="button" class="x" data-k="remove" aria-label="Remove ${esc(t.label)}" title="Remove">${CROSS}</button></div>
    <div class="days">Due <input class="in" type="number" inputmode="numeric" min="0" max="3650" data-k="from" value="${t.from ?? ""}" aria-label="${esc(t.label)}: earliest, days after ${esc(state.settings.after)}"> to
      <input class="in" type="number" inputmode="numeric" min="0" max="3650" data-k="to" value="${t.to ?? ""}" aria-label="${esc(t.label)}: latest, days after ${esc(state.settings.after)}"> days after ${esc(state.settings.after)}</div></div>`).join("") +
    '<p class="hint">Optional ones are not added to new projects; add them when needed. Leave the days empty to pick a date for each project.</p>';
  $("backupInfo").textContent = backupText();
  drawAlerts();
  applyTheme();
}
function openSettings() { drawSettings(); disarm($("wipeBtn"), "Clear all data"); showVeil($("setVeil"), $("setDone")); }
function closeSettings() {
  state.settings.types = state.settings.types.map(normType).filter(Boolean);
  save(); hideVeil($("setVeil")); render();
}
$("setDone").addEventListener("click", closeSettings);
$("setVeil").addEventListener("click", e => { if (e.target === $("setVeil")) closeSettings(); });
$("themeSeg").addEventListener("click", e => { const b = e.target.closest("[data-theme]"); if (b) setTheme(b.dataset.theme); });
$("presetSeg").addEventListener("click", e => {
  const b = e.target.closest("[data-preset]"); if (!b || b.dataset.preset === state.preset) return;
  const before = { preset: state.preset, settings: state.settings };
  state.preset = b.dataset.preset; state.settings = presetSettings(state.preset);
  save(); drawSettings(); $("presetSeg").querySelector(`[data-preset="${state.preset}"]`).focus();
  toast("Now using " + PRESETS[state.preset].name.toLowerCase(), () => { Object.assign(state, before); save(); if (openVeil === $("setVeil")) drawSettings(); render(); });
});
$("types").addEventListener("input", e => {
  const row = e.target.closest(".ty"); if (!row) return;
  const t = state.settings.types[+row.dataset.i], k = e.target.dataset.k;
  if (k === "label") t.label = e.target.value;
  else if (k === "from" || k === "to") t[k] = int(e.target.value);
  save();
});
$("types").addEventListener("change", e => {
  const row = e.target.closest(".ty"); if (!row) return;
  const t = state.settings.types[+row.dataset.i];
  if (e.target.dataset.k === "optional") t.optional = e.target.checked;
  if (e.target.dataset.k === "from" || e.target.dataset.k === "to") { Object.assign(t, normDays(t)); row.querySelector("[data-k=from]").value = t.from ?? ""; row.querySelector("[data-k=to]").value = t.to ?? ""; }
  save();
});
$("types").addEventListener("click", e => {
  const b = e.target.closest("[data-k=remove]"); if (!b) return;
  const i = +b.closest(".ty").dataset.i; state.settings.types.splice(i, 1); save(); drawSettings();
  ($("types").querySelector(`.ty[data-i="${Math.min(i, state.settings.types.length - 1)}"] [data-k=remove]`) || $("addType")).focus();
});
$("addType").addEventListener("click", () => {
  if (state.settings.types.length >= MAX_TYPES) { toast(`That's ${MAX_TYPES}, the most this list can hold.`); return; }
  state.settings.types.push({ id: uid(), label: "New deliverable", from: 7, to: 14, optional: true });
  save(); drawSettings();
  const inp = $("types").querySelector(`.ty[data-i="${state.settings.types.length - 1}"] [data-k=label]`); inp.focus(); inp.select();
});
async function exportBackup() {
  const text = JSON.stringify({ app: "jise", exported: new Date().toISOString(), ...state }, null, 2), name = "jise-backup-" + ymd(new Date()) + ".json";
  if (MAC) {
    try { if (!(await mac("save_backup", { name, contents: text }))) return; } catch (_) { toast("Couldn't save the backup there. Try another folder."); return; }
    backedUp("Backup saved"); return;
  }
  const blob = new Blob([text], { type: "application/json" });
  const a = doc.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name;
  doc.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  backedUp("Backup saved to your downloads");
}
function backedUp(msg) { markBackedUp(); $("backupInfo").textContent = backupText(); render(); toast(msg); }
async function pickBackup() {
  if (!MAC) { $("importFile").click(); return; }
  let text;
  try { text = await mac("open_backup"); } catch (e) { toast(e === "too big" ? "That file is too big to be a Jise backup." : "Couldn't read that file."); return; }
  if (text != null) importText(text);
}
$("exportBtn").addEventListener("click", exportBackup);
$("instExport").addEventListener("click", exportBackup);
$("importBtn").addEventListener("click", pickBackup);
$("welcomeImport").addEventListener("click", pickBackup);
$("importFile").addEventListener("change", async e => {
  const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
  if (f.size > MAX_IMPORT_BYTES) { toast("That file is too big to be a Jise backup."); return; }
  let text = ""; try { text = await f.text(); } catch (_) {}
  importText(text);
});
function importText(text) {
  let data = null;
  try { data = JSON.parse(text); } catch (_) { data = null; }
  if (!data || typeof data !== "object" || !(Array.isArray(data.projects) || data.settings)) { toast("That file isn't a Jise backup."); return; }
  const cut = { items: 0, projects: 0, badItems: 0, badProjects: 0 }, loaded = normalize(data, cut);
  if (!loaded.projects.length) { toast(cut.badProjects ? "Couldn't read any project in that backup. Your list is unchanged." : "That backup has no projects in it. Your list is unchanged."); return; }
  const before = state, memBefore = backupMem();
  state = loaded; state.setup = true;
  const made = Date.parse(data.exported);
  setBackupMem({ since: Date.now() }); markBackedUp(made <= Date.now() ? made : Date.now());
  save(); applyTheme(); drawSettings(); render(); keepStorage();
  const notes = [cut.badProjects && plural(cut.badProjects, "project") + " couldn't be read.", cut.badItems && plural(cut.badItems, "deliverable") + " couldn't be read.", cut.projects && plural(cut.projects, "project") + " didn't fit.", cut.items && plural(cut.items, "deliverable") + ` didn't fit (${MAX_ITEMS} per project).`].filter(Boolean);
  toast(["Backup loaded, " + plural(state.projects.length, "project") + (notes.length ? "." : ""), ...notes].join(" "), () => { state = before; setBackupMem(memBefore); save(); applyTheme(); if (openVeil === $("setVeil")) drawSettings(); render(); });
}
$("wipeBtn").addEventListener("click", () => {
  if (!armed($("wipeBtn"), "Clear all data", "Tap again to clear everything")) return;
  const before = state, memBefore = backupMem();
  try { localStorage.removeItem(KEY); localStorage.removeItem(BACKUP_KEY); } catch (_) {}
  state = fresh(); state.theme = before.theme; save();
  hideVeil($("setVeil")); prevCounts = null; filter = null; render(); applyTheme();
  $("choices").querySelector("button")?.focus();
  toast("All data cleared", () => { state = before; setBackupMem(memBefore); save(); render(); });
});

/* ---------- Install and offline ---------- */
const APP_MODES = ["standalone", "window-controls-overlay", "minimal-ui"].map(m => matchMedia(`(display-mode: ${m})`));
const isInstalledMode = () => APP_MODES.some(q => q.matches) || navigator.standalone === true;
let standalone = !!MAC || isInstalledMode();
if (standalone) document.documentElement.classList.add("standalone");
let installEvt = null;
const INSTALL_KEY = "jise.install";
const ua = navigator.userAgent;
const isIOS = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
const isAndroid = /Android/.test(ua);
const isInApp = /FBAN|FBAV|FB_IAB|Instagram|WhatsApp|Line\/|Snapchat|TikTok|musical_ly|Twitter|LinkedInApp|; wv\)/.test(ua);
const isFirefox = /Firefox\/|FxiOS/.test(ua);
const isEdge = /Edg(A|iOS)?\//.test(ua);
const isChrome = /Chrome\/|CriOS/.test(ua) && !isEdge && !/OPR\//.test(ua);
const isSafari = /Safari/.test(ua) && !/Chrome|Chromium|CriOS|FxiOS|Edg|OPR/.test(ua);
const installMem = () => { try { return JSON.parse(localStorage.getItem(INSTALL_KEY) || "null") || {}; } catch (_) { return {}; } };
const remember = o => { try { localStorage.setItem(INSTALL_KEY, JSON.stringify({ ...installMem(), ...o })); } catch (_) {} };
const STEPS = {
  ios: ["Tap Share {share} at the bottom of Safari.", "Scroll down, tap “Add to Home Screen”.", "Tap “Add”."],
  macSafari: ["Click Share {share} at the top right of Safari.", "Choose “Add to Dock”.", "Click “Add”."],
  chrome: ["Click {vdots} at the top right of Chrome.", "Choose “Cast, save and share”.", "Choose “Install page as app”.", "Click “Install”."],
  edge: ["Click {hdots} at the top right of Edge.", "Choose “Apps”.", "Choose “Install this site as an app”.", "Click “Install”."],
  android: ["Tap {vdots} at the top right of Chrome.", "Tap “Install app” or “Add to Home screen”.", "Tap “Install”."],
  firefox: ["Firefox can't install web apps.", "Copy the link below.", "Open it in Chrome or Edge, then install."],
  inapp: ["This app's browser can't install Jise.", "Copy the link below.", "Open it in Chrome or Safari, then install."],
};
const LEDES = {
  ios: "These buttons are in Safari itself, below this page.",
  macSafari: "These buttons are in Safari itself, above this page.",
  chrome: "These buttons are in Chrome itself, above this page.",
  edge: "These buttons are in Edge itself, above this page.",
  android: "These buttons are in Chrome itself, above this page.",
  firefox: "One extra step first.", inapp: "One extra step first.",
};
const HINTS = {
  macSafari: "Or move the mouse to the very top of the screen until the menu bar appears, then File, Add to Dock.",
  chrome: "You may also see an install icon at the right end of the address bar.",
  edge: "You may also see an install icon at the right end of the address bar.",
  ios: "On iPad, Share is at the top right.",
};
const ICON = {
  share: '<path d="M5.5 6.5h-1a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h7a1 1 0 0 0 1-1v-6a1 1 0 0 0-1-1h-1"/><path d="M8 1.8v8M5.6 4.2L8 1.8l2.4 2.4"/>',
  vdots: '<circle cx="8" cy="3.5" r="1.1" fill="currentColor" stroke="none"/><circle cx="8" cy="8" r="1.1" fill="currentColor" stroke="none"/><circle cx="8" cy="12.5" r="1.1" fill="currentColor" stroke="none"/>',
  hdots: '<circle cx="3.5" cy="8" r="1.1" fill="currentColor" stroke="none"/><circle cx="8" cy="8" r="1.1" fill="currentColor" stroke="none"/><circle cx="12.5" cy="8" r="1.1" fill="currentColor" stroke="none"/>',
};
const icon = k => '<svg class="ico" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICON[k] + "</svg>";
const plainStep = t => t.replace(/\{[vh]dots\}/g, "the menu").replace(/\s*\{\w+\}/g, "");
function stepNode(t) { // text with {icon} tokens; text goes in as text, icons are fixed markup
  const li = document.createElement("li");
  t.split(/(\{\w+\})/).forEach(part => {
    const m = /^\{(\w+)\}$/.exec(part);
    if (m && ICON[m[1]]) li.insertAdjacentHTML("beforeend", icon(m[1])); else if (part) li.append(part);
  });
  return li;
}
/* A small picture of the browser window: where the button is, and that this page sits below it. */
function diagram(k) {
  const page = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="none" class="ln" stroke-dasharray="3 3"/><text class="lt" x="${x + w / 2}" y="${y + h / 2 + 4}" text-anchor="middle" font-size="11">this page</text>`;
  const ring = (cx, cy) => `<circle class="hi" cx="${cx}" cy="${cy}" r="9" fill="none" stroke-width="1.6"/>`;
  const g = (k2, cx, cy) => `<g transform="translate(${cx - 6} ${cy - 6}) scale(.75)" class="hi" fill="none" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${ICON[k2]}</g>`;
  let body;
  if (k === "ios") body = `<rect x="70" y="2" width="100" height="92" rx="12" fill="none" class="ln"/><rect x="82" y="12" width="76" height="10" rx="5" fill="none" class="ln"/>${page(80, 28, 80, 36)}<line x1="70" y1="72" x2="170" y2="72" class="ln"/>${ring(120, 83)}${g("share", 120, 83)}`;
  else if (k === "macSafari") body = `<rect x="2" y="2" width="236" height="92" rx="8" fill="none" class="ln"/><line x1="2" y1="26" x2="238" y2="26" class="ln"/><circle cx="14" cy="14" r="3" class="lf"/><circle cx="24" cy="14" r="3" class="lf"/><circle cx="34" cy="14" r="3" class="lf"/><rect x="60" y="8" width="120" height="12" rx="6" fill="none" class="ln"/>${ring(214, 14)}${g("share", 214, 14)}${page(12, 34, 216, 52)}`;
  else body = `<rect x="2" y="2" width="236" height="92" rx="8" fill="none" class="ln"/><line x1="2" y1="26" x2="238" y2="26" class="ln"/><rect x="12" y="8" width="170" height="12" rx="6" fill="none" class="ln"/>${ring(222, 14)}${g(k === "edge" ? "hdots" : "vdots", 222, 14)}${page(12, 34, 216, 52)}`;
  return `<svg class="where" viewBox="0 0 240 96" role="img" aria-label="The button is in the browser's own toolbar, outside this page">${body}</svg>`;
}
function installKind() {
  if (isInApp) return "inapp";
  if (isIOS) return "ios";
  if (isFirefox) return "firefox";
  if (isAndroid) return "android";
  if (isEdge) return "edge";
  if (isSafari) return "macSafari";
  return "chrome";
}
const ALL = [["iPhone or iPad", "ios"], ["Safari on a Mac", "macSafari"], ["Chrome on a computer", "chrome"], ["Edge", "edge"], ["Android", "android"], ["Firefox", "firefox"]];
function openInstallSteps() {
  const k = installKind();
  $("instLede").textContent = LEDES[k];
  $("instWhere").innerHTML = k === "firefox" || k === "inapp" ? "" : diagram(k);
  $("instSteps").replaceChildren(...STEPS[k].map(stepNode));
  if (HINTS[k]) { const p = document.createElement("li"); p.className = "tip"; p.textContent = HINTS[k]; $("instSteps").append(p); }
  $("instMove").hidden = !((k === "ios" || k === "macSafari") && realProjects().length); // these keep the installed app's data apart from Safari's
  $("instCopyRow").hidden = !(k === "firefox" || k === "inapp"); $("instCopied").textContent = "";
  $("instAll").replaceChildren(...ALL.filter(([, key]) => key !== k).flatMap(([name, key]) => { const dt = document.createElement("dt"); dt.textContent = name; const dd = document.createElement("dd"); dd.textContent = STEPS[key].map(plainStep).join(" "); return [dt, dd]; }));
  $("instOthers").open = false;
  showVeil($("instVeil"), $("instCopyRow").hidden ? $("instDone") : $("instCopy"));
}
$("instDone").addEventListener("click", () => hideVeil($("instVeil")));
$("instVeil").addEventListener("click", e => { if (e.target === $("instVeil")) hideVeil($("instVeil")); });
$("instCopy").addEventListener("click", async () => {
  const link = location.href.split("#")[0];
  try { await navigator.clipboard.writeText(link); $("instCopied").textContent = "Link copied."; }
  catch (_) { $("instCopied").textContent = link; }
});
const onMac = /Macintosh/.test(ua) && !isIOS && !MAC;
function openMacSheet() { $("macMove").hidden = !realProjects().length; $("macBrowser").hidden = standalone; showVeil($("macVeil"), $("macGet")); }
$("macDone").addEventListener("click", () => hideVeil($("macVeil")));
$("macVeil").addEventListener("click", e => { if (e.target === $("macVeil")) hideVeil($("macVeil")); });
$("macExport").addEventListener("click", exportBackup);
$("macBrowser").addEventListener("click", () => { hideVeil($("macVeil")); browserInstall(); });
$("welcomeMac").hidden = !onMac; $("welcomeMac").addEventListener("click", openMacSheet);
function startInstall() { if (onMac) openMacSheet(); else browserInstall(); }
async function browserInstall() {
  if (!installEvt) { openInstallSteps(); return; }
  const evt = installEvt; installEvt = null;
  try { evt.prompt(); const r = await evt.userChoice; if (r && r.outcome === "accepted") onInstalled(); } catch (_) { openInstallSteps(); }
}
function onInstalled() { remember({ installed: true }); updateInstallUI(); toast("Installed. Open Jise from your apps."); }
function updateInstallUI() {
  if (onMac) { // offer the Mac app instead of the browser's install
    $("installText").textContent = "Jise is now a Mac app"; $("installGo").textContent = "Get it"; $("mInstall").textContent = "Get the Mac app";
    $("installBar").hidden = !!(installMem().macHidden || !state.setup);
    return;
  }
  const m = installMem(), hide = standalone || m.installed;
  $("mInstall").hidden = !!hide;
  $("installBar").hidden = !!(hide || m.dismissed || !state.setup);
}
addEventListener("beforeinstallprompt", e => { e.preventDefault(); installEvt = e; });
addEventListener("appinstalled", () => { installEvt = null; if (!installMem().installed) onInstalled(); });
$("mInstall").addEventListener("click", () => { setMenu(false); startInstall(); });
$("installGo").addEventListener("click", startInstall);
$("installX").addEventListener("click", () => { remember(onMac ? { macHidden: true } : { dismissed: true }); updateInstallUI(); toast("Hidden. Install any time from the \u2026 menu."); moreBtn.focus(); });

/* ---------- Installed window: small, top right, and remembered ----------
   Why the first version did nothing: it ran before the window had its final size, only when it was
   wider than 600 px, and marked itself done even when the browser ignored it. Now it runs after load,
   checks the result and retries, skips maximised or full-screen windows, and restores the user's own
   size and place on later launches. Browsers only honour this in installed or app windows. */
const WIN_KEY = "jise.window";
let canSizeWindow = false;
let ownMoveAt = 0;
function compactBounds() {
  const w = 380, h = 640, m = 16, sx = screen.availLeft || 0, sy = screen.availTop || 0;
  return { w, h, x: sx + screen.availWidth - w - m, y: sy + m };
}
function savedBounds() { try { const b = JSON.parse(localStorage.getItem(WIN_KEY) || "null"); return b && [b.w, b.h, b.x, b.y].every(Number.isFinite) && b.w >= 300 && b.h >= 400 ? b : null; } catch (_) { return null; } }
function rememberBounds() { if (!canSizeWindow || doc !== document) return; try { localStorage.setItem(WIN_KEY, JSON.stringify({ w: outerWidth, h: outerHeight, x: screenX, y: screenY })); } catch (_) {} }
function placeWindow(b, tries = 0) {
  ownMoveAt = Date.now();
  try { resizeTo(b.w, b.h); } catch (_) {}
  try { moveTo(b.x, b.y); } catch (_) {}
  setTimeout(() => {
    const off = Math.abs(outerWidth - b.w) > 8 || Math.abs(outerHeight - b.h) > 8;
    if (off && tries < 3) placeWindow(b, tries + 1); else rememberBounds();
  }, 400);
}
const isMaximised = () => !!document.fullscreenElement || (outerWidth >= screen.availWidth - 2 && outerHeight >= screen.availHeight - 2);
function startInstalledWindow() {
  if (canSizeWindow || isIOS || isAndroid) return;
  canSizeWindow = true;
  $("mCompact").hidden = false;
  const start = () => setTimeout(() => { if (!isMaximised()) placeWindow(savedBounds() || compactBounds()); }, 150);
  if (document.readyState === "complete") start(); else addEventListener("load", start, { once: true });
  let rt; addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { if (Date.now() - ownMoveAt > 1500) rememberBounds(); }, 600); });
  addEventListener("pagehide", rememberBounds);
  document.addEventListener("visibilitychange", () => { if (document.hidden) rememberBounds(); });
}
if (standalone && !MAC) startInstalledWindow();
/* Installing from a tab: Chrome moves this same page into the app window without reloading it,
   so the display mode changes after start. That is the case that left the first window big. */
APP_MODES.forEach(q => q.addEventListener?.("change", () => {
  if (!isInstalledMode() || standalone) return;
  standalone = true;
  document.documentElement.classList.add("standalone");
  startInstalledWindow(); updateInstallUI();
}));
$("mCompact").addEventListener("click", () => { setMenu(false); placeWindow(compactBounds()); });

/* ---------- Float on top (Document Picture-in-Picture, Chrome and Edge desktop) ---------- */
let pipWin = null;
const canFloat = !!MAC || "documentPictureInPicture" in window && !isIOS && !isAndroid;
$("floatBtn").hidden = !canFloat; $("mFloat").hidden = !canFloat;
function setFloatUI(on) {
  $("floatBtn").setAttribute("aria-pressed", String(on));
  $("floatBtn").setAttribute("aria-label", on ? "Bring Jise back" : "Float on top");
  $("floatBtn").title = on ? "Bring Jise back into its window" : "Float on top of other windows";
  $("mFloat").querySelector(".t1").textContent = on ? "Stop floating" : "Float on top";
}
let pinned = false;
async function floatOnTop() {
  if (MAC) { pinned = !pinned; await mac("set_pinned", { on: pinned }); setPinUI(); return; }
  if (pipWin) { pipWin.close(); return; }
  let w;
  try { w = await window.documentPictureInPicture.requestWindow({ width: 380, height: 600 }); }
  catch (_) { toast("This browser won't let Jise float right now."); return; }
  const d = w.document;
  d.documentElement.lang = "en"; d.documentElement.className = "pip"; d.documentElement.dataset.theme = state.theme;
  d.title = "Jise";
  const css = d.createElement("link"); css.rel = "stylesheet"; css.href = new URL("app.css", location.href).href;
  const ready = new Promise(r => { css.onload = r; css.onerror = r; setTimeout(r, 1500); });
  d.head.append(css);
  await ready;
  closeAllSheets();
  const move = [...document.body.children].filter(n => n.id !== "floatNote" && n.tagName !== "SCRIPT");
  d.body.append(...move);
  doc = d; pipWin = w;
  d.addEventListener("keydown", onDocKey); d.addEventListener("click", onDocClick);
  document.getElementById("floatNote").hidden = false;
  setFloatUI(true); applyTheme();
  w.addEventListener("pagehide", bringBack, { once: true });
}
function closeAllSheets() { setMenu(false); if (openVeil) { openVeil === $("veil") ? dismissSheet() : openVeil === $("setVeil") ? closeSettings() : hideVeil(openVeil); } }
function bringBack() {
  if (doc === document) return;
  closeAllSheets();
  const note = document.getElementById("floatNote");
  [...doc.body.children].forEach(n => document.body.insertBefore(n, note));
  doc = document; pipWin = null;
  note.hidden = true;
  setFloatUI(false); applyTheme();
  $("floatBtn").focus({ preventScroll: true });
}
$("floatBtn").addEventListener("click", floatOnTop);
$("mFloat").addEventListener("click", () => { setMenu(false); floatOnTop(); });
document.getElementById("bringBack").addEventListener("click", () => { if (pipWin) pipWin.close(); else bringBack(); });
/* ---------- Mac app: pin, start at login, quit, drag by the top bar ---------- */
function setPinUI() {
  const text = pinned ? "Stop keeping open" : "Keep open on top";
  $("floatBtn").setAttribute("aria-pressed", String(pinned)); $("floatBtn").setAttribute("aria-label", text); $("floatBtn").title = text;
  $("mFloat").querySelector(".t1").textContent = text;
  $("mFloat").querySelector(".t2").textContent = "Stays above other windows when you click away.";
}
if (MAC) {
  document.documentElement.classList.add("mac-app");
  setPinUI();
  const login = $("mLogin"); let atLogin = false;
  const showLogin = on => { atLogin = on; login.setAttribute("aria-checked", String(on)); login.querySelector(".chk").innerHTML = on ? CHECK : ""; };
  login.hidden = $("mQuit").hidden = false; showLogin(false);
  mac("login_state").then(showLogin, () => {});
  login.addEventListener("click", async () => {
    setMenu(false);
    try { await mac("set_login", { on: !atLogin }); showLogin(!atLogin); toast(atLogin ? "Jise will start when you log in" : "Jise won't start at login"); }
    catch (_) { toast("Couldn't change that. Move Jise to Applications first."); }
  });
  $("mQuit").addEventListener("click", () => mac("quit"));
  document.querySelector("header").addEventListener("mousedown", e => { if (e.button === 0 && !e.target.closest("button")) mac("drag"); });
  document.querySelectorAll(".repo").forEach(a => a.addEventListener("click", e => { e.preventDefault(); mac("open_repo"); }));
  addEventListener("jise:tick", () => { checkDay(); checkUpdate(); });
  $("gAlerts").hidden = false; $("inBrowser").hidden = true;
  $("alertsOn").addEventListener("change", e => { state.alerts = e.target.checked; save(); drawAlerts(); });
  $("alertsTest").addEventListener("click", async () => { try { await mac("ask_alerts"); await mac("test_alert"); } catch (_) {} setTimeout(drawAlerts, 1500); });
  $("updateGo").addEventListener("click", () => { mac("download_update"); toast("Open the download, then drag Jise to Applications and replace the old one."); });
  $("updateX").addEventListener("click", () => { setUpdateMem({ ...updateMem(), hide: updateMem().latest }); showUpdate(); moreBtn.focus(); });
  document.querySelectorAll(".ver").forEach(e => { e.textContent = " " + MAC.version; });
}
async function drawAlerts() {
  if (!MAC) return;
  $("alertsOn").checked = state.alerts; $("alertsTest").hidden = !state.alerts;
  let s = "ask"; try { s = await mac("alerts_state"); } catch (_) {}
  $("alertsInfo").textContent = state.alerts && s === "off" ? "macOS is blocking them. Open System Settings, Notifications, Jise and allow them."
    : "The day before something is due, on the day, and when it becomes overdue. At 9 in the morning.";
}

/* ---------- Mac app: is there a newer version? Asks GitHub once a day and sends nothing about you ---------- */
const UPDATE_KEY = "jise.update"; // { at: last check, latest: "1.2.0", hide: version the person closed the message for }
const updateMem = () => { try { return JSON.parse(localStorage.getItem(UPDATE_KEY) || "null") || {}; } catch (_) { return {}; } };
const setUpdateMem = o => { try { localStorage.setItem(UPDATE_KEY, JSON.stringify(o)); } catch (_) {} };
function newer(a, b) { // is version a after version b?
  const x = String(a).split(".").map(Number), y = String(b).split(".").map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
}
function showUpdate() {
  const m = updateMem(), on = !!m.latest && newer(m.latest, MAC.version) && m.hide !== m.latest;
  $("updateBar").hidden = !on;
  if (on) $("updateText").textContent = "Update available: Jise " + m.latest;
}
async function checkUpdate() {
  const m = updateMem();
  if (Math.abs(Date.now() - (m.at || 0)) >= DAY) {
    setUpdateMem({ ...m, at: Date.now() });
    try {
      const r = await fetch("https://api.github.com/repos/GTAsamlofty/jise/releases/latest", { credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store" });
      const v = r.ok && /^v?(\d+\.\d+\.\d+)$/.exec((await r.json()).tag_name);
      if (v) setUpdateMem({ ...updateMem(), latest: v[1] });
    } catch (_) { setUpdateMem({ ...updateMem(), at: Date.now() - DAY + 36e5 }); } // offline: try again in an hour
  }
  showUpdate();
}
if (!MAC && "serviceWorker" in navigator && location.protocol !== "file:") {
  addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}

/* ---------- Day change: checked once a minute and when the window comes back ---------- */
function checkDay() { const t = new Date(); t.setHours(0, 0, 0, 0); if (t.getTime() !== today.getTime()) { today = t; render(); syncAlerts(); } }
setInterval(checkDay, 60000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) checkDay(); });
addEventListener("storage", e => { if (e.key === KEY) { state = load(); applyTheme(); render(); } });

/* ---------- Optional email sign-up (fire and forget, never blocks the app) ---------- */
const entry = id => (String(id).startsWith("entry.") ? String(id) : "entry." + id);
function signupOn() { return /^https:\/\/docs\.google\.com\/forms\//.test(SIGNUP.formAction) && !!SIGNUP.email; }
function signedUp() { try { return JSON.parse(localStorage.getItem(SIGNUP_KEY) || "null")?.done === true; } catch (_) { return false; } }
function markSignedUp() { try { localStorage.setItem(SIGNUP_KEY, JSON.stringify({ done: true, at: new Date().toISOString() })); } catch (_) {} refreshUpdates(); }
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
function sendSignup(email, type) {
  if (!navigator.onLine) return false;
  const body = new URLSearchParams();
  body.set(entry(SIGNUP.email), email);
  if (SIGNUP.type) body.set(entry(SIGNUP.type), type || "");
  if (SIGNUP.source) body.set(entry(SIGNUP.source), "jise-web");
  fetch(SIGNUP.formAction, { method: "POST", mode: "no-cors", keepalive: true, headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: body.toString() })
    .then(markSignedUp, () => {});
  return true;
}
function mountForm(host, onDone, skipText) {
  host.replaceChildren($("signupTpl").content.cloneNode(true));
  const f = host.querySelector("form"), inp = f.elements.email, err = f.querySelector(".err");
  f.querySelector("[data-act=skip]").textContent = skipText;
  f.querySelector("[data-act=skip]").addEventListener("click", () => onDone(false));
  inp.addEventListener("input", () => { err.hidden = true; inp.removeAttribute("aria-invalid"); });
  f.addEventListener("submit", e => {
    e.preventDefault();
    const email = inp.value.trim();
    if (!email || email.length > 254 || !EMAIL_RE.test(email)) {
      err.textContent = email ? "That email doesn't look right. Check it, or skip." : "Type your email first, or skip.";
      err.hidden = false; inp.setAttribute("aria-invalid", "true"); inp.focus(); return;
    }
    const bot = f.elements.website.value !== "";
    const sent = bot ? true : sendSignup(email, pendingPreset || state.preset);
    onDone(sent);
  });
  return inp;
}
let pendingPreset = null;
function showStep2(key) {
  pendingPreset = key;
  const inp = mountForm($("step2"), sent => { startWith(pendingPreset); if (sent) toast("You're on the list."); }, "Skip");
  $("step1").hidden = true; $("step2").hidden = false;
  $("welcome").scrollTop = 0;
  inp.focus({ preventScroll: true });
}
function openUpdates() {
  pendingPreset = null;
  const inp = mountForm($("upSheet"), sent => { hideVeil($("upVeil")); if (sent) toast("You're on the list."); }, "Not now");
  showVeil($("upVeil"), inp);
}
$("upVeil").addEventListener("click", e => { if (e.target === $("upVeil")) hideVeil($("upVeil")); });
function refreshUpdates() {
  const b = $("mUpdates"); b.hidden = !signupOn();
  const done = signedUp(); b.textContent = done ? "You're on the list" : "Get updates";
  b.setAttribute("aria-disabled", String(done)); b.classList.toggle("done", done);
  $("fineLine").textContent = signupOn() ? "Your projects stay on this device. Email is optional." : "Your projects stay on this device.";
}
refreshUpdates();

/* ---------- About link ---------- */
document.querySelectorAll(".repo").forEach(a => { if (/^https:\/\//.test(REPO_URL)) a.href = REPO_URL; else a.hidden = true; });

installReady = true;
applyTheme();
render();
if (MAC) { syncAlerts(); checkUpdate(); }
if (!isFirefox) keepStorage(); // Firefox asks the person, so there it waits until they save a project
})();
