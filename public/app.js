'use strict';
const BOOT_HASH = location.hash; window.SH_LANDING = window.SH_LANDING || location.href;
// per-test landing: /lsat etc. (server sets <html data-exam>) or ?exam=lsat on any landing; value = template id, read by consent.js for analytics
window.SH_EXAM = (() => { const ok = v => { v = String(v || '').toLowerCase(); if (v === 'usmle') v = 'usmle1'; if (v === 'step2') v = 'usmle2'; return v !== 'custom' && window.TEMPLATES && TEMPLATES.get(v) ? v : null; };
  try { return ok(document.documentElement.dataset.exam) || ok(new URL(window.SH_LANDING).searchParams.get('exam')); } catch { return null; } })(); // original URL (UTM/gclid) before replaceState strips the query
const signupMeta = () => { const o = { lang: (navigator.language || '').slice(0, 35) }; try { const ft = window.SHConsent?.firstTouch(); if (ft) o.ft = ft; if (window.SHConsent?.adsOk?.()) o.ads = true; } catch { /* ignore */ } return o; };
// GA4 events: queued until consent.js loads; consent.js drops PII and never throws
const track = (n, p) => { try { if (window.SHConsent && SHConsent.track) SHConsent.track(n, p); else (window.SHQ = window.SHQ || []).push([n, p]); } catch { /* never break the app */ } };
const STD_SUBJ = ['Chem/Phys', 'CARS', 'Bio/Biochem', 'Psych/Soc'], subjParam = s => STD_SUBJ.includes(s) ? s : 'custom';
const PLAN_VALUE = { monthly: 4.99, yearly: 39, lifetime: 100 };
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const tip = (t, focus = true) => ' data-tip="' + esc(t) + '" aria-label="' + esc(t) + '"' + (focus ? ' tabindex="0"' : '');
const pad = n => String(n).padStart(2, '0');
const DAY = 864e5;
const dk = d => { d = new Date(d); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
// Time zone: every instant -> day/hour/wall-clock conversion uses the user's zone (Settings), not the device's.
// Calendar dates (k2d/addD/dk on them) are plain dates and stay zone-free. Unset = America/Los_Angeles, like the server.
const utz = () => S ? (TZ.valid(S.settings.timezone) ? S.settings.timezone : TZ.DEFAULT) : (TZ.guess() || TZ.DEFAULT);
const ik = t => TZ.key(t, utz()), wallHM = t => { const p = TZ.parts(t, utz()); return pad(p.h) + ':' + pad(p.mi); }, wallToUtc = (k, hm) => TZ.toUtc(k, hm, utz());
const dayShift = () => { const s = S && S.settings; return { h: s ? +s.dayStartHour || 0 : 0, m: s ? +s.dayStartMinute || 0 : 0 }; };
const dayKey = d => { const o = dayShift(); return TZ.key(d, utz(), o.h, o.m); };
const k2d = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const addD = (d, n) => { d = new Date(d); d.setDate(d.getDate() + n); return d; };
// Active study time. Same function as the tab title's today total, which calls Segments.studySec.
const dur = savedStudySec;
function sessionBreak(s) {
  const gaps = typeof Segments !== 'undefined' && Segments.gapSec ? Segments.gapSec(Segments.segmentsOf(s)) : 0;
  return Math.max(0, (+(s && s.breakSec) || 0) + gaps);
}
const fmtH = s => { s = Math.round((s || 0) / 60); const h = Math.floor(s / 60), m = s % 60; return h ? `${h}h ${pad(m)}m` : `${m}m`; };
// y-axis: nice time ticks (3-5) and compact labels
const niceT = mx => { const st = [300, 900, 1800, 3600, 7200, 10800, 14400, 21600, 43200, 86400, 172800, 360000, 720000, 1800000, 3600000, 7200000, 18000000]; const s = st.find(x => mx / x <= 4) || Math.ceil(mx / 4 / 3600000) * 3600000, n = Math.max(2, Math.ceil(mx / s - 1e-9)); return { top: s * n, ticks: [...Array(n + 1)].map((_, i) => i * s) }; };
const tickT = s => { const m = Math.round(s / 60); return !m ? '0' : m % 60 ? fmtH(s) : m / 60 + 'h'; };
const yGrid = (ticks, top, pos) => ticks.map(t => `<span class="yg" style="bottom:${pos(t / top)}"><i>${tickT(t)}</i></span>`).join('');
const fmtClock = s => { s = Math.max(0, Math.floor(s)); return `${Math.floor(s / 3600)}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`; };
const LOC = () => (window.SHI18N && SHI18N.lang) || undefined;
const fmtTime = d => new Date(d).toLocaleTimeString(LOC(), { hour: '2-digit', minute: '2-digit', timeZone: utz() });
const fmtDate = (d, o = { month: 'short', day: 'numeric' }) => new Date(d).toLocaleDateString(LOC(), o); // calendar dates (k2d)
const fmtInst = (t, o = { month: 'short', day: 'numeric' }) => new Date(t).toLocaleDateString(LOC(), { ...o, timeZone: utz() }); // instants
const daysUntil = k => Math.round((k2d(k) - k2d(ik(Date.now()))) / DAY);
const MEDAL_ORDER = ['platinum', 'gold', 'silver', 'bronze'];
const medalOf = sec => { const t = S.settings.medals || {}; for (const m of MEDAL_ORDER) if (t[m] && sec >= t[m] * 60) return m; return null; };

const BRAND = 'StudyHertz';
const TITLES = { timer: 'Timer', dash: 'Dashboard', sess: 'Sessions', cal: 'Calendar', stats: 'Stats', mcat: 'MCAT practice exams', plan: 'Exams & To-dos', trophy: 'Trophies', data: 'Import / Export', set: 'Settings', admin: 'Bug reports', users: 'Users' };
document.querySelectorAll('[data-brand]').forEach(e => (e.textContent = BRAND));
// landing pages keep their server-rendered title (per-test SEO title); the app uses the brand once signed in
const LANDING_TITLE = BRAND === 'StudyHertz' ? document.title : BRAND; document.title = LANDING_TITLE;
let landingDone = false;
let ME = null, S = null, ST = null, view = localStorage.view || 'timer', sel = localStorage.subject || null, authMode = 'login';
const UI = { mode: localStorage.timerMode || 'stopwatch', target: +localStorage.countdownMin || 25, pomo: JSON.parse(localStorage.pomo || 'null'), selected: new Set(), layout: localStorage.sessLayout || 'list',
  range: localStorage.statsRange || '30d', calMonth: ik(Date.now()).slice(0, 7), taskView: 'inbox' };

async function api(url, method = 'GET', body) {
  const r = await fetch(url, { method, headers: body !== undefined ? { 'Content-Type': 'application/json' } : {}, body: body !== undefined ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
  const data = r.headers.get('content-type')?.includes('json') ? await r.json() : await r.text();
  if (r.status === 401 && !url.startsWith('/api/login') && !url.startsWith('/api/password')) { showAuth(); throw new Error('Not logged in'); }
  if (r.status === 402 && data && data.paywall) { showPaywall(true); throw new Error(data.error); }
  if (!r.ok) throw new Error(data.error || 'Request failed');
  if (method !== 'GET' && !url.startsWith('/api/achievements') && !url.startsWith('/api/log')) achSoon();
  return data;
}
function toast(msg, action, fn) {
  const t = $('toast'); $('toastMsg').textContent = msg; $('toastAct').textContent = action || ''; $('toastAct').classList.toggle('hid', !action);
  $('toastAct').onclick = async () => { t.classList.remove('show'); if (fn) await fn(); };
  t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), action ? 6000 : 2400);
}
const color = name => { const c = (S && S.subjectMeta[name] && S.subjectMeta[name].color) || '#868e96'; return window.SubjectColor ? SubjectColor.color(c) : c; }; // stored colours are clamped for readability at display time
const opt = (list, cur, blank) => (blank !== undefined ? `<option value="">${esc(blank)}</option>` : '') + list.map(x => `<option ${x === cur ? 'selected' : ''}>${esc(x)}</option>`).join('');
// Goal rings on the dashboard: ease from the last shown value (0 on first load) to the current one, count the % with it,
// draw a check once a goal completes, and keep every ring live (with a circling hairline) while a timer runs. Reduced motion: values jump, nothing moves.
// Animation fidelity follows the 3D quality setting in Settings (one helper, read everywhere). OS reduced motion always wins (level 0).
// 0 = no motion (end states) · 1 Low = one-shot fills only · 2 Medium = default · 3 High = richer feature motion, Liftoff exhaust trail, comet tail (never whole-drawing tilt)
function animLevel() { if (matchMedia('(prefers-reduced-motion: reduce)').matches) return 0; let q = localStorage.t3dQuality;
  if (!q || q === 'auto') { try { q = (JSON.parse(localStorage.t3dAuto || 'null') || {}).tier; } catch { q = null; } } return q === 'low' ? 1 : q === 'high' ? 3 : 2; }
function applyAnimLevel() { document.documentElement.dataset.anim = animLevel(); }
applyAnimLevel(); matchMedia('(prefers-reduced-motion: reduce)').addEventListener?.('change', applyAnimLevel);
const GA = (() => { const last = new Map(), still = () => animLevel() < 1, C = 2 * Math.PI * 84, clamp = v => Math.min(1, Math.max(0, v));
  const set = (el, p) => { const fg = el.querySelector('.ring-fg'); if (fg) { fg.style.strokeDashoffset = C * (1 - clamp(p)); fg.style.opacity = p > 0.001 ? '' : '0'; } }; // no lone round-cap dot at 0%
  const count = (el, a, b) => { const t = el.querySelector('.g-pct'); if (!t) return; if (still() || Math.round(a * 100) === Math.round(b * 100)) { t.textContent = Math.round(b * 100) + '%'; return; }
    const t0 = performance.now(), D = 700, e = x => 1 - Math.pow(1 - x, 3); const f = now => { const k = Math.min(1, (now - t0) / D); if (!t.isConnected) return; t.textContent = Math.round((a + (b - a) * e(k)) * 100) + '%'; if (k < 1) requestAnimationFrame(f); }; requestAnimationFrame(f); };
  return {
    from: (k, p) => still() ? p : last.has(k) ? last.get(k) : 0,
    play() { const els = [...document.querySelectorAll('.goal-ring[data-gk]')]; requestAnimationFrame(() => requestAnimationFrame(() => els.forEach((el, i) => { const k = el.dataset.gk, p = +el.dataset.p, a = still() ? p : last.has(k) ? last.get(k) : 0;
      el.style.setProperty('--gd', i * 70 + 'ms'); set(el, p); count(el, a, p); if (p >= 1 && a < 1 && !still()) el.classList.add('g-new'); last.set(k, p); }))); },
    // every goal ring with a running timer stays live: base (saved) seconds + the active session
    live() { if (!S.active || !UI.gaBase) return; if (UI.gaDay && UI.gaDay !== dayKeyNow() && !GA.live.rendering) { GA.live.rendering = true; Promise.resolve(render()).finally(() => { GA.live.rendering = false; }); return; } document.querySelectorAll('.goal-ring[data-gk]').forEach(el => { const k = el.dataset.gk, g = UI.gaBase[k]; if (!g || !g.goal) return; const d = g.done + goalLiveAdd(k), p = d / g.goal; if (Math.abs(p - +el.dataset.p) < 0.0005) return;
      const was = +el.dataset.p; el.dataset.p = p; set(el, p); const t = el.querySelector('.g-pct'); if (t) t.textContent = Math.round(p * 100) + '%'; const dt = el.querySelector('.g-done-t'); if (dt) dt.textContent = fmtH(d).length > 7 ? (d / 3600).toFixed(1) + 'h' : fmtH(d);
      if (p >= 1 && was < 1) { el.dataset.done = ''; el.classList.add('g-new'); } last.set(k, p); }); } }; })();
document.addEventListener('visibilitychange', () => { document.documentElement.classList.toggle('tab-hidden', document.hidden); if (!document.hidden) cometSync(true); });
// One shared clock for every circling line (goal rings + timer ring): phase = ((now - session start) / period) mod 1, so they stay in lockstep
// across re-renders, views and tabs. Each new line is anchored once; returning to a hidden tab restarts them at the synced angle.
const COMET_S = 9;
function cometSync(force) { const a = S && S.active; if (!a || a.paused || animLevel() < 2) return; const ph = ((Date.now() - new Date(a.start)) / 1000) % COMET_S, stay = cometSync.k === a.start;
  document.querySelectorAll('.g-comet').forEach(el => { const k = String(a.start), re = force || (el.dataset.sync && el.dataset.sync !== k); if (stay) el.classList.add('g-stay'); if (el.dataset.sync === k && !force) return; el.dataset.sync = k; if (re) { el.style.animation = 'none'; void el.getBoundingClientRect(); el.style.animation = ''; } el.style.animationDelay = -ph.toFixed(3) + 's'; }); cometSync.k = a.start; }
const ring = (r, pct, cls = '') => { const c = 2 * Math.PI * r; return `<circle cx="100" cy="100" r="${r}" class="ring-bg"/><circle cx="100" cy="100" r="${r}" class="ring-fg ${cls}" style="stroke-dasharray:${c};stroke-dashoffset:${c * (1 - Math.min(1, Math.max(0, pct)))}${pct > 0.001 ? '' : ';opacity:0'}"/>`; };
const statCards = items => `<div class="grid4">${items.map(([v, l, id]) => `<div class="stat"><b${id ? ` id="${id}"` : ''}>${v}</b><span>${l}</span></div>`).join('')}</div>`;

// ---------- notifications, sound, wake lock ----------
function beep(times = 2) { try { const ctx = new (window.AudioContext || window.webkitAudioContext)(); for (let i = 0; i < times; i++) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = 880; o.connect(g); g.connect(ctx.destination); const t = ctx.currentTime + i * 0.35; g.gain.setValueAtTime(0.2, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3); o.start(t); o.stop(t + 0.3); } } catch { /* no audio */ } }
async function notify(title, body) {
  beep(); if (!('Notification' in window) || Notification.permission !== 'granted') return toast(title + (body ? ' — ' + body : ''));
  try { const reg = await navigator.serviceWorker?.getRegistration(); if (reg) return reg.showNotification(title, { body, icon: '/icon-192.png' }); new Notification(title, { body, icon: '/icon-192.png' }); } catch { toast(title); }
}
let wakeLock = null;
async function keepAwake(on) { try { if (on && !wakeLock && 'wakeLock' in navigator) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => (wakeLock = null)); } else if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; } } catch { /* unsupported */ } }
// ---------- deploy updates ----------
// New workers skipWaiting()+claim(). Open and newly opened tabs reload once so the new shell runs.
// The timer is server-backed; the selected subject and view live in localStorage. A modal with unsaved
// input waits until it closes. A second controllerchange inside 15s is ignored: WebKit can fire another
// one after reload (the favicon snapshot used to chain hard refreshes).
const SW_VERSION_POLL = 2000;
let shUpdateBoot = false, swReg = null, swPending = '', swReloading = false, swPinging = false;
try { shUpdateBoot = sessionStorage.getItem('shUpdateBoot') === '1'; if (shUpdateBoot) sessionStorage.removeItem('shUpdateBoot'); } catch { /* ignore */ }
function swReloadDecision(s) {
  const now = +s.now || 0, last = +s.lastReloadAt || 0;
  if (s.reason === 'controller') {
    if (!s.hadController) return 'skip'; // first install claim is not a deploy
    if (last && now - last < 15000) return 'skip';
  } else if (s.reason === 'version') {
    if (!s.remote || !s.local || s.remote === s.local) return 'skip';
    if (s.reloadedFor === s.remote && (+s.reloadCount || 0) >= 2) return 'skip'; // stale HTML must not loop
  } else return 'skip';
  if (s.dirty) return 'defer';
  return 'reload';
}
function fieldDirty(el) {
  if (!el || el.disabled) return false;
  if (el.tagName === 'SELECT') return [...el.options].some(o => o.selected !== o.defaultSelected);
  const t = el.type;
  if (t === 'button' || t === 'submit' || t === 'reset') return false;
  if (t === 'checkbox' || t === 'radio') return el.checked !== el.defaultChecked;
  return el.value !== el.defaultValue;
}
function formDirty(root) {
  if (!root || !root.querySelectorAll) return false;
  for (const el of root.querySelectorAll('input, textarea, select')) if (fieldDirty(el)) return true;
  return false;
}
function unsavedModalOpen() {
  try {
    const dlg = document.getElementById('dlg');
    if (dlg && dlg.open && formDirty(dlg)) return true;
    const tour = document.querySelector('.tour');
    if (tour && formDirty(tour)) return true;
    const auth = document.getElementById('auth');
    if (auth && !auth.classList.contains('hid') && formDirty(document.getElementById('authForm'))) return true;
    const gate = document.getElementById('termsGate');
    if (gate && formDirty(gate)) return true;
  } catch { /* ignore */ }
  return false;
}
function swStorage() {
  const o = { lastReloadAt: 0, reloadCount: 0, reloadedFor: '' };
  try { o.lastReloadAt = +sessionStorage.shReloadAt || 0; o.reloadCount = +sessionStorage.shReloadCount || 0; o.reloadedFor = sessionStorage.shReloadedFor || ''; } catch { /* ignore */ }
  return o;
}
function swCommitReload(version) {
  if (swReloading) return;
  swReloading = true;
  try {
    sessionStorage.shReloadAt = String(Date.now());
    sessionStorage.shUpdateBoot = '1'; // next paint is an update, not a first open: skip the load-in
    if (version) {
      const prev = sessionStorage.shReloadedFor || '';
      sessionStorage.shReloadCount = String(version === prev ? (+sessionStorage.shReloadCount || 0) + 1 : 1);
      sessionStorage.shReloadedFor = version;
    }
    if (typeof view === 'string' && view && view !== 'logev' && view !== 'loglive') localStorage.view = view;
    if (sel) localStorage.subject = sel;
    const n = document.getElementById('tNote');
    if (n && n.value !== n.defaultValue) sessionStorage.shPendingNote = n.value;
  } catch { /* storage blocked */ }
  location.reload();
}
function swRequest(reason, extra) {
  const st = swStorage(), meta = document.querySelector('meta[name="studyhertz-build"]');
  const d = swReloadDecision(Object.assign({ reason, now: Date.now(), local: meta && meta.content || '', dirty: unsavedModalOpen() }, st, extra || {}));
  if (d === 'defer') { swPending = reason === 'version' ? (extra && extra.remote) || '' : 'controller'; return; }
  if (d === 'reload') swCommitReload(reason === 'version' ? (extra && extra.remote) || '' : '');
}
function swFlush() {
  if (!swPending || swReloading || unsavedModalOpen()) return;
  const pending = swPending; swPending = '';
  if (pending === 'controller') swRequest('controller', { hadController: true });
  else swRequest('version', { remote: pending });
}
async function swPing(forceUpdate) {
  if (!('serviceWorker' in navigator) || swPinging || swReloading) return;
  swPinging = true;
  try {
    let remote = '';
    try { const r = await fetch('/api/version', { cache: 'no-store', credentials: 'same-origin' }); if (r.ok) remote = (await r.json()).version || ''; } catch { /* offline */ }
    const meta = document.querySelector('meta[name="studyhertz-build"]'), local = meta && meta.content || '', changed = !!(remote && local && remote !== local);
    if (forceUpdate || changed) { try { const reg = swReg || await navigator.serviceWorker.getRegistration(); swReg = reg || swReg; if (reg) await reg.update(); } catch { /* ignore */ } }
    if (!swReloading && changed) swRequest('version', { remote });
  } finally { swPinging = false; }
}
if ('serviceWorker' in navigator && window.isSecureContext) {
  let hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    const first = !hadController; hadController = true;
    if (first) return;
    swRequest('controller', { hadController: true });
  });
  const regp = navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(() => navigator.serviceWorker.register('/sw.js'));
  regp.then(reg => { swReg = reg; swPing(true); }).catch(() => {});
  document.addEventListener('visibilitychange', () => { if (!document.hidden) swPing(true); });
  window.addEventListener('focus', () => swPing(true));
  setInterval(() => { if (!document.hidden) swPing(false); }, SW_VERSION_POLL); // version compare; update() immediately when it changes
}

// ---------- auth ----------
let oauthErr = '', oauthPending = false, oauthProvider = '';
{ const rc = new URLSearchParams(location.search).get('ref'); if (rc && /^[A-Za-z0-9]{6,12}$/.test(rc)) localStorage.shRef = rc.toUpperCase(); } // referral code from /?ref=CODE (URL left intact for UTM attribution)
const refCode = () => localStorage.shRef || '';
{ const q = new URLSearchParams(location.search), aff = q.get('aff'), rc = q.get('ref'), code = aff && /^[A-Za-z0-9_-]{3,24}$/.test(aff) ? 'aff:' + aff.toUpperCase() : rc && /^[A-Za-z0-9]{6,12}$/.test(rc) ? 'ref:' + rc.toUpperCase() : '';
  if (code) { let done = {}; try { done = JSON.parse(localStorage.shLeads || '{}'); } catch { /* ignore */ } if (!done[code]) { done[code] = 1; try { localStorage.shLeads = JSON.stringify(done); } catch { /* ignore */ } track('generate_lead', { lead_source: code.slice(0, 3) === 'aff' ? 'affiliate' : 'referral', currency: 'USD', value: 0 }); } }
  if (aff && code.slice(0, 3) === 'aff') fetch('/api/aff/click', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ code: aff }) }).catch(() => {}); }
const affQ = new URLSearchParams(location.search).get('affiliate'); let BILL = { enabled: false }; const billingQ = new URLSearchParams(location.search).get('billing'); if (billingQ) history.replaceState(null, '', location.pathname);
{ const q = new URLSearchParams(location.search); if (q.has('welcome') || q.has('oauth_error') || q.has('complete_signup')) { oauthPending = q.has('complete_signup'); if (q.get('welcome') === '1') { localStorage.onboard = '1'; setTimeout(() => window.SHConsent?.signup(), 0); const m = sessionStorage.shOauth || 'google'; sessionStorage.shOauth = ''; track('sign_up', { method: m }); track('trial_start', { method: m, trial_days: 30 }); } }
{ const q = new URLSearchParams(location.search); if (!q.has('welcome') && !q.has('oauth_error') && !q.has('complete_signup') && sessionStorage.shOauth) sessionStorage.shOauthLogin = sessionStorage.shOauth; if (q.has('oauth_error')) sessionStorage.shOauth = ''; oauthErr = q.get('oauth_error') || ''; const kq = new URLSearchParams(); ['msclkid', 'ttclid'].forEach(k => { const v = q.get(k); if (v) kq.set(k, v); }); const ks = kq.toString(); history.replaceState(null, '', location.pathname + (ks ? '?' + ks : '') + location.hash); } } // keep Microsoft Ads msclkid (UET) and TikTok ttclid (pixel)
fetch('/api/public-config').then(r => r.json()).then(c => { if (c && c.billing && c.billing.plans && !c.billing.plans.lifetime) $('planLifetime')?.classList.add('hid'); if (c && c.billing === null) { $('pricing')?.classList.add('hid'); $('pricingLink')?.classList.add('hid'); return; } // pricing is in the HTML; hide only when billing is explicitly off
  if (location.pathname === '/pricing') setTimeout(() => $('pricing')?.scrollIntoView({ block: 'start' }), 50); }).catch(() => {});
// signed-out defaults when /api/me is unreachable (crawlers, outages): show the landing page, never an error page
const ME_FALLBACK = { user: null, needsSetup: false, registrationOpen: true, oauth: [] };
async function boot() {
  if (oauthErr) landingDone = true;
  const me = await api('/api/me').catch(() => ME_FALLBACK);
  if (!me.user && oauthPending) { oauthPending = false; const pe = await api('/api/oauth/pending').catch(() => ({})); if (pe.pending) { oauthProvider = pe.provider; landingDone = true; authMode = 'oauth'; showAuth(me); return; } }
  if (!me.user) { authMode = me.needsSetup ? 'setup' : 'login'; showAuth(me); return; }
  if (me.termsRequired) return termsGate(me.termsRequired);
  if (!document.querySelector('meta[name=robots]')) document.head.insertAdjacentHTML('beforeend', '<meta name="robots" content="noindex">'); // the signed-in app is never indexed
  if (sessionStorage.shOauthLogin) { track('login', { method: sessionStorage.shOauthLogin }); sessionStorage.shOauthLogin = sessionStorage.shOauth = ''; }
  ME = me.user; document.title = BRAND; try { localStorage.shAuthed = '1'; } catch { /* ignore */ } $('auth').classList.add('hid'); $('landing').classList.add('hid'); { const app = $('app'); if (app.classList.contains('hid')) armLogo(); if (shUpdateBoot) { settleLogo.hold = 0; const w = document.querySelector('#app .sh-wave'); if (w) w.classList.add('sh-drawn'); } app.classList.remove('hid'); } // showing the shell is a cold open: the logo wave may draw once. An update reload already drew it.
  { const nb = $('nav'), ex = nb.querySelector('[data-v=users]'); if (ME.admin && !ex) { nb.insertAdjacentHTML('beforeend', '<button data-v="users" title="Users" aria-label="Users"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/></svg><span>Users</span></button>'); nb.lastElementChild.onclick = () => go('users'); } else if (!ME.admin && ex) ex.remove(); } // admin-only
  BILL = me.billing || { enabled: false }; billBar(); emailBar();
  try { const lang = (window.SHI18N && SHI18N.lang) || 'en', plan = BILL.lifetime ? 'lifetime' : BILL.subscribed ? ((BILL.subscription && BILL.subscription.plan) || 'monthly') : BILL.exempt ? 'comped' : BILL.enabled ? (BILL.readOnly ? 'expired' : 'trial') : 'free'; window.SHConsent?.identify(ME.id, { plan, language: lang }); } catch { /* ignore */ }
  try { const ft = window.SHConsent?.firstTouch(); if (ft && localStorage.shFTSent !== String(ME.id)) api('/api/attribution', 'POST', { ...ft, lang: navigator.language || '', ...(window.SHConsent?.adsOk?.() ? { ads: true } : {}) }).then(() => { localStorage.shFTSent = String(ME.id); }).catch(() => {}); } catch { /* ignore */ }
  await load();
  if (affQ) { view = 'set'; api('/api/affiliates/me?sync=1').then(r => { if (affQ === 'connected') toast(r.affiliate && r.affiliate.connect.ready ? 'Payouts are set up' : 'Payout setup saved. Stripe may still need a few details.'); if (view === 'set') render(); }).catch(() => {}); }
  { const pl = S.settings && S.settings.lang, cur = window.SHI18N && SHI18N.lang; let ls = null; try { ls = localStorage.lang; } catch { /* ignore */ }
    if (pl && cur && pl !== cur && !ls && !SHI18N.pathLang) { try { localStorage.lang = pl; } catch { /* ignore */ } location.reload(); return; }
    if (cur && ls && pl !== ls) api('/api/settings', 'POST', { lang: ls }).catch(() => {}); }
  { const lm = /^#\/admin\/logs\/([\w-]{1,40})$/.exec(BOOT_HASH); if (lm && ME && ME.admin) { UI.logEv = lm[1]; view = "logev"; } else if (BOOT_HASH === '#/admin/live' && ME && ME.admin) view = 'loglive'; }
  render.suppressEnter = !!shUpdateBoot; render.painted = false; go(view); // cold open: the page load-in plays on this paint, not when the same view refreshes. Update reloads suppress it.
  if (billingQ === 'success') billingDone(); else if (billingQ === 'cancel') toast('Checkout cancelled. You were not charged.');
  else if (BILL.readOnly && !sessionStorage.paywallSeen) showPaywall();
  if (localStorage.onboard === '1') { localStorage.onboard = ''; setTimeout(tour, 600); }
  setTimeout(refRewards, 1500);
  swFlush();
}
// clickwrap: account creation stays disabled until the box is checked and a birth year is entered
function syncAgree() { $('aSubmit').disabled = false; if (authMode !== 'login' && $('aAgree').checked && /^\d{4}$/.test($('aBirth').value.trim())) $('aErr').textContent = ''; }
// exam template picker (signup): fills the editable subject/activity lists; Custom starts empty
const tplLines = id => $(id).value.split('\n').map(x => x.trim()).filter(Boolean);
function tplFill() { const t = TEMPLATES.get($('aTpl').value) || TEMPLATES.LIST[0]; $('aSubj').value = t.subjects.join('\n'); $('aActs').value = t.activities.join('\n'); $('aSubj').placeholder = 'e.g. Algebra'; if (t.id === 'custom') $('aTplMore').open = true; }
$('aTpl').innerHTML = TEMPLATES.LIST.map(t => `<option value="${t.id}">${t.name}</option>`).join(''); $('aTpl').onchange = tplFill;
{ let pre = window.SH_EXAM; if (!pre) try { pre = (JSON.parse(localStorage.shFirstTouch || 'null') || {}).landing_exam; } catch { /* ignore */ } if (pre && TEMPLATES.get(pre)) $('aTpl').value = pre; } // preselect the landing page's test
tplFill();
const tzOpts = cur => { const l = TZ.list(); if (cur && !l.includes(cur)) l.unshift(cur); return l.map(z => `<option value="${z}"${z === cur ? ' selected' : ''}>${z.replace(/_/g, ' ')}</option>`).join(''); };
$('aTz').innerHTML = tzOpts(TZ.guess() || TZ.DEFAULT);
const tplBody = () => ({ template: $('aTpl').value, subjects: tplLines('aSubj'), activities: tplLines('aActs'), timezone: $('aTz').value });
$('aAgree').onchange = syncAgree; $('aBirth').oninput = syncAgree;
// blocking re-acceptance when the Terms version changes
function termsGate(t) {
  $('auth').classList.add('hid'); $('landing').classList.add('hid'); $('app').classList.add('hid');
  let g = $('termsGate'); if (!g) { g = document.createElement('div'); g.id = 'termsGate'; g.className = 'auth terms-gate'; document.body.appendChild(g); }
  g.innerHTML = `<div class="glass sheet auth-card" role="dialog" aria-modal="true" aria-labelledby="tgH"><h2 id="tgH">Updated Terms</h2><p class="muted">${esc(t.summary)}</p>
    <p class="small"><a href="/terms" target="_blank" rel="noopener">Terms of Service v${esc(t.terms)}</a> &middot; <a href="/privacy" target="_blank" rel="noopener">Privacy Policy v${esc(t.privacy)}</a></p>
    <label class="agree"><input type="checkbox" id="tgAgree"> <span>I agree to the <a href="/terms" target="_blank" rel="noopener">Terms of Service</a> and acknowledge the <a href="/privacy" target="_blank" rel="noopener">Privacy Policy</a>.</span></label>
    <button class="btn primary" id="tgOk" disabled>Accept and continue</button><p class="err" id="tgErr"></p><a href="#" id="tgOut" class="muted small">Sign out</a></div>`;
  $('tgAgree').onchange = () => { $('tgOk').disabled = !$('tgAgree').checked; };
  $('tgOk').onclick = async () => { try { await api('/api/terms/accept', 'POST', { agree: $('tgAgree').checked }); g.remove(); boot(); } catch (e) { $('tgErr').textContent = e.message; } };
  $('tgOut').onclick = async e => { e.preventDefault(); await api('/api/logout', 'POST'); g.remove(); ME = null; authMode = 'login'; landingDone = false; showAuth(); };
}
// ---------- billing: trial banner, paywall, checkout ----------
const PRICE = { monthly: '$4.99/month', yearly: '$39/year', lifetime: 'Lifetime $100' };
const hasLifetime = () => !!(BILL.plans && BILL.plans.lifetime);
function billBar() {
  let el = $('billBar'); if (!el) { el = document.createElement('div'); el.id = 'billBar'; el.className = 'billbar'; el.addEventListener('click', e => { const t = e.target.closest('[data-act]'); if (t && ACT[t.dataset.act]) { e.preventDefault(); Promise.resolve(ACT[t.dataset.act](t, e)).catch(err => toast(err.message)); } }); $('app').querySelector('header.top').after(el); }
  const b = BILL, sub = b.subscription || {}; let html = '';
  if (b.enabled && sub.paymentFailed && b.subscribed) html = `<span>Your last payment failed. Update your card to keep your subscription.</span><button class="btn small" data-act="billPortal">Update payment</button>`;
  else if (b.enabled && b.readOnly) html = `<span><b>Read-only:</b> your free trial has ended. Your data is safe.</span><button class="btn primary small" data-act="paywall">Subscribe</button>`;
  else if (b.enabled && b.trial) html = `<span>${b.trialDaysLeft} day${b.trialDaysLeft === 1 ? '' : 's'} left in your free trial</span><button class="btn small" data-act="paywall">Subscribe</button>`;
  el.innerHTML = html; el.classList.toggle('hid', !html);
}
// ---------- email prompt: accounts with no email on file get a dismissible banner that comes back after 3 days ----------
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const EMAIL_SNOOZE_MS = 3 * 864e5;
function emailBar() {
  let el = $('emailBar'); if (!el) { el = document.createElement('div'); el.id = 'emailBar'; el.className = 'billbar emailbar'; el.addEventListener('click', e => { const t = e.target.closest('[data-act]'); if (t && ACT[t.dataset.act]) { e.preventDefault(); Promise.resolve(ACT[t.dataset.act](t, e)).catch(err => toast(err.message)); } });
    el.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'ebEmail') { e.preventDefault(); ACT.emailBarSave().catch(err => toast(err.message)); } }); ($('billBar') || $('app').querySelector('header.top')).after(el); }
  let snoozed = 0; try { snoozed = +localStorage['shEmailSnooze' + ME.id] || 0; } catch { /* ignore */ }
  const show = !!ME && !ME.email && Date.now() - snoozed > EMAIL_SNOOZE_MS;
  el.innerHTML = show ? `<span>Add an email to your account so you can recover it and get important account updates.</span><input id="ebEmail" type="email" autocomplete="email" autocapitalize="off" spellcheck="false" placeholder="you@example.com" aria-label="Email" maxlength="254"><button class="btn primary small" data-act="emailBarSave">Save email</button><button class="btn ghost small" data-act="emailBarLater">Not now</button>` : '';
  el.classList.toggle('hid', !show);
}
async function saveEmail(email, password) { const v = String(email || '').trim(); if (!EMAIL_RE.test(v)) throw new Error('Enter a valid email address');
  const r = await api('/api/account/email', 'POST', { email: v, ...(password ? { password } : {}) }); ME = r.user; emailBar(); toast('Email saved'); track('email_added'); return r; }
function showPaywall(blocked) {
  if (!BILL.enabled) return; sessionStorage.paywallSeen = '1'; track('paywall_view', { trial_ended: !!BILL.readOnly, blocked: !!blocked }); window.SHConsent?.viewList('paywall', BILL.plans && !BILL.plans.lifetime ? ['monthly', 'yearly'] : undefined);
  let g = $('paywall'); if (!g) { g = document.createElement('div'); g.id = 'paywall'; g.className = 'auth terms-gate'; document.body.appendChild(g); }
  const over = BILL.readOnly;
  g.innerHTML = `<div class="glass sheet auth-card paywall" role="dialog" aria-modal="true" aria-labelledby="pwH"><div class="brand big"><img src="/favicon.svg" alt="StudyHertz logo"> <span>StudyHertz</span></div>
    <h2 id="pwH">${over ? 'Your free trial has ended' : 'Subscribe to StudyHertz'}</h2>
    <p class="muted">${over ? (blocked ? "That change wasn't saved. " : '') + 'Your study data is safe. Subscribe to keep tracking; you can still view and export everything.' : `You have ${BILL.trialDaysLeft} day${BILL.trialDaysLeft === 1 ? '' : 's'} left in your free trial.`}</p>
    <div class="pw-plans"><button class="plan-btn" data-act="subscribe" data-plan="monthly"><b>Monthly</b><span class="price">$4.99<small>/month</small></span></button>
    <button class="plan-btn best" data-act="subscribe" data-plan="yearly"><span class="pill">Save 35%</span><b>Yearly</b><span class="price">$39<small>/year</small></span></button>${hasLifetime() ? '<button class="plan-btn" data-act="subscribe" data-plan="lifetime"><b>Lifetime</b><span class="price">$100<small> once</small></span></button>' : ''}</div>
    <p class="muted small">Prices in USD. Monthly and yearly renew automatically until you cancel; cancel anytime from Settings.${hasLifetime() ? ' Lifetime is a one-time payment that never expires.' : ''} See the <a href="/terms#subscriptions" target="_blank" rel="noopener">Terms</a>.</p>
    <p class="err" id="pwErr"></p><button class="btn ghost" data-act="paywallClose">${over ? 'View my data (read-only)' : 'Not now'}</button></div>`;
  g.onclick = e => { const t = e.target.closest('[data-act]'); if (t && ACT[t.dataset.act]) { e.preventDefault(); ACT[t.dataset.act](t); } };
}
async function billingDone() {
  for (let i = 0; i < 8; i++) { BILL = await api('/api/billing').catch(() => BILL); if (BILL.subscribed || BILL.lifetime) break; await new Promise(r => setTimeout(r, 2000)); }
  if (BILL.conversion) { const cv = BILL.conversion; try { if (cv.label) window.SHConsent?.purchase(cv); } catch { /* ignore */ } try { window.SHConsent?.ttPurchase?.(cv); } catch { /* ignore */ }
    // GA4 purchase: once per checkout (localStorage guard survives reloads; skipped when the server already sent it)
    try { const k = 'shPurchase_' + cv.txn; if (cv.txn && !cv.mp && !localStorage[k]) { localStorage[k] = '1'; window.SHConsent?.ecommerce('purchase', { txn: cv.txn, value: cv.value, currency: cv.currency, plan: cv.plan }); } } catch { /* ignore */ }
    { const pl = BILL.lifetime ? null : (BILL.subscription && BILL.subscription.plan) || null; if (pl && !localStorage['shSub_' + pl + '_' + (BILL.subscription.currentPeriodEnd || '')]) { localStorage['shSub_' + pl + '_' + (BILL.subscription.currentPeriodEnd || '')] = '1'; track('subscribe', { plan: pl, value: PLAN_VALUE[pl], currency: 'USD' }); } } api('/api/billing/conversion-seen', 'POST', {}).catch(() => {}); }
  billBar(); toast(BILL.lifetime ? 'Thanks! You have lifetime access to StudyHertz.' : BILL.subscribed ? 'Thanks! Your subscription is active.' : 'Payment received. Your subscription will activate in a moment.'); if (view === 'set') render();
}
function billingCard() {
  const b = BILL; if (!b.enabled) return ''; const sub = b.subscription || {};
  let body;
  if (b.exempt) body = `<p class="muted small">${b.exempt === 'admin' ? 'Admin account: no subscription needed.' : b.exempt === 'comp' ? 'Your account has complimentary access.' : 'Thanks for being an early user: your account has free access for life.'}</p>`;
  else if (b.lifetime) body = `<p class="muted small">Lifetime access${b.lifetimeSince ? ' since ' + fmtInst(b.lifetimeSince, {}) : ''}. It never expires. Thank you!${sub.status && sub.cancelAtPeriodEnd && sub.currentPeriodEnd && sub.status !== 'canceled' ? ' Your old ' + (sub.plan === 'yearly' ? 'yearly' : 'monthly') + ' plan stops renewing on ' + fmtInst(sub.currentPeriodEnd, {}) + '.' : ''}</p>${sub.status ? '<div class="row"><button class="btn" data-act="billPortal">Billing history</button></div>' : ''}`;
  else if (b.subscribed) body = `<p class="muted small">${sub.plan === 'yearly' ? 'Yearly' : 'Monthly'} plan ${esc(sub.status)}${sub.currentPeriodEnd ? (sub.cancelAtPeriodEnd ? ' · ends ' : ' · renews ') + fmtInst(sub.currentPeriodEnd, {}) : ''}</p><div class="row"><button class="btn" data-act="billPortal">Manage subscription</button>${hasLifetime() ? '<button class="btn primary" data-act="subscribe" data-plan="lifetime">Switch to Lifetime $100</button>' : ''}</div>${hasLifetime() ? '<p class="muted small">Lifetime is a one-time $100 payment. Your current plan then stops renewing at the end of its paid period (no refund).</p>' : ''}`;
  else body = `<p class="muted small">${b.readOnly ? 'Your free trial has ended; your account is read-only.' : `${b.trialDaysLeft} day${b.trialDaysLeft === 1 ? '' : 's'} left in your free trial.`}</p><div class="row"><button class="btn primary" data-act="subscribe" data-plan="monthly">${PRICE.monthly}</button><button class="btn primary" data-act="subscribe" data-plan="yearly">${PRICE.yearly}</button>${hasLifetime() ? `<button class="btn primary" data-act="subscribe" data-plan="lifetime">${PRICE.lifetime}</button>` : ''}${sub.status ? '<button class="btn" data-act="billPortal">Billing history</button>' : ''}</div>`;
  return `<div class="card"><h3>Subscription</h3>${body}</div>`;
}
function refOffer() { const c = refCode(); if (!c || refOffer.done) return; refOffer.done = true;
  api('/api/referral/check?code=' + encodeURIComponent(c)).then(r => { if (!r.valid) { localStorage.removeItem('shRef'); return; }
    document.querySelectorAll('[data-auth=register]').forEach(b => { b.textContent = b.textContent.replace(/30-day/, r.trialDays + '-day'); });
    const n = document.querySelector('.hero-note'); if (n) n.textContent = 'A friend invited you, so your free trial is ' + r.trialDays + ' days. No card required.';
    const m = $('authMsg'); if (m && authMode === 'register') m.textContent = 'Create an account: ' + r.trialDays + '-day free trial from your friend'; }).catch(() => {}); }
refOffer();
async function showAuth(me) { queueMicrotask(applyLocalAccent);
  me = me || await api('/api/me').catch(() => ME_FALLBACK);
  document.documentElement.classList.remove('authed'); try { localStorage.removeItem('shAuthed'); } catch { /* ignore */ }
  $('app').classList.add('hid');
  const showLanding = !landingDone && !me.needsSetup; $('landing').classList.toggle('hid', !showLanding); $('auth').classList.toggle('hid', showLanding); $('aBack').classList.toggle('hid', !!me.needsSetup); if (showLanding && location.hash.length > 1) requestAnimationFrame(() => landNav(location.hash, false));
  if (me.needsSetup) authMode = 'setup';
  const reg = authMode !== 'login';
  $('authMsg').textContent = authMode === 'setup' ? 'Create the admin account to get started' : reg ? 'Create an account' : 'Sign in to continue';
  $('aSubmit').textContent = reg ? 'Create account' : 'Sign in'; $('aPass').autocomplete = reg ? 'new-password' : 'current-password'; $('aPass').placeholder = reg ? 'Password (8+ characters)' : 'Password'; $('aUser').placeholder = reg ? 'Choose a username' : 'Username';
  $('aToggle').classList.toggle('hid', authMode === 'setup' || (!reg && !me.registrationOpen));
  $('aToggle').textContent = reg ? 'Have an account? Sign in' : 'New here? Create an account'; $('aErr').textContent = oauthErr; oauthErr = '';
  const ob = $('oauthBtns'), list = (me.oauth || []).filter(() => authMode !== 'setup'); ob.classList.toggle('hid', !list.length);
  // sign-up: provider buttons go first and are prominent; sign-in keeps them below the form
  const top = $('oauthTop'), upFront = reg && authMode !== 'setup' && authMode !== 'oauth' && list.length; top.classList.toggle('hid', !upFront); ob.classList.toggle('hid', !list.length || !!upFront);
  ob.querySelectorAll('a').forEach(a => a.remove()); top.textContent = '';
  for (const o of list) { const a = document.createElement('a'); a.className = 'btn oauth-btn ' + (upFront ? 'primary' : 'ghost') + ' oa-' + o.id; a.href = '/api/oauth/' + o.id + '/start'; a.dataset.oauth = o.id; a.textContent = 'Continue with ' + o.label; (upFront ? top : ob).appendChild(a); }
  if (upFront) { const p = document.createElement('p'); p.className = 'muted small or'; p.textContent = 'or create a username'; top.appendChild(p); }
  const oa = authMode === 'oauth'; document.querySelectorAll('#authForm .reg-only').forEach(e => e.classList.toggle('hid', !reg));
  $('aUser').classList.toggle('hid', oa); $('aPass').classList.toggle('hid', oa); $('aUser').required = $('aPass').required = !oa; $('aEmail').classList.toggle('hid', oa || !reg); $('aEmail').required = reg && !oa;
  if (oa) { ob.classList.add('hid'); $('oauthTop').classList.add('hid'); $('aToggle').classList.add('hid'); $('aBack').classList.add('hid'); $('authMsg').textContent = 'Finish creating your account' + (oauthProvider ? ' with ' + oauthProvider : ''); }
  $('aAgree').checked = false; syncAgree();
}
// landing hero: rotate the test name. The server-rendered "MCAT" stays the accessible text (aria-live off); the other
// words are aria-hidden clones stacked in the same grid cell (fixed width). Reduced motion: stays on MCAT.
const HERO_WORD = { usmle1: 'USMLE', usmle2: 'Step 2', bar: 'Bar' };
const HERO_WORDS = ['MCAT', 'LSAT', 'GRE', 'GMAT', 'SAT', 'ACT', 'USMLE', 'DAT', 'Step 2', 'Bar'], heroStart = (() => { const w = HERO_WORD[window.SH_EXAM] || String(window.SH_EXAM || '').toUpperCase(); const i = HERO_WORDS.indexOf(w); return i < 0 ? 0 : i; })();
{ const w0 = document.querySelector('#heroH1 .rot-w.on'); if (w0 && heroStart) w0.textContent = HERO_WORDS[heroStart]; } // ?exam= on a generic landing (per-test pages are already server-rendered)
{ const rot = document.querySelector('#heroH1 .rot'); if (rot && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const first = rot.querySelector('.rot-w').textContent, rest = [...HERO_WORDS.slice(HERO_WORDS.indexOf(first) + 1), ...HERO_WORDS.slice(0, Math.max(0, HERO_WORDS.indexOf(first)))];
  const words = rest.map(w => { const e = document.createElement('span'); e.className = 'rot-w'; e.setAttribute('aria-hidden', 'true'); e.textContent = w; rot.appendChild(e); return e; });
  const all = [rot.querySelector('.rot-w'), ...words]; let i = 0;
  const h1 = rot.closest('h1'); h1.querySelectorAll('.g').forEach(g => { const f = document.createDocumentFragment();
    g.textContent.split(/(\s+)/).forEach(t => { if (!t) return; if (/^\s+$/.test(t)) f.append(t); else { const s = document.createElement('span'); s.className = 'gw'; s.textContent = t; f.append(s); } }); g.replaceChildren(f); });
  // the gradient image is the h1 box grown by ex on every side so descenders (y, g, p) and right-side overhang are covered
  const paint = () => { const r = h1.getBoundingClientRect(), rr = rot.getBoundingClientRect(), ex = parseFloat(getComputedStyle(h1).fontSize) * .3;
    for (const el of [...h1.querySelectorAll('.gw'), ...all]) { const b = el.classList.contains('rot-w') ? rr : el.getBoundingClientRect();
      el.style.backgroundSize = (r.width + 2 * ex) + 'px ' + (r.height + 2 * ex) + 'px'; el.style.backgroundPosition = (r.left - ex - b.left) + 'px ' + (r.top - ex - b.top) + 'px'; } };
  h1.classList.add('rotating'); paint(); addEventListener('resize', paint); document.fonts?.ready.then(paint); new ResizeObserver(paint).observe(h1);
  setInterval(() => { if (document.hidden || $('landing')?.classList.contains('hid')) return; const cur = all[i]; i = (i + 1) % all.length; const nx = all[i];
    cur.classList.remove('on'); cur.classList.add('out'); nx.classList.remove('out'); nx.classList.add('on'); setTimeout(() => cur.classList.remove('out'), 520); }, 2200); } }
// landing: feature tour tabs (all panels are in the HTML; JS only switches) and CTA click events
{ const tabs = [...document.querySelectorAll('.ltabs [data-tab]')], pick = (b, focus) => { tabs.forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-selected', String(on)); x.tabIndex = on ? 0 : -1; $('tp-' + x.dataset.tab)?.classList.toggle('on', on); }); if (focus) b.focus(); };
  tabs.forEach((b, i) => { b.tabIndex = i ? -1 : 0; b.onclick = () => { pick(b); track('landing_tab', { tab: b.dataset.tab }); };
    b.onkeydown = e => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { e.preventDefault(); pick(tabs[(i + d + tabs.length) % tabs.length], true); } }; }); }
document.querySelectorAll('[data-cta]').forEach(b => b.addEventListener('click', () => { track('cta_click', { cta_id: b.dataset.ctaId || b.dataset.cta, location: b.dataset.cta }); if (b.dataset.plan) { try { sessionStorage.shPlan = b.dataset.plan; } catch { /* ignore */ } window.SHConsent?.selectItem(b.dataset.plan, 'pricing'); } }));
// landing section links (#tour/#how/#mcat/#faq): always scroll in-page, never navigate. Sticky-nav offset comes from scroll-margin-top.
function landNav(h, smooth) { let s = null; try { s = h && h.length > 1 && document.getElementById(decodeURIComponent(h.slice(1))); } catch { /* bad escape */ } if (!s || !s.closest('#landing') || $('landing').classList.contains('hid')) return false;
  s.scrollIntoView({ behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto', block: 'start' }); return true; }
document.addEventListener('click', e => { const a = e.target.closest && e.target.closest('#landing a[href^="#"]'); if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; const h = a.getAttribute('href');
  if (!landNav(h, true)) return; e.preventDefault(); const u = (location.pathname === '/pricing' ? '/' : location.pathname) + location.search + h; if (location.pathname + location.search + location.hash !== u) history.pushState(null, '', u); });
window.addEventListener('popstate', () => { if (location.hash.length > 1 && !$('landing').classList.contains('hid')) landNav(location.hash, true); });
{ const pr = $('pricing'); if (pr && 'IntersectionObserver' in window) { const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting) && !pr.classList.contains('hid') && !$('landing').classList.contains('hid')) { io.disconnect(); window.SHConsent?.viewList('pricing', $('planLifetime')?.classList.contains('hid') ? ['monthly', 'yearly'] : undefined); } }, { threshold: 0.3 }); io.observe(pr); } }
document.querySelectorAll('[data-auth]').forEach(b => b.onclick = () => { landingDone = true; authMode = b.dataset.auth; showAuth(); setTimeout(() => $('aUser').focus(), 50); });
$('aBack').onclick = () => { landingDone = false; authMode = 'login'; showAuth(); };
$('aToggle').onclick = e => { e.preventDefault(); authMode = authMode === 'login' ? 'register' : 'login'; showAuth(); };
$('authForm').onsubmit = async e => {
  e.preventDefault(); $('aErr').textContent = '';
  if (authMode !== 'login') { if (!/^\d{4}$/.test($('aBirth').value.trim())) { $('aErr').textContent = 'Enter your birth year (YYYY).'; $('aBirth').focus(); return; } if (authMode !== 'oauth' && !EMAIL_RE.test($('aEmail').value.trim())) { $('aErr').textContent = 'Enter a valid email address'; $('aEmail').focus(); return; } if (!tplLines('aSubj').length) { $('aErr').textContent = 'Add at least one subject'; $('aTplMore').open = true; $('aSubj').focus(); return; } if (!$('aAgree').checked) { $('aErr').textContent = 'Please check the box to agree to the Terms and Privacy Policy.'; $('aAgree').focus(); return; } }
  try { const cred = { username: $('aUser').value.trim(), password: $('aPass').value }, legal = { agree: $('aAgree').checked, birthYear: Number($('aBirth').value.trim()) };
    const r = await api(authMode === 'login' ? '/api/login' : authMode === 'oauth' ? '/api/oauth/complete' : '/api/register', 'POST', authMode === 'login' ? cred : authMode === 'oauth' ? { ...legal, ...tplBody(), ref: refCode(), ...signupMeta() } : { ...cred, email: $('aEmail').value.trim(), ...legal, ...tplBody(), ref: refCode(), ...signupMeta() }); $('aPass').value = ''; if (r.onboarding) { localStorage.onboard = '1'; window.SHConsent?.signup(r.user?.id); const m = authMode === 'oauth' ? (sessionStorage.shOauth || 'google') : 'email'; track('sign_up', { method: m }); track('trial_start', { method: m, trial_days: r.trialDays || 30 }); if (r.referral) track('referral_signup', { method: m }); localStorage.removeItem('shRef'); } else if (authMode === 'login') track('login', { method: 'email' }); sessionStorage.shOauth = ''; boot(); }
  catch (err) { $('aErr').textContent = err.message; }
};
$('logoutBtn').onclick = async () => { await api('/api/logout', 'POST'); ME = null; authMode = 'login'; landingDone = false; showAuth(); };
$('themeBtn').onclick = () => { SHTheme.set(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'); if (view === 'set') render(); };
const nowSize = () => ['s', 'm', 'l'].includes(S?.settings?.nowSize) ? S.settings.nowSize : (localStorage.nowSize || 'm');
function applyNowSize() { document.documentElement.dataset.now = nowSize(); }
// Accent swatches: the same choices in Settings and on the landing page. Signed out, a pick is saved locally (localStorage.shAccent),
// recolours the page live, and becomes the account accent at sign-up / first sign-in, but never replaces an accent the account already has.
const ACCENTS = [['#4c6ef5', 'Blue'], ['#7048e8', 'Violet'], ['#d6336c', 'Raspberry'], ['#e8590c', 'Orange'], ['#f08c00', 'Amber'], ['#2b8a3e', 'Green'], ['#0c8599', 'Teal'], ['#495057', 'Graphite']];
const localAccent = () => { try { const a = localStorage.shAccent; return /^#[0-9a-f]{6}$/i.test(a || '') ? a.toLowerCase() : ''; } catch { return ''; } };
// Tab favicon follows the live accent (selected subject, else the Settings accent): accent tile + contrasting wave.
// A sized PNG/ICO <link rel=icon> outranks that SVG in the tab, so those links are removed. The files, apple-touch-icon and manifest stay the brand home-screen icons.
// Chrome ignores an href-only change, so a fresh <link> replaces the old one. Safari snapshots icons once, when parsing finishes, and ignores
// later edits (including SVG data URIs). The icon is a same-origin SVG the head script points at before that snapshot on the next real page load.
// Do not reload to chase the snapshot: a subject tap must not refresh the app. A stale Safari tab icon is the tradeoff.
const tabIconHref = h => '/accent-icon/' + h.slice(1) + '.svg';
function accentFavicon(a) {
  document.querySelectorAll('link[rel~="icon"]').forEach(l => { if (l.id !== 'favSvg') l.remove(); });
  const hex = /^#[0-9a-f]{6}$/i.test(a || '') ? a.toLowerCase() : '';
  try { if (hex) localStorage.shTabIcon = hex; else localStorage.removeItem('shTabIcon'); } catch { /* ignore */ }
  const href = hex ? tabIconHref(hex) : '/favicon.svg?v=3', old = document.getElementById('favSvg'); if (!old) return;
  if (old.getAttribute('href') !== href) { const l = document.createElement('link'); l.rel = 'icon'; l.type = 'image/svg+xml'; l.id = 'favSvg'; l.href = href; old.replaceWith(l); }
}
function applyLocalAccent() { if (ME) return; const a = localAccent(), st = document.documentElement.style; if (a) { st.setProperty('--acc', a); st.setProperty('--acc2', a); } else { st.removeProperty('--acc'); st.removeProperty('--acc2'); } document.documentElement.classList.toggle('acc-local', !!a); accentFavicon(a); accPick.sync(); }
const accPick = (() => { const root = $('accTop'), trig = root && root.querySelector('.acc-trig'), pop = root && root.querySelector('.acc-pop'); if (!pop) return { sync() {} };
  pop.innerHTML = ACCENTS.map(([c, n]) => '<button type="button" role="radio" class="acc-sw" data-c="' + c + '" style="--sw:' + c + '" aria-label="' + n + '" title="' + n + '"></button>').join('') + '<button type="button" class="acc-sw acc-def" data-c="" aria-label="Default" title="Default">\u21ba</button>';
  const sws = () => [...pop.querySelectorAll('.acc-sw')];
  const sync = () => { const a = localAccent(); sws().forEach(b => { const on = b.dataset.c === a; b.setAttribute('aria-checked', on); b.tabIndex = on || (!a && !b.dataset.c) ? 0 : -1; }); };
  const open = v => { pop.hidden = !v; trig.setAttribute('aria-expanded', v); if (v) { sync(); (pop.querySelector('[tabindex="0"]') || sws()[0]).focus(); } };
  const pick = c => { try { if (c) localStorage.shAccent = c; else localStorage.removeItem('shAccent'); } catch { /* ignore */ } applyLocalAccent(); };
  trig.addEventListener('click', () => open(pop.hidden));
  pop.addEventListener('click', e => { const b = e.target.closest('.acc-sw'); if (b) { pick(b.dataset.c); b.focus(); } });
  pop.addEventListener('keydown', e => { const l = sws(), i = l.indexOf(document.activeElement); if (e.key === 'Escape') { open(false); trig.focus(); } else if (['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(e.key) && i >= 0) { e.preventDefault(); const n = l[(i + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : l.length - 1)) % l.length]; n.focus(); pick(n.dataset.c); } });
  document.addEventListener('pointerdown', e => { if (!pop.hidden && !root.contains(e.target)) open(false); });
  root.addEventListener('focusout', e => { if (!pop.hidden && !root.contains(e.relatedTarget)) open(false); });
  sync(); return { sync }; })();
// first signed-in load: carry a locally chosen accent over to an account that has none (once per user; never overwrites)
async function carryAccent() { const a = localAccent(); if (!a || !S || S.settings.accent || !ME) return; const k = 'shAccentDone:' + (ME.id || ME.username || ''); try { if (localStorage[k]) return; localStorage[k] = '1'; } catch { return; }
  try { await api('/api/settings', 'POST', { accent: a }); S.settings.accent = a; applyAccent(); } catch { /* ignore */ } }
function applyAccent() { settleLogo(); queueMicrotask(applyWallpaper); if (ME) document.documentElement.classList.remove('acc-local'); { const tc = S && sel && S.subjectMeta[sel] ? color(sel) : '', rs = document.documentElement.style; if (tc) rs.setProperty('--tro', tc); else rs.removeProperty('--tro'); } /* site-wide trophies follow the selected subject, else the accent */ const a = (S && sel && S.subjectMeta[sel]?.color && color(sel)) || S?.settings.accent, /* whole-app accent follows the selected subject (clamped), else the Settings accent; the stored accent is untouched */ st = document.documentElement.style; if (a) { st.setProperty('--acc', a); st.setProperty('--acc2', a); } else { st.removeProperty('--acc'); st.removeProperty('--acc2'); } accentFavicon(a); }

// ---------- nav & data ----------
document.querySelectorAll('#nav button').forEach(b => b.onclick = () => go(b.dataset.v));
// Phones: the bottom nav must not live inside the sticky header. iOS/Android WebKit can scroll or clip a
// position:fixed element whose ancestor is position:sticky (with a backdrop-filtered ::before) when the browser
// toolbar collapses, so on narrow screens re-parent it to #app (no transform/filter) and keep it always visible.
(() => { const nav = document.getElementById('nav'), top = document.querySelector('#app > .top'), app = document.getElementById('app'), mq = matchMedia('(max-width:760px)');
  if (!nav || !top || !app) return;
  const place = () => { if (mq.matches) { if (nav.parentElement !== app) app.appendChild(nav); } else if (nav.parentElement !== top) top.insertBefore(nav, top.querySelector('.top-r')); };
  place(); mq.addEventListener ? mq.addEventListener('change', place) : mq.addListener(place); })();
function go(v) { if ((v === 'users' || v === 'logev' || v === 'loglive') && !(ME && ME.admin)) v = 'timer';
  if (v !== view || !go.sent) { if (go.sent && v !== view) window.SHConsent?.ttPage?.(); go.sent = true; track('page_view', { page_title: TITLES[v] || v, page_path: '/app/' + v, page_location: location.origin + '/app/' + v }); if (v === 'stats') track('view_charts'); if (v === 'trophy') track('view_trophies'); }
  view = v; if (v !== 'logev' && v !== 'loglive') localStorage.view = v; document.querySelectorAll('#nav button').forEach(x => x.classList.toggle('on', x.dataset.v === (v === 'logev' || v === 'loglive' ? 'users' : v)));
  if (v !== 'loglive' && UI.live && UI.live.es) { UI.live.es.close(); UI.live.es = null; }
  if (v === 'loglive' && location.hash !== '#/admin/live') history.replaceState(history.state, '', '#/admin/live');
  if (v !== 'logev' && v !== 'loglive' && /^#\/admin\/(logs\/|live)/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search);
  render(); if (!(v === 'users' && UI.usersBack)) window.scrollTo(0, 0); }
const tplOf = () => TEMPLATES.get(S && S.template) || TEMPLATES.get('mcat'), isMcat = () => tplOf().id === 'mcat';
function syncTplNav() { const b = document.querySelector('#nav [data-v=mcat]'), t = tplOf(), on = isMcat() || !!tplSpec() || ctests().length > 0; if (!b) return; b.classList.toggle('hid', !on);
  const lbl = isMcat() ? 'MCAT scores' : t.id === 'custom' ? 'Scores' : t.name + ' scores'; b.title = lbl; b.setAttribute('aria-label', lbl); const sp = b.querySelector('span'); if (sp && !isMcat()) sp.textContent = 'Scores'; else if (sp && sp.dataset.orig) sp.textContent = sp.dataset.orig;
  if (sp && !sp.dataset.orig && isMcat()) sp.dataset.orig = sp.textContent; TITLES.mcat = isMcat() ? 'MCAT practice exams' : t.name + ' practice exams'; }
// Accounts from before per-user time zones: adopt this browser's zone once (server uses America/Los_Angeles until then).
let tzFilling = false;
function tzBackfill() { if (!S || S.settings.timezone || tzFilling) return; const z = TZ.guess() || TZ.DEFAULT; tzFilling = true;
  api('/api/settings', 'POST', { timezone: z }).then(() => { S.settings.timezone = z; toast('Time zone set to ' + z.replace(/_/g, ' ') + '. You can change it in Settings.'); return refresh(); }).catch(() => {}).finally(() => { tzFilling = false; }); }
// A paused subject switch, an activity change, and the 60s poll all fetch /api/state. The response that started first must not
// paint over a newer one: that was snapping the ring and the paused label back to the subject and activity the timer was started on.
let stateGen = 0;
async function load() {
  const gen = ++stateGen;
  await flushTimerQueue().catch(() => {}); // replay clicks captured before a reload or a dropped request, with their original stamps
  const [s, st] = await Promise.all([api('/api/state'), api('/api/stats' + (sel ? '?subject=' + encodeURIComponent(sel) : ''))]);
  if (gen !== stateGen) return;
  S = s; ST = st;
  if (timerQueue().length) { const local = timerRecall(); if (local) S.active = local; } // a click the server has not stored yet keeps its client stamp
  timerRemember(S.active);
  if (!S.subjects.includes(sel)) sel = S.active?.subject || S.subjects[0]; applyAccent(); applyNowSize(); syncTplNav(); tzBackfill(); carryAccent(); syncTabTitle(Date.now(), true); syncTabWorker(); armDayTitle();
}
async function refresh() { settleLogo(); await load(); render(); } // same view, fresh data: keep the poll, don't replay the load-in
const live = () => { const a = S?.active; return a ? a.accum + (a.paused ? 0 : (Date.now() - new Date(a.start)) / 1000) : 0; };
// Closed totals come from the server (already split). The open timer is split here, so today's
// number drops to the post-boundary portion while the clock keeps the whole run.
function dayKeyNow(now) { return studyDaySpec(S && S.settings, now || Date.now()).day; }
function sessionDays(s) { const spec = studyDaySpec(S && S.settings, Date.now()); return typeof Segments === 'undefined' ? {} : Segments.splitByDay(s, spec.dayOf, spec.boundaryAfter); }
function activeParts(now) {
  now = now || Date.now();
  if (!S || !S.active || typeof Segments === 'undefined') return {};
  const spec = studyDaySpec(S.settings, now), open = Segments.openSession(S.active, now);
  return open ? Segments.splitByDay(open, spec.dayOf, spec.boundaryAfter) : {};
}
function closedBetween(from, to) {
  let n = 0; const by = (ST && ST.byDay) || {};
  for (const k of Object.keys(by)) { if (from && k < from) continue; if (to && k > to) continue; n += +by[k] || 0; }
  return n;
}
function liveBetween(from, to, now) {
  let n = 0;
  for (const [k, row] of Object.entries(activeParts(now))) { if (from && k < from) continue; if (to && k > to) continue; n += row.sec || 0; }
  return n;
}
function weekStartKey(now) { const t = k2d(dayKeyNow(now)); return dk(addD(t, -((t.getDay() + 6) % 7))); }
function weekEndKey(now) { return dk(addD(k2d(weekStartKey(now)), 6)); }
function monthStartKey(now) { const t = k2d(dayKeyNow(now)); return dk(new Date(t.getFullYear(), t.getMonth(), 1)); }
function monthEndKey(now) { const t = k2d(dayKeyNow(now)); return dk(new Date(t.getFullYear(), t.getMonth() + 1, 0)); }
function liveToday(now) { const k = dayKeyNow(now); return closedBetween(k, k) + liveBetween(k, k, now); }
function liveWeek(now) { return closedBetween(weekStartKey(now)) + liveBetween(weekStartKey(now), null, now); }
function liveMonth(now) { return closedBetween(monthStartKey(now)) + liveBetween(monthStartKey(now), null, now); }
function liveTerm(now) { const term = (S && S.settings && S.settings.term) || {}; if (!term.start || !term.end) return live(); return liveBetween(term.start, term.end, now); }
function goalLiveAdd(key, now) {
  if (key === 'day') return liveBetween(dayKeyNow(now), dayKeyNow(now), now);
  if (key === 'week') return liveBetween(weekStartKey(now), weekEndKey(now), now);
  if (key === 'month') return liveBetween(monthStartKey(now), monthEndKey(now), now);
  if (key === 'term') return (S && S.settings && S.settings.term && S.settings.term.start) ? liveTerm(now) : live();
  return 0;
}
function goalSecNow(now) {
  const k = dayKeyNow(now);
  if (ST && k === ST.todayKey && ST.goalSec != null) return +ST.goalSec || 0;
  if (S && S.plan && S.plan[k] != null && S.plan[k] !== '') return +S.plan[k] * 60;
  const g = (S && S.settings && S.settings.goals) || {}, d = k2d(k), wknd = d.getDay() === 0 || d.getDay() === 6;
  const min = wknd && g.weekendDailyMin != null && g.weekendDailyMin !== '' ? +g.weekendDailyMin : +(g.dailyMin || 0);
  return (Number.isFinite(min) ? min : 0) * 60;
}
function liveStreak(now) {
  now = now || Date.now();
  const by = Object.assign({}, (ST && ST.byDay) || {});
  for (const [k, row] of Object.entries(activeParts(now))) if (row.sec > 0) by[k] = (by[k] || 0) + row.sec;
  let cur = 0, d = k2d(dayKeyNow(now));
  if (!(by[dk(d)] > 0)) d = addD(d, -1);
  while (by[dk(d)] > 0 && cur < 10000) { cur++; d = addD(d, -1); }
  return cur;
}
function crossKind(keys, day) {
  if (!keys || keys.length < 2) return '';
  if (day === keys[0]) return 'next';
  if (day === keys[keys.length - 1]) return 'prev';
  return 'mid';
}
const VIEWS = {}, AFTER = {}, ACT = {};
ACT.emailBarSave = async () => { await saveEmail($('ebEmail').value); if (view === 'set') render(); };
ACT.emailBarLater = () => { try { localStorage['shEmailSnooze' + ME.id] = String(Date.now()); } catch { /* ignore */ } emailBar(); };
ACT.saveEmail = async () => { await saveEmail($('sEmail').value, $('sEmailPw') ? $('sEmailPw').value : ''); render(); };
document.addEventListener('click', e => { const a = e.target.closest && e.target.closest('a[href^="/api/export"], a[data-oauth]'); if (!a) return;
  if (a.dataset.oauth) sessionStorage.shOauth = String(a.dataset.oauth).toLowerCase().replace(/[^a-z]/g, ''); else track('data_export', { format: /\.csv/.test(a.getAttribute('href')) ? 'csv' : /\.json/.test(a.getAttribute('href')) ? 'json' : 'other' }); }, true);
// views that count toward the Grand Tour trophy; must match lib/analytics.js VIEW_KEYS (the server rejects anything else)
const FLAG_VIEWS = ['timer', 'dash', 'sess', 'cal', 'stats', 'plan', 'trophy', 'data', 'set'];
// Structural identity for the timer/dashboard poll. Live elapsed totals change every minute while a
// session runs; those belong in paintLive()/tick(), not in a full main.innerHTML rebuild.
function liveStructKey() {
  if (!S || !ST) return '';
  const a = S.active;
  const active = a ? [a.start, a.paused ? 1 : 0, a.subject || '', a.activity || '', a.note || '', a.mode || '', a.targetSec || 0, a.accum || 0, a.pausedAt || ''].join('|') : '';
  const sess = (S.sessions || []).map(s => [s.id, s.start, s.end, s.subject, s.activity || '', s.note || '', s.breakSec || 0].join(':')).join(',');
  const base = [view, sel || '', active, sess, ST.todayKey || '', (S.subjects || []).join('\t'), (S.activities || []).join('\t')].join('~');
  if (view === 'timer') return [base, UI.mode, UI.target, JSON.stringify(UI.pomo || null), ST.suggestion || 0, goalSecNow(), JSON.stringify(S.settings && S.settings.quickDurations || []), JSON.stringify(S.settings && S.settings.pomodoro || null), JSON.stringify(S.subjectMeta || {})].join('~');
  if (view === 'dash') return [base, JSON.stringify(S.exams || []), JSON.stringify(S.tasks || []), JSON.stringify(S.settings || {}), JSON.stringify(ST.goals || {}), JSON.stringify(S.plan || {}), JSON.stringify(ST.byDay || {})].join('~');
  return '';
}
function captureTimerDraft() {
  const n = $('tNote'), a = $('tAct');
  if (!n && !a) return null;
  return { note: n ? n.value : null, noteDirty: !!(n && n.value !== n.defaultValue), act: a ? a.value : null, actDirty: !!(a && a.value !== a.defaultValue), noteFocus: !!(n && document.activeElement === n), actFocus: !!(a && document.activeElement === a), selStart: n && document.activeElement === n ? n.selectionStart : null, selEnd: n && document.activeElement === n ? n.selectionEnd : null };
}
function restoreTimerDraft(d) {
  if (!d) return;
  const n = $('tNote'), a = $('tAct');
  if (n && d.noteDirty && n.value !== d.note) n.value = d.note;
  if (a && d.actDirty && d.act != null && a.value !== d.act) a.value = d.act;
  if (d.noteFocus && n) { n.focus(); try { n.setSelectionRange(d.selStart, d.selEnd); } catch { /* ignore */ } }
  else if (d.actFocus && a) a.focus();
}
function paintLive() {
  if (!S || !ST) return;
  const setText = (id, v) => { const el = $(id); if (el && el.textContent !== v) el.textContent = v; };
  const setHTML = (id, v) => { const el = $(id); if (el && el.innerHTML !== v) el.innerHTML = v; };
  const today = liveToday(), week = liveWeek(), streak = liveStreak(), g = goalSecNow();
  if (view === 'timer' && $('tw')) {
    setText('stToday', fmtH(today)); setText('stWeek', fmtH(week));
    setText('stStreak', streak + (streak === 1 ? ' day' : ' days'));
    setText('stGoal', Math.round(Math.min(100, g ? today / g * 100 : 0)) + '%');
  }
  if (view === 'dash') {
    setText('stToday', fmtH(today)); setText('stWeek', fmtH(week)); setText('stMonth', fmtH(liveMonth()));
    setHTML('stStreak', `${streak}d <small class="muted">best ${Math.max(ST.bestStreak, streak)}d</small>`);
    GA.live();
    const extra = document.querySelector('[data-live-extra="day"]');
    if (extra) extra.textContent = g ? `${fmtH(Math.max(0, g - (closedBetween(dayKeyNow(), dayKeyNow()) + goalLiveAdd('day'))))} to go` : 'Set a daily goal in Settings';
    const todayK = dayKeyNow(), parts = activeParts(), days = [...Array(7)].map((_, i) => addD(k2d(todayK), i - 6));
    const vals = days.map(d => (ST.byDay[dk(d)] || 0) + ((parts[dk(d)] || {}).sec || 0)), mx = Math.max(g || 0, 3600, ...vals);
    document.querySelectorAll('.week7 .w7-row').forEach((row, i) => {
      const v = vals[i]; if (v == null) return;
      const val = row.querySelector('.w7-val'), track = row.querySelector('.w7-track');
      if (val) { val.textContent = fmtH(v); val.classList.toggle('muted', !v); }
      if (!track) return;
      if (v > 0) { const w = `max(6px,${(v / mx * 100).toFixed(1)}%)`; let bar = track.querySelector('i'); if (!bar) { track.innerHTML = `<i style="width:${w}"></i>`; } else bar.style.width = w; }
      else track.innerHTML = '';
    });
    document.querySelectorAll('[data-live-subj]').forEach(row => {
      const k = row.dataset.liveSubj, G = ST.goals && ST.goals.subjects && ST.goals.subjects[k]; if (!G) return;
      const done = G.done || 0;
      const b = row.querySelector('.row b'), bar = row.querySelector('.bar i');
      if (b) b.textContent = `${fmtH(done)} / ${fmtH(G.goal)}`;
      if (bar && G.goal) bar.style.width = Math.min(100, done / G.goal * 100) + '%';
    });
  }
}
// Page load-in (main.enter) plays on a cold open and when the view changes. A same-view re-render — the timer/dashboard poll — must not replay it.
async function render() { if (!S) return; const enter = (!render.painted || render.view !== view) && !render.suppressEnter; render.suppressEnter = false; render.painted = true; render.view = view; render.enter = enter; if (FLAG_VIEWS.includes(view)) markFlag('view:' + view); const html = await VIEWS[view](); const m = $('main'), live = view === 'timer' || view === 'dash', sig = view + '\n' + (live ? liveStructKey() : html);
  if (!enter && render.sig === sig) { paintLive(); if (view !== 'dash') AFTER[view]?.(); NOW.draw(); cometSync(); syncTabTitle(Date.now(), true); syncTabWorker(); return; } // same markup, or a timer/dash poll whose only change is live elapsed time
  const draft = view === 'timer' ? captureTimerDraft() : null;
  render.sig = sig; const top = m.scrollTop, win = scrollY;
  m.innerHTML = (TITLES[view] ? `<h1 class="large-title">${esc(TITLES[view])}</h1>` : '') + html; Dur.bind(m);
  if (enter) { m.classList.remove('enter'); void m.offsetWidth; m.classList.add('enter'); } else { m.scrollTop = top; scrollTo(0, win); settleLogo(); }
  restoreTimerDraft(draft); AFTER[view]?.(); NOW.draw(); cometSync(); syncTabTitle(Date.now(), true); syncTabWorker(); }
$('main').addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b && ACT[b.dataset.act]) { if (b.type !== 'checkbox') e.preventDefault(); Promise.resolve(ACT[b.dataset.act](b, e)).catch(err => toast(err.message)); } });
$('main').addEventListener('change', e => { const b = e.target.closest('[data-chg]'); if (b && ACT[b.dataset.chg]) Promise.resolve(ACT[b.dataset.chg](b, e)).catch(err => toast(err.message)); });
$('main').addEventListener('input', e => { const b = e.target.closest('[data-inp]'); if (b && ACT[b.dataset.inp]) ACT[b.dataset.inp](b, e); });

// ---------- dialog helper ----------
function dialog(html, onSubmit) {
  const d = $('dlg'), f = $('dlgForm'); f.innerHTML = html; d.returnValue = '';
  f.onclick = e => { const b = e.target.closest('[data-dact]'); if (b && dialog.acts[b.dataset.dact]) dialog.acts[b.dataset.dact](b, e); };
  d.onclose = async () => { if (d.returnValue && d.returnValue !== 'cancel') { try { await onSubmit(d.returnValue, f); } catch (e) { toast(e.message); } } swFlush(); };
  d.onclick = e => { if (e.target !== d) return; const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close('cancel'); };
  d.showModal(); Dur.bind(f);
}
dialog.acts = {};
const stars = (name, v) => `<div class="stars">${[1, 2, 3, 4, 5].map(i => `<button type="button" data-dact="star" data-v="${i}" class="${v >= i ? 'on' : ''}">★</button>`).join('')}<input type="hidden" name="${name}" value="${v || ''}"></div>`;
dialog.acts.star = b => { const w = b.parentElement, v = +b.dataset.v, cur = +w.querySelector('input').value, nv = cur === v ? '' : v; w.querySelector('input').value = nv; w.querySelectorAll('button').forEach(x => x.classList.toggle('on', !!nv && +x.dataset.v <= nv)); };

// ================= TIMER =================
// Gold overtime sits on r 77: accent ring is r 88 with a 12-wide stroke (inner edge 82),
// so a 6.5-wide gold stroke ends near 80, just inside the green and clear of the comet.
const GOLD_R = 77, GOLD_C = 2 * Math.PI * GOLD_R;
VIEWS.timer = () => {
  const a = S.active, mode = a ? a.mode || 'stopwatch' : UI.mode, p = UI.pomo;
  const sug = ST.suggestion ? `<button class="link small" data-act="useSuggestion">Suggested: ${fmtH(ST.suggestion)}</button>` : '';
  const ctrl = !a ? (p?.phase === 'break' ? `<button class="btn primary xl" data-act="skipBreak">Skip break</button><button class="btn xl" data-act="endPomo">End</button>` : `<button class="btn primary xl" data-act="start">Start</button>`)
    : a.paused ? `<button class="btn primary xl" data-act="resume">Resume</button><button class="btn xl danger" data-act="stop">Stop</button>`
    : `<button class="btn xl" data-act="pause">Pause</button><button class="btn xl danger" data-act="stop">Stop</button>`;
  return `<div class="timer-wrap ${a ? (a.paused ? 'paused' : 'running') : p?.phase === 'break' ? 'paused' : ''}" id="tw">
    <div class="tabs mode-tabs ${a ? 'gone' : ''} ${UI.wasActive !== undefined && UI.wasActive !== !!a ? (a ? 'anim-out' : 'anim-in') : ''}" style="width:min(420px,100%)" ${a ? 'aria-hidden="true" inert' : ''}>${['stopwatch', 'pomodoro', 'countdown'].map(m => `<button data-act="mode" data-m="${m}" class="${mode === m ? 'on' : ''}" ${a ? 'tabindex="-1"' : ''}>${m[0].toUpperCase() + m.slice(1)}</button>`).join('')}</div>${(UI.wasActive = !!a, '')}
    <div class="ring-box tring" style="--subj:${color(sel || (a && a.subject))}"><svg viewBox="0 0 200 200" class="ring" id="tRingSvg">${ring(88, 0)}</svg><svg viewBox="0 0 200 200" class="ring t-gold-svg" id="tGoldSvg" aria-hidden="true">${[1, 2, 3].map(n => `<circle cx="100" cy="100" r="${GOLD_R}" class="ring-gold g${n}" style="stroke-dasharray:${GOLD_C};stroke-dashoffset:${GOLD_C};opacity:0"/>`).join('')}</svg><svg viewBox="0 0 200 200" class="ring t-comet-svg" aria-hidden="true"><g class="g-comet"><circle class="g-tail" cx="100" cy="100" r="84" style="stroke-dasharray:60 ${2 * Math.PI * 84 - 60};stroke-dashoffset:60"/><circle cx="100" cy="100" r="84" style="stroke-dasharray:30 ${2 * Math.PI * 84 - 30}"/></g></svg>
      <div class="ring-center"><div class="phase" id="tPhase"></div><div class="clock" id="clock">0:00:00</div><div class="muted" id="tSubLbl"></div><div class="muted small" id="tGoalLbl"></div></div></div>
    ${mode === 'countdown' && !a ? `<div class="row wrap gap cd-row" style="justify-content:center">${S.settings.quickDurations.map(m => `<button class="chip ${UI.target === m ? 'on' : ''}" style="--c:var(--acc)" data-act="target" data-m="${m}">${Dur.short(m)}</button>`).join('')}<span class="dur-inline">${Dur.fields({ id: 'cd', label: 'Countdown', minutes: UI.target, chg: 'targetInp', minMin: 1, maxMin: 600 })}</span> ${sug}</div>` : ''}
    ${mode === 'pomodoro' && !a ? `<div class="muted small">${Dur.short(S.settings.pomodoro.focusMin)} focus · ${Dur.short(S.settings.pomodoro.shortMin)} break · ${Dur.short(S.settings.pomodoro.longMin)} long break every ${S.settings.pomodoro.cycles} · <a href="#" class="link" data-act="goto" data-v="set">change</a></div>` : ''}
    <div class="chips">${S.subjects.map(s => `<button class="chip ${s === sel ? 'on' : ''}" style="--c:${color(s)}" data-act="pick" data-s="${esc(s)}"><span class="dot" style="background:${color(s)}"></span>${esc(s)}</button>`).join('')}</div>
    <div class="row gap" style="width:min(520px,100%)"><select id="tAct" data-chg="tAct">${opt(S.activities, a?.activity ?? localStorage.activity ?? '', 'Activity (optional)')}</select><input id="tNote" placeholder="Note (optional)" value="${esc(a?.note || '')}"></div>
    <div class="ctrl">${ctrl}<button class="btn xl" data-act="fullscreen" title="Fullscreen focus (F)">⛶</button></div>
  </div>
  ${statCards([[fmtH(liveToday()), 'Today', 'stToday'], [fmtH(liveWeek()), 'This week', 'stWeek'], [liveStreak() + (liveStreak() === 1 ? ' day' : ' days'), 'Streak', 'stStreak'], [Math.round(Math.min(100, goalSecNow() ? liveToday() / goalSecNow() * 100 : 0)) + '%', 'Daily goal', 'stGoal']])}
  <div class="card"><h3>Today</h3><div class="list">${todayItems() || '<p class="muted small">No sessions yet today. Start the timer!</p>'}</div></div>`;
};
// A cross-day session is listed on every study day it touches, with that day's active time
// (and the full span, with a date when the clock crosses midnight). The arrow says which way it continues.
const todayItems = () => dayRows(dayKeyNow()).map(r => itemHTML(r.s, false, r)).join('');
function dayRows(day) {
  const rows = [];
  for (const s of S.sessions || []) {
    const parts = sessionDays(s), keys = Object.keys(parts).filter(k => parts[k].sec > 0).sort();
    const p = parts[day];
    if (!p || !(p.sec > 0)) continue;
    rows.push({ s, sec: p.sec, cross: crossKind(keys, day) });
  }
  rows.sort((a, b) => b.s.start.localeCompare(a.s.start));
  return rows;
}
AFTER.timer = () => { try { const n = sessionStorage.getItem('shPendingNote'); if (n != null && $('tNote') && $('tNote').value !== n) $('tNote').value = n; sessionStorage.removeItem('shPendingNote'); } catch { /* ignore */ } tick(); };
// Ring status. Idle shows the picked subject and activity. A session shows its own, with a Paused prefix.
function timerLabel(active, subject, activity) {
  const act = activity ? ' · ' + activity : '';
  if (active) return (active.paused ? 'Paused · ' : '') + subject + act;
  return subject ? subject + act : 'Pick a subject';
}
// Hours:minutes for the day total. No leading zero under 10h (2:05); 10h and up keeps both digits (12:40).
// Minutes are floored so the total steps forward on the minute, from the real elapsed seconds.
function fmtHM(s) { s = Math.max(0, Math.floor(+s || 0)); const m = Math.floor(s / 60); return Math.floor(m / 60) + ':' + pad(m % 60); }
// Missing settings (accounts from before this existed) use the defaults: timer, today's total and the app name on, subject off.
function tabTitlePrefs(p) {
  const on = (k, fallback) => !p || typeof p !== 'object' || Array.isArray(p) || p[k] === undefined ? fallback : !!p[k];
  return { timer: on('timer', true), today: on('today', true), subject: on('subject', false), brand: on('brand', true) };
}
// dayStartHour plus dayStartMinute when that setting is present. Fractional hours so TZ.key can shift by minutes.
function titleDayShift(settings) {
  const h = settings ? +settings.dayStartHour || 0 : 0;
  const m = settings && settings.dayStartMinute != null ? Math.min(59, Math.max(0, +settings.dayStartMinute || 0)) : 0;
  return h + m / 60;
}
// Study-day key and the next boundary, from the same day-start setting the server uses.
function studyDaySpec(settings, now) {
  const shift = titleDayShift(settings);
  const minute = settings && settings.dayStartMinute != null ? Math.min(59, Math.max(0, +settings.dayStartMinute || 0)) : Math.round((((shift % 1) + 1) % 1) * 60);
  const hour = Math.trunc(shift);
  const zone = (typeof TZ !== 'undefined' && TZ.valid(settings && settings.timezone)) ? settings.timezone : (typeof TZ !== 'undefined' ? TZ.DEFAULT : 'UTC');
  const dayOf = t => TZ.key(t, zone, hour, minute);
  return { zone, hour, minute, dayOf, boundaryAfter: t => TZ.nextDayStart(t, zone, hour, minute), day: dayOf(now) };
}
// Study seconds on the open session. Paused gaps stay out: accum is frozen at pause and the live segment is added only while running.
function activeStudySec(active, now) {
  if (!active) return 0;
  const base = Math.max(0, +active.accum || 0);
  if (active.paused) return base;
  const live = (now - new Date(active.start).getTime()) / 1000;
  return base + (Number.isFinite(live) ? Math.max(0, live) : 0);
}
// Closed-session study time. Segments.studySec is the same helper as the Today card, week, goals,
// streak, calendar and trophies: the sum of active intervals, minus an explicit break. A pause between
// intervals is not study time. A session from before segments existed is one interval from start to end.
function savedStudySec(s) {
  if (typeof Segments !== 'undefined') return Segments.studySec(s);
  const sec = (new Date(s.end) - new Date(s.start)) / 1000 - (+(s && s.breakSec) || 0);
  return Number.isFinite(sec) ? Math.max(0, sec) : 0;
}
// sameDay(session) is the older "whole session if its start is today" check, kept for callers that
// pass a function. A { dayOf, boundaryAfter, day } spec attributes only the active slice on that day,
// including a timer that is still running across the boundary.
function todayStudySec(sessions, active, now, spec) {
  const exact = spec && typeof spec === 'object' && spec.dayOf && spec.boundaryAfter;
  const pred = typeof spec === 'function' ? spec : null;
  const secWhere = (a, b) => {
    if (!(b > a) || !pred) return (b > a ? (b - a) / 1000 : 0);
    const on = t => !!pred({ start: new Date(t).toISOString() });
    const left = on(a), right = on(b - 1);
    if (left && right) return (b - a) / 1000;
    if (left === right) return 0;
    let lo = a, hi = b;
    while (hi - lo > 1) { const mid = Math.floor((lo + hi) / 2); if (on(mid) === left) lo = mid; else hi = mid; }
    return (left ? hi - a : b - hi) / 1000;
  };
  const add = s => {
    if (!s) return 0;
    if (exact) { const row = (typeof Segments !== 'undefined' ? Segments.splitByDay(s, spec.dayOf, spec.boundaryAfter) : {})[spec.day]; return row ? row.sec : 0; }
    if (!pred) return savedStudySec(s);
    if (typeof Segments === 'undefined' || !Segments.studyIntervals) return pred(s) ? savedStudySec(s) : 0;
    let n = 0; for (const iv of Segments.studyIntervals(s)) n += secWhere(iv.start, iv.end); return n;
  };
  let sum = 0;
  for (const s of sessions || []) sum += add(s);
  if (active) sum += add(typeof Segments !== 'undefined' && Segments.openSession ? Segments.openSession(active, now) : null);
  return sum;
}
function titleExtra(now) {
  const settings = (S && S.settings) || {};
  const picked = typeof sel === 'string' ? sel : '';
  const base = { prefs: settings.tabTitle, subject: (S && S.active && S.active.subject) || picked };
  if (!S || typeof TZ === 'undefined' || typeof Segments === 'undefined') return { ...base, todaySec: activeStudySec(S && S.active, now) };
  return { ...base, todaySec: todayStudySec(S.sessions, S.active, now, studyDaySpec(settings, now)) };
}
// Tab title: the running clock is elapsed study time (or remaining, for a countdown) from timestamps —
// accum + (now - start) — never a count of ticks. Date.now, not performance.now, so sleep moves it forward.
// Written on every view. Today's total sits beside it (active time of saved sessions for this app-day,
// plus the open session) and stays up when the timer is idle. Each piece can be turned off in Settings; all off falls back to the brand.
function tabTitleFor(active, now, signedIn, brand, landing, extra) {
  if (!signedIn) return landing;
  const x = extra || {}, prefs = tabTitlePrefs(x.prefs);
  const todaySec = x.todaySec == null ? activeStudySec(active, now) : Math.max(0, +x.todaySec || 0);
  const bits = [];
  if (prefs.timer && active && !active.paused) {
    const elapsed = (+active.accum || 0) + (now - new Date(active.start).getTime()) / 1000;
    const shown = active.targetSec ? +active.targetSec - elapsed : elapsed;
    bits.push(fmtClock(shown));
  }
  if (prefs.subject && active && active.subject) bits.push(active.subject + (active.activity ? ' · ' + active.activity : ''));
  else if (prefs.subject && x.subject) bits.push(String(x.subject));
  if (prefs.today) bits.push(fmtHM(todaySec) + ' today');
  const body = bits.join(' · ');
  if (prefs.brand && body) return body + ' — ' + brand;
  return body || brand;
}
function syncTabTitle(now, force) {
  now = now || Date.now();
  const t = tabTitleFor(S && S.active, now, !!ME, BRAND, LANDING_TITLE, titleExtra(now));
  if (!force && syncTabTitle.last === t) return;
  syncTabTitle.last = t; document.title = t;
}
// Shrink ring text only after it has wrapped and still crosses the inner edge of the stroke.
// The whole string stays in the DOM; this never ellipsizes it.
function fitRingText() {
  const ring = document.querySelector('#tw .tring');
  if (!ring || view !== 'timer') return;
  if (fitRingText.busy) return;
  if (!fitRingText.ro && typeof ResizeObserver === 'function') {
    fitRingText.ro = new ResizeObserver(() => { fitRingText.key = ''; if (!fitRingText.busy) fitRingText(); });
  }
  if (fitRingText.ro && fitRingText.watch !== ring) {
    if (fitRingText.watch) fitRingText.ro.unobserve(fitRingText.watch);
    fitRingText.ro.observe(ring); fitRingText.watch = ring; fitRingText.key = '';
  }
  const clock = $('clock'), phase = $('tPhase'), label = $('tSubLbl'), goal = $('tGoalLbl');
  const key = [ring.clientWidth, clock && clock.textContent, phase && phase.textContent, label && label.textContent, goal && goal.textContent].join('\n');
  if (key === fitRingText.key) return;
  fitRingText.busy = true;
  try {
    const D = ring.clientWidth; if (D < 20) return;
    const R = D * 0.40, rc = ring.getBoundingClientRect(), cx = rc.left + rc.width / 2, cy = rc.top + rc.height / 2;
    const els = [clock, phase, label, goal].filter(Boolean);
    for (const el of els) el.style.fontSize = '';
    const outside = el => {
      if (!el.textContent || !String(el.textContent).trim()) return false;
      const b = el.getBoundingClientRect(); if (b.width < 1 || b.height < 1) return false;
      const extra = Math.max(0, el.scrollWidth - b.width) / 2, left = b.left - extra, right = b.right + extra;
      return [[left, b.top], [right, b.top], [left, b.bottom], [right, b.bottom]].some(([x, y]) => Math.hypot(x - cx, y - cy) > R + 0.5);
    };
    for (let n = 0; n < 16; n++) {
      const bad = els.filter(outside); if (!bad.length) break;
      let moved = false;
      for (const el of bad) {
        const cur = parseFloat(getComputedStyle(el).fontSize), floor = (el === clock ? 0.09 : 0.03) * D, next = Math.max(floor, cur * 0.9);
        if (next < cur - 0.25) { el.style.fontSize = next.toFixed(2) + 'px'; moved = true; }
      }
      if (!moved) break;
    }
    fitRingText.key = key;
  } finally { fitRingText.busy = false; }
}
// Overtime past the daily goal, as laps of that goal. 2h30 against a 2h goal is a quarter
// lap (gold arc 25%). The first lap is the base gold; a finished lap stays drawn and the
// next one is a brighter core. Past two laps the bright ring stays full and a hot edge
// shows the current fraction. Exactly on the goal is not overtime.
function goalOvertime(todaySec, goalSec) {
  const today = +todaySec || 0, goal = +goalSec || 0;
  if (!(goal > 0) || !(today > goal)) return { over: false, extra: 0, arcs: [] };
  const extra = (today - goal) / goal;
  const arcs = [{ pct: Math.min(extra, 1), tier: 0 }];
  if (extra > 1) arcs.push({ pct: Math.min(extra - 1, 1), tier: 1 });
  if (extra > 2) {
    const done = Math.floor(extra + 1e-9), frac = extra - done;
    if (frac > 1e-6) arcs.push({ pct: frac, tier: 2 });
  }
  return { over: true, extra, arcs };
}
// Gold stays on its own svg so the comet hairline is never rebuilt. The accent stroke is
// persistent too (rAF writes its dashoffset). grow: one-shot fill when this view watches
// the goal get crossed. Level 0 jumps.
function paintGoalGold(ot, grow) {
  const svg = $('tGoldSvg');
  if (!svg) return;
  const want = [0, 0, 0];
  for (const a of ot.arcs) if (a && a.tier >= 0 && a.tier < 3) want[a.tier] = a.pct;
  const C = 2 * Math.PI * GOLD_R;
  const fresh = !svg.dataset.ready;
  svg.dataset.ready = '1';
  svg.dataset.laps = String(Math.min(9, Math.floor((ot.extra || 0) + 1e-9)));
  svg.dataset.hot = ot.extra >= 2 ? '1' : '0';
  const still = animLevel() < 1;
  svg.querySelectorAll('circle').forEach((el, i) => {
    const pct = want[i] || 0, off = C * (1 - Math.min(1, Math.max(0, pct))), show = pct > 0;
    el.style.strokeDasharray = String(C);
    if (grow && show) {
      el.style.transition = 'none';
      el.style.strokeDashoffset = String(C);
      el.style.opacity = '1';
      el.dataset.off = String(off);
      el.dataset.show = '1';
    } else {
      // Dashoffset is owned by the frame loop. Opacity may fade. A fresh svg paints at once
      // so a refresh does not fade the arcs back in.
      el.style.transition = (still || fresh) ? 'none' : 'opacity .35s';
      el.style.strokeDashoffset = String(off);
      el.style.opacity = show ? '1' : '0';
      el.dataset.off = '';
    }
  });
  if (grow) requestAnimationFrame(() => requestAnimationFrame(() => {
    if (!svg.isConnected) return;
    const move = animLevel() >= 1;
    svg.querySelectorAll('circle').forEach(el => {
      el.style.transition = move ? 'stroke-dashoffset .6s var(--ease),opacity .35s' : 'none';
      if (el.dataset.off) { el.style.strokeDashoffset = el.dataset.off; el.style.opacity = el.dataset.show === '1' ? '1' : '0'; }
    });
  }));
}
// Timer ring motion. One rAF loop while the timer view is visible and a clock is running
// or a correction is easing. Progress comes from session start + accum (or the break
// deadline), not from counting frames. A refresh that shifts the same total eases;
// a new day, subject, session, or goal/countdown/break switch snaps. animLevel < 1
// just paints the truth. The loop stops while the tab is hidden.
const RING_EASE_MS = 500, RING_SNAP_SEC = 120, RING_STALE_MS = 2500, RING_EASE_MIN = 1.5;
const ringMot = { vis: null, key: '', ease: null, raf: 0, at: null, growTill: 0 };
function ringEase(t) {
  t = Math.min(1, Math.max(0, +t || 0));
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}
function ringTrack(truth, error, elapsedMs, durMs) {
  const now = +truth || 0;
  if (!(durMs > 0)) return now;
  return now - (+error || 0) * (1 - ringEase((+elapsedMs || 0) / durMs));
}
function ringStale(at, now, limit) {
  if (limit == null) limit = RING_STALE_MS;
  return !(at != null && now - at <= limit);
}
function ringEasePlan(prev, next, anim, stale) {
  if (!next) return { ease: false, snap: true, error: 0 };
  const truth = +next.total || 0;
  if (!prev || prev.total == null || prev.key !== next.key || !(anim >= 1) || stale) return { ease: false, snap: true, error: 0 };
  const error = truth - (+prev.total || 0), mag = Math.abs(error);
  if (mag <= RING_EASE_MIN) return { ease: false, snap: false, error: 0 };
  if (mag > RING_SNAP_SEC) return { ease: false, snap: true, error: 0 };
  return { ease: true, snap: false, error };
}
function ringDash(radius, pct) {
  const c = 2 * Math.PI * radius, p = Math.min(1, Math.max(0, +pct || 0));
  return { c, offset: c * (1 - p), show: p > 0.001 };
}
function ringSample(now) {
  const a = S.active, p = UI.pomo;
  const l = a ? a.accum + (a.paused ? 0 : (now - new Date(a.start)) / 1000) : 0;
  const today = liveToday(now);
  let mode = 'goal', scale = goalSecNow(now), goalRing = true, shown = l, phase = '';
  if (a && a.targetSec) {
    shown = a.targetSec - l; mode = 'target'; scale = +a.targetSec; goalRing = false;
    phase = a.mode === 'pomodoro' ? `Focus ${p ? p.cycle : 1}/${S.settings.pomodoro.cycles}` : 'Countdown';
  } else if (!a && p && p.phase === 'break') {
    const left = (p.until - now) / 1000;
    shown = left; mode = 'break'; scale = +p.len || 0; goalRing = false;
    phase = p.long ? 'Long break' : 'Break';
  } else if (!a && UI.mode === 'countdown') shown = UI.target * 60;
  else if (!a && UI.mode === 'pomodoro') shown = S.settings.pomodoro.focusMin * 60;
  const total = mode === 'goal' ? today : mode === 'break' ? scale - shown : l;
  const session = a ? String(a.start) : '';
  const subject = a ? (a.subject || '') : (sel || '');
  const key = [mode, dayKeyNow(now), session, subject, scale].join('|');
  const running = !!(a && !a.paused) || mode === 'break';
  return { now, l, today, shown, phase, goalRing, mode, scale, total, key, running };
}
function ringPlan(m, anim) {
  const stale = ringStale(ringMot.at, m.now);
  const same = ringMot.vis != null && ringMot.key === m.key;
  if (ringMot.ease && same && !stale && anim >= 1) { ringMot.snapped = false; return; }
  const plan = ringEasePlan(same ? { key: ringMot.key, total: ringMot.vis } : null, { key: m.key, total: m.total }, anim, stale);
  ringMot.key = m.key;
  ringMot.snapped = !!plan.snap;
  if (plan.ease) ringMot.ease = { error: plan.error, t0: performance.now(), dur: RING_EASE_MS };
  else { ringMot.ease = null; ringMot.vis = m.total; ringMot.at = m.now; }
}
function ringVis(m) {
  let v = m.total;
  if (ringMot.ease) {
    const elapsed = performance.now() - ringMot.ease.t0;
    v = ringTrack(m.total, ringMot.ease.error, elapsed, ringMot.ease.dur);
    if (elapsed >= ringMot.ease.dur) ringMot.ease = null;
  }
  ringMot.vis = v; ringMot.at = m.now; return v;
}
function ringApply(pct) {
  const fg = $('tRingSvg') && $('tRingSvg').querySelector('.ring-fg');
  if (!fg) return;
  const d = ringDash(88, pct);
  fg.style.transition = 'none';
  fg.style.strokeDasharray = String(d.c);
  fg.style.strokeDashoffset = String(d.offset);
  fg.style.opacity = d.show ? '' : '0';
}
function ringGold(ot) {
  const svg = $('tGoldSvg');
  if (!svg || (ot.over && performance.now() < ringMot.growTill)) return;
  const want = [0, 0, 0];
  for (const a of ot.arcs) if (a && a.tier >= 0 && a.tier < 3) want[a.tier] = a.pct;
  svg.dataset.ready = '1';
  svg.dataset.laps = String(Math.min(9, Math.floor((ot.extra || 0) + 1e-9)));
  svg.dataset.hot = ot.extra >= 2 ? '1' : '0';
  const fade = animLevel() >= 1 ? 'opacity .35s' : 'none';
  svg.querySelectorAll('circle').forEach((el, i) => {
    const pct = want[i] || 0, d = ringDash(GOLD_R, pct);
    el.style.transition = fade;
    el.style.strokeDasharray = String(d.c);
    el.style.strokeDashoffset = String(d.offset);
    el.style.opacity = pct > 0 ? '1' : '0';
  });
}
function ringHalt() { if (ringMot.raf) { cancelAnimationFrame(ringMot.raf); ringMot.raf = 0; } }
function ringKick() {
  if (ringMot.raf || document.hidden || view !== 'timer' || animLevel() < 1) return;
  ringMot.raf = requestAnimationFrame(ringFrame);
}
function ringFrame() {
  ringMot.raf = 0;
  if (document.hidden || view !== 'timer' || !S || !ST || !$('tRingSvg') || animLevel() < 1) return;
  const m = ringSample(Date.now()), tracked = ringVis(m);
  ringApply(m.scale > 0 ? tracked / m.scale : 0);
  if (m.goalRing) ringGold(goalOvertime(tracked, m.scale));
  else ringGold({ over: false, extra: 0, arcs: [] });
  if ((m.running || ringMot.ease) && !document.hidden && view === 'timer') ringMot.raf = requestAnimationFrame(ringFrame);
}
function tick() {
  const now = Date.now();
  if (S && (view === 'dash' || view === 'timer')) paintLive(); cometSync(); if (S && S.active && !S.active.paused) LOGO.kick();
  syncTabTitle(now);
  if (!S || !ST) return;
  const m = ringSample(now), a = S.active, l = m.l, p = UI.pomo;
  // Countdown and break end on any view. Otherwise the title sits at 0:00:00 until the timer screen is opened again.
  if (a?.targetSec && l >= a.targetSec && !a.paused && !tick.busy) { tick.busy = true; finishTarget().catch(e => toast(e.message)).finally(() => (tick.busy = false)); }
  else if (!a && p?.phase === 'break' && (p.until - now) / 1000 <= 0 && !tick.busy) { tick.busy = true; breakOver().catch(e => toast(e.message)).finally(() => (tick.busy = false)); }
  syncTabWorker();
  if (view !== 'timer' || !$('clock') || document.hidden) { ringHalt(); ringMot.at = null; ringMot.ease = null; return; }
  ringPlan(m, animLevel());
  const tracked = ringVis(m);
  const shown = m.shown, phase = m.phase, goalRing = m.goalRing;
  // Goal ring: ease today's total (gold follows it). Countdown, pomodoro and break ease their own elapsed time.
  const today = goalRing ? tracked : m.today, pct = m.scale > 0 ? tracked / m.scale : 0;
  $('clock').textContent = fmtClock(shown); $('tPhase').textContent = phase; ringApply(pct);
  const goalForRing = goalRing ? m.scale : 0;
  const ot = goalRing ? goalOvertime(today, goalForRing) : { over: false, extra: 0, arcs: [] };
  const over = !!(goalForRing && today > goalForRing);
  if (tick.wasOver === undefined) tick.wasOver = over;
  const crossed = over && tick.wasOver === false;
  // A smooth cross already drew the arc. The one-shot fill is for a snap across the goal.
  const grow = crossed && animLevel() >= 1 && ringMot.snapped;
  if (crossed && animLevel() >= 2) {
    const box = document.querySelector('#tw .tring');
    if (box) { box.classList.remove('goal-shimmer'); void box.offsetWidth; box.classList.add('goal-shimmer'); }
  }
  tick.wasOver = over;
  if (grow && goalRing) ringMot.growTill = performance.now() + 700;
  else if (!goalRing) ringMot.growTill = 0;
  paintGoalGold(ot, grow);
  const act = a ? (a.activity || '') : (localStorage.activity || '');
  $('tSubLbl').textContent = timerLabel(a, a ? a.subject : (sel || ''), act);
  const goalEl = $('tGoalLbl');
  goalEl.textContent = goalForRing ? `${fmtH(today)} of ${fmtH(goalForRing)} today` : `${fmtH(today)} today`;
  goalEl.classList.toggle('goal-over', over);
  if (over) { const mins = Math.round((today - goalForRing) / 60); goalEl.title = (mins >= 1 ? fmtH(today - goalForRing) + ' over goal' : 'Over goal'); }
  else goalEl.removeAttribute('title');
  fitRingText();
  if (animLevel() >= 1 && (m.running || ringMot.ease)) ringKick(); else ringHalt();
}
// Keep the now-studying card on the same corner when it expands or collapses, including after a drag.
// The nearer horizontal and vertical edges stay put; the box is then clamped inside the viewport.
function nowAnchorPlace(anchor, size, view, margin) {
  margin = margin == null ? 8 : margin;
  const keepRight = anchor.left + (anchor.width || 0) / 2 >= view.width / 2;
  const keepBottom = anchor.top + (anchor.height || 0) / 2 >= view.height / 2;
  const right = anchor.right != null ? anchor.right : anchor.left + (anchor.width || 0);
  const bottom = anchor.bottom != null ? anchor.bottom : anchor.top + (anchor.height || 0);
  let left = keepRight ? right - size.width : anchor.left;
  let top = keepBottom ? bottom - size.height : anchor.top;
  const maxL = Math.max(margin, view.width - size.width - margin);
  const maxT = Math.max(margin, view.height - size.height - margin);
  left = Math.min(maxL, Math.max(margin, left));
  top = Math.min(maxT, Math.max(margin, top));
  return { left, top, keepRight, keepBottom };
}
function nowReadPos() { try { const p = JSON.parse(localStorage.nowPos || 'null'); return p && isFinite(p.left) && isFinite(p.top) ? p : null; } catch { return null; } }
function nowSavePos(left, top) { try { localStorage.nowPos = JSON.stringify({ left, top }); } catch { /* ignore */ } }
// Now-studying card: while a session runs and you're on any other view, a compact card (bottom-right; above the tab bar on mobile)
// shows the subject, live time and a ring with the shared-clock hairline, plus Pause/Resume, Stop (the timer's save flow) and Discard
// (same confirm). Tapping it opens the timer. It can be minimized to a pill (remembered). Uses S.active and the existing ACT handlers.
const NOW = (() => { let el = null, key = '', drag = null, placed = false, animating = false;
  const viewBox = () => ({ width: innerWidth, height: innerHeight });
  const applyBox = (left, top) => { el.classList.add('placed'); el.style.left = left + 'px'; el.style.top = top + 'px'; el.style.right = 'auto'; el.style.bottom = 'auto'; };
  const rectOf = () => { const prev = el.style.transform; el.style.transform = 'none'; const r = el.getBoundingClientRect(); el.style.transform = prev; return r; };
  const clearAnimSize = () => { if (!el) return; el.classList.remove('now-anim'); el.style.width = ''; el.style.height = ''; el.style.transition = ''; el.style.overflow = ''; animating = false; };
  const place = (anchor, animate) => {
    if (!el || el.hidden) return;
    clearAnimSize();
    const saved = nowReadPos();
    if (!anchor && saved && !placed) applyBox(saved.left, saved.top);
    const before = rectOf();
    const size = { width: before.width, height: before.height };
    const from = anchor || { left: before.left, top: before.top, width: before.width, height: before.height, right: before.right, bottom: before.bottom };
    const next = nowAnchorPlace(from, size, viewBox());
    placed = true;
    if (saved || anchor) nowSavePos(next.left, next.top);
    const after = { left: next.left, top: next.top, width: size.width, height: size.height };
    const snap = !animate || !anchor || animLevel() < 1 || (Math.abs(after.left - anchor.left) < 0.5 && Math.abs(after.top - anchor.top) < 0.5 && Math.abs(after.width - anchor.width) < 0.5 && Math.abs(after.height - anchor.height) < 0.5);
    if (snap) { applyBox(next.left, next.top); return; }
    animating = true; el.classList.add('now-anim', 'placed');
    el.style.right = 'auto'; el.style.bottom = 'auto'; el.style.transition = 'none';
    el.style.left = anchor.left + 'px'; el.style.top = anchor.top + 'px';
    el.style.width = anchor.width + 'px'; el.style.height = anchor.height + 'px';
    void el.offsetWidth;
    el.style.transition = 'left .22s var(--ease),top .22s var(--ease),width .22s var(--ease),height .22s var(--ease),border-radius .22s var(--ease)';
    el.style.left = after.left + 'px'; el.style.top = after.top + 'px';
    el.style.width = after.width + 'px'; el.style.height = after.height + 'px';
    const done = e => { if (e && e.propertyName && e.propertyName !== 'width') return; el.removeEventListener('transitionend', done); clearAnimSize(); applyBox(after.left, after.top); };
    el.addEventListener('transitionend', done); setTimeout(() => done(), 280);
  };
  const mk = () => { el = document.createElement('section'); el.id = 'nowCard'; el.className = 'now-card glass'; el.setAttribute('role', 'region'); el.setAttribute('aria-label', 'Session in progress');
    el.addEventListener('click', e => { if (el.dataset.dragged) { delete el.dataset.dragged; e.preventDefault(); e.stopPropagation(); return; } const b = e.target.closest('[data-now]'); if (!b) { if (el.classList.contains('min')) return set(false); return go('timer'); } e.stopPropagation(); const k = b.dataset.now;
      if (k === 'min') return set(true); if (k === 'max') return set(false); Promise.resolve(ACT[k]()).catch(er => toast(er.message)); });
    el.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target === el.querySelector('.now-body')) { e.preventDefault(); go('timer'); } });
    el.addEventListener('pointerdown', e => { if (e.button && e.button !== 0) return; if (e.target.closest('button') && !el.classList.contains('min') && e.target.closest('[data-now]') && e.target.closest('[data-now]').dataset.now !== 'min') return;
      el.classList.add('now-ready'); if (!placed) place(null, false); const r = rectOf(); drag = { id: e.pointerId, x: e.clientX, y: e.clientY, left: r.left, top: r.top, moved: false }; });
    el.addEventListener('pointermove', e => { if (!drag || e.pointerId !== drag.id) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (!drag.moved && Math.hypot(dx, dy) < 5) return;
      drag.moved = true; el.classList.add('dragging'); try { el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      const size = rectOf(), next = nowAnchorPlace({ left: drag.left + dx, top: drag.top + dy, width: size.width, height: size.height, right: drag.left + dx + size.width, bottom: drag.top + dy + size.height }, { width: size.width, height: size.height }, viewBox());
      applyBox(next.left, next.top); });
    const endDrag = e => { if (!drag || (e && e.pointerId !== drag.id)) return; const moved = drag.moved; drag = null; el.classList.remove('dragging'); if (!moved) return; el.dataset.dragged = '1'; const r = rectOf(); nowSavePos(r.left, r.top); };
    el.addEventListener('pointerup', endDrag); el.addEventListener('pointercancel', endDrag);
    el.addEventListener('animationend', e => { if (e.target === el && e.animationName === 'now-in') el.classList.add('now-ready'); });
    document.body.appendChild(el); addEventListener('resize', () => { if (el && !el.hidden && placed) place(null, false); }); };
  const set = m => { if (el) el.classList.add('now-ready'); const anchor = el && !el.hidden ? rectOf() : null; localStorage.nowMin = m ? '1' : ''; key = ''; draw(anchor); };
  const draw = anchor => { const a = S && S.active, show = !!(ME && a && view !== 'timer'); if (!show) { if (el) el.hidden = true; key = ''; return; } if (!el) mk(); const wasHidden = el.hidden; el.hidden = false;
    const min = !!localStorage.nowMin, k = [a.start, a.paused, a.subject, a.activity || '', sel, min, a.targetSec].join('|'), c = color(sel || a.subject);
    if (k !== key) { const hold = anchor || (!wasHidden && placed && rectOf()); key = k; el.classList.toggle('min', min); el.classList.toggle('paused', !!a.paused); el.style.setProperty('--subj', c);
      const ring = '<svg class="now-ring" viewBox="0 0 200 200" aria-hidden="true"><circle class="ring-bg" cx="100" cy="100" r="84"/>' + (a.paused ? '' : '<g class="g-comet"><circle class="g-tail" cx="100" cy="100" r="84" style="stroke-dasharray:60 ' + (2 * Math.PI * 84 - 60) + ';stroke-dashoffset:60"/><circle cx="100" cy="100" r="84" style="stroke-dasharray:30 ' + (2 * Math.PI * 84 - 30) + '"/></g>') + '</svg>';
      el.innerHTML = min ? '<button class="now-pill" data-now="max" aria-label="Show session card: ' + esc(a.subject) + '">' + ring + '<span class="dot" style="background:' + c + '"></span><b class="now-t"></b></button>'
        : '<div class="now-body" tabindex="0" role="button" aria-label="Open the timer">' + ring + '<div class="now-txt"><span class="now-s"><span class="dot" style="background:' + c + '"></span>' + esc(a.subject) + (a.activity ? ' <span class="muted">\u00b7 ' + esc(a.activity) + '</span>' : '') + '</span><b class="now-t"></b><span class="muted small now-st">' + (a.paused ? 'Paused' : 'Studying') + '</span></div></div>' +
          '<div class="now-btns">' + (a.paused ? '<button class="btn small" data-now="resume">Resume</button>' : '<button class="btn small" data-now="pause">Pause</button>') + '<button class="btn small primary" data-now="stop">Stop</button><button class="btn small danger ghost" data-now="discard">Discard</button><button class="icon now-x" data-now="min" aria-label="Minimize session card" title="Minimize">\u2013</button></div>';
      const t = el.querySelector('.now-t'); if (t) { const l = live(), v = a.targetSec ? Math.max(0, a.targetSec - l) : l; t.textContent = fmtClock(v); }
      if (anchor) place(hold && hold.width ? hold : null, true);
      else if (animLevel() < 1 || el.classList.contains('now-ready')) place(hold && hold.width ? hold : null, false);
      else el.addEventListener('animationend', ev => { if (ev.target === el && ev.animationName === 'now-in' && !el.hidden && !placed) place(null, false); }, { once: true });
      return; }
    const t = el.querySelector('.now-t'); if (t) { const l = live(), v = a.targetSec ? Math.max(0, a.targetSec - l) : l; t.textContent = fmtClock(v); }
    if (wasHidden || !placed) { if (animLevel() < 1 || el.classList.contains('now-ready')) place(null, false); else el.addEventListener('animationend', ev => { if (ev.target === el && ev.animationName === 'now-in' && !el.hidden && !placed) place(null, false); }, { once: true }); } };
  return { draw }; })();
// Second boundary of the running clock (session start + accum), so the title flips with the elapsed second
// instead of drifting off a setInterval phase. Background tabs clamp this; the worker and the visible-tab
// broadcast cover that. No worker while the tab is visible or the clock is stopped — same cost as the old 1s tick.
function tabClockLive() {
  const a = S && S.active;
  if (a && !a.paused) return true;
  return !!(UI.pomo && UI.pomo.phase === 'break');
}
function tabClockDelay(now) {
  const a = S && S.active; let phase;
  if (a && !a.paused) phase = ((+a.accum || 0) * 1000 + (now - new Date(a.start).getTime())) % 1000;
  else if (!a && UI.pomo && UI.pomo.phase === 'break') phase = (UI.pomo.until - now) % 1000;
  else phase = now % 1000;
  if (phase < 0) phase += 1000;
  const wait = phase === 0 ? 1000 : 1000 - phase;
  return Math.max(50, Math.min(1000, Math.ceil(wait)));
}
let tabWorker = null, tabBus = null;
try { tabBus = new BroadcastChannel('sh-tab-clock'); } catch { /* ignore */ }
function tabWorkerWanted() { return !!document.hidden && tabClockLive(); }
function syncTabWorker() {
  if (!tabWorkerWanted()) { if (tabWorker) { tabWorker.terminate(); tabWorker = null; } return; }
  if (tabWorker) return;
  const src = `let t=0;onmessage=function(e){if(e.data!=='run')return;var n=function(){postMessage(0);var w=1000-(Date.now()%1000);t=setTimeout(n,w||1000);};clearTimeout(t);n();};`;
  try {
    const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
    tabWorker = new Worker(url); URL.revokeObjectURL(url);
    tabWorker.onmessage = () => { if (!document.hidden) return; const n = Date.now(); if (n - syncTabWorker.heard < 200) return; syncTabWorker.heard = n; tick(); };
    tabWorker.onerror = () => { try { tabWorker && tabWorker.terminate(); } catch { /* ignore */ } tabWorker = null; };
    tabWorker.postMessage('run');
  } catch { tabWorker = null; }
}
function armTabClock() {
  clearTimeout(armTabClock.t);
  armTabClock.t = setTimeout(() => {
    tick(); checkReminder(); NOW.draw();
    if (tabBus && !document.hidden && tabClockLive()) { try { tabBus.postMessage(1); } catch { /* ignore */ } }
    armTabClock();
  }, tabClockDelay(Date.now()));
}
// Catch up the moment the browser unthrottles us: background -> foreground, sleep/wake, bfcache, window focus.
function wakeTabClock() { syncTabTitle(Date.now(), true); tick(); NOW.draw(); armTabClock(); syncTabWorker(); armDayTitle(); }
// Hidden idle tabs throttle the 1s clock, so also wake at the next app-day boundary (day start hour and minute).
function armDayTitle(now) {
  clearTimeout(armDayTitle.t);
  if (!S || !ME || typeof TZ === 'undefined') return;
  now = now || Date.now();
  const spec = studyDaySpec(S.settings, now);
  let boundary = spec.boundaryAfter(now);
  if (!(boundary > now + 250)) boundary = now + 60000;
  armDayTitle.t = setTimeout(() => { syncTabTitle(Date.now(), true); if (view === 'timer' || view === 'dash' || view === 'cal' || view === 'sess') render(); armDayTitle(); }, Math.min(boundary - now + 30, 2147483647));
}
if (tabBus) tabBus.onmessage = () => { if (!document.hidden) return; const n = Date.now(); if (n - tabBus.heard < 200) return; tabBus.heard = n; tick(); };
document.addEventListener('visibilitychange', () => { wakeTabClock(); });
window.addEventListener('focus', wakeTabClock);
window.addEventListener('blur', () => { syncTabTitle(Date.now(), true); syncTabWorker(); });
window.addEventListener('pageshow', wakeTabClock);
document.addEventListener('resume', wakeTabClock);
document.addEventListener('freeze', () => syncTabTitle(Date.now(), true));
armTabClock(); armDayTitle();
ACT.mode = b => { UI.mode = localStorage.timerMode = b.dataset.m; render(); };
ACT.target = b => { UI.target = +b.dataset.m; localStorage.countdownMin = UI.target; render(); };
ACT.targetInp = b => { if (!b.value.trim()) return; let n = Dur.read(b); n = Math.max(1, Math.min(600, n || 1)); UI.target = n; localStorage.countdownMin = n; if (Dur.read(b) !== n) Dur.write(b, n); tick(); };
ACT.useSuggestion = () => { UI.target = Math.round(ST.suggestion / 60); localStorage.countdownMin = UI.target; render(); };
ACT.goto = b => go(b.dataset.v);
ACT.pick = async b => {
  if (S.active && !S.active.paused) return toast('Pause or stop the timer to switch subjects');
  sel = localStorage.subject = b.dataset.s; if (S.active) S.active.subject = sel; applyAccent(); ++stateGen; render(); // accent follows sel immediately; drop a poll already in flight
  try { if (S.active?.paused) { await api('/api/timer/subject', 'POST', { subject: sel }); timerPing(); } } // paused session keeps this subject across refresh, resume and the 60s poll
  catch (e) { toast(e.message); }
  await refresh();
};
const tFields = () => ({ subject: sel, activity: $('tAct') ? $('tAct').value : (localStorage.activity || ''), note: $('tNote') ? $('tNote').value : '' });
ACT.tAct = async b => {
  const activity = b.value; localStorage.activity = activity; if (S.active) S.active.activity = activity; ++stateGen; tick(); NOW.draw(); // ring label and tab title follow the dropdown now; drop a poll already in flight
  try { if (S.active) { await api('/api/timer/subject', 'POST', { activity }); timerPing(); } } // running or paused: a reload, resume and the 60s poll keep this activity, and the saved session gets it
  catch (e) { toast(e.message); }
  await refresh();
};
const savePomo = () => (localStorage.pomo = JSON.stringify(UI.pomo));
// Wall-clock instant of a click. Stored on the timer before the request leaves, so a reload or a late
// retry still has the moment the button was pressed, not the moment the server happened to save.
function timerAt() { return new Date().toISOString(); }
function timerSlot(name) { return 'shTimer' + name + ':' + ((typeof ME !== 'undefined' && ME && ME.id) || '0'); }
function timerQueue() { try { const q = JSON.parse(localStorage[timerSlot('Q')] || '[]'); return Array.isArray(q) ? q : []; } catch { return []; } }
function timerQueueSave(q) { try { const k = timerSlot('Q'); if (!q || !q.length) localStorage.removeItem(k); else localStorage[k] = JSON.stringify(q.slice(-40)); } catch { /* ignore */ } }
function timerRemember(active) { try { const k = timerSlot(''); if (active) localStorage[k] = JSON.stringify(active); else localStorage.removeItem(k); } catch { /* ignore */ } }
function timerRecall() { try { const a = JSON.parse(localStorage[timerSlot('')] || 'null'); return a && a.start ? a : null; } catch { return null; } }
function mirrorTimer(type, at, body) {
  if (!S || typeof Segments === 'undefined' || !type) return;
  if (type === 'stop' || type === 'discard') S.active = null;
  else { const r = Segments.applyEvent(S.active, type, new Date(at), body || {}); if (r && !r.stale && r.active) S.active = r.active; }
  timerRemember(S.active); syncTabTitle(Date.now(), true); tick(); NOW.draw();
}
async function flushTimerQueue() {
  const q = timerQueue(); if (!q.length) return null;
  const left = []; let last = null, failed = false;
  for (const e of q) {
    if (failed) { left.push(e); continue; }
    try { last = await api(e.path, 'POST', e.body); }
    catch (err) { const msg = (err && err.message) || ''; if (/Timer not running|stale timer event/.test(msg)) continue; left.push(e); failed = true; }
  }
  timerQueueSave(left);
  if (failed) throw new Error('You are offline. This time is saved and will sync when you reconnect.');
  return last;
}
async function postTimer(path, body, localType) {
  const at = body.at || timerAt(); body = { ...body, at };
  timerQueueSave(timerQueue().concat([{ path, body, at }]));
  mirrorTimer(localType, at, body);
  const last = await flushTimerQueue(); timerPing(); return last;
}
ACT.start = async () => {
  const f = tFields(), mode = UI.mode, body = { ...f, mode, at: timerAt() }; localStorage.activity = f.activity;
  if (mode === 'countdown') body.targetSec = UI.target * 60;
  if (mode === 'pomodoro') { body.targetSec = S.settings.pomodoro.focusMin * 60; UI.pomo = { cycle: (UI.pomo?.cycle || 0) % S.settings.pomodoro.cycles + 1, phase: 'focus' }; savePomo(); }
  await postTimer('/api/timer/start', body, 'start'); track('study_session_start', { mode, subject: subjParam(sel) }); keepAwake(true); await refresh();
};
ACT.pause = async () => { await postTimer('/api/timer/pause', { at: timerAt() }, 'pause'); await refresh(); };
ACT.resume = async () => { await postTimer('/api/timer/start', { at: timerAt() }, 'resume'); await refresh(); };
async function timerFinish() { UI.pomo = null; savePomo(); keepAwake(false); exitFs(); timerPing(); }
// tell other tabs the session changed (they refresh and the now-studying card follows)
const timerPing = () => { try { localStorage.shTimerPing = Date.now(); } catch { /* ignore */ } };
window.addEventListener('storage', e => { if (e.key === 'shTimerPing' && ME) refresh().catch(() => {}); });
ACT.discard = async () => { if (!S.active || !confirm('Discard this session? It will not be saved.')) return; timerQueueSave([]); await postTimer('/api/timer/discard', {}, 'discard'); await timerFinish(); await refresh(); toast('Session discarded'); };
ACT.stop = async () => { const f = tFields(), a = S.active; if (!a) return;
  const secs = (a.accum || 0) + (a.paused ? 0 : (Date.now() - new Date(a.start)) / 1000), short = secs < 30;
  const finish = timerFinish;
  dialog(`<h3>Save this session?</h3><p class="muted">${esc(sel || a.subject || '')} \u00b7 ${fmtH(secs)}${short ? ' \u00b7 under 30 seconds, too short to save' : ''}</p>
    ${short ? '' : `<div class="row"><div><label>Focus</label>${stars('focus', null)}</div><div><label>Progress</label>${stars('progress', null)}</div></div>`}
    <div class="row wrap"><button class="btn danger" value="discard">Discard</button><span class="sp"></span><button class="btn" value="cancel">Keep going</button>${short ? '' : '<button class="btn primary" value="save">Save</button>'}</div>`,
  async (v, fm) => {
    if (v === 'discard') return ACT.discard();
    const r = await postTimer('/api/timer/stop', { at: timerAt(), note: f.note || a.note || '', activity: f.activity || a.activity || '', subject: sel, focus: +fm.focus.value || null, progress: +fm.progress.value || null }, 'stop');
    if (r && r.session) track('study_session_log', { duration_min: Math.round(dur(r.session) / 60), subject: subjParam(r.session.subject), source: 'timer' });
    await finish(); await refresh(); checkAchievements(); if (r && r.session) toast(`Saved ${fmtH(dur(r.session))} of ${r.session.subject}`); });
};
async function afterSave(s) { await refresh(); checkAchievements(); if (!s) return toast('Too short to save (<30s)'); toast(`Saved ${fmtH(dur(s))} of ${s.subject}`, 'Rate it', () => rateSession(s)); }
function rateSession(s) {
  dialog(`<h3>How did it go?</h3><label>Focus</label>${stars('focus', s.focus)}<label>Progress</label>${stars('progress', s.progress)}
    <div class="row"><span class="sp"></span><button class="btn" value="cancel">Skip</button><button class="btn primary" value="save">Save</button></div>`,
  async (_, f) => { await api('/api/sessions/' + s.id, 'PUT', { focus: +f.focus.value || null, progress: +f.progress.value || null }); refresh(); });
}
async function finishTarget() {
  const a = S.active, f = tFields();
  const hit = new Date(+new Date(a.start) + Math.max(0, ((+a.targetSec || 0) - (+a.accum || 0)) * 1000)).toISOString();
  const r = (await postTimer('/api/timer/stop', { at: hit, note: f.note || a.note || '', activity: f.activity || a.activity || '', subject: a.subject }, 'stop')) || {};
  if (r.session) track('study_session_log', { duration_min: Math.round(dur(r.session) / 60), subject: subjParam(r.session.subject), source: a.mode || 'timer' });
  if (a.mode === 'pomodoro') {
    const pc = S.settings.pomodoro, long = (UI.pomo?.cycle || 1) >= pc.cycles, len = (long ? pc.longMin : pc.shortMin) * 60;
    UI.pomo = { cycle: long ? 0 : UI.pomo?.cycle || 1, phase: 'break', long, len, until: Date.now() + len * 1000 }; savePomo();
    notify('Focus block done 🍅', `Take a ${len / 60} minute break.`);
  } else { keepAwake(false); notify('Countdown finished', r.session ? `${a.subject} · ${fmtH(dur(r.session))} saved` : a.subject); }
  await refresh(); checkAchievements();
}
async function breakOver() {
  notify('Break over', 'Ready for the next focus block?');
  if (S.settings.pomodoro.autoStart) { UI.pomo.phase = 'ready'; UI.mode = 'pomodoro'; await ACT.start(); } else { UI.pomo = { cycle: UI.pomo.cycle, phase: 'ready' }; savePomo(); render(); }
}
ACT.skipBreak = () => { UI.pomo.until = Date.now(); };
ACT.endPomo = () => { UI.pomo = null; savePomo(); keepAwake(false); render(); };
ACT.fullscreen = () => { const tw = $('tw'); if (tw.classList.contains('fs')) return exitFs(); tw.classList.add('fs'); tw.requestFullscreen?.().catch(() => {}); keepAwake(true);
  if (!tw.querySelector('.fs-exit')) tw.insertAdjacentHTML('beforeend', '<button class="btn fs-exit" data-act="exitFs" style="position:absolute;top:16px;right:16px;z-index:30">Exit</button>'); tw.querySelector('.fs-exit').addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); exitFs(); }); };
ACT.exitFs = () => exitFs();
function exitFs() { $('tw')?.classList.remove('fs'); $('tw')?.querySelector('.fs-exit')?.remove(); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); }
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) { $('tw')?.classList.remove('fs'); $('tw')?.querySelector('.fs-exit')?.remove(); } });
document.addEventListener('keydown', e => { if (view !== 'timer' || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || $('dlg').open) return;
  if (e.code === 'Space') { e.preventDefault(); (S.active ? (S.active.paused ? ACT.resume : ACT.pause) : ACT.start)().catch(x => toast(x.message)); }
  if (e.key === 'f' && !$('tw')?.classList.contains('fs')) ACT.fullscreen(); if (e.key === 'Escape') exitFs(); });

// ================= DASHBOARD =================
VIEWS.dash = () => {
  const G = ST.goals, t = S.settings.term, todayK = dayKeyNow(), gSec = goalSecNow();
  const dayClosed = closedBetween(todayK, todayK), dayDone = dayClosed + goalLiveAdd('day');
  const weekClosed = closedBetween(weekStartKey(), weekEndKey()), weekDone = weekClosed + goalLiveAdd('week');
  const monthClosed = closedBetween(monthStartKey(), monthEndKey()), monthDone = monthClosed + goalLiveAdd('month');
  const termDone = G.term ? G.term.done + goalLiveAdd('term') : 0;
  const ringH = sec => { const t = fmtH(sec), m = Math.round(sec / 60); if (sec >= 3600 && m % 60 === 0) return Math.round(m / 60) + 'h'; return t.length > 7 ? (sec / 3600).toFixed(sec >= 360000 ? 0 : 1) + 'h' : t; };
  const goalTile = (lbl, g, extra = '', key = lbl) => { if (!g) return ''; const pct = g.goal ? g.done / g.goal : 0, from = GA.from(key, pct), run = S.active && !S.active.paused, c = 2 * Math.PI * 84;
    return `<div class="center"><div class="goal-ring"${tip(lbl + " goal \u00b7 " + fmtH(g.done) + " of " + fmtH(g.goal) + " (" + Math.round(pct * 100) + "%)")} data-gk="${esc(key)}" data-p="${pct}"${pct >= 1 ? ' data-done' : ''}${run ? ' data-run' : ''}><svg viewBox="0 0 200 200" class="ring">${ring(84, from)}${run ? `<g class="g-comet"><circle class="g-tail" cx="100" cy="100" r="84" style="stroke-dasharray:60 ${2 * Math.PI * 84 - 60};stroke-dashoffset:60"/><circle cx="100" cy="100" r="84" style="stroke-dasharray:30 ${2 * Math.PI * 84 - 30}"/></g>` : ''}</svg><svg class="g-check" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.2 4.2L19 7"/></svg><div class="ring-center"><b class="g-pct">${Math.round(from * 100)}%</b><span class="g-sub"><span class="g-done-t">${ringH(g.done)}</span><span>of ${ringH(g.goal)}</span></span></div></div><b>${lbl}</b><div class="muted small" data-live-extra="${esc(key)}">${extra}</div></div>`; };
  const paceTxt = g => g ? (g.remainingSec <= 0 ? 'Goal reached 🎉' : `need ${fmtH(g.perDaySec)}/day for ${g.daysLeft}d · forecast ${fmtH(g.forecastSec)}${g.onTrack ? ' ✓' : ''}`) : '';
  const exams = S.exams.filter(e => e.scheduled || daysUntil(e.date) >= 0).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4);
  const week = [...Array(7)].map((_, i) => addD(k2d(todayK), i - 6)), subjGoals = Object.entries(G.subjects || {});
  const parts = activeParts(), streakNow = liveStreak();
  UI.gaDay = todayK;
  UI.gaBase = { day: gSec ? { done: dayClosed, goal: gSec } : null, week: G.week && { ...G.week, done: weekClosed }, month: G.month && { ...G.month, done: monthClosed }, term: G.term && { ...G.term, done: G.term.done } };
  return `${statCards([[fmtH(liveToday()), 'Today', 'stToday'], [fmtH(liveWeek()), 'This week', 'stWeek'], [fmtH(liveMonth()), 'This month', 'stMonth'], [`${streakNow}d <small class="muted">best ${Math.max(ST.bestStreak, streakNow)}d</small>`, 'Streak', 'stStreak']])}
  <div class="card"><h3>Goals</h3><div class="goalgrid">${goalTile('Today', gSec ? { done: dayDone, goal: gSec } : null, gSec ? `${fmtH(Math.max(0, gSec - dayDone))} to go` : 'Set a daily goal in Settings', 'day')}
    ${goalTile('This week', G.week && { ...G.week, done: weekDone }, paceTxt(G.week), 'week')}${goalTile('This month', G.month && { ...G.month, done: monthDone }, paceTxt(G.month), 'month')}${goalTile(esc(t.name || 'Term'), G.term && { ...G.term, done: termDone }, paceTxt(G.term), 'term')}</div>
    ${!G.week && !G.month ? '<p class="muted small">Add weekly, monthly or term goals in Settings to see pace and forecasts.</p>' : ''}</div>
  ${isMcat() ? pxHomeCard() : gpxHomeCard()}
  ${todoCard()}
  <div class="grid2">
    <div class="card"><h3>Upcoming exams</h3>${exams.map(e => { const d = daysUntil(e.date); return `<div class="subj-row"><span>${esc(e.name)} <small class="muted">${fmtDate(k2d(e.date), { weekday: 'short', month: 'short', day: 'numeric' })}</small></span><b>${e.scheduled && d < 0 ? 'Scheduled' : d === 0 ? 'Today' : d + ' days'}</b></div>`; }).join('') || '<p class="muted small">No exams yet. <a href="#" class="link" data-act="goto" data-v="plan">Add your MCAT date</a></p>'}
</div>
    <div class="card"><h3>Last 7 days</h3>${(() => { const vals = week.map(d => (ST.byDay[dk(d)] || 0) + ((parts[dk(d)] || {}).sec || 0)), mx = Math.max(gSec || 0, 3600, ...vals); return `<div class="week7">${week.map((d, i) => { const v = vals[i], m = medalOf(v); return `<div class="w7-row${dk(d) === todayK ? ' today' : ''}"${tip(fmtDate(d, { weekday: 'short', month: 'short', day: 'numeric' }) + ' \u00b7 ' + fmtH(v) + (m ? ' \u00b7 ' + m + ' medal' : '') + (gSec ? ' \u00b7 ' + Math.round(v / gSec * 100) + '% of goal' : ''))}><span class="w7-lbl">${fmtDate(d, { weekday: 'short', day: 'numeric' })}</span><div class="w7-track">${v > 0 ? `<i style="width:max(6px,${(v / mx * 100).toFixed(1)}%)"></i>` : ''}</div><span class="w7-medal">${m ? `<span class="medal m-${m}"></span>` : ''}</span><b class="w7-val${v ? '' : ' muted'}">${fmtH(v)}</b></div>`; }).join('')}</div>`; })()}</div>
  </div>
  ${subjGoals.length ? `<div class="card"><h3>Weekly subject goals</h3>${subjGoals.map(([k, g]) => `<div class="sbar" data-live-subj="${esc(k)}"${tip(k + ' \u00b7 ' + fmtH(g.done) + ' of ' + fmtH(g.goal) + ' this week (' + Math.round(g.done / g.goal * 100) + '%)')}><div class="row"><span><span class="dot" style="background:${color(k)}"></span> ${esc(k)}</span><b>${fmtH(g.done)} / ${fmtH(g.goal)}</b></div><div class="bar"><i style="width:${Math.min(100, g.done / g.goal * 100)}%;background:${color(k)}"></i></div></div>`).join('')}</div>` : ''}
  <div class="card"><h3>Last 14 days</h3><div class="chart">${stackChart()}</div><div class="legend">${legend()}</div></div>
  <div class="card"><h3>Study calendar</h3><div class="heat-scroll" id="heatS">${heatmap(ST.byDay)}</div>
    <div class="heat-key muted small">Less <i class="l0"></i><i class="l1"></i><i class="l2"></i><i class="l3"></i><i class="l4"></i> More · dots = medal days</div></div>`;
};
AFTER.dash = () => { GA.play(); cometSync(); const h = $('heatS'); if (h) h.scrollLeft = 1e5; todoFit(); requestAnimationFrame(todoFit); };
function stackChart() {
  const days = [...Array(14)].map((_, i) => addD(k2d(dayKeyNow()), i - 13)), bd = ST.byDaySubject, subs = new Set();
  days.forEach(d => Object.keys(bd[dk(d)] || {}).forEach(s => subs.add(s)));
  const order = [...S.subjects.filter(s => subs.has(s)), ...[...subs].filter(s => !S.subjects.includes(s))];
  const tot = d => Object.values(bd[dk(d)] || {}).reduce((a, b) => a + b, 0), Y = niceT(Math.max(ST.goalSec, 3600, ...days.map(tot))), max = Y.top, W = 700, H = 200, top = 10, bot = 22, bw = W / 14;
  let out = `<div class="hcols stack yax">${yGrid(Y.ticks, max, f => `calc(22px + (100% - 22px) * ${f.toFixed(4)})`)}${ST.goalSec ? `<div class="goal-line" style="bottom:calc(22px + (100% - 22px) * ${(ST.goalSec / max).toFixed(4)})"></div>` : ''}`;
  days.forEach(d => { const dl = fmtDate(d, { weekday: 'short', month: 'short', day: 'numeric' }); out += `<div class="hcol"${tip(dl + ' \u00b7 ' + fmtH(tot(d)))}><div class="hcol-bar">${order.map(s => { const v = (bd[dk(d)] || {})[s]; return v ? `<i style="height:${(v / max * 100).toFixed(2)}%;background:${color(s)}"${tip(dl + ' \u00b7 ' + s + ': ' + fmtH(v), false)}></i>` : ''; }).join('')}</div><span>${d.toLocaleDateString([], { weekday: 'narrow' })}${d.getDate()}</span></div>`; });
  legend.order = order; return out + '</div>';
}
const legend = () => (legend.order || []).map(s => `<span><i class="dot" style="background:${color(s)}"></i>${esc(s)}</span>`).join('') + (ST.goalSec ? '<span>- - daily goal</span>' : '');
const MEDAL_COLORS = { bronze: '#cd7f32', silver: '#c0c0c0', gold: '#f5c518', platinum: '#a6e3ff' };
function heatmap(byDay) {
  const c = 12, g = 3, end = k2d(dayKeyNow()), start = addD(end, -52 * 7 - ((end.getDay() + 6) % 7)), goal = ST.goals.day.goal || 4 * 3600;
  const weeks = Math.ceil(((end - start) / DAY + 1) / 7); const SW = 30 + weeks * (c + g); let out = `<svg width="${SW}" height="${20 + 7 * (c + g)}">`, lastM = -1;
  ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].forEach((t, i) => t && (out += `<text x="0" y="${20 + i * (c + g) + c / 2}" dominant-baseline="central" class="dow">${t}</text>`));
  for (let d = new Date(start), i = 0; d <= end; d = addD(d, 1), i++) {
    const w = Math.floor(i / 7), r = (d.getDay() + 6) % 7, v = byDay[dk(d)] || 0, lv = v <= 0 ? 0 : v < goal * 0.25 ? 1 : v < goal * 0.5 ? 2 : v < goal ? 3 : 4, m = medalOf(v), x = 30 + w * (c + g), y = 20 + r * (c + g);
    if (r === 0 && d.getMonth() !== lastM) { lastM = d.getMonth(); const ml = d.toLocaleDateString(LOC(), { month: 'short' }), edge = x + ml.length * 7 > SW; out += `<text x="${edge ? SW - 2 : x}" y="10"${edge ? ' text-anchor="end"' : ''}>${ml}</text>`; } // month labels near the right edge are right-aligned so they never clip
    out += `<rect class="l${lv}" x="${x}" y="${y}" width="${c}" height="${c}" rx="2"${tip(fmtDate(d, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) + ' \u00b7 ' + fmtH(v) + (m ? ' \u00b7 ' + m + ' medal' : ''), false)}></rect>${m ? `<circle cx="${x + c / 2}" cy="${y + c / 2}" r="2.5" style="fill:${MEDAL_COLORS[m]}"/>` : ''}`;
  }
  return out + '</svg>';
}
ACT.taskDone = async b => { const id = b.dataset.id, done = b.checked; await api('/api/tasks/' + id, 'PUT', { done }); if (done) toast('Nice! Task done', 'Undo', async () => { await api('/api/tasks/' + id, 'PUT', { done: false }); refresh(); }); refresh(); };

// ================= SESSIONS =================
function fmtSpan(s) {
  if (!s || !s.start || !s.end) return '';
  if (ik(s.start) === ik(s.end)) return fmtTime(s.start) + '–' + fmtTime(s.end);
  const d = t => fmtInst(t, { month: 'short', day: 'numeric' });
  return d(s.start) + ' ' + fmtTime(s.start) + '–' + d(s.end) + ' ' + fmtTime(s.end);
}
function crossNote(kind) { return kind === 'next' ? ' · → next day' : kind === 'prev' ? ' · ← previous day' : kind === 'mid' ? ' · → spans days' : ''; }
function itemHTML(s, selectable, opt) {
  opt = opt || {};
  const m = [s.activity, s.note].filter(Boolean).map(esc).join(' · ');
  const full = dur(s), sec = opt.sec != null ? opt.sec : full, partial = opt.sec != null && Math.abs(sec - full) > 1;
  return `<div class="item ${UI.selected.has(s.id) ? 'sel' : ''}" data-act="edit" data-id="${s.id}">${selectable ? `<input type="checkbox" class="chk" data-act="selOne" data-id="${s.id}" ${UI.selected.has(s.id) ? 'checked' : ''}>` : ''}<span class="dot" style="background:${color(s.subject)}"></span>
    <div class="grow"><div>${esc(s.subject)} ${s.focus ? `<small class="muted">focus ${'★'.repeat(s.focus)}</small>` : ''}</div><div class="n">${fmtSpan(s)}${crossNote(opt.cross)}${s.segments && s.segments.length > 1 ? ` · ${s.segments.length} intervals` : ''}${sessionBreak(s) ? ` · ${fmtH(sessionBreak(s))} break` : ''}${m ? ' · ' + m : ''}</div></div><div class="t">${partial ? fmtH(sec) + ' of ' + fmtH(full) : fmtH(full)}</div></div>`;
}
const F = { subj: '', act: '', from: '', to: '', q: '' };
function filtered() { const q = F.q.toLowerCase();
  return S.sessions.filter(s => {
    if (F.subj && s.subject !== F.subj) return false;
    if (F.act && (s.activity || '') !== F.act) return false;
    if (q && !`${s.note} ${s.subject} ${s.activity}`.toLowerCase().includes(q)) return false;
    if (!F.from && !F.to) return true;
    const parts = sessionDays(s), keys = Object.keys(parts).filter(k => parts[k].sec > 0);
    return (keys.length ? keys : [dayKey(s.start)]).some(k => (!F.from || k >= F.from) && (!F.to || k <= F.to));
  }).sort((a, b) => b.start.localeCompare(a.start)); }
VIEWS.sess = () => `<div class="card filters" style="grid-template-columns:1fr 1fr 1fr 1fr 1.3fr">
    <select data-chg="filt" data-k="subj">${opt(S.subjects, F.subj, 'All subjects')}</select><select data-chg="filt" data-k="act">${opt(S.activities, F.act, 'All activities')}</select>
    <input type="date" value="${F.from}" data-chg="filt" data-k="from"><input type="date" value="${F.to}" data-chg="filt" data-k="to"><input placeholder="Search notes" value="${esc(F.q)}" data-inp="filtQ"></div>
  <div class="row"><span class="muted small grow" id="histSum"></span><div class="tabs"><button data-act="layout" data-l="list" class="${UI.layout === 'list' ? 'on' : ''}">List</button><button data-act="layout" data-l="table" class="${UI.layout === 'table' ? 'on' : ''}">Table</button></div>
    <button class="btn" data-act="selAll">Select all</button><button class="btn primary" data-act="add">+ Add</button></div><div id="histList"></div><div id="bulk"></div>`;
AFTER.sess = () => renderList();
function historyRows(list) {
  const rows = [];
  for (const s of list) {
    const parts = sessionDays(s), all = Object.keys(parts).filter(k => parts[k].sec > 0).sort();
    let keys = all.slice();
    if (F.from) keys = keys.filter(k => k >= F.from);
    if (F.to) keys = keys.filter(k => k <= F.to);
    if (!keys.length) keys = [dayKey(s.start)];
    for (const k of keys) rows.push({ s, k, sec: parts[k] ? parts[k].sec : dur(s), cross: crossKind(all, k) });
  }
  rows.sort((a, b) => b.k.localeCompare(a.k) || b.s.start.localeCompare(a.s.start));
  return rows;
}
function renderList() {
  const list = filtered(), rows = historyRows(list.slice(0, 500));
  $('histSum').textContent = `${list.length} sessions · ${fmtH(rows.reduce((a, r) => a + r.sec, 0))}`;
  let html = '';
  if (UI.layout === 'table') html = `<div class="card scroll"><table class="tbl"><tr><th></th><th>Date</th><th>Time</th><th>Subject</th><th>Activity</th><th class="num">Duration</th><th class="num">Break</th><th>Focus</th><th>Note</th></tr>${list.slice(0, 1000).map(s => { const span = ik(s.start) === ik(s.end) ? fmtInst(s.start, { month: 'short', day: 'numeric', year: '2-digit' }) : fmtInst(s.start, { month: 'short', day: 'numeric' }) + '–' + fmtInst(s.end, { month: 'short', day: 'numeric' }); const brk = sessionBreak(s); return `<tr><td><input type="checkbox" class="chk" data-act="selOne" data-id="${s.id}" ${UI.selected.has(s.id) ? 'checked' : ''}></td><td class="nowrap"><a href="#" class="link" data-act="edit" data-id="${s.id}">${span}</a></td><td class="nowrap">${fmtSpan(s)}</td><td><span class="dot" style="background:${color(s.subject)}"></span> ${esc(s.subject)}</td><td>${esc(s.activity)}</td><td class="num">${fmtH(dur(s))}</td><td class="num">${brk ? fmtH(brk) : ''}</td><td>${s.focus ? '★'.repeat(s.focus) : ''}</td><td>${esc(s.note)}</td></tr>`; }).join('')}</table></div>`;
  else { let last = ''; for (const r of rows) { if (r.k !== last) { last = r.k; const tot = rows.filter(x => x.k === r.k).reduce((a, x) => a + x.sec, 0), m = medalOf(tot); html += `<div class="day"><span>${fmtDate(k2d(r.k), { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' })}</span><span>${m ? `<span class="medal m-${m}"></span> ` : ''}${fmtH(tot)}</span></div>`; } html += itemHTML(r.s, true, r); } }
  $('histList').innerHTML = html || '<p class="muted">No sessions match.</p>';
  $('bulk').innerHTML = UI.selected.size ? `<div class="bulkbar"><b>${UI.selected.size} selected</b><select id="bSubj">${opt(S.subjects, '', 'Set subject…')}</select><select id="bAct">${opt(S.activities, '', 'Set activity…')}</select><button class="btn" data-act="bulkUpd">Apply</button><button class="btn danger" data-act="bulkDel">Delete</button><button class="btn" data-act="selNone">Clear</button></div>` : '';
}
ACT.filt = b => { F[b.dataset.k] = b.value; renderList(); };
ACT.filtQ = b => { F.q = b.value; renderList(); };
ACT.layout = b => { UI.layout = localStorage.sessLayout = b.dataset.l; render(); };
ACT.selOne = (b, e) => { e.stopPropagation(); const id = +b.dataset.id; UI.selected.has(id) ? UI.selected.delete(id) : UI.selected.add(id); renderList(); };
ACT.selAll = () => { filtered().forEach(s => UI.selected.add(s.id)); renderList(); };
ACT.selNone = () => { UI.selected.clear(); renderList(); };
ACT.bulkUpd = async () => { const set = {}; if ($('bSubj').value) set.subject = $('bSubj').value; if ($('bAct').value) set.activity = $('bAct').value; if (!Object.keys(set).length) return toast('Pick a subject or activity');
  const r = await api('/api/sessions/bulk', 'POST', { ids: [...UI.selected], action: 'update', set }); toast(`Updated ${r.updated}`); UI.selected.clear(); refresh(); };
ACT.bulkDel = async () => { if (!confirm(`Delete ${UI.selected.size} sessions?`)) return; const r = await api('/api/sessions/bulk', 'POST', { ids: [...UI.selected], action: 'delete' }); UI.selected.clear(); await refresh(); checkAchievements(); undoToast(`Deleted ${r.deleted} sessions`, r.removed); };
function undoToast(msg, removed) { toast(msg, 'Undo', async () => { await api('/api/sessions/bulk', 'POST', { action: 'restore', sessions: removed }); toast('Restored'); refresh(); }); }
function openAdd() { if (!S) return; editSession(null); }
function spanOfForm(f) { return TZ.resolveSpan(f.date.value, f.start.value, f.end.value, utz()); }
function syncEndNote(f) {
  const n = f.querySelector('#endDayNote'); if (!n || !f.date.value || !f.start.value || !f.end.value) return;
  const r = spanOfForm(f);
  n.textContent = r.rolled ? 'Ends ' + fmtDate(k2d(r.endKey), { weekday: 'short', month: 'short', day: 'numeric' }) + ' — an earlier end time is the next day' : '';
}
ACT.add = () => openAdd();
$('addBtn').onclick = () => openAdd();
document.addEventListener('keydown', e => { if ((e.key === 'n' || e.key === 'N') && !e.metaKey && !e.ctrlKey && !e.altKey && ME && !$('dlg').open && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && !e.target.isContentEditable) { e.preventDefault(); openAdd(); } });
ACT.edit = (b, e) => { if (e.target.closest('.chk')) return; editSession(S.sessions.find(s => s.id === +b.dataset.id)); };
const hmOk = hm => /^\d{2}:\d{2}$/.test(hm || '');
function orderedSegs(segs) {
  return [...segs].sort((a, b) => {
    const as = +a.start, bs = +b.start;
    if (!isFinite(as) && !isFinite(bs)) return 0;
    if (!isFinite(as)) return 1;
    if (!isFinite(bs)) return -1;
    return as - bs || (+a.end - +b.end);
  });
}
function setRowStart(f, row, hm) {
  const tz = utz();
  if (!hmOk(hm)) { row.start = new Date(NaN); return; }
  const day = isFinite(+row.start) ? TZ.key(row.start, tz) : f.date.value;
  row.start = TZ.toUtc(day, hm, tz);
}
function setRowEnd(row, hm) {
  const tz = utz();
  if (!hmOk(hm) || !isFinite(+row.start)) { row.end = new Date(NaN); return; }
  const startHM = wallHM(row.start);
  if (hm === startHM) { row.end = new Date(+row.start); return; } // same clock is 0 minutes, not a 24h roll
  row.end = TZ.resolveSpan(TZ.key(row.start, tz), startHM, hm, tz).end; // an earlier end clock is the next day
}
function shiftSegDays(segs, fromKey, toKey) {
  if (!fromKey || !toKey || fromKey === toKey) return;
  const tz = utz(), [y1, m1, d1] = fromKey.split('-').map(Number), [y2, m2, d2] = toKey.split('-').map(Number);
  const days = Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 864e5);
  const shift = dt => {
    if (!isFinite(+dt)) return dt;
    const p = TZ.parts(dt, tz), n = new Date(Date.UTC(p.y, p.mo - 1, p.d + days));
    return TZ.toUtc(n.getUTCFullYear() + '-' + pad(n.getUTCMonth() + 1) + '-' + pad(n.getUTCDate()), pad(p.h) + ':' + pad(p.mi) + ':' + pad(p.s), tz);
  };
  for (const row of segs) { row.start = shift(row.start); row.end = shift(row.end); }
}
function segDraft(segs) { return segs.map(s => ({ start: s.start, end: s.end, subject: s.subject || '', activity: s.activity || '' })); }
function paintSegRows(f) {
  const tz = utz(), v = Segments.validateSegments(segDraft(f._segs), tz), ord = orderedSegs(f._segs);
  const finite = ord.filter(s => isFinite(+s.start) && isFinite(+s.end) && +s.end > +s.start);
  let error = v.error;
  if (!error && finite.length) {
    if (finite.some(s => +s.end - +s.start > 7 * 864e5)) error = 'An interval can\'t be longer than 7 days.';
    else if (+finite[finite.length - 1].end - +finite[0].start > 31 * 864e5) error = 'A session can\'t be longer than 31 days.';
  }
  f.querySelectorAll('.seg-row').forEach(li => {
    const row = f._segs[+li.dataset.i]; if (!row) return;
    const sec = (+row.end - +row.start) / 1000, len = li.querySelector('.seg-len');
    if (len) len.textContent = isFinite(sec) && sec >= 30 ? fmtH(sec) : '0m';
    const day = li.querySelector('.seg-day');
    if (day) day.textContent = isFinite(+row.start) && isFinite(+row.end) && TZ.key(row.start, tz) !== TZ.key(row.end, tz) ? 'ends ' + fmtDate(k2d(TZ.key(row.end, tz)), { month: 'short', day: 'numeric' }) : '';
    const sub = li.querySelector('.seg-sub');
    if (sub) sub.textContent = row.subject && f.subject && row.subject !== f.subject.value ? row.subject : '';
    li.classList.toggle('bad', !!v.issues[+li.dataset.i]);
    const ss = li.querySelector('.seg-start'), ee = li.querySelector('.seg-end');
    if (ss && document.activeElement !== ss && isFinite(+row.start)) ss.value = wallHM(row.start);
    if (ee && document.activeElement !== ee && isFinite(+row.end)) ee.value = wallHM(row.end);
    const del = li.querySelector('.seg-del');
    if (del) { del.disabled = f._segs.length < 2; del.title = del.disabled ? 'A session needs at least one interval' : 'Delete interval'; }
  });
  const err = f.querySelector('#segErr'), save = f.querySelector('#sessSave');
  if (err) err.textContent = error || '';
  if (save) save.disabled = !!error;
  return !error;
}
function renderSegRows(f) {
  const ul = f.querySelector('#segRows'); if (!ul) return;
  const one = f._segs.length < 2;
  ul.innerHTML = f._segs.map((row, i) => {
    const ss = isFinite(+row.start) ? wallHM(row.start) : '', ee = isFinite(+row.end) ? wallHM(row.end) : '';
    return `<li class="seg-row" data-i="${i}"><div class="seg-times"><label>Start<input type="time" class="seg-start" value="${ss}" aria-label="Interval ${i + 1} start"></label><label>End<input type="time" class="seg-end" value="${ee}" aria-label="Interval ${i + 1} end"></label></div><div class="seg-side"><span class="seg-len"></span><button type="button" class="icon seg-del" data-dact="segDel" aria-label="Delete interval ${i + 1}"${one ? ' disabled title="A session needs at least one interval"' : ''}>✕</button></div><span class="seg-day muted small"></span><span class="seg-sub muted small"></span></li>`;
  }).join('');
  paintSegRows(f);
}
function syncSegDerived(f) {
  if (f._lock || !f._segs || !f.querySelector('#segRows')) return;
  const tz = utz(), ord = orderedSegs(f._segs).filter(s => isFinite(+s.start) && isFinite(+s.end));
  f._lock = true;
  try {
    if (ord.length) {
      const first = ord[0], last = ord[ord.length - 1];
      if (document.activeElement !== f.date) { const k = TZ.key(first.start, tz); if (f.date.value !== k) f.date.value = k; }
      if (document.activeElement !== f.start) f.start.value = wallHM(first.start);
      if (document.activeElement !== f.end) f.end.value = wallHM(last.end);
      const durBox = f.querySelector('[data-hm=durm]');
      if (durBox && document.activeElement !== durBox) Dur.write(durBox, Math.max(0, Math.round((+last.end - +first.start) / 6e4)));
      const gapMin = Math.round(Segments.gapSec(ord) / 60), multi = f._segs.length > 1;
      const brk = f.querySelector('[data-hm=brk]'), wrap = brk && brk.closest('.html-duration-picker-input-controls-wrapper');
      if (multi) { if (brk && document.activeElement !== brk) Dur.write(brk, gapMin); if (brk) brk.readOnly = true; if (wrap) wrap.classList.add('seg-locked'); f._gapMode = true; }
      else { if (f._gapMode && brk) Dur.write(brk, 0); if (brk) brk.readOnly = false; if (wrap) wrap.classList.remove('seg-locked'); f._gapMode = false; }
      const note = f.querySelector('#brkNote'); if (note) note.textContent = multi ? 'Break is the gap between intervals. Start and end follow the first and last.' : '';
      const explicit = multi ? 0 : (Dur.read(brk) || 0) * 60;
      const active = ord.reduce((n, s) => n + Math.max(0, (+s.end - +s.start) / 1000), 0);
      const sum = f.querySelector('#segSum'), brkSec = multi ? gapMin * 60 : explicit;
      if (sum) sum.textContent = 'Study ' + fmtH(Math.max(0, active - explicit)) + (brkSec >= 30 ? ' · break ' + fmtH(brkSec) : '');
      syncEndNote(f);
    }
    f._date = f.date.value;
    paintSegRows(f);
  } finally { f._lock = false; }
}
function initialSegs(s, st, en) {
  const raw = s && Array.isArray(s.segments) && s.segments.length ? s.segments : null, out = [];
  for (const g of raw || []) { const a = new Date(g.start), b = new Date(g.end); if (isFinite(+a) && isFinite(+b) && +b >= +a) out.push({ start: a, end: b, subject: g.subject || '', activity: g.activity || '' }); }
  return out.length ? out : [{ start: new Date(st), end: new Date(en), subject: '', activity: '' }];
}
function wireIntervals(f, editing) {
  f._date = f.date.value; f._gapMode = false; renderSegRows(f); syncSegDerived(f);
  f.oninput = e => {
    if (f._lock || !f.querySelector('#segRows')) return;
    const t = e.target, li = t.closest && t.closest('.seg-row');
    if (li && t.classList.contains('seg-start')) { setRowStart(f, f._segs[+li.dataset.i], t.value); syncSegDerived(f); return; }
    if (li && t.classList.contains('seg-end')) { setRowEnd(f._segs[+li.dataset.i], t.value); syncSegDerived(f); return; }
    if (t === f.start) {
      if (!hmOk(t.value)) return;
      const row = orderedSegs(f._segs).find(s => isFinite(+s.start)) || f._segs[0];
      row.start = TZ.toUtc(isFinite(+row.start) ? TZ.key(row.start, utz()) : f.date.value, t.value, utz());
      syncSegDerived(f); return;
    }
    if (t === f.end) {
      if (!hmOk(f.start.value) || !hmOk(t.value) || !f.date.value) return;
      const row = orderedSegs(f._segs).filter(s => isFinite(+s.end)).at(-1) || f._segs.at(-1);
      row.end = spanOfForm(f).end; syncSegDerived(f); return;
    }
    if (t === f.date) { shiftSegDays(f._segs, f._date, t.value); f._date = t.value; syncSegDerived(f); return; }
    if (t.matches && t.matches('[data-hm=durm]')) {
      const mins = Dur.read(t); if (!(mins >= 1)) return;
      const ord = orderedSegs(f._segs).filter(s => isFinite(+s.start) && isFinite(+s.end)); if (!ord.length) return;
      if (!editing && f._segs.length === 1) ord[0].start = new Date(+ord[0].end - mins * 6e4);
      else ord.at(-1).end = new Date(+ord[0].start + mins * 6e4);
      syncSegDerived(f); return;
    }
    if (t.matches && t.matches('[data-hm=brk]')) syncSegDerived(f);
  };
  f.onchange = e => { if (e.target && e.target.name === 'subject' && f.querySelector('#segRows')) paintSegRows(f); };
  f.onkeydown = e => { if (e.key === 'Enter' && e.target.closest && e.target.closest('.seg-edit')) e.preventDefault(); };
}
function editSession(s, preset = {}) {
  const st = s ? new Date(s.start) : preset.start || new Date(Date.now() - 3600e3), en = s ? new Date(s.end) : preset.end || new Date(), q = S.settings.quickDurations;
  const durMin = Math.max(1, Math.round((en - st) / 6e4)), brkMin = s ? Math.round((s.breakSec || 0) / 60) : 0, spanMax = 31 * 1440;
  dialog(`<h3>${s ? 'Edit session' : 'Add session'}</h3>
    <div class="row"><div><label>Subject</label><select name="subject">${opt(S.subjects, s ? s.subject : sel)}</select></div><div><label>Activity</label><select name="activity">${opt(S.activities, s ? s.activity || '' : localStorage.activity || '', '—')}</select></div></div>
    <label>Date</label><input type="date" name="date" value="${ik(st)}" required>
    <div class="row sess-times"><div><label>Start</label><input type="time" name="start" value="${wallHM(st)}" required></div><div><label>End</label><input type="time" name="end" value="${wallHM(en)}" required></div><div><label for="brk">Break</label>${Dur.fields({ id: 'brk', label: 'Break', minutes: brkMin, maxMin: spanMax })}</div></div>
    <p class="muted small" id="brkNote"></p>
    <p class="muted small" id="endDayNote"></p>
    <div class="seg-edit"><div class="seg-edit-h"><span class="muted small">Active intervals</span><button type="button" class="btn seg-add" data-dact="segAdd">Add interval</button></div><ul id="segRows"></ul><p class="muted small" id="segSum"></p><p class="err" id="segErr" role="alert"></p></div>
    <div class="row"><div><label for="durm">Duration</label>${Dur.fields({ id: 'durm', name: 'durm', label: 'Duration', minutes: durMin, minMin: 1, maxMin: spanMax })}</div></div>
    ${!s ? `<div class="row wrap gap small">Quick (ending now): ${q.map(m => `<button type="button" class="chip" data-dact="quick" data-m="${m}">${Dur.short(m)}</button>`).join('')}</div>` : ''}
    <label>Note</label><input name="note" value="${esc(s?.note || '')}">
    <div class="row"><div><label>Focus</label>${stars('focus', s?.focus)}</div><div><label>Progress</label>${stars('progress', s?.progress)}</div></div>
    <div class="row">${s ? '<button class="btn danger" value="del" formnovalidate>Delete</button>' : ''}${!s ? '<button type="button" class="link" data-dact="toTimer">Start timer instead</button>' : ''}<span class="sp"></span><button class="btn" value="cancel" formnovalidate>Cancel</button><button class="btn primary" id="sessSave" value="save">Save</button></div>`,
  async (v, f) => {
    if (v === 'del') { const r = await api('/api/sessions/' + s.id, 'DELETE'); await refresh(); checkAchievements(); return undoToast('Session deleted', [r.removed]); }
    const tz = utz(), draft = segDraft(f._segs), check = Segments.validateSegments(draft, tz);
    if (!check.ok) return toast(check.error);
    const norm = Segments.normalizeSegments(draft, tz);
    if (!norm.ok) return toast(norm.error);
    const brkMinSave = norm.gapSec > 0 ? 0 : (Dur.read(f.querySelector('[data-hm=brk]')) || 0);
    const body = { subject: f.subject.value, activity: f.activity.value, note: f.note.value, start: norm.start, end: norm.end, breakSec: brkMinSave * 60, segments: norm.segments, focus: +f.focus.value || null, progress: +f.progress.value || null };
    if (!s) localStorage.activity = body.activity; await api(s ? '/api/sessions/' + s.id : '/api/sessions', s ? 'PUT' : 'POST', body); if (!s) track('study_session_log', { duration_min: Math.round(dur(body) / 60), subject: subjParam(body.subject), source: 'manual' }); toast('Saved'); refresh(); checkAchievements();
  });
  const f = $('dlgForm'); f._segs = initialSegs(s, st, en); wireIntervals(f, !!s);
}
dialog.acts.segAdd = () => {
  const f = $('dlgForm'); if (!f || !f._segs) return;
  const sug = Segments.suggestSegment(f._segs);
  if (!sug) return toast('Set the current interval before adding another');
  f._segs.push({ start: new Date(sug.start), end: new Date(sug.end), subject: sug.subject || '', activity: sug.activity || '' });
  f._segs.sort((a, b) => +a.start - +b.start || +a.end - +b.end);
  renderSegRows(f); syncSegDerived(f);
  const i = f._segs.findIndex(row => +row.start === +new Date(sug.start)), input = f.querySelector('.seg-row[data-i="' + i + '"] .seg-start');
  if (input) input.focus();
};
dialog.acts.segDel = b => {
  const f = $('dlgForm'); if (!f || !f._segs || f._segs.length < 2) return;
  const li = b.closest('.seg-row'); if (!li) return;
  f._segs.splice(+li.dataset.i, 1); renderSegRows(f); syncSegDerived(f);
};
dialog.acts.quick = b => {
  const f = $('dlgForm'), e = new Date(), mins = +b.dataset.m || 1, st = new Date(+e - mins * 60e3);
  f.date.value = ik(st); f.start.value = wallHM(st); f.end.value = wallHM(e);
  const box = f.querySelector('[data-hm=durm]'); if (box) Dur.write(box, mins);
  if (f._segs) { f._segs = [{ start: st, end: e, subject: '', activity: '' }]; f._date = f.date.value; renderSegRows(f); syncSegDerived(f); }
};
dialog.acts.toTimer = () => { $('dlg').close('cancel'); go('timer'); };

// ================= CALENDAR =================
VIEWS.cal = () => {
  const [y, m] = UI.calMonth.split('-').map(Number), first = new Date(y, m - 1, 1), start = addD(first, -((first.getDay() + 6) % 7));
  let cells = '', mTot = 0, mPlan = 0;
  for (let i = 0; i < 42; i++) { const d = addD(start, i), k = dk(d), v = ST.byDay[k] || 0, plan = S.plan[k], md = medalOf(v), ex = S.exams.filter(e => e.date === k), tk = S.tasks.filter(t => t.due === k && !t.done);
    if (d.getMonth() === m - 1) { mTot += v; mPlan += plan != null ? plan * 60 : 0; }
    const goal = plan != null ? plan * 60 : ST.goals.day.goal;
    cells += `<div class="cday ${d.getMonth() !== m - 1 ? 'out' : ''} ${k === dayKeyNow() ? 'today' : ''}" data-act="calDay" data-k="${k}"${tip(fmtDate(d, { weekday: 'short', month: 'short', day: 'numeric' }) + ' \u00b7 ' + (v ? fmtH(v) : 'no study') + (goal ? ' \u00b7 ' + Math.round(v / goal * 100) + '% of goal' : ''), false)}><div class="row" style="margin:0;justify-content:space-between"><b>${d.getDate()}</b>${md ? `<span class="medal m-${md}"></span>` : ''}</div>
      ${v ? `<span>${fmtH(v)}</span>` : ''}${plan != null ? `<span class="muted tx">plan ${fmtH(plan * 60)}</span>` : ''}${ex.map(e => `<span class="ex tx">📝 ${esc(e.name)}</span>`).join('')}${tk.slice(0, 2).map(t => `<span class="tk tx"><i class="tk-box"></i>${esc(t.title)}</span>`).join('')}${tk.length > 2 ? `<span class="muted tx">+${tk.length - 2} more</span>` : ''}${tk.length ? `<span class="tk-dot" aria-label="${tk.length} to-do"></span>` : ''}
      ${goal ? `<div class="bar"><i style="width:${Math.min(100, v / goal * 100)}%;background:var(--acc)"></i></div>` : ''}</div>`; }
  return `<div class="card"><div class="row" style="margin:0 0 12px"><button class="btn" data-act="calNav" data-d="-1">‹</button><h3 class="grow center" style="margin:0">${first.toLocaleDateString(LOC(), { month: 'long', year: 'numeric' })}</h3><button class="btn" data-act="calNav" data-d="0">Today</button><button class="btn" data-act="calNav" data-d="1">›</button></div>
    <div class="calgrid">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(x => `<div class="dow">${x}</div>`).join('')}${cells}</div>
    <p class="muted small mt">Studied ${fmtH(mTot)} this month${mPlan ? ` · planned ${fmtH(mPlan)}` : ''}. Tap a day to add a to-do, plan study time, review sessions or log a past session.</p></div>`;
};
let calChanged = false;
let calPending = null;
dialog.acts.calTk = b => { const row = b.closest('.todo-it'); row?.classList.toggle('done', b.checked); calChanged = true; calPending = Promise.all([calPending, api('/api/tasks/' + b.dataset.id, 'PUT', { done: b.checked })]).catch(e => toast(e.message)); };
ACT.calNav = b => { const d = +b.dataset.d; if (!d) UI.calMonth = ik(Date.now()).slice(0, 7); else { const [y, m] = UI.calMonth.split('-').map(Number); UI.calMonth = dk(new Date(y, m - 1 + d, 1)).slice(0, 7); } render(); };
ACT.calDay = b => { calChanged = false; queueMicrotask(() => $('dlg').addEventListener('close', () => { if (calChanged) Promise.resolve(calPending).then(refresh); }, { once: true })); const k = b.dataset.k, list = dayRows(k);
  dialog(`<h3>${fmtDate(k2d(k), { weekday: 'long', month: 'long', day: 'numeric' })}</h3>
    <label for="plan">Planned study time (blank clears the override, default ${fmtH(ST.goals.day.goal)})</label>${Dur.fields({ id: 'plan', label: 'Planned study time', minutes: S.plan[k] != null ? S.plan[k] : null, blank: true, placeholder: 'default goal', maxMin: 1440 })}
    <div class="list mt">${list.map(r => itemHTML(r.s, false, r)).join('') || '<p class="muted small">No sessions.</p>'}</div>
    ${S.exams.filter(e => e.date === k).map(e => `<p>📝 <b>${esc(e.name)}</b></p>`).join('')}
    <div class="cal-todos mt"><h4>To-dos due this day</h4>${S.tasks.filter(t => t.due === k).sort((a, b) => a.done - b.done || a.id - b.id).map(t => `<label class="todo-it${t.done ? ' done' : ''}"><input type="checkbox" class="chk" data-dact="calTk" data-id="${t.id}" ${t.done ? 'checked' : ''}><span class="todo-t">${esc(t.title)}</span>${t.subject ? `<span class="dot" style="background:${color(t.subject)}"></span>` : ''}</label>`).join('') || '<p class="muted small">None yet.</p>'}
      <div class="cal-add"><input name="tdText" placeholder="Add a to-do for this day..." maxlength="200" aria-label="New to-do"><select name="tdSubj" aria-label="Subject">${opt(S.subjects, '', 'Subject')}</select><button class="btn primary" value="addTodo">+ Add to-do</button></div></div>
    <div class="row"><button class="btn" value="addPast">+ Add session</button><span class="sp"></span><button class="btn" value="cancel">Close</button><button class="btn primary" value="save">Save plan</button></div>`,
  async (v, f) => { if (v === 'addTodo') { const t = f.tdText.value.trim(); if (t) { await api('/api/tasks', 'POST', { title: t, due: k, subject: f.tdSubj.value }); track('todo_created', { source: 'calendar' }); toast('To-do added'); } await refresh(); return ACT.calDay(b); }
    if (v === 'addPast') { const d = wallToUtc(k, '09:00'); return editSession(null, { start: d, end: new Date(+d + 3600e3) }); }
    const planMin = Dur.read(f.querySelector('[data-hm=plan]')); if (planMin != null && planMin > 1440) return toast('Planned study time is capped at 24 hours'); await api('/api/plan', 'POST', { date: k, minutes: planMin }); refresh(); }); };

// ================= STATS / DATA ROOM =================
function rangeDates(r) { const todayK = dayKeyNow(), t = k2d(todayK), term = S.settings.term;
  switch (r) { case '7d': return [dk(addD(t, -6)), todayK]; case '30d': return [dk(addD(t, -29)), todayK]; case 'week': { const m = addD(t, -((t.getDay() + 6) % 7)); return [dk(m), dk(addD(m, 6))]; }
    case 'month': return [dk(new Date(t.getFullYear(), t.getMonth(), 1)), dk(new Date(t.getFullYear(), t.getMonth() + 1, 0))]; case 'term': return term.start && term.end ? [term.start, term.end] : [dk(addD(t, -89)), todayK];
    case 'year': return [dk(addD(t, -364)), todayK]; case 'custom': return [UI.cFrom || dk(addD(t, -29)), UI.cTo || todayK]; default: return [null, null]; } }
// Listed subjects first (same order as Settings), then anything logged that is no longer listed. Sessions with no subject are reported as Other and pick up color()'s muted fallback.
const subjOrder = names => { const have = new Set(names), listed = (S?.subjects || []).filter(s => have.has(s)); return [...listed, ...[...have].filter(s => !listed.includes(s))]; };
const segTip = (label, s, v) => tip(label + ' \u00b7 ' + s + ': ' + fmtH(v), false);
const bars = (obj, total, colFn, parts) => { const e = Object.entries(obj).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]), mx = Math.max(1, ...e.map(x => x[1]));
  return e.map(([k, v]) => { const split = parts && parts[k], segs = split ? subjOrder(Object.keys(split)).filter(s => split[s] > 0).map(s => `<i style="width:${(split[s] / mx * 100).toFixed(2)}%;background:${color(s)}"${segTip(k, s, split[s])}></i>`).join('') : '';
    return `<div class="sbar"${tip(k + ' \u00b7 ' + fmtH(v) + ' \u00b7 ' + (total ? Math.round(v / total * 100) : 0) + '% of total')}><div class="row"><span>${esc(k)}</span><b>${fmtH(v)} <small class="muted">${total ? Math.round(v / total * 100) : 0}%</small></b></div><div class="bar${segs ? ' segs' : ''}">${segs || `<i style="width:${v / mx * 100}%;background:${colFn(k)}"></i>`}</div></div>`; }).join('') || '<p class="muted small">No data</p>'; };
const colChart = (arr, labels, names = labels, parts) => { const Y = niceT(Math.max(60, ...arr)), mx = Y.top, tot = arr.reduce((a, b) => a + b, 0), stack = !!(parts && parts.some(p => p && Object.values(p).some(v => v > 0)));
  return `<div class="hcols yax${stack ? ' stack' : ''}">${yGrid(Y.ticks, mx, f => `calc(22px + (100% - 22px) * ${f.toFixed(4)})`)}${arr.map((v, i) => { const p = parts && parts[i], segs = stack && p ? subjOrder(Object.keys(p)).filter(s => p[s] > 0).map(s => `<i style="height:${(p[s] / mx * 100).toFixed(2)}%;background:${color(s)}"${segTip(names[i], s, p[s])}></i>`).join('') : '';
    return `<div class="hcol"${tip(names[i] + ' \u00b7 ' + fmtH(v) + (tot ? ' \u00b7 ' + Math.round(v / tot * 100) + '%' : ''))}><div class="hcol-bar">${segs || (v > 0 ? `<i style="height:max(3px,${(v / mx * 100).toFixed(2)}%);background:var(--acc)"></i>` : '')}</div><span>${labels[i]}</span></div>`; }).join('')}</div>`; };
// Stacked cumulative areas, one band per subject (listed order, bottom to top), so the
// top edge is the total line. The series is already bucketed (hours or days).
function cumChart(cum, cMax, cY) {
  if (!cum.length) return '';
  const W = 700, H = 160, base = 155, plot = 145, n = cum.length, rows = n > 1 ? cum : [cum[0], cum[0]];
  const xOf = i => rows.length > 1 ? i / (rows.length - 1) * W : 0, yOf = v => base - (cMax ? v / cMax * plot : 0), xy = (x, y) => x.toFixed(2) + ',' + y.toFixed(2);
  const names = []; for (const row of cum) for (const s of Object.keys(row[2] || {})) if (row[2][s] > 0 && !names.includes(s)) names.push(s);
  const order = subjOrder(names), bands = [], bandColor = s => s === 'Other' ? '#868e96' : color(s);
  for (const subj of order) {
    const top = [], bot = [];
    rows.forEach((row, i) => { const parts = row[2] || {}; let below = 0; for (const s of order) { if (s === subj) break; below += +parts[s] || 0; } const mine = +parts[subj] || 0; top.push(xy(xOf(i), yOf(below + mine))); bot.push(xy(xOf(i), yOf(below))); });
    const total = +((cum[n - 1][2] || {})[subj] || 0); if (!(total > 0)) continue;
    const i0 = Math.max(0, cum.findIndex(row => (row[2] || {})[subj] > 0));
    bands.push({ subj, c: bandColor(subj), total, top, bot, edge: top.slice(n > 1 ? Math.max(0, i0 - 1) : 0) });
  }
  const areas = bands.map(b => `<path class="cum-band" data-subj="${esc(b.subj)}" d="M${b.top.join('L')}L${b.bot.slice().reverse().join('L')}Z" fill="${b.c}" stroke="none"/><polyline class="cum-edge" data-subj="${esc(b.subj)}" points="${b.edge.join(' ')}" fill="none" stroke="${b.c}" stroke-width="1.75" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round"/>`).join('');
  const line = `<polyline class="cum-total" vector-effect="non-scaling-stroke" fill="none" stroke="var(--ok)" stroke-width="1.5" points="${rows.map(([, v], i) => xy(xOf(i), yOf(v))).join(' ')}"/>`;
  const legend = bands.length ? `<div class="cum-legend" aria-label="Subject totals">${bands.map(b => `<button type="button" class="cum-leg" data-subj="${esc(b.subj)}" style="--c:${esc(b.c)}" aria-pressed="false" aria-label="${esc(b.subj + ', ' + fmtH(b.total))}"><i class="dot" style="background:${b.c}"></i><span>${esc(b.subj)}</span><b>${fmtH(b.total)}</b></button>`).join('')}</div>` : '';
  const still = typeof render !== 'undefined' && render.enter === false ? ' cum-still' : '';
  return `<div class="cum-block" aria-label="Study momentum, cumulative study hours by subject"><div class="cum-wrap yax">${yGrid(cY.ticks, cMax, f => ((5 + f * plot) / H * 100).toFixed(2) + '%')}<div class="cum-draw${still}"><svg class="cum-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${areas}${line}</svg></div>${cumHits(cum, cMax)}</div>${legend}</div>`;
}
function cumWhen(k) { const m = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}))?$/.exec(String(k || '')); if (!m) return fmtDate(k2d(k), { month: 'short', day: 'numeric', year: 'numeric' });
  const date = fmtDate(k2d(m[1]), { month: 'short', day: 'numeric', year: 'numeric' }); if (m[2] == null) return date;
  const hr = +m[2], h12 = hr % 12 || 12; return date + ', ' + h12 + (hr < 12 ? ' AM' : ' PM'); }
function cumHits(cum, top = Math.max(1, ...cum.map(x => x[1]))) { const n = Math.min(cum.length, 60), seg = [...Array(n)].map((_, i) => cum[Math.round((i + 1) / n * cum.length) - 1]);
  return '<div class="cum-hit">' + seg.map(([k, v], i) => { const pk = i ? seg[i - 1][0] : null, d = i ? v - seg[i - 1][1] : 0;
    return '<i' + tip(cumWhen(k) + ' \u00b7 ' + fmtH(v) + ' total' + (i ? ' \u00b7 ' + (d > 0 ? '+' + fmtH(d) : 'no change') + ' since ' + cumWhen(pk) : ''), i === 0 || i === n - 1) + '><b style="bottom:' + ((5 + v / top * 145) / 160 * 100).toFixed(2) + '%"></b></i>'; }).join('') + '</div>'; }
function dataRoom(acts, subjects, m, cell) { const rowT = a => subjects.reduce((t, s) => t + (m[a][s] || 0), 0), colT = s => acts.reduce((t, a) => t + (m[a][s] || 0), 0), n = subjects.length + 1;
  return '<div class="tbl-wrap"><table class="tbl dr" style="min-width:' + (140 + n * 76) + 'px"><colgroup><col class="dr-first">' + '<col>'.repeat(n) + '</colgroup><thead><tr><th scope="col" class="dr-h">Activity</th>' + subjects.map(s => '<th scope="col" class="num">' + esc(s) + '</th>').join('') + '<th scope="col" class="num">Total</th></tr></thead><tbody>' +
    acts.map(a => '<tr><th scope="row">' + esc(a || 'Unspecified') + '</th>' + subjects.map(s => cell(m[a][s])).join('') + '<td class="num"><b>' + fmtH(rowT(a)) + '</b></td></tr>').join('') +
    '</tbody><tfoot><tr><th scope="row">Total</th>' + subjects.map(s => '<td class="num"><b>' + fmtH(colT(s)) + '</b></td>').join('') + '<td class="num"><b>' + fmtH(acts.reduce((t, a) => t + rowT(a), 0)) + '</b></td></tr></tfoot></table></div>'; }
function donut(by, total) { if (!total) return ''; let a0 = 0;
  return `<svg viewBox="-1.1 -1.1 2.2 2.2" style="width:160px;height:160px;transform:rotate(-90deg)">${Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, v]) => { const a1 = a0 + v / total * Math.PI * 2 - 1e-6, L = a1 - a0 > Math.PI ? 1 : 0;
    const p = `M ${Math.cos(a0)} ${Math.sin(a0)} A 1 1 0 ${L} 1 ${Math.cos(a1)} ${Math.sin(a1)} L ${Math.cos(a1) * 0.6} ${Math.sin(a1) * 0.6} A 0.6 0.6 0 ${L} 0 ${Math.cos(a0) * 0.6} ${Math.sin(a0) * 0.6} Z`; a0 = a1 + 1e-6; return `<path d="${p}" fill="${color(k)}"${tip(k + ' \u00b7 ' + fmtH(v) + ' \u00b7 ' + Math.round(v / total * 100) + '%')}></path>`; }).join('')}</svg>`; }
VIEWS.stats = async () => {
  const [from, to] = rangeDates(UI.range), qs = new URLSearchParams(); if (from) qs.set('from', from); if (to) qs.set('to', to); if (UI.sSubj) qs.set('subject', UI.sSubj);
  const R = await api('/api/report?' + qs), c = R.current, chg = R.change, cum = R.cumulative, cY = niceT(Math.max(60, ...cum.map(x => x[1]))), cMax = cY.top, cTot = cum.length ? cum[cum.length - 1][1] : 0;
  const subjects = Object.keys(c.bySubject), acts = Object.keys(c.matrix.activitySubject), weeks = [...new Set(Object.values(c.matrix.subjectWeek).flatMap(Object.keys))].sort().slice(-12);
  const cell = v => v ? `<td class="num" style="background:color-mix(in srgb,var(--acc) ${Math.round(Math.min(70, v / Math.max(1, c.total) * 300))}%,transparent)">${fmtH(v)}</td>` : '<td class="num muted">–</td>';
  const range = c.from ? `${fmtDate(k2d(c.from), { month: 'short', day: 'numeric', year: 'numeric' })} – ${fmtDate(k2d(c.to), { month: 'short', day: 'numeric', year: 'numeric' })}` : 'No data yet';
  return `${mixChip()}${isMcat() && mcatPx().length ? `<button class="chip px-link" style="--c:var(--acc)" data-act="goto" data-v="mcat">MCAT practice: latest ${MCAT.summary(mcatPx()).last.total} · ${MCAT.fmtPct(MCAT.pctTotal(MCAT.summary(mcatPx()).last.total))}th percentile →</button>` : `<button class="chip px-link" style="--c:var(--acc)" data-act="goto" data-v="mcat">Track MCAT practice exams →</button>`}<div class="card"><div class="stats-range"><div class="tabs range-tabs" role="tablist" aria-label="Date range">${[['7d', '7 days'], ['week', 'Week'], ['30d', '30 days'], ['month', 'Month'], ['term', 'Term'], ['year', 'Year'], ['all', 'All'], ['custom', 'Custom']].map(([k, l]) => `<button data-act="range" data-r="${k}" class="${UI.range === k ? 'on' : ''}" role="tab" aria-selected="${UI.range === k}">${l}</button>`).join('')}</div>
    <select class="subj-pick" data-chg="sSubj" aria-label="Subject">${opt(S.subjects, UI.sSubj || '', 'All subjects')}</select></div>
    ${UI.range === 'custom' ? `<div class="row"><input type="date" value="${from}" data-chg="cRange" data-k="cFrom"><input type="date" value="${to}" data-chg="cRange" data-k="cTo"></div>` : ''}
    <p class="muted small" style="margin:8px 0 0">${range}${R.previous ? ` · previous period: ${fmtH(R.previous.total)} ${chg == null ? '' : `<b style="color:${chg >= 0 ? 'var(--ok)' : 'var(--danger)'}">${chg >= 0 ? '▲' : '▼'} ${Math.abs(Math.round(chg * 100))}%</b>`}` : ''}</p></div>
  ${statCards([[fmtH(c.total), 'Total'], [c.count, 'Sessions'], [fmtH(c.avgPerDay), 'Avg per day'], [fmtH(c.avgSession), 'Avg session']])}
  ${statCards([[`${c.activeDays}/${c.spanDays}`, 'Active days'], [fmtH(c.avgPerActiveDay), 'Avg per active day'], [c.bestDay ? fmtH(c.bestDay[1]) : '–', 'Best day' + (c.bestDay ? ' · ' + fmtDate(k2d(c.bestDay[0])) : '')], [c.avgFocus ? c.avgFocus.toFixed(1) + '★' : '–', 'Avg focus']])}
  <div class="grid2"><div class="card center"><h3>By subject</h3>${donut(c.bySubject, c.total)}<div class="legend" style="justify-content:center">${subjects.map(s => `<span><i class="dot" style="background:${color(s)}"></i>${esc(s)}</span>`).join('')}</div></div>
    <div class="card"><h3>Subjects</h3>${bars(c.bySubject, c.total, color)}</div></div>
  <div class="grid2"><div class="card"><h3>Activities</h3>${bars(c.byActivity, c.total, () => 'var(--acc)', c.matrix.activitySubject)}</div>
    <div class="card"><h3>Records</h3><div class="subj-row"><span>Best week</span><b>${c.bestWeek ? `${fmtH(c.bestWeek[1])} <small class="muted">${esc(c.bestWeek[0])}</small>` : '–'}</b></div><div class="subj-row"><span>Best month</span><b>${c.bestMonth ? `${fmtH(c.bestMonth[1])} <small class="muted">${esc(c.bestMonth[0])}</small>` : '–'}</b></div>
      <div class="subj-row"><span>Longest session</span><b>${fmtH(c.longestSession)}</b></div><div class="subj-row"><span>Longest streak</span><b>${c.streak} days</b></div><div class="subj-row"><span>Breaks</span><b>${fmtH(c.breakSec)}</b></div>
      <div class="subj-row"><span>Medals</span><b>${MEDAL_ORDER.map(m => `<span class="medal m-${m}"></span> ${c.medals[m]}`).join(' &nbsp;')}</b></div></div></div>
  <div class="grid2"><div class="card"><h3>By weekday</h3>${colChart(c.byWeekday, ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], c.byWeekdaySubject)}</div><div class="card"><h3>Time of day</h3>${colChart(c.byHour, [...Array(24)].map((_, i) => (i % 3 ? '' : String(i))), [...Array(24)].map((_, i) => pad(i) + ':00-' + pad((i + 1) % 24) + ':00'), c.byHourSubject)}</div></div>
  <section class="card" aria-labelledby="momTitle"><h3 id="momTitle">Study momentum</h3>${cum.length ? cumChart(cum, cMax, cY) + (from ? `<p class="muted small mom-note">${cTot === 0 ? 'No study time in this range' : fmtH(cTot) + ' in this range'}</p>` : `<p class="muted small mom-note">${fmtH(cTot)} total since ${fmtDate(k2d(cum[0][0]), { month: 'short', day: 'numeric', year: 'numeric' })}</p>`) : '<p class="muted small">No data yet</p>'}</section>
  <div class="card scroll"><h3>Data room · activities × subjects</h3>${acts.length ? dataRoom(acts, subjects, c.matrix.activitySubject, cell) : '<p class="muted small">No data</p>'}</div>
  <div class="card scroll"><h3>Data room · subjects × weeks</h3>${weeks.length ? `<table class="tbl"><tr><th></th>${weeks.map(w => `<th class="num">${esc(w.slice(5))}</th>`).join('')}</tr>${subjects.map(s => `<tr><th><span class="dot" style="background:${color(s)}"></span> ${esc(s)}</th>${weeks.map(w => cell((c.matrix.subjectWeek[s] || {})[w])).join('')}</tr>`).join('')}<tr><th>Total</th>${weeks.map(w => `<td class="num"><b>${fmtH(c.byWeek[w])}</b></td>`).join('')}</tr></table>` : '<p class="muted small">No data</p>'}</div>`;
};
ACT.range = b => { UI.range = localStorage.statsRange = b.dataset.r; render(); };
ACT.sSubj = b => { UI.sSubj = b.value; render(); };
ACT.cRange = b => { UI[b.dataset.k] = b.value; render(); };
// Legend hover (mouse) or tap pins one subject's band. A second tap on it clears the pin.
function cumHi(block, name) {
  if (!block) return; if (name) block.dataset.hi = name; else delete block.dataset.hi;
  block.querySelectorAll('.cum-band, .cum-edge, .cum-leg').forEach(el => { const on = !!name && el.dataset.subj === name; el.classList.toggle('on', on); if (el.classList.contains('cum-leg')) el.setAttribute('aria-pressed', on ? 'true' : 'false'); });
}
document.addEventListener('pointerover', e => { if (e.pointerType && e.pointerType !== 'mouse') return; const leg = e.target.closest && e.target.closest('.cum-leg'); if (!leg) return; const block = leg.closest('.cum-block'); if (!block || block.dataset.pin) return; cumHi(block, leg.dataset.subj); });
document.addEventListener('pointerout', e => { if (e.pointerType && e.pointerType !== 'mouse') return; const leg = e.target.closest && e.target.closest('.cum-leg'); if (!leg) return; const block = leg.closest('.cum-block'); if (!block || block.dataset.pin) return; const to = e.relatedTarget; if (to && leg.contains(to)) return; if (to && to.closest && to.closest('.cum-leg') && to.closest('.cum-block') === block) return; cumHi(block, ''); });
document.addEventListener('click', e => { const leg = e.target.closest && e.target.closest('.cum-leg'); if (leg) { const block = leg.closest('.cum-block'); if (!block) return; const next = block.dataset.pin === leg.dataset.subj ? '' : leg.dataset.subj; if (next) block.dataset.pin = next; else delete block.dataset.pin; cumHi(block, next || (leg.matches(':hover') ? leg.dataset.subj : '')); return; } document.querySelectorAll('.cum-block[data-pin]').forEach(b => { if (e.target.closest && e.target.closest('.cum-block') === b) return; delete b.dataset.pin; cumHi(b, ''); }); });
document.addEventListener('focusin', e => { const leg = e.target.closest && e.target.closest('.cum-leg'); if (!leg) return; const block = leg.closest('.cum-block'); if (!block || block.dataset.pin) return; cumHi(block, leg.dataset.subj); });
document.addEventListener('focusout', e => { const leg = e.target.closest && e.target.closest('.cum-leg'); if (!leg) return; const block = leg.closest('.cum-block'); if (!block || block.dataset.pin) return; setTimeout(() => { if (block.isConnected && !block.contains(document.activeElement)) cumHi(block, ''); }, 0); });

// ================= EXAMS & TO-DOS =================
const PRI = { high: 0, normal: 1, low: 2 };
const examCountsScore = e => e.grade != null && !e.scheduled && daysUntil(e.date) <= 0;
const examMark = e => { const d = daysUntil(e.date); if (e.scheduled) return d > 0 ? d + ' days' : d === 0 ? 'Today' : 'Scheduled'; return d > 0 ? d + ' days' : d === 0 ? 'Today' : e.grade != null ? 'Score ' + esc(e.grade) : 'Done'; };
VIEWS.plan = () => {
  const ex = S.exams.slice().sort((a, b) => a.date.localeCompare(b.date)), graded = ex.filter(examCountsScore);
  const wavg = graded.length ? graded.reduce((a, e) => a + +e.grade, 0) / graded.length : null, tv = UI.taskView;
  const tasks = S.tasks.filter(t => (tv === 'done' ? t.done : !t.done && (tv === 'scheduled' ? !!t.due : !t.due))).sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999') || PRI[a.priority] - PRI[b.priority]);
  return `<div class="card"><div class="row" style="margin:0 0 8px"><h3 class="grow" style="margin:0">Exams &amp; practice tests</h3><button class="btn primary" data-act="examEdit">+ Exam</button></div>
    ${ex.map(e => { const d = daysUntil(e.date); return `<div class="item" data-act="examEdit" data-id="${e.id}"><span class="dot" style="background:var(--acc)"></span><div class="grow"><div>${esc(e.name)}</div><div class="n">${fmtDate(k2d(e.date), { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}${e.notes ? ' · ' + esc(e.notes) : ''}</div></div><div class="t">${examMark(e)}${e.scheduled ? (d >= 0 ? '<div class="n">Scheduled</div>' : '') : d >= 0 && examTest(e.test).goal != null ? '<div class="n">Target ' + esc(examTest(e.test).goal) + '</div>' : ''}</div></div>`; }).join('') || (isMcat() ? '<p class="muted small">Add your MCAT test date and AAMC full-lengths to get countdowns.</p>' : `<p class="muted small">Add your ${esc(tplOf().id === 'custom' ? 'test' : tplOf().name)} test date and practice tests to get countdowns.</p>`)}
    ${wavg != null ? `<p class="muted small">Average score: <b>${Math.round(wavg)}</b> (${graded.length} scored)</p>` : ''}</div>
  <div class="card"><div class="row" style="margin:0 0 8px"><h3 class="grow" style="margin:0">To-dos / study plan</h3><div class="tabs">${['inbox', 'scheduled', 'done'].map(v => `<button data-act="taskView" data-v="${v}" class="${tv === v ? 'on' : ''}">${v[0].toUpperCase() + v.slice(1)}</button>`).join('')}</div></div>
    <div class="row wrap gap"><input id="nTask" placeholder="${isMcat() ? 'Add a to-do, e.g. UWorld 40 Qs Bio' : 'Add a to-do, e.g. timed practice section'}" class="grow"><input type="date" id="nDue" style="width:auto"><select id="nPri" style="width:auto"><option value="normal">Normal</option><option value="high">High</option><option value="low">Low</option></select><select id="nTS" style="width:auto">${opt(S.subjects, '', 'Subject')}</select><button class="btn primary" data-act="taskAdd">Add</button></div>
    <div class="list mt">${tasks.map(t => `<div class="item"><input type="checkbox" class="chk" data-chg="taskDone" data-id="${t.id}" ${t.done ? 'checked' : ''}><div class="grow"><div style="${t.done ? 'text-decoration:line-through;opacity:.6' : ''}">${esc(t.title)}</div><div class="n">${t.due ? (t.due < dayKeyNow() && !t.done ? '<span class="pill high">overdue</span> ' : '') + fmtDate(k2d(t.due), { weekday: 'short', month: 'short', day: 'numeric' }) : 'No date'}${t.subject ? ' · ' + esc(t.subject) : ''} ${t.priority !== 'normal' ? `<span class="pill ${t.priority}">${t.priority}</span>` : ''}</div></div><button class="icon" data-act="taskDel" data-id="${t.id}" title="Delete">✕</button></div>`).join('') || '<p class="muted small">Nothing here.</p>'}</div></div>`;
};
ACT.taskView = b => { UI.taskView = b.dataset.v; render(); };
ACT.taskAdd = async () => { const t = $('nTask').value.trim(); if (!t) return; await api('/api/tasks', 'POST', { title: t, due: $('nDue').value, priority: $('nPri').value, subject: $('nTS').value }); track('todo_created', { source: 'plan' }); refresh(); };
ACT.taskDel = async b => { await api('/api/tasks/' + b.dataset.id, 'DELETE'); refresh(); };
// which test an exam date belongs to: the template's test ('') or a custom test id; score range and target follow it
const examTest = id => { const ct = id && ctests().find(t => t.id === id); if (ct) { const sp = PRACTICE.testSpec(ct); return { name: ct.name, range: sp.total.none ? null : [Math.floor(sp.total.min), Math.ceil(sp.total.max)], goal: (S.settings.practiceGoals || {})[ct.id] ?? null }; }
  const t = tplOf(); return { name: t.exam, range: t.score || null, goal: isMcat() ? S.settings.mcatGoal ?? null : (S.settings.practiceGoals || {})[t.id] ?? null }; };
ACT.examEdit = b => { const e = b.dataset.id ? S.exams.find(x => x.id === +b.dataset.id) : null, T = ctests(), t0 = e?.test || '', x0 = examTest(t0);
  const lbl = x => x.range ? 'Score (' + x.range[0] + '\u2013' + x.range[1] + ')' : 'Score';
  dialog(`<h3>${e ? 'Edit exam' : 'Add exam'}</h3>${T.length ? `<label>Test</label><select name="test"><option value="">${esc(tplOf().id === 'custom' ? 'My test' : tplOf().name)}</option>${T.map(t => `<option value="${t.id}"${t0 === t.id ? ' selected' : ''}>${esc(t.name)}</option>`).join('')}</select>` : ''}<label>Name</label><input name="name" value="${esc(e?.name || x0.name)}" required><div class="row ex-when"><div><label>Date</label><input type="date" name="date" value="${e?.date || ''}" required></div><div id="exScore"><label id="exGl">${lbl(x0)}</label><input type="number" name="grade" min="${x0.range ? x0.range[0] : ''}" max="${x0.range ? x0.range[1] : ''}" step="1" inputmode="numeric" value="${e?.scheduled ? '' : e ? e.grade ?? '' : isMcat() && !t0 ? 500 : ''}"></div></div><label class="ex-sched"><input type="checkbox" name="scheduled" class="chk"${e?.scheduled ? ' checked' : ''}> Scheduled (upcoming)</label><p class="muted small" id="exTg">${x0.goal != null ? 'Target score: ' + x0.goal : ''}</p><label>Notes</label><input name="notes" value="${esc(e?.notes || '')}">
    <div class="row">${e ? '<button class="btn danger" value="del" formnovalidate>Delete</button>' : ''}<span class="sp"></span><button class="btn" value="cancel" formnovalidate>Cancel</button><button class="btn primary" value="save">Save</button></div>`,
  async (v, f) => { if (v === 'del') await api('/api/exams/' + e.id, 'DELETE'); else { const scheduled = !!f.scheduled.checked; await api(e ? '/api/exams/' + e.id : '/api/exams', e ? 'PUT' : 'POST', { name: f.name.value, date: f.date.value, grade: scheduled ? '' : f.grade.value, notes: f.notes.value, scheduled, ...(f.test ? { test: f.test.value } : {}) }); if (!e) track('exam_created', { is_mcat: /mcat/i.test(f.name.value) }); } refresh(); });
  const f = $('dlgForm');
  const lockScore = () => { const on = f.scheduled.checked, box = $('exScore'); box.classList.toggle('score-off', on);
    if (on) { if (f.grade.dataset.held == null) f.grade.dataset.held = f.grade.value; f.grade.value = ''; f.grade.disabled = true; f.grade.placeholder = 'No score yet'; }
    else { f.grade.disabled = false; f.grade.placeholder = ''; if (f.grade.dataset.held != null) { f.grade.value = f.grade.dataset.held; delete f.grade.dataset.held; } } };
  f.scheduled.onchange = lockScore;
  f.date.onchange = () => { if (f.date.value > ik(Date.now())) f.scheduled.checked = true; lockScore(); }; // suggest only; unchecking leaves the score editable
  let prevT = t0; if (f.test) f.test.onchange = () => { const old = examTest(prevT), x = examTest(f.test.value); prevT = f.test.value; if (!f.name.value || f.name.value === old.name) f.name.value = x.name;
    const shown = f.scheduled.checked ? f.grade.dataset.held : f.grade.value;
    if (shown != null && shown !== '' && x.range && (+shown < x.range[0] || +shown > x.range[1])) { if (f.scheduled.checked) delete f.grade.dataset.held; else f.grade.value = ''; } // e.g. the MCAT 500 default
    $('exGl').textContent = lbl(x); f.grade.min = x.range ? x.range[0] : ''; f.grade.max = x.range ? x.range[1] : ''; $('exTg').textContent = x.goal != null ? 'Target score: ' + x.goal : ''; };
  lockScore(); };

// ================= TROPHIES =================
let ACH = null;
function achUniq(list) { const seen = new Set(), out = []; for (const x of list || []) { if (!x || seen.has(x.id)) continue; seen.add(x.id); out.push(x); } return out; }
function achBody(cat, filt) { const { A, seen } = ACH, keep = x => filt === 'all' || (filt === 'earned' ? x.earned : !x.earned);
  const cats = [{ id: 'all', name: 'All' }, ...A.categories, { id: 'mine', name: 'Your activities' }];
  const global = achUniq(A.global), personal = achUniq(A.personal);
  const inCat = id => id === 'all' ? [...global, ...personal] : id === 'mine' ? personal : global.filter(x => x.cat === id);
  const prog = x => x.unit === 'h' ? fmtH(x.value) + ' / ' + fmtH(x.target) : x.value + ' / ' + x.target + (x.unit === 'd' ? ' days' : '');
  const TT = ACH.tiers ||= window.TrophySpec ? TrophySpec.tiers(achAll(A)) : {}, spec = x => window.TrophySpec ? ' data-spec="' + esc(JSON.stringify(TrophySpec.spec(x, TT[x.id], x.kind === 'subject' ? color(x.key) : null))) + '"' : '';
  const lp = x => window.TrophyArt && TrophyArt.has(x) ? ' t-lp' + (x.earned && !seen.has(x.id) ? ' t-new' : '') : '';
  const card = x => '<div class="trophy ' + (x.earned ? 'on' : '') + lp(x) + '" data-act="trophyView" data-id="' + esc(x.id) + '"' + (x.kind === 'subject' ? ' style="--acc:' + esc(color(x.key)) + ';--tro:' + esc(color(x.key)) + '"' : '') + ' role="button" tabindex="0" aria-label="' + esc(x.name + (x.earned ? ', earned' : ', locked')) + ' - open">' + (window.TrophyArt && TrophyArt.has(x) ? '<div class="t-ic t-art" data-tid="' + esc(TrophyArt.key(x)) + '">' + TrophyArt.svg(TrophyArt.key(x)) + '</div>' : '<div class="t-ic"' + spec(x) + '>' + (x.earned ? '&#127942;' : '&#128274;') + '</div>') + (x.earned && window.TrophyArt && TrophyArt.has(x) ? '<svg class="t-line" aria-hidden="true"><rect x="0.5" y="0.5" rx="12" pathLength="100"/></svg><i class="t-sheen" aria-hidden="true"></i>' : '') + '<b>' + esc(x.name) + '</b>' + (x.earned && !seen.has(x.id) ? ' <span class="pill approved">new</span>' : '') +
    '<div class="muted small">' + esc(x.desc) + '</div>' + (x.earned ? '' : '<div class="bar t-prog"><i style="width:' + Math.round((x.progress || 0) * 100) + '%"></i></div><div class="muted small">' + prog(x) + '</div>') +
    (x.earnedBy ? '<div class="t-by small">Earned by ' + x.earnedBy.count + ' of ' + x.earnedBy.users + ' user' + (x.earnedBy.users === 1 ? '' : 's') + ' (' + x.earnedBy.pct + '%)</div>' : '') + '</div>';
  // Launch Pad: the outer card is a static hit box (hover/focus/click); the visible face inside it lifts and tilts, so the hit area never
  // moves out from under the cursor (no enter/leave flicker at the edges)
  const face = (x, h) => { if (!(window.TrophyArt && TrophyArt.has(x))) return h; /* every line-art (.t-lp) card needs its .t-face: the outer box is invisible */ const i = h.indexOf('>') + 1; return h.slice(0, i) + '<div class="t-face">' + h.slice(i, -6) + '</div></div>'; };
  const section = (title, list) => { list = list.filter(keep); return list.length ? '<h4 class="t-head">' + esc(title) + ' <span class="muted small">' + list.filter(x => x.earned).length + '/' + list.length + '</span></h4><div class="trophies">' + list.map(x => face(x, card(x))).join('') + '</div>' : ''; };
  const personalSecs = () => { const groups = {}; for (const x of personal) (groups[x.kind + '|' + x.key] ||= []).push(x);
    const out = ['activity', 'subject'].map(k => Object.entries(groups).filter(([g]) => g.startsWith(k + '|')).map(([g, l]) => section((k === 'activity' ? 'Activity: ' : 'Subject: ') + g.slice(k.length + 1), l)).join('')).join('');
    return out || '<p class="muted small">Log sessions with an activity to unlock badges for each of your own tasks and subjects.</p>'; };
  const body = cat === 'all' ? A.categories.map(c => section(c.name, inCat(c.id))).join('') + '<h3 class="t-head">Your activities</h3>' + personalSecs()
    : cat === 'mine' ? personalSecs() : section(cats.find(c => c.id === cat).name, inCat(cat));
  return { cats, inCat, body: body || '<p class="muted small">Nothing here for this filter.</p>' }; }
VIEWS.trophy = async () => {
  const [A, R] = await Promise.all([api('/api/achievements'), api('/api/report')]); pruneSeenAch(A);
  const seen = new Set(JSON.parse(localStorage.seenAch || '[]')), md = R.current.medals;
  ACH = { A, seen }; const ids = ['all', ...A.categories.map(c => c.id), 'mine'];
  let cat = localStorage.achCat || 'all'; if (!ids.includes(cat)) cat = 'all';
  const filt = localStorage.achFilter || 'all', { cats, inCat, body } = achBody(cat, filt), all = inCat('all');
  return '<div class="card"><h3>Medals</h3><p class="muted small">Earned for days above your thresholds (Settings): ' + MEDAL_ORDER.slice().reverse().map(m => '<span class="medal m-' + m + '"></span> ' + m + ' ' + fmtH((S.settings.medals[m] || 0) * 60)).join(' &middot; ') + '</p>' +
    statCards(MEDAL_ORDER.map(m => ['<span class="medal m-' + m + '"></span> ' + md[m], m[0].toUpperCase() + m.slice(1)])) + '</div>' +
    '<div class="card"><h3>Achievements &middot; ' + all.filter(x => x.earned).length + '/' + all.length + '</h3>' +
    '<div class="ach-wrap"><div class="ach-cats" role="tablist"><span class="ach-ind" aria-hidden="true"></span>' + cats.map(c => { const l = inCat(c.id); return '<button role="tab" aria-selected="' + (c.id === cat) + '" data-act="achCat" data-v="' + c.id + '" class="' + (c.id === cat ? 'on' : '') + '">' + esc(c.name) + ' <span>' + l.filter(x => x.earned).length + '/' + l.length + '</span></button>'; }).join('') + '</div></div>' +
    '<div class="tabs ach-filter">' + ['all', 'earned', 'locked'].map(v => '<button data-act="achFilter" data-v="' + v + '" class="' + (filt === v ? 'on' : '') + '">' + v[0].toUpperCase() + v.slice(1) + '</button>').join('') + '</div><div id="achGrid">' + body + '</div></div>';
};
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// Launch Pad trophies: when one first scrolls into view, an earned card's hairline outline draws itself once (and a new one lifts off once),
// a locked card's progress fills in like the goal rings; a sheen crosses an earned card once per hover/tap. Nothing idles. Reduced motion: all static.
const TLP = (() => { const done = new Set(); let io = null;
  const go = el => { const id = el.dataset.id; if (done.has(id)) return el.classList.add('t-shown'); done.add(id); el.classList.add('t-play'); setTimeout(() => el.classList.add('t-shown'), 1600); };
  return { scan(root) { if (!root) return; const els = root.querySelectorAll('.trophy.t-lp'); if (animLevel() < 1 || !('IntersectionObserver' in window)) { els.forEach(el => el.classList.add('t-shown')); return; }
    io ||= new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { io.unobserve(e.target); go(e.target); } }), { threshold: 0.4 });
    els.forEach(el => { if (done.has(el.dataset.id)) el.classList.add('t-shown'); else io.observe(el); }); },
    sheen(el) { const now = performance.now(); if (now - (el._shT || 0) < 600) return; el._shT = now; if (animLevel() < 2 || !el.classList.contains('on')) return; el.classList.remove('t-sh'); void el.offsetWidth; el.classList.add('t-sh'); } }; })();
// Logo tile contrast: solid accent gradient tile; the wave is white or near-black, whichever has the better worst-case WCAG
// contrast against both gradient stops (>= 4.5:1 for nearly every accent). Re-run whenever the accent or theme changes.
// Logo tile: the wave follows the resolved theme (light theme: white wave; dark theme: near-black wave, the dark background ink),
// including System and live OS changes. If the accent would make the wave hard to see (< 3:1 against either gradient stop), only the
// tile is shifted: darkened in light mode, lightened in dark mode. The wave colour never changes with the accent.
function logoInk() { const r = document.documentElement, cs = getComputedStyle(r), hex = cs.getPropertyValue('--acc').trim();
  const m = /^#?([0-9a-f]{6})$/i.exec(hex) || /^#?([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(hex); if (!m) return;
  const rgb = m.length === 2 ? [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16)) : m.slice(1).map(c => parseInt(c + c, 16));
  const lum = c => { const [R, G, B] = c.map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * R + .7152 * G + .0722 * B; };
  const cr = (a, l) => (Math.max(a, l) + .05) / (Math.min(a, l) + .05), dark = r.dataset.theme === 'dark', inkRgb = dark ? [11, 13, 24] : [255, 255, 255], ink = dark ? '#0b0d18' : '#fff', LI = lum(inkRgb);
  const mix = (c, t, k) => c.map((v, i) => Math.round(v + (t[i] - v) * k)), hx = c => '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
  let a = rgb, b = mix(rgb, [0x2f, 0xd3, 0xb4], .38); const to = dark ? [255, 255, 255] : [0, 0, 0];
  for (let k = 0; k < 12 && Math.min(cr(LI, lum(a)), cr(LI, lum(b))) < 3; k++) { a = mix(a, to, .12); b = mix(b, to, .12); }
  const set = (n, v) => { if (r.style.getPropertyValue(n) !== v) r.style.setProperty(n, v); };
  set('--logo-a', hx(a)); set('--acc-b', hx(b)); set('--logo-ink', ink);
  // write the stops as plain colours too: some engines (Safari) don't repaint an SVG gradient whose stop-color is a var() when only the variable changes
  if (document.querySelectorAll) document.querySelectorAll('.sh-mark linearGradient').forEach(g => { const st = g.querySelectorAll('stop'); if (st[0] && st[0].style.stopColor !== hx(a)) st[0].style.stopColor = hx(a); if (st[1] && st[1].style.stopColor !== hx(b)) st[1].style.stopColor = hx(b); }); }
new MutationObserver(() => logoInk()).observe(document.documentElement, { attributes: true, attributeFilter: ['style', 'data-theme'] }); logoInk();
// In-app logo mark: a hairline wave in an accent tile. Draws itself once on load; while hovered the wave is a travelling sine
// (amplitude follows the pointer a little), easing back to rest in ~300ms on leave (a tap plays ~1.5s); while a timer runs it travels on
// the shared session clock (same 9s period/phase as the ring lines). Lowest quality: static. Low: no running motion. rAF only while needed.
const mkLogo = el => { const w = el && el.querySelector('.sh-wave'); if (!w) return { kick() {} };
  let raf = 0, hov = false, until = 0, A = 5, tA = 5, ph = 0, hp = 0, last = 0, base = 0;
  const path = (amp, phi) => { let d = ''; for (let i = 0; i <= 44; i++) { const x = 5 + i * .5, y = 16 - amp * Math.sin((x - 5) / 22 * 4 * Math.PI - phi); d += (i ? 'L' : 'M') + x.toFixed(2) + ' ' + y.toFixed(2); } return d; };
  const running = () => S && S.active && !S.active.paused && animLevel() >= 2;
  const clock = () => (((Date.now() - new Date(S.active.start)) / 1000) % COMET_S) / COMET_S * 2 * Math.PI;
  const frame = now => { raf = 0; const dt = Math.min(64, now - (last || now)); last = now; const live = hov || now < until, run = running(); if (!live && until && now >= until) { until = 0; wrap(); }
    if (live) hp += dt / 1000 * 5; else hp *= Math.pow(0.002, dt / 300); A += ((live ? tA : 5) - A) * Math.min(1, dt / 90);
    base = run ? clock() : base * Math.pow(0.001, dt / 300 / 3);
    w.setAttribute('d', path(A, base + hp)); const settled = !live && !run && Math.abs(hp) < .01 && Math.abs(base) < .01 && Math.abs(A - 5) < .02;
    if (settled) { w.setAttribute('d', path(5, 0)); hp = base = 0; last = 0; return; } raf = requestAnimationFrame(frame); };
  const kick = () => { if (!raf && animLevel() >= 2 && !document.hidden) { last = 0; raf = requestAnimationFrame(frame); } };
  el.addEventListener('pointerenter', e => { if (e.pointerType === 'touch' || animLevel() < 2) return; hov = true; kick(); });
  el.addEventListener('pointermove', e => { if (!hov) return; const r = el.getBoundingClientRect(); tA = 3.2 + 3.6 * (1 - Math.abs((e.clientY - r.top) / r.height - .5) * 2); });
  const wrap = () => { hp = ((hp + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; }; // ease back the short way
  el.addEventListener('pointerleave', () => { hov = false; tA = 5; wrap(); });
  el.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' && animLevel() >= 2) { until = performance.now() + 1500; tA = 5.5; kick(); } });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) kick(); });
  w.setAttribute('d', path(5, 0)); return { kick }; };
// Landing tour > Trophies: the same hairline drawings as the app (accent colour, feature-only hover, draw once when shown).
// Falls back to the plain medal discs when a drawing is missing.
(() => { const g = $('pvTrophies'); if (!g || !window.TrophyArt) return; let any = false;
  g.querySelectorAll('.pv-tro[data-tid]').forEach(c => { const id = c.dataset.tid; if (!TrophyArt.has(id)) return; any = true; const on = !c.classList.contains('lock');
    c.querySelector('.medal-c').outerHTML = '<div class="t-ic t-art' + (on ? ' on' : '') + '" data-tid="' + id + '">' + TrophyArt.svg(id) + '</div>'; });
  if (!any) return; g.classList.add('pv-art'); g.addEventListener('click', e => { const a = e.target.closest('.t-art[data-tid]'); if (a && typeof TAI !== 'undefined') TAI.play(a); }); // tap: the drawing's one action
  const play = () => { if (animLevel() >= 1) { g.classList.add('pv-play'); setTimeout(() => g.classList.add('pv-shown'), 1700); } else g.classList.add('pv-shown'); };
  if ('IntersectionObserver' in window) { const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); play(); } }, { threshold: .5 }); io.observe(g); } else play(); })();
const LOGO = mkLogo(document.querySelector('#app .sh-mark')); mkLogo(document.querySelector('#landing .sh-mark')); mkLogo(document.querySelector('#auth .sh-mark')); // landing: same hairline wave (no session clock there)
// The wave draws itself once per cold open. After that, .sh-drawn pins it fully stroked so a refresh (or an accent restyle) cannot restart sh-draw. Hold covers the draw itself.
function armLogo() { const w = document.querySelector('#app .sh-wave'); if (!w) return; w.classList.remove('sh-drawn'); settleLogo.hold = performance.now() + 1200; }
function settleLogo() { const w = document.querySelector('#app .sh-wave'); if (!w || !render.painted || (settleLogo.hold && performance.now() < settleLogo.hold)) return; w.classList.add('sh-drawn'); }
document.querySelectorAll('.sh-wave').forEach(w => w.addEventListener('animationend', e => { if (e.animationName === 'sh-draw') w.classList.add('sh-drawn'); }));
// Trophy drawings respond to the pointer: a gentle lean toward it (earned more, locked faintly), and one small action per trophy on
// click/tap/Enter (redrawn frame by frame from trophy-art.js). Knob Turner's dial turns while dragged. In the popup, dragging turns the
// isometric view a few degrees. Reduced motion: no lean, actions show their end state.
const TAI = (() => { const turn = {}, run = new WeakMap(), still = () => animLevel() < 2;
  const draw = (el, p, o = {}) => { const id = el.dataset.tid, svg = el.querySelector('.ta'); if (svg) svg.innerHTML = TrophyArt.inner(id, p, { turn: turn[id] || 0, yaw: +el.dataset.yaw || 0, rich: animLevel() > 2, ...o }); };
  // No whole-drawing or whole-card rotation/tilt/parallax (too disorienting): only each trophy's own feature tracks the cursor (aimAt)
  const lean = () => {};
  const rest = el => { ['--tx', '--ty', '--px', '--py'].forEach(v => el.style.removeProperty(v)); const card = el.closest('.trophy.t-lp'); if (card) { card.style.removeProperty('--cx'); card.style.removeProperty('--cy'); } el.classList.remove('ta-lean'); };
  const play = el => { const id = el.dataset.tid; if (!id || run.get(el)) return; if (id === 'tinker') { const a = turn[id] || 0; turn[id] = a + 45;
      if (still()) return draw(el); const t0 = performance.now(); run.set(el, 1); const f = now => { const k = Math.min(1, (now - t0) / TrophyArt.DUR.tinker), e = 1 - Math.pow(1 - k, 3); draw(el, 1, { turn: a + 45 * e }); if (k < 1 && el.isConnected) requestAnimationFrame(f); else run.delete(el); }; return requestAnimationFrame(f); }
    if (still()) return draw(el, 1); const t0 = performance.now(), D = TrophyArt.DUR[id] || 1000; run.set(el, 1); el.classList.add('ta-go');
    const f = now => { const k = Math.min(1, (now - t0) / D); draw(el, k); if (k < 1 && el.isConnected) requestAnimationFrame(f); else { run.delete(el); el.classList.remove('ta-go'); draw(el, 1); } }; requestAnimationFrame(f); };
  // Hover tracking: one part of each drawing follows the cursor live (rAF only while hovered or easing back; ~300ms back to rest)
  const hov = new Map(); let hovRaf = 0;
  const hovTick = () => { hovRaf = 0; for (const [el, h] of hov) { if (!el.isConnected) { hov.delete(el); continue; } h.s += (h.ts - h.s) * .16; h.x += (h.tx - h.x) * .3; h.y += (h.ty - h.y) * .3;
      const done = h.ts === 0 && h.s < .01; if (!run.get(el)) draw(el, 1, done ? {} : { aim: { x: h.x, y: h.y, s: h.s } }); if (done) hov.delete(el); } if (hov.size) hovRaf = requestAnimationFrame(hovTick); };
  const aimAt = (el, e) => { if (animLevel() < 2) return; const svg = el.querySelector('.ta'); if (!svg) return; const r = svg.getBoundingClientRect(), x = 6 + (e.clientX - r.left) / r.width * 52, y = 5 + (e.clientY - r.top) / r.height * 52;
    const h = hov.get(el) || { x, y, s: 0 }; h.tx = x; h.ty = y; h.ts = el.closest('.trophy.on, .t-art.on') ? 1 : .35; hov.set(el, h); hovRaf ||= requestAnimationFrame(hovTick); };
  const unaim = el => { const h = hov.get(el); if (h) h.ts = 0; };
  // Knob Turner: drag turns the dial (on the card and in the popup); a drag never also counts as a click
  let drag = null;
  const down = e => { const el = e.target.closest && e.target.closest('.t-art[data-tid]'); if (!el) return; drag = { el, x: e.clientX, y: e.clientY, moved: false, yaw: +el.dataset.yaw || 0, turn: turn[el.dataset.tid] || 0 }; };
  const move = e => { const el = e.target.closest && e.target.closest('.t-art[data-tid]'); if (el && e.pointerType !== 'touch') { lean(el, e); aimAt(el, e); } else if (drag && e.pointerType === 'touch' && drag.el.isConnected) aimAt(drag.el, e);
    if (!drag) return; const dx = e.clientX - drag.x; if (Math.abs(dx) > 4 && dragOk(drag.el)) drag.moved = true; // only a real dial drag may swallow the click; a wobbly click still opens if (!drag.moved) return; if (drag.el.isConnected && e.pointerType === 'touch') lean(drag.el, e);
    if (dragOk(drag.el)) { turn.tinker = drag.turn + dx * 2; draw(drag.el, 1); } };
  const dragOk = el => el.dataset.tid === 'tinker' && (el.classList.contains('big') || !!el.closest('.trophy.on'));
  const up = e => { if (!drag) return; const d = drag; drag = null; if (d.moved) { const kill = ev => { ev.stopPropagation(); ev.preventDefault(); }; d.el.addEventListener('click', kill, { capture: true, once: true }); setTimeout(() => d.el.removeEventListener('click', kill, true), 0); } if (e.pointerType === 'touch') { rest(d.el); unaim(d.el); } };
  document.addEventListener('pointerdown', down); document.addEventListener('pointermove', move, { passive: true }); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
  document.addEventListener('pointerout', e => { const c = e.target.closest && e.target.closest('.trophy.t-lp'); if (c && !c.contains(e.relatedTarget)) { c.style.removeProperty('--cx'); c.style.removeProperty('--cy'); } const el = e.target.closest && e.target.closest('.t-art[data-tid]'); if (el && !el.contains(e.relatedTarget)) { rest(el); unaim(el); } });
  return { play, popup(el, earned) { if (!el) return; if (earned) { el.addEventListener('click', () => play(el)); el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); play(el); } }); } if (turn[el.dataset.tid]) draw(el, 1); if (earned && animLevel() >= 1) setTimeout(() => { if (el.isConnected) play(el); }, 160); } }; })();
ACT.taPlay = b => TAI.play(b);
$('main').addEventListener('pointerenter', e => { const t = e.target; if (t.classList && t.classList.contains('trophy') && t.classList.contains('t-lp') && t.classList.contains('on') && !t._hov) { t._hov = true; TLP.sheen(t); } }, true);
$('main').addEventListener('pointerleave', e => { const t = e.target; if (t.classList && t.classList.contains('trophy')) t._hov = false; }, true);
$('main').addEventListener('pointerdown', e => { const t = e.target.closest && e.target.closest('.trophy.t-lp.on'); if (t && e.pointerType !== 'mouse') TLP.sheen(t); });
function achIndicator(instant) { const bar = document.querySelector('.ach-cats'), on = bar && bar.querySelector('.on'), ind = bar && bar.querySelector('.ach-ind'); if (!on || !ind) return;
  if (instant || reduceMotion()) ind.style.transition = 'none'; ind.style.width = on.offsetWidth + 'px'; ind.style.height = on.offsetHeight + 'px'; ind.style.transform = 'translate(' + on.offsetLeft + 'px,' + on.offsetTop + 'px)';
  if (instant) { void ind.offsetWidth; ind.style.transition = ''; } bar.classList.add('has-ind'); on.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reduceMotion() ? 'auto' : 'smooth' }); }
function achSwap() { const g = $('achGrid'); if (!g || !ACH) return render(); const { body } = achBody(localStorage.achCat || 'all', localStorage.achFilter || 'all');
  const stagger = () => { if (reduceMotion()) return; g.querySelectorAll('.trophy').forEach((t, i) => { t.style.animationDelay = Math.min(i * 20, 250) + 'ms'; }); g.classList.remove('in'); void g.offsetWidth; g.classList.add('in'); clearTimeout(g._achT); g._achT = setTimeout(() => { g.classList.remove('in'); g.querySelectorAll('.trophy').forEach(t => { t.style.animationDelay = ''; }); }, 700); };
  if (reduceMotion()) { g.innerHTML = body; TLP.scan(g); return; }
  g.style.minHeight = g.offsetHeight + 'px'; const unlock = () => setTimeout(() => { g.style.minHeight = ''; }, 450);
  // No View Transitions here: WebKit crashed on repeated grid swaps in CI; the CSS fade below is used everywhere.
  g.classList.add('out'); setTimeout(() => { g.innerHTML = body; g.classList.remove('out'); stagger(); unlock(); TLP.scan(g); }, 120); }
ACT.achCat = b => { localStorage.achCat = b.dataset.v; b.parentNode.querySelectorAll('button').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-selected', x === b); }); achIndicator(); achSwap(); };
ACT.achFilter = b => { localStorage.achFilter = b.dataset.v; b.parentNode.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); achSwap(); };
const achAll = A => achUniq([...(A.global || []), ...(A.personal || [])]);
function pruneSeenAch(A) { // drop this device's seen marks for trophies that remaining sessions no longer earn
  const earned = new Set(achAll(A).filter(a => a.earned).map(a => a.id));
  try { const seen = JSON.parse(localStorage.seenAch || '[]'); if (Array.isArray(seen)) { const next = seen.filter(id => earned.has(id)); if (next.length !== seen.length) localStorage.seenAch = JSON.stringify(next); } } catch { /* ignore */ }
  if (ACH && ACH.seen) for (const id of [...ACH.seen]) if (!earned.has(id)) ACH.seen.delete(id);
}
function dropUnearnedTrophyClient(A) { // queued or showing unlock cards for trophies that remaining sessions no longer earn
  pruneSeenAch(A);
  const earned = new Set(achAll(A).filter(a => a.earned).map(a => a.id));
  for (let i = achQ.length - 1; i >= 0; i--) if (achQ[i] && !earned.has(String(achQ[i].id))) achQ.splice(i, 1);
  for (const id of [...achQueued]) if (!earned.has(String(id))) achQueued.delete(id);
  document.querySelectorAll('.ach-cele').forEach(el => { if (el.dataset.id && !earned.has(el.dataset.id)) el.querySelector('.ach-x')?.click(); });
  try { navigator.serviceWorker?.getRegistration?.().then(reg => reg?.getNotifications?.().then(ns => { for (const n of ns) { const tag = String(n.tag || ''); if (tag.startsWith('ach-') && !earned.has(tag.slice(4))) n.close(); } })).catch(() => {}); } catch { /* ignore */ }
}
// 3D trophies (lazy-loaded module; one shared WebGL renderer; emoji stays as fallback)
// Auto quality: hardware/browser hints only (TrophyTier.pick on a throwaway WebGL probe), cached per device; the drawings are SVG so no 3D benchmark is needed
function tierAuto() { if (!window.TrophyTier) return null; let gl = null; try { const c = document.createElement('canvas'); gl = c.getContext('webgl2') || c.getContext('webgl'); } catch { /* ignore */ }
  const p = TrophyTier.pick(TrophyTier.probe(gl)), a = { v: TrophyTier.V, tier: p.tier === 'none' ? 'low' : p.tier, why: p.why, at: Date.now() };
  try { gl && gl.getExtension('WEBGL_lose_context')?.loseContext(); } catch { /* ignore */ } try { localStorage.t3dAuto = JSON.stringify(a); } catch { /* ignore */ } return a; }
{ const q = localStorage.t3dQuality; if ((!q || q === 'auto') && !localStorage.t3dAuto) setTimeout(() => { if (tierAuto()) { applyAnimLevel(); cometSync(true); } }, 0); }
// 3D quality tier: Auto (probe + benchmark, cached) or a per-device override, stored in localStorage
const T3DQ = ['auto', 'low', 'medium', 'high'], capW = w => w[0].toUpperCase() + w.slice(1);
function t3dInfo() { const ov = localStorage.t3dQuality; let a = null; try { a = JSON.parse(localStorage.t3dAuto || 'null'); } catch { /* ignore */ }
  if (T3DQ.includes(ov) && ov !== 'auto') return 'Forced to ' + capW(ov) + ' on this device.';
  return a && a.tier ? 'Auto picked ' + capW(a.tier) + (a.ms != null ? ' (test frame ' + a.ms + ' ms)' : '') + (a.why && a.why.length ? ': ' + a.why.join(', ') : '') + '.' : 'Auto-detects from this device.'; }
function t3dQualityRow() { const cur = T3DQ.includes(localStorage.t3dQuality) ? localStorage.t3dQuality : 'auto';
  return '<div class="t3dq appr-field"><label id="apprTrophyLbl">Trophy &amp; animation quality <span class="muted small">(this device)</span></label><div class="tabs" role="group" aria-labelledby="apprTrophyLbl">' + T3DQ.map(v => '<button data-act="t3dQ" data-q="' + v + '" class="' + (v === cur ? 'on' : '') + '">' + capW(v) + '</button>').join('') + '</div><p class="muted small" id="t3dInfo">' + esc(t3dInfo()) + '</p><p class="muted small">Animations: Low keeps one-time fills only; Medium adds the timer lines and trophy actions; High adds richer trails. Your system\u2019s reduce-motion setting turns them all off.</p></div>'; }
async function setT3dQuality(v) { if (v === 'auto') { localStorage.removeItem('t3dQuality'); localStorage.removeItem('t3dAuto'); } else localStorage.t3dQuality = v; applyAnimLevel(); if (v === 'auto') tierAuto(); applyAnimLevel(); cometSync(true); }
ACT.nowSize = async b => { const v = b.dataset.v; b.parentNode.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); localStorage.nowSize = v; if (S) S.settings.nowSize = v; applyNowSize(); try { await api('/api/settings', 'POST', { nowSize: v }); } catch { toast('Could not save card size'); } };
ACT.t3dQ = async b => { const v = b.dataset.q; b.parentNode.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); const p = setT3dQuality(v), i = $('t3dInfo'); if (i) i.textContent = v === 'auto' ? 'Re-detecting\u2026' : t3dInfo(); await p; if (i && i.isConnected) i.textContent = t3dInfo(); };
ACT.trophyView = b => { const x = ACH && achAll(ACH.A).find(a => a.id === b.dataset.id); if (!x) return;
  const spec = window.TrophySpec ? TrophySpec.spec(x, (ACH.tiers || {})[x.id], x.kind === 'subject' ? color(x.key) : null) : null;
  dialog('<h3>' + esc(x.name) + (x.key ? ' <span class="muted small">' + esc(x.key) + '</span>' : '') + '</h3><div class="t3d-host" id="t3dHost"' + (x.kind === 'subject' ? ' style="--acc:' + esc(color(x.key)) + ';--tro:' + esc(color(x.key)) + '"' : '') + '>' + (window.TrophyArt && TrophyArt.has(x) ? '<div class="t-ic t-art big' + (x.earned ? ' on' : '') + '" data-tid="' + esc(TrophyArt.key(x)) + '"' + (x.earned ? ' role="button" tabindex="0" aria-label="Play the ' + esc(x.name) + ' animation; drag to turn"' : ' aria-label="Drag to turn"') + '>' + TrophyArt.svg(TrophyArt.key(x)) + '</div><div class="ta-cap muted small" aria-live="polite">' + esc(x.earned ? 'Earned' : x.unit === 'h' ? fmtH(x.value) + ' / ' + fmtH(x.target) : x.value + ' / ' + x.target + (x.unit === 'd' ? ' days' : '')) + '</div>' : '<div class="t-ic big">' + (x.earned ? '&#127942;' : '&#128274;') + '</div>') + '</div>' +
    '<p class="center">' + esc(x.desc) + '</p><p class="muted small center">' + (spec ? spec.tier[0].toUpperCase() + spec.tier.slice(1) + ' tier \u00b7 ' : '') + (x.earned ? 'Earned' : Math.round((x.progress || 0) * 100) + '% there') + (x.earnedBy ? ' \u00b7 earned by ' + x.earnedBy.count + ' of ' + x.earnedBy.users + ' user' + (x.earnedBy.users === 1 ? '' : 's') : '') + '</p>' +
    '<p class="muted small center t3d-hint">Drag to rotate</p><div class="row"><span class="sp"></span><button class="btn primary" value="cancel">Close</button></div>', () => {});
  if (window.TrophyArt && TrophyArt.has(x)) { TAI.popup($('t3dHost').querySelector('.t-art'), x.earned); const cl = $('dlg').querySelector('button[value=cancel]'); if (cl && document.activeElement && document.activeElement.closest('.t-art')) cl.focus({ preventScroll: true }); return; } if (!spec) return; t3d().then(m => { const host = $('t3dHost'); if (!m || !host) return; const stop = m.openViewer(host, spec, { reduced: reduceMotion() }); if (!stop) { window.__t3dFallback = true; return; } $('dlg').addEventListener('close', () => stop(), { once: true }); }); };
$('main').addEventListener('keydown', e => { const t = e.target.closest && e.target.closest('.trophy[data-act]'); if (t && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); ACT.trophyView(t); } });
AFTER.trophy = async () => { const A = await api('/api/achievements'); localStorage.seenAch = JSON.stringify(achAll(A).filter(a => a.earned).map(a => a.id)); requestAnimationFrame(() => achIndicator(true)); TLP.scan($('achGrid')); };
// ---- achievement notifications: the server diffs earned vs. already-notified (per user, so each unlock is announced once) ----
const achQ = []; let achBusy = false, achT = 0, achChecking = false, achAgain = false;
const achQueued = new Set();
function achSoon() { clearTimeout(achT); achT = setTimeout(checkAchievements, 500); }
let IMPORTING = 0; // while an import runs, per-trophy cards, system notifications and GA events are held back
async function checkAchievements() { if (!ME || IMPORTING) return;
  if (achChecking) { achAgain = true; return; }
  achChecking = true;
  try { const A = await api('/api/achievements'); dropUnearnedTrophyClient(A);
    const r = await api('/api/achievements/new'); if (!r.new || !r.new.length) return;
    const ids = [];
    for (const a of r.new) { if (!a || achQueued.has(a.id)) continue; achQueued.add(a.id); ids.push(a.id); achQ.push(a); achSystem(a); track('trophy_earned', { achievement_id: String(a.id) }); }
    if (ids.length) api('/api/achievements/seen', 'POST', { ids }).catch(() => {});
    achNext(); } catch { /* ignore */ }
  finally { achChecking = false; if (achAgain) { achAgain = false; checkAchievements(); } } }
const achNotifOn = () => localStorage.achNotif !== 'off';
async function achSystem(a) { // system notification only when the tab is in the background (the in-app card covers the foreground)
  if (!achNotifOn() || !document.hidden || !window.isSecureContext || !('Notification' in window) || Notification.permission !== 'granted') return;
  try { const reg = await navigator.serviceWorker?.getRegistration(), t = 'Achievement unlocked: ' + a.name + (a.key ? ' (' + a.key + ')' : ''), o = { body: a.desc, icon: '/icon-192.png', tag: 'ach-' + a.id, data: { url: '/' } };
    if (reg) await reg.showNotification(t, o); else new Notification(t, o); } catch { /* ignore */ } }
function achNext() { if (achBusy || !achQ.length) return; achBusy = true; const a = achQ.shift(), el = document.createElement('div');
  const by = a.earnedBy ? 'Earned by ' + a.earnedBy.count + ' of ' + a.earnedBy.users + ' user' + (a.earnedBy.users === 1 ? '' : 's') : 'Personal trophy';
  el.className = 'ach-cele' + (reduceMotion() ? ' still' : ''); el.dataset.kind = a.kind || ''; el.dataset.key = a.key || ''; el.dataset.id = a.id; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite'); el.tabIndex = 0;
  el.innerHTML = '<div class="ach-ic">&#127942;</div><div class="ach-tx"><small>Achievement unlocked' + (achQ.length ? ' &middot; ' + (achQ.length + 1) + ' new' : '') + '</small><b>' + esc(a.name) + (a.key ? ' <span class="muted small">' + esc(a.key) + '</span>' : '') + '</b><span>' + esc(a.desc) + '</span><span class="muted small">' + esc(by) + ' &middot; tap to view</span></div><button class="ach-x" aria-label="Dismiss">&times;</button>' +
    (reduceMotion() ? '' : '<div class="ach-conf" aria-hidden="true">' + Array.from({ length: 14 }, (_, i) => '<i style="--x:' + (i * 7 + 3) + '%;--d:' + (i % 5) * 90 + 'ms;--h:' + (i * 47 % 360) + '"></i>').join('') + '</div>');
  document.body.appendChild(el);
  { const n = $('nav'), r = n && n.getBoundingClientRect(); if (r && getComputedStyle(n).position === 'fixed' && r.top > innerHeight / 2) el.style.bottom = (innerHeight - r.top + 10) + 'px'; } // sit above the phone tab bar
  requestAnimationFrame(() => el.classList.add('show')); if (typeof beep === 'function') try { beep(); } catch { /* ignore */ }
  if (window.TrophyArt && TrophyArt.has(a)) { const ic = el.querySelector('.ach-ic'); ic.className = 'ach-ic t-art on'; if (a.kind === 'subject') { ic.style.setProperty('--acc', color(a.key)); ic.style.setProperty('--tro', color(a.key)); } ic.innerHTML = TrophyArt.svg(TrophyArt.key(a)); }
  let done = false; const close = () => { if (done) return; done = true; clearTimeout(tm); el.classList.remove('show'); setTimeout(() => { el.remove(); achBusy = false; achNext(); }, reduceMotion() ? 0 : 300); };
  achQueued.add(a.id);
  const tm = setTimeout(close, 7000);
  el.addEventListener('click', e => { if (e.target.closest('.ach-x')) return close(); close(); openTrophy(a.id); });
  el.addEventListener('keydown', e => { if (e.key === 'Enter') { close(); openTrophy(a.id); } else if (e.key === 'Escape') close(); }); }
async function openTrophy(id) { localStorage.achCat = 'all'; localStorage.achFilter = 'all'; if (view !== 'trophy') go('trophy'); else render();
  for (let i = 0; i < 40; i++) { await new Promise(r => setTimeout(r, 100)); const t = document.querySelector('.trophy[data-id="' + CSS.escape(id) + '"]'); if (t && ACH) { t.scrollIntoView({ block: 'center' }); return ACT.trophyView(t); } } }

// ================= IMPORT / EXPORT =================
VIEWS.data = () => `<div class="card"><h3>Import CSV</h3><p class="muted small">Columns are detected automatically (date, start, end, duration, subject/category, note). If detection is wrong, type the exact header names.</p>
    <input type="file" id="csvFile" accept=".csv,text/csv"><div class="grid3 maps">${['date', 'start', 'end', 'duration', 'subject', 'note'].map(k => `<input id="m_${k}" placeholder="${k} column">`).join('')}</div>
    <button class="btn primary" data-act="csvImport">Import CSV</button><pre id="csvRes" class="muted small"></pre></div>
  <div class="card"><h3>Backup &amp; export</h3><div class="row wrap gap"><a class="btn" href="/api/export.csv">Sessions CSV</a><a class="btn" href="/api/export.json">Full JSON backup</a>
    <label class="btn" style="margin:0">Restore JSON backup<input type="file" accept=".json,application/json" class="hid" data-chg="jsonImport"></label></div>
    <p class="muted small">Restoring merges and never deletes; sessions already present are skipped.</p></div>`;
// One summary after an import instead of a flood of notifications; "View" lists everything unlocked.
function importSummary(r) { const s = r.summary || {}, t = s.trophies || [], n = r.added || 0, parts = [n + ' session' + (n === 1 ? '' : 's')];
  if (t.length) parts.push(t.length + ' troph' + (t.length === 1 ? 'y' : 'ies') + ' unlocked'); if (s.goalDays) parts.push(s.goalDays + ' goal day' + (s.goalDays === 1 ? '' : 's') + ' met');
  if (s.bestStreak > (s.prevBestStreak || 0)) parts.push('best streak ' + s.bestStreak + ' days');
  track('data_import_summary', { sessions: n, trophies: t.length, goal_days: s.goalDays || 0 });
  const el = document.createElement('div'); el.className = 'ach-cele imp-sum' + (reduceMotion() ? ' still' : ''); el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite');
  el.innerHTML = '<div class="ach-ic">&#128230;</div><div class="ach-tx"><small>Import complete</small><b>' + esc(parts.join(', ')) + '</b>' + (t.length ? '<span><button class="btn small" data-imp="view">View list</button></span>' : '') + '</div><button class="ach-x" aria-label="Dismiss">&times;</button>';
  document.body.appendChild(el); requestAnimationFrame(() => el.classList.add('show'));
  const close = () => { el.classList.remove('show'); setTimeout(() => el.remove(), 300); }, tm = setTimeout(close, 12000);
  el.addEventListener('click', e => { if (e.target.closest('[data-imp=view]')) { clearTimeout(tm); close(); importList(t); } else if (e.target.closest('.ach-x')) { clearTimeout(tm); close(); } });
  return parts.join(', '); }
function importList(t) { dialog('<h3>Unlocked by your import</h3><div class="list imp-list">' + t.map(a => '<div class="subj-row"><span>&#127942; <b>' + esc(a.name) + '</b>' + (a.key ? ' <small class="muted">' + esc(a.key) + '</small>' : '') + '<br><small class="muted">' + esc(a.desc) + '</small></span></div>').join('') + '</div><div class="row"><button class="btn" value="cancel" data-imp-go>Open trophies</button><span class="sp"></span><button class="btn primary" value="cancel">Close</button></div>', () => {});
  const g = document.querySelector('[data-imp-go]'); if (g) g.addEventListener('click', () => setTimeout(() => go('trophy'), 0)); }
async function runImport(fn) { IMPORTING++; try { return await fn(); } finally { IMPORTING--; } }
ACT.csvImport = async () => { const f = $('csvFile').files[0]; if (!f) return toast('Choose a CSV file'); const map = {}; ['date', 'start', 'end', 'duration', 'subject', 'note'].forEach(k => { const v = $('m_' + k).value.trim(); if (v) map[k] = v; });
  const txt = await f.text(); await runImport(async () => { const r = await api('/api/import', 'POST', { csv: txt, map }); track('data_import', { format: 'csv', rows: r.added }); $('csvRes').textContent = `Imported ${r.added}, skipped ${r.skipped}.\nDetected columns: ${JSON.stringify(r.columns)}`; await load(); importSummary(r); }); };
ACT.jsonImport = async b => { const f = b.files[0]; if (!f) return; const body = JSON.parse(await f.text()); await runImport(async () => { const r = await api('/api/import.json', 'POST', body); track('data_import', { format: 'json', rows: r.added }); await refresh(); importSummary(r); }); };

// ================= SETTINGS =================
const usd = c => '$' + ((Number(c) || 0) / 100).toFixed(2);
function affiliateCard(r) {
  const a = r.affiliate, head = '<div class="card aff-card"><h3>Affiliate program</h3>';
  if (!a) return head + '<p class="muted small">Have an audience of pre-meds? Earn a share of what the people you refer pay StudyHertz. Applications are reviewed by hand.</p><div class="row"><button class="btn" data-act="affApply">Apply to be an affiliate</button><a class="btn ghost" href="/affiliates" target="_blank" rel="noopener">How it works</a></div></div>';
  if (a.status === 'pending') return head + '<p class="muted small">Your application is under review. You will see your link here once it is approved.</p></div>';
  if (a.status === 'rejected') return head + '<p class="muted small">Your application was not approved.</p><button class="btn" data-act="affApply">Apply again</button></div>';
  if (a.status === 'suspended') return head + '<p class="muted small">Your affiliate account is paused. Contact support@studyhertz.com.</p></div>';
  const st = r.stats || {}, c = a.connect;
  const tile = (v, l) => '<div class="stat"><b>' + v + '</b><span class="muted small">' + l + '</span></div>';
  return head + '<p class="muted small">You earn ' + a.rate + '% of what each customer you refer pays for their first ' + a.months + ' months. Links work for ' + r.cookieDays + ' days and the last click wins. Commissions are held for ' + r.holdDays + ' days, then paid monthly once you have at least ' + usd(r.minPayout) + '.</p>'
    + '<div class="row ref-row"><input id="affLink" readonly value="' + esc(r.link) + '" aria-label="Your affiliate link"><button class="btn primary" data-act="affCopy">Copy link</button></div>'
    + '<div class="aff-stats">' + tile(st.clicks || 0, 'Clicks') + tile(st.signups || 0, 'Sign-ups') + tile(st.paying || 0, 'Paying customers') + tile(usd(st.earned), 'Earned') + tile(usd(st.pending), 'Pending') + tile(usd(st.payable), 'Ready to pay') + tile(usd(st.paid), 'Paid out') + '</div>'
    + '<div class="row mt">' + (c.ready ? '<span class="muted small">Payouts are set up.</span>' : c.available ? '<button class="btn" data-act="affConnect">' + (c.started ? 'Finish payout setup' : 'Set up payouts') + '</button>' : '<span class="muted small">Payout setup will open soon. Your commissions keep accruing.</span>') + '</div></div>';
}
async function adminAffiliates() {
  const r = await api('/api/admin/affiliates').catch(() => null); if (!r) return '';
  const row = a => '<div class="subj-row aff-adm" data-id="' + a.id + '"><div class="grow"><b>' + esc(a.name) + '</b> <small class="muted">' + esc(a.status) + (a.code ? ' · ' + esc(a.code) : '') + ' · ' + esc(a.username || '?') + ' · ' + esc(a.email) + '</small>'
    + '<div class="muted small">' + esc(a.website) + ' · ' + esc(a.audience).slice(0, 200) + '</div>'
    + '<div class="muted small">clicks ' + a.stats.clicks + ' · sign-ups ' + a.stats.signups + ' · paying ' + a.stats.paying + ' · earned ' + usd(a.stats.earned) + ' · pending ' + usd(a.stats.pending) + ' · payable ' + usd(a.stats.payable) + ' · paid ' + usd(a.stats.paid) + (a.connect_account ? ' · Connect ' + esc(a.connect_mode) + (a.payouts_enabled ? ' ready' : ' incomplete') : '') + '</div></div>'
    + '<label class="small">% <input type="number" min="0" max="90" step="0.5" value="' + a.rate + '" data-f="rate" style="width:70px"></label><label class="small">months <input type="number" min="1" max="120" value="' + a.months + '" data-f="months" style="width:70px"></label>'
    + '<button class="btn" data-act="affAdm" data-s="">Save</button>' + (a.status !== 'approved' ? '<button class="btn primary" data-act="affAdm" data-s="approved">Approve</button>' : '<button class="btn" data-act="affAdm" data-s="suspended">Suspend</button>') + (a.status === 'pending' ? '<button class="btn" data-act="affAdm" data-s="rejected">Reject</button>' : '') + '</div>';
  return '<div class="card"><h3>Affiliates</h3><p class="muted small">Payouts: ' + (r.payoutsMode === 'test' ? 'Stripe TEST mode' : r.payoutsMode === 'live' ? 'LIVE' : 'off (no Connect key)') + '. Live payouts need AFFILIATE_PAYOUTS_LIVE=1.</p>'
    + '<div class="list">' + (r.affiliates.map(row).join('') || '<p class="muted small">No applications yet.</p>') + '</div>' + (r.payoutsMode === 'test' ? '<button class="btn mt" data-act="affPayTest">Run test payouts now</button>' : '') + '</div>';
}
ACT.affAdm = async b => { const w = b.closest('.aff-adm'), body = { rate: +w.querySelector('[data-f=rate]').value, months: +w.querySelector('[data-f=months]').value }; if (b.dataset.s) body.status = b.dataset.s;
  await api('/api/admin/affiliates/' + w.dataset.id, 'POST', body); toast('Affiliate updated'); render(); };
ACT.affPayTest = async () => { const r = await api('/api/admin/affiliates/payouts', 'POST', {}); toast(r.skipped || ('Test payouts: ' + r.payouts.length)); render(); };
ACT.affCopy = async () => { const i = $('affLink'); try { await navigator.clipboard.writeText(i.value); } catch { i.select(); document.execCommand('copy'); } toast('Affiliate link copied'); };
ACT.affApply = () => dialog(`<h3>Apply to the affiliate program</h3><label>Name</label><input name="name" required maxlength="80" autocomplete="name"><label>Email</label><input name="email" type="email" required maxlength="200" autocomplete="email">
  <label>Website or channel</label><input name="website" required maxlength="300" placeholder="https://youtube.com/@yourchannel"><label>Audience</label><textarea name="audience" required maxlength="1000" rows="3" placeholder="Who follows you, and how many?"></textarea>
  <p class="muted small">You cannot earn commission on your own account. Affiliate terms are added to the Terms of Service before payouts start.</p><div class="row"><button class="btn" value="cancel" formnovalidate>Cancel</button><button class="btn primary" value="save">Apply</button></div>`,
  async (v, f) => { await api('/api/affiliates/apply', 'POST', { name: f.name.value, email: f.email.value, website: f.website.value, audience: f.audience.value }); track('affiliate_apply'); toast('Application sent'); render(); });
ACT.affConnect = async b => { b.disabled = true; try { const r = await api('/api/affiliates/connect', 'POST', {}); track('affiliate_connect_start', { mode: r.mode }); location.href = r.url; } catch (e) { b.disabled = false; toast(e.message); } };
function referralCard(rf) {
  return `<div class="card ref-card"><h3>Give a friend a free month, get one yourself</h3><p class="muted small">Friends who sign up with your link get a ${rf.days + 30}-day free trial instead of 30. When they log their first study session, you get ${rf.days} free days.</p>
    <div class="row ref-row"><input id="refLink" readonly value="${esc(rf.link)}" aria-label="Your referral link"><button class="btn primary" data-act="refCopy">Copy link</button></div>
    <p class="muted small">Your code: <b>${esc(rf.code)}</b> &middot; Friends joined: ${rf.invited} &middot; Free months earned: ${rf.credits} of ${rf.cap}${rf.pendingStripe ? ' &middot; ' + rf.pendingStripe + ' waiting to be applied to your subscription' : ''}</p></div>`;
}
ACT.refCopy = async () => { const i = $('refLink'); try { await navigator.clipboard.writeText(i.value); } catch { i.select(); document.execCommand('copy'); } toast('Referral link copied'); track('referral_link_copied', { method: 'button' }); };
async function refRewards() { const r = await api('/api/referral').catch(() => null); if (!r || !r.unseen) return;
  track('referral_reward', { value: r.unseen * r.days, credits: r.unseen }); toast(r.unseen === 1 ? 'A friend you invited logged their first session. You earned ' + r.days + ' free days.' : r.unseen + ' friends you invited started studying. You earned free days.');
  await api('/api/referral/seen', 'POST').catch(() => {}); const me = await api('/api/me').catch(() => null); if (me && me.billing) { BILL = me.billing; billBar(); } }
function tabTitleCard() {
  const p = tabTitlePrefs(S.settings && S.settings.tabTitle);
  const row = (id, key, label, hint) => `<div class="appr-field"><label for="${id}">${label}</label><label class="switch"><input type="checkbox" id="${id}" data-chg="tabTitle" data-k="${key}"${p[key] ? ' checked' : ''}> ${hint}</label></div>`;
  return `<div class="card" id="tabTitleSet"><h3>Tab title</h3><p class="muted small">Choose what the browser tab shows. Today’s total is this day’s study time as hours and minutes, and it counts a running timer.</p><div class="tt-grid">${row('ttTimer', 'timer', 'Running session timer', 'Show the live clock')}${row('ttToday', 'today', 'Today’s total', 'Show H:MM for today')}${row('ttSubject', 'subject', 'Current subject', 'Show the subject name')}${row('ttBrand', 'brand', 'App name', 'Show StudyHertz')}</div></div>`;
}
VIEWS.set = async () => {
  const s = S.settings, g = s.goals, pm = s.pomodoro, md = s.medals, my = await api('/api/reports').catch(() => []), th = SHTheme.pref(), rf = await api('/api/referral').catch(() => null);
  const af = await api('/api/affiliates/me').catch(() => null);
  return `${rf ? referralCard(rf) : ''}${af ? affiliateCard(af) : ''}<div class="card"><h3>Time zone</h3><p class="muted small">Days, streaks, goals, the calendar and charts follow this zone.</p><div class="row wrap gap"><select id="sTz" aria-label="Time zone" style="max-width:320px">${tzOpts(utz())}</select><button class="btn primary" data-act="saveTz">Save</button>${TZ.guess() && TZ.guess() !== utz() ? `<button class="btn" data-act="saveTz" data-z="${TZ.guess()}">Use this device (${esc(TZ.guess().replace(/_/g, ' '))})</button>` : ''}</div></div><div class="card"><h3>Language</h3><div class="row wrap gap">${window.SHI18N ? SHI18N.picker('sLang') : ''}<span class="muted small">Terms and Privacy are in English only.</span></div></div><div class="card"><h3>Appearance</h3><div class="appr-grid"><div class="appr-field"><label id="apprThemeLbl">Theme</label><div class="tabs" role="group" aria-labelledby="apprThemeLbl"><button data-act="theme" data-t="dark" class="${th === 'dark' ? 'on' : ''}">Dark</button><button data-act="theme" data-t="light" class="${th === 'light' ? 'on' : ''}">Light</button><button data-act="theme" data-t="system" class="${th === 'system' ? 'on' : ''}" title="Follow your device's light/dark setting">System</button></div></div><div class="appr-field"><label id="apprSizeLbl">Session card size</label><div class="tabs" id="sNowSize" role="group" aria-labelledby="apprSizeLbl">${[['s', 'Small'], ['m', 'Medium'], ['l', 'Large']].map(([v, n]) => `<button data-act="nowSize" data-v="${v}" class="${nowSize() === v ? 'on' : ''}">${n}</button>`).join('')}</div></div><div class="appr-field appr-accent"><label id="apprAccLbl">Accent color <span class="muted small">${s.accent ? '(manual override)' : '(follows selected subject)'}</span></label><div class="appr-accent-row" role="group" aria-labelledby="apprAccLbl"><span class="acc-row">${ACCENTS.map(([c, n]) => `<button type="button" class="acc-sw" data-act="accSw" data-c="${c}" style="--sw:${c}" aria-label="${n}" title="${n}" aria-pressed="${(s.accent || '').toLowerCase() === c}"></button>`).join('')}<input type="color" id="sAccent" class="acc-custom" aria-label="Custom accent color" value="${s.accent || color(sel) || '#6c8cff'}"></span><span class="acc-actions"><button class="btn" data-act="saveAccent">Override</button>${s.accent ? '<button class="btn" data-act="resetAccent">Use subject color</button>' : ''}</span></div></div></div>${t3dQualityRow()}</div>${bgSettingsCard()}
  ${tabTitleCard()}
  <div class="card"><h3>Goals</h3><div class="grid3"><div><label for="gD">Daily</label>${Dur.fields({ id: 'gD', label: 'Daily', minutes: g.dailyMin, maxMin: 1440 })}</div><div><label for="gWE">Weekend daily (blank = same)</label>${Dur.fields({ id: 'gWE', label: 'Weekend daily', minutes: g.weekendDailyMin, blank: true, maxMin: 1440 })}</div>
    <div><label for="gW">Weekly</label>${Dur.fields({ id: 'gW', label: 'Weekly', minutes: g.weeklyMin, maxMin: 1000000 })}</div><div><label for="gM">Monthly</label>${Dur.fields({ id: 'gM', label: 'Monthly', minutes: g.monthlyMin, maxMin: 1000000 })}</div><div><label for="gT">Term / prep total</label>${Dur.fields({ id: 'gT', label: 'Term / prep total', minutes: g.termMin, maxMin: 1000000 })}</div><div id="dayStartField"><label for="gDS">Day starts at (night owls)</label>${Dur.fields({ id: 'gDS', label: 'Day starts at', minutes: (+s.dayStartHour || 0) * 60 + (+s.dayStartMinute || 0), maxMin: 6 * 60 + 59 })}</div></div>
    <div class="grid3"><div><label>Term name</label><input id="tN" value="${esc(s.term.name)}" placeholder="${esc(tplOf().exam)} prep"></div><div><label>Term start</label><input type="date" id="tS" value="${s.term.start}"></div><div><label>Term end / test day</label><input type="date" id="tE" value="${s.term.end}"></div></div>
    <div class="row"><span class="sp"></span><button class="btn primary" data-act="saveGoals">Save goals</button></div></div>
  <div class="card"><h3>Study template</h3><p>Current template: <b>${esc(tplOf().name)}</b></p><p class="muted small">Switching sets that test's subjects and activities. Ones you have logged time on are kept, and past sessions never change.</p><div class="tpl-grid">${TEMPLATES.LIST.map(t => `<button class="chip ${t.id === tplOf().id ? 'on' : ''}" style="--c:var(--acc)" data-act="tplSwitch" data-t="${t.id}">${esc(t.name)}</button>`).join('')}</div></div>
  <div class="card"><h3>Subjects</h3>${S.subjects.map((n, i) => { const m = S.subjectMeta[n] || {}; return `<div class="subj-row subj-cfg" data-subj="${esc(n)}"><input type="color" class="subj-sw" value="${color(n)}" data-chg="subjColor" aria-describedby="scn-${esc(n)}"><span class="subj-nm"><span class="subj-nm-t">${esc(n)}</span><span class="sc-note muted small" id="scn-${esc(n)}" aria-live="polite"></span></span><div class="subj-side">${Dur.fields({ id: 'sg' + i, label: 'Weekly goal for ' + n, minutes: m.weeklyGoalMin || null, blank: true, placeholder: '0:00', chg: 'subjGoal', maxMin: 10080 })}<button class="icon" data-act="subjRename" title="Rename">✎</button><button class="icon" data-act="subjDel" title="Remove">✕</button></div></div>`; }).join('')}
    <div class="row"><input id="newSubj" placeholder="Add custom subject"><button class="btn" data-act="addSubj">Add</button></div></div>
  <div class="card"><h3>Activities (study types)</h3><div class="row wrap gap">${S.activities.map(a => `<span class="pill">${esc(a)} <button class="link" data-act="actRename" data-a="${esc(a)}" title="Rename">✎</button> <button class="link" data-act="actDel" data-a="${esc(a)}">✕</button></span>`).join('')}</div>
    <div class="row"><input id="newAct" placeholder="${isMcat() ? 'e.g. UWorld, Anki, AAMC section bank' : 'e.g. Q-bank, flashcards, timed section'}"><button class="btn" data-act="addAct">Add</button></div></div>
  <div class="card"><h3>Timer</h3><div class="grid3"><div><label for="pF">Focus</label>${Dur.fields({ id: 'pF', label: 'Focus', minutes: pm.focusMin, minMin: 1, maxMin: 240 })}</div><div><label for="pS">Short break</label>${Dur.fields({ id: 'pS', label: 'Short break', minutes: pm.shortMin, minMin: 1, maxMin: 60 })}</div><div><label for="pL">Long break</label>${Dur.fields({ id: 'pL', label: 'Long break', minutes: pm.longMin, minMin: 1, maxMin: 120 })}</div><div><label>Cycles before long break</label><input type="number" id="pC" value="${pm.cycles}"></div><div><label>Quick durations (min, or 1:30)</label><input id="qD" value="${s.quickDurations.join(', ')}"></div><div><label>&nbsp;</label><label class="switch"><input type="checkbox" id="pA" ${pm.autoStart ? 'checked' : ''}> Auto-start next focus</label></div></div>
    <div class="row"><span class="sp"></span><button class="btn primary" data-act="saveTimer">Save timer</button></div></div>
  <div class="card"><h3>Medals</h3><div class="grid4">${MEDAL_ORDER.slice().reverse().map(m => `<div><label for="md_${m}"><span class="medal m-${m}"></span> ${m} / day</label>${Dur.fields({ id: 'md_' + m, label: m + ' per day', minutes: md[m], maxMin: 1440 })}</div>`).join('')}</div><div class="row"><span class="sp"></span><button class="btn primary" data-act="saveMedals">Save medals</button></div></div>
  <div class="card"><h3>Notifications &amp; reminders</h3>${achNotifRow()}<p class="muted small">${window.isSecureContext ? '' : 'Installing the app also needs HTTPS. '}Reminders fire while the app is open or installed.</p>
    <div class="row wrap gap"><button class="btn" data-act="notifPerm">${'Notification' in window && Notification.permission === 'granted' ? 'Notifications enabled ✓' : 'Enable notifications'}</button><span class="muted small">Remind me if I haven't studied by</span><input type="time" id="remT" value="${localStorage.remindAt || ''}" style="width:auto"><button class="btn" data-act="saveRem">Save</button></div></div>
  <div class="card"><h3>Report a bug</h3><p class="muted small">Goes to the admin for review. The current page and browser info are attached.</p>
    <input id="bgT" placeholder="Short title" maxlength="120"><textarea id="bgD" class="mt" placeholder="What happened? What did you expect?" maxlength="4000"></textarea><textarea id="bgS" class="mt" placeholder="Steps to reproduce (optional)" maxlength="4000"></textarea>
    <div class="row"><span class="sp"></span><button class="btn primary" data-act="bugSend">Submit report</button></div>
    ${my.length ? `<h3 class="mt">My reports</h3>${my.slice().reverse().map(r => `<div class="report"><b>${esc(r.title)}</b> <span class="pill ${esc(r.status)}">${esc(r.status)}</span>${r.adminNote ? `<div class="muted small">Admin: ${esc(r.adminNote)}</div>` : ''}</div>`).join('')}` : ''}</div>
  <div class="card"><h3>Account</h3><p class="muted small">Signed in as ${esc(ME.username)}${ME.admin ? ' (admin)' : ''}</p>
    <label for="sEmail">Email</label><input id="sEmail" type="email" autocomplete="email" autocapitalize="off" spellcheck="false" placeholder="you@example.com" maxlength="254" value="${esc(ME.email || '')}">${ME.email ? '' : '<p class="muted small">No email on file yet. Add one so you can recover your account.</p>'}
    ${ME.email && ME.hasPassword ? '<input id="sEmailPw" class="mt" type="password" placeholder="Current password (to change email)" autocomplete="current-password">' : ''}<div class="row"><button class="btn" data-act="saveEmail">Save email</button></div>
    <input id="pCur" type="password" placeholder="Current password" autocomplete="current-password"><input id="pNew" class="mt" type="password" placeholder="New password (8+ chars)" autocomplete="new-password">
    <div class="row"><button class="btn" data-act="changePw">Update password</button><span class="sp"></span><button class="btn" data-act="onboard">Show welcome tour</button></div></div>
  ${billingCard()}
  ${ME.admin ? await adminHTML() : ''}
  <div class="card danger-zone"><h3>Delete account</h3>${ME.admin ? '<p class="muted small">The admin account can\'t be deleted from here.</p>' : `<p class="muted small">Permanently deletes your account and all of your study data. An active subscription is canceled right away, with no refund, and lifetime access isn't refundable. This can't be undone, so export your data first if you want a copy.</p>
    <div class="row"><span class="sp"></span><button class="btn danger" data-act="delAcct">Delete account…</button></div>`}</div>`;
};
VIEWS.users = async () => { if (!ME.admin) return '<p class="muted">Admin only.</p>'; if (UI.usersBack && UI.usersHTML) return UI.usersHTML; return (UI.usersHTML = (await adminAffiliates()) + await usersView() + await usageView() + await logsView()); };
const usersView = async () => {
  const s = await api('/api/admin/stats'), sb = s.subscriptions, rng = [30, 60, 90].includes(UI.usrRange) ? UI.usrRange : 30;
  let tot = s.baseline || 0; const all = s.signups.map(([d, v]) => [d, v, tot += v]), ser = all.slice(-rng), n = ser.length;
  const start = n ? ser[0][2] - ser[0][1] : 0, end = n ? ser[n - 1][2] : 0, added = end - start, growth = start ? Math.round(added / start * 1000) / 10 + '%' : (added ? 'new' : '0%');
  const mxB = Math.max(1, ...ser.map(x => x[1])), mxT = Math.max(1, end), W = 700, H = 180, w = W / n, fd = d => new Date(d + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const bars = ser.map(([d, v, t], i) => '<rect x="' + (i * w + w * 0.15).toFixed(1) + '" y="' + (H - 4 - (v ? Math.max(2, v / mxB * (H * 0.55)) : 0)).toFixed(1) + '" width="' + (w * 0.7).toFixed(1) + '" height="' + (v ? Math.max(2, v / mxB * (H * 0.55)) : 0).toFixed(1) + '" fill="var(--acc)" opacity=".75"/>').join('');
  const hits = ser.map(([d, v, t], i) => '<rect x="' + (i * w).toFixed(1) + '" y="0" width="' + w.toFixed(1) + '" height="' + H + '" fill="transparent" rx="2"' + tip(fd(d) + ' \u00b7 ' + v + ' new \u00b7 ' + t + ' total users') + '/>').join('');
  const line = '<polyline vector-effect="non-scaling-stroke" fill="none" stroke="var(--ok)" stroke-width="2" points="' + ser.map(([, , t], i) => ((i + 0.5) * w).toFixed(1) + ',' + (H - 4 - t / mxT * (H - 14)).toFixed(1)).join(' ') + '"/>';
  const row = (l, v) => '<div class="subj-row"><span>' + l + '</span><b>' + v + '</b></div>';
  // plan mix: excludes the admin account; early free-for-life users are shown separately from comped
  const segs = [['Trial', sb.trialing, 'var(--acc)'], ['Subscribed \u00b7 monthly', sb.monthly, 'var(--ok)'], ['Subscribed \u00b7 yearly', sb.yearly, '#2f9e6e'], ['Lifetime', sb.lifetime || 0, '#1f7a52'], ['Subscribed \u00b7 other', sb.otherPaid, '#7bc8a4'], ['Comped', sb.comped, '#b07cf0'], ['Early users (free for life)', sb.legacy, '#e0a43a'], ['Trial ended', sb.expired, '#999'], ['Billing off', sb.billingOff, '#666']].filter(x => x[1] > 0);
  const base = segs.reduce((a, x) => a + x[1], 0), raw = segs.map(x => base ? x[1] / base * 100 : 0), pc = raw.map(Math.floor);
  raw.map((v, i) => [v - pc[i], i]).sort((a, b) => b[0] - a[0]).slice(0, base ? 100 - pc.reduce((a, b) => a + b, 0) : 0).forEach(([, i]) => pc[i]++);
  const subT = sb.monthly + sb.yearly + (sb.lifetime || 0) + sb.otherPaid, P = v => base ? Math.round(v / base * 1000) / 10 + '%' : '0%';
  const mix = base ? '<div style="display:flex;height:18px;border-radius:9px;overflow:hidden;margin:6px 0 12px">' + segs.map((x, i) => '<i style="flex:' + x[1] + ';background:' + x[2] + '"' + tip(x[0] + ' \u00b7 ' + x[1] + ' (' + pc[i] + '%)') + '></i>').join('') + '</div>'
    + segs.map((x, i) => '<div class="subj-row" style="gap:8px"><span style="min-width:0"><span class="dot" style="background:' + x[2] + '"></span> ' + esc(x[0]) + '</span><b>' + pc[i] + '% <small class="muted">' + x[1] + '</small></b></div>').join('')
    + '<p class="muted small">Groups: Trial ' + P(sb.trialing) + ' \u00b7 Subscribed ' + P(subT) + ' (' + sb.monthly + ' monthly, ' + sb.yearly + ' yearly, ' + (sb.lifetime || 0) + ' lifetime) \u00b7 Comped incl. early users ' + P(sb.comped + sb.legacy) + '. Of ' + base + ' users; excludes admin.</p>' : '<p class="muted small">No non-admin users yet.</p>';
  return statCards([[s.total, 'Total users'], [s.newToday, 'New today'], [s.new7, 'New, 7 days'], [s.new30, 'New, 30 days']])
    + statCards([[s.activeStudy.d1, 'Studied, 24 h'], [s.activeStudy.d7, 'Studied, 7 days'], [s.activeStudy.d30, 'Studied, 30 days'], [s.signedIn, 'Signed in now']])
    + '<div class="card"><div class="row" style="margin:0 0 8px;flex-wrap:wrap;gap:6px"><h3 style="margin:0">Users per day</h3><span class="sp"></span>' + [30, 60, 90].map(r => '<button class="btn small' + (r === rng ? ' primary' : '') + '" data-act="usrRange" data-r="' + r + '">' + r + 'd</button>').join(' ') + '</div>'
    + '<div class="row muted small" style="margin:0 0 4px;gap:4px 12px;flex-wrap:wrap"><span><span class="dot" style="background:var(--acc)"></span> New signups (peak ' + mxB + '/day)</span><span><span class="dot" style="background:var(--ok)"></span> Total users (max ' + mxT + ')</span></div>'
    + '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" style="width:100%;height:180px;display:block;border-bottom:1px solid var(--line, rgba(128,128,128,.3))">' + bars + line + hits + '</svg>'
    + dayAxis(ser.map(x => x[0]))
    + '<div class="small" style="display:flex;flex-wrap:wrap;gap:4px 14px;margin-top:8px"><span><b>+' + added + '</b> new in the last ' + rng + ' days</span><span>' + start + ' \u2192 ' + end + ' total users</span><span>Growth <b>' + growth + '</b></span></div></div>'
    + '<div class="grid2"><div class="card"><h3>Plan mix</h3>' + mix + '</div>'
    + '<div class="card"><h3>Engagement</h3>' + row('Users who logged a session', s.studied) + row('Sessions logged', s.sessions) + row('Hours studied', s.studyHours) + row('Registration', s.registrationOpen ? 'open' : 'closed') + '<p class="muted small">Counts only. Updated ' + esc(new Date(s.generated).toLocaleString()) + '.</p></div></div>'; };
// ---- admin chart x axis: a tick per day, labels fitted to the measured width (first/last + month changes always) ----
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const tickAxis = items => { const n = items.length; if (!n) return ''; let h = '<div class="dax" aria-hidden="true">';
  items.forEach(([lab, pr, mj], i) => { const x = ((i + 0.5) / n * 100).toFixed(3); pr = i === 0 || i === n - 1 ? 3 : pr;
    h += '<i class="' + (mj ? 'mj' : '') + '" style="left:' + x + '%"></i><span data-i="' + i + '" data-p="' + pr + '" class="' + (i === 0 ? 'f' : i === n - 1 ? 'l' : '') + '" style="left:' + x + '%">' + esc(lab) + '</span>'; });
  return h + '</div>'; };
const dayAxis = keys => tickAxis(keys.map((k, i) => { const [, m, d] = k.split('-').map(Number), mc = i > 0 && keys[i - 1].slice(0, 7) !== k.slice(0, 7), pr = i === 0 || i === keys.length - 1 ? 3 : mc ? 2 : 0; return [pr ? MON[m - 1] + ' ' + d : m + '/' + d, pr, mc]; }));
const PTKF = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' });
const ptKeyC = t => { const p = Object.fromEntries(PTKF.formatToParts(new Date(t)).map(x => [x.type, x.value])); return p.year + '-' + p.month + '-' + p.day + 'T' + p.hour; };
// Deploy overlay for admin time charts: a line at each deploy's completion, shaded downtime (boot -> live) when known, hover details.
const depMarks = (x0, x1, W, H) => (UI.deploys || []).map(dp => { const t = Date.parse(dp.t); if (!(t >= x0 && t <= x1)) return ''; const X = ((t - x0) / (x1 - x0) * W).toFixed(2);
  const f = v => v ? new Date(v).toLocaleString('en-US', { timeZone: 'America/Los_Angeles', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit' }) + ' PT' : '\u2014';
  const lab = 'Deploy ' + (dp.commit || '?') + (dp.msg ? ' \u00b7 ' + dp.msg.slice(0, 90) : '') + ' \u00b7 ' + (dp.id || 'boot record') + ' \u00b7 started ' + f(dp.start) + ' \u00b7 finished ' + f(dp.finish) + (dp.boot ? ' \u00b7 server booted ' + f(dp.boot) : '') + ' \u00b7 ' + (dp.status || '');
  const b = Date.parse(dp.boot), sh = b && b < t && b >= x0 ? '<rect x="' + ((b - x0) / (x1 - x0) * W).toFixed(2) + '" y="0" width="' + Math.max(1, (t - b) / (x1 - x0) * W).toFixed(2) + '" height="' + H + '" fill="rgba(112,72,232,.2)" pointer-events="none"/>' : '';
  return sh + '<line class="dep-mark" x1="' + X + '" x2="' + X + '" y1="0" y2="' + H + '" stroke="#7048e8" stroke-width="1.5" stroke-dasharray="3 2" vector-effect="non-scaling-stroke" pointer-events="none"/><rect x="' + (+X - 3).toFixed(2) + '" y="0" width="6" height="' + H + '" fill="transparent"' + tip(lab, false) + '/>'; }).join('');
const hr12 = h => (h % 12 || 12) + (h < 12 ? 'a' : 'p');
const hourAxis = ds => tickAxis(ds.map((d, i) => { const mid = d.getHours() === 0, edge = i === 0 || i === ds.length - 1; return [edge ? MON[d.getMonth()] + ' ' + d.getDate() + ' ' + hr12(d.getHours()) : mid ? MON[d.getMonth()] + ' ' + d.getDate() : hr12(d.getHours()), mid ? 2 : 0, mid]; }));
function fitAxes(root = document) { for (const ax of root.querySelectorAll('.dax')) { const W = ax.clientWidth; if (!W) continue; const L = [...ax.querySelectorAll('span')], n = L.length, gap = 8, taken = [];
  L.forEach(e => e.style.visibility = 'visible'); const ext = e => { const i = +e.dataset.i, w = e.offsetWidth, c = (i + 0.5) / n * W; return e.classList.contains('f') ? [Math.min(c, 0), Math.min(c, 0) + w] : e.classList.contains('l') ? [Math.max(c, W) - w, Math.max(c, W)] : [c - w / 2, c + w / 2]; };
  const tryAdd = e => { const [a, b] = ext(e); if (taken.some(([x, y]) => a < y + gap && b > x - gap)) return false; taken.push([a, b]); return true; };
  const ord = [...L.filter(e => e.dataset.p === '3'), ...L.filter(e => e.dataset.p === '2')], avg = Math.max(1, ...L.map(e => e.offsetWidth)), step = Math.max(1, Math.ceil((avg + gap) / (W / n)));
  for (let i = n - 1; i >= 0; i -= step) if (L[i].dataset.p === '0') ord.push(L[i]);
  const keep = new Set(ord.filter(tryAdd)); L.forEach(e => e.style.visibility = keep.has(e) ? 'visible' : 'hidden'); } }
window.addEventListener('resize', () => { clearTimeout(fitAxes.t); fitAxes.t = setTimeout(() => fitAxes(), 120); });
// ---- admin request logs (English-only, admin-only) ----
const LOGPS = [25, 50, 100, 200, 500];
const LOGR = { '24h': 24, '48h': 48, '7d': 168, '14d': 336, '30d': 720, '90d': 2160, 'All': 0 };
const logsView = async () => {
  const F = UI.logF ||= { range: '48h', status: '', path: '', ip: '', uid: '', method: '', from: '', to: '', suspicious: false };
  // Server-side paging over the full history. Any filter/search change goes back to page 1; pages > 1 stay pinned to the
  // moment page 1 was loaded so new traffic doesn't shift rows between pages (the "new events" pill unpins).
  const fkey = JSON.stringify(F); if (UI.logKey !== fkey) { UI.logKey = fkey; UI.logPage = 1; }
  const PS = LOGPS.includes(UI.logPS) ? UI.logPS : (UI.logPS = 100), pg = Math.max(1, UI.logPage || 1), now = pg > 1 && UI.logAnchor ? UI.logAnchor : Date.now(); UI.logAnchor = now;
  const hrs = LOGR[F.range] ?? 48, from = F.from ? new Date(F.from) : hrs ? new Date(now - hrs * 36e5) : new Date('2026-01-01T00:00:00Z'), to = F.to ? new Date(F.to) : new Date(now);
  const qs = new URLSearchParams({ from: from.toISOString(), to: to.toISOString(), limit: String(PS), offset: String((pg - 1) * PS), pts: '5000' }); for (const k of ['status', 'path', 'ip', 'uid', 'method', 'q']) if (F[k]) qs.set(k, F[k]); if (F.suspicious) qs.set('suspicious', '1');
  const [d, LS] = await Promise.all([api('/api/admin/logs?' + qs), api('/api/admin/logs/stats')]), S = d.summary;
  if (pg > 1 && !d.events.length) { UI.logPage = Math.max(1, Math.ceil(d.total / PS)); return logsView(); } UI.logQS = String(qs); UI.logTotal = d.total; UI.deploys = LS.deploys || []; const _u = 0, row = (l, v) => '<div class="subj-row"><span>' + l + '</span><b>' + v + '</b></div>';
  const byDay = (+to - +from) > 15 * 864e5, first = byDay && d.oldest && !F.from && !hrs ? new Date(d.oldest) : from, t0 = new Date(first); t0.setUTCMinutes(0, 0, 0); if (byDay) t0.setUTCHours(0);
  const ds = []; for (let t = +t0; t <= +to; t += byDay ? 864e5 : 36e5) ds.push(new Date(t));
  const vals = ds.map(x => byDay ? S.days[x.toISOString().slice(0, 10)] || 0 : S.hours[x.toISOString().slice(0, 13)] || 0), mx = Math.max(1, ...vals), W = 700, H = 120, w = W / Math.max(1, ds.length);
  const chart = '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" style="width:100%;height:120px;display:block;border-bottom:1px solid var(--line, rgba(128,128,128,.3))">' + vals.map((v, i) => '<rect x="' + (i * w + w * .1).toFixed(1) + '" y="' + (H - (v ? Math.max(2, v / mx * (H - 8)) : 0)).toFixed(1) + '" width="' + Math.max(.5, w * .8).toFixed(1) + '" height="' + (v ? Math.max(2, v / mx * (H - 8)) : 0).toFixed(1) + '" fill="var(--acc)" opacity=".8"' + tip((byDay ? ds[i].toISOString().slice(0, 10) : ds[i].toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric' })) + ' \u00b7 ' + v + ' requests', false) + '/>').join('') + depMarks(+t0, +t0 + ds.length * (byDay ? 864e5 : 36e5), W, H) + '</svg>' + (byDay ? dayAxis(ds.map(x => x.toISOString().slice(0, 10))) : hourAxis(ds));
  // Response time per request (one dot each, log scale), over the same slots as the requests chart so the day/hour axis lines up.
  const P = d.points || [], step = byDay ? 864e5 : 36e5, x0 = +t0, x1 = x0 + ds.length * step, PH = 140, pms = P.filter(p => p.ms != null), pmx = Math.max(10, ...pms.map(p => p.ms)), ly = v => Math.log10(1 + v) / Math.log10(1 + pmx), yy = v => (PH - 4 - ly(v) * (PH - 12)).toFixed(1);
  const pcol = s => s >= 500 || !s ? '#e03131' : s >= 400 ? '#e8590c' : s >= 300 ? '#1c7ed6' : '#2f9e44', grid = [1, 10, 100, 1000, 10000, 60000].filter(v => v <= pmx);
  const msChart = '<div class="card"><h3>Response time <small class="muted">ms per request · ' + pms.length + (d.sampled ? ' sampled (slowest kept) of ' + d.total : ' requests') + ' · log scale</small></h3><div class="row muted small" style="gap:4px 12px;flex-wrap:wrap;margin:0 0 6px">' + [['2xx', '#2f9e44'], ['3xx', '#1c7ed6'], ['4xx', '#e8590c'], ['5xx / exception', '#e03131']].map(([l, c]) => '<span><span class="dot" style="background:' + c + '"></span> ' + l + '</span>').join('') + '</div>'
    + (pms.length ? '<div style="position:relative"><svg id="msChart" viewBox="0 0 ' + W + ' ' + PH + '" preserveAspectRatio="none" style="width:100%;height:' + PH + 'px;display:block;border-bottom:1px solid var(--line, rgba(128,128,128,.3))">' + grid.map(v => '<line x1="0" x2="' + W + '" y1="' + yy(v) + '" y2="' + yy(v) + '" stroke="rgba(128,128,128,.18)" vector-effect="non-scaling-stroke"/>').join('')
      + pms.map(p => { const x = Math.min(W - 1, Math.max(1, (Date.parse(p.t) - x0) / (x1 - x0) * W)); const X = x.toFixed(1), Y = yy(p.ms); return '<line x1="' + X + '" x2="' + X + '" y1="' + Y + '" y2="' + Y + '" stroke="' + pcol(p.status) + '" stroke-opacity=".75" stroke-width="5" stroke-linecap="round" vector-effect="non-scaling-stroke"' + tip(new Date(p.t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit' }) + ' · ' + (p.status || 'exc') + ' · ' + p.path + ' · ' + p.ms + ' ms', false) + '/>'; }).join('') + depMarks(x0, x1, W, PH) + '</svg>'
      + grid.map(v => '<small class="muted" style="position:absolute;left:2px;top:' + (+yy(v) / PH * 100).toFixed(1) + '%;transform:translateY(-100%);font-size:10px;pointer-events:none">' + (v >= 1000 ? v / 1000 + 's' : v + 'ms') + '</small>').join('') + '</div>' + (byDay ? dayAxis(ds.map(x => x.toISOString().slice(0, 10))) : hourAxis(ds)) : '<p class="muted small">No timed requests in this range.</p>') + '</div>';
  const sel = (id, opts, v) => '<select id="' + id + '">' + opts.map(([k, l]) => '<option value="' + k + '"' + (k === v ? ' selected' : '') + '>' + l + '</option>').join('') + '</select>';
  const inp = (id, ph, v, t = 'text') => '<input id="' + id + '" type="' + t + '" placeholder="' + ph + '" value="' + esc(v || '') + '" style="max-width:190px">';
  const loc = x => x ? new Date(x.getTime() - x.getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : '';
  const filters = '<div class="row" id="logsTop" style="margin:0 0 8px;gap:6px;flex-wrap:wrap"><button class="btn primary small" data-act="logLive">\u25cf Live view</button>' + (F.uid ? '<span class="chip log-uchip">User: ' + esc(UI.logUser && UI.logUser.id === String(F.uid) ? UI.logUser.name : '#' + F.uid) + ' <button class="btn small" data-act="logUserClear" aria-label="Remove user filter">\u00d7</button></span>' : '') + '</div><div class="log-search"><input id="lfQ" type="search" placeholder="Search logs: path, IP, user, UA, request id, status, error, flag \u00b7 e.g. status:415 ip:1.2.3.4 path:/api/admin" value="' + esc(F.q || '') + '" autocomplete="off" spellcheck="false" aria-label="Search logs"></div><div class="row" style="flex-wrap:wrap;gap:6px;margin:0 0 10px">' + Object.keys(LOGR).map(r => '<button class="btn small' + (!F.from && F.range === r ? ' primary' : '') + '" data-act="logRange" data-r="' + r + '">' + r + '</button>').join('') + '</div>'
    + '<div class="row log-f" style="flex-wrap:wrap;gap:6px;margin:0 0 10px">' + sel('lfStatus', [['', 'Any status'], ['2xx', '2xx'], ['3xx', '3xx'], ['4xx', '4xx'], ['5xx', '5xx'], ['401', '401'], ['403', '403'], ['404', '404'], ['415', '415']], F.status)
    + sel('lfMethod', [['', 'Any method'], ['GET', 'GET'], ['POST', 'POST'], ['PUT', 'PUT'], ['DELETE', 'DELETE'], ['HEAD', 'HEAD']], F.method) + inp('lfPath', 'Path contains', F.path) + inp('lfIp', 'IP', F.ip) + inp('lfUid', 'User id', F.uid, 'number')
    + inp('lfFrom', 'From', F.from ? loc(new Date(F.from)) : '', 'datetime-local') + inp('lfTo', 'To', F.to ? loc(new Date(F.to)) : '', 'datetime-local')
    + '<label class="switch small"><input type="checkbox" id="lfSus"' + (F.suspicious ? ' checked' : '') + '> Suspicious only</label><button class="btn small primary" data-act="logApply">Apply</button><button class="btn small" data-act="logReset">Reset</button></div>';
  const st = S.status, stRow = ['2xx', '3xx', '4xx', '5xx', 'exception'].filter(k => st[k]).map(k => row(k, st[k])).join('') || '<p class="muted small">No requests.</p>';
  const tops = (a, act) => a.length ? a.map(([k, v]) => '<div class="subj-row"><span style="min-width:0;overflow:hidden;text-overflow:ellipsis"><a href="#" data-act="' + act + '" data-v="' + esc(k) + '">' + esc(k) + '</a></span><b>' + v + '</b></div>').join('') : '<p class="muted small">None.</p>';
  const fl = Object.entries(S.flagged).sort((a, b) => b[1] - a[1]), flRow = fl.length ? fl.map(([k, v]) => row(esc(k.replace(/_/g, ' ')), v)).join('') : '<p class="muted small">Nothing flagged.</p>';
  const terms = [...String(F.q || '').matchAll(/\w+:"([^"]*)"|\w+:(\S+)|"([^"]*)"|(\S+)/g)].map(m => (m[1] ?? m[2] ?? m[3] ?? m[4] ?? '').toLowerCase()).filter(Boolean);
  const hl = v => { const h = esc(v ?? ''); if (!terms.length || !h) return h; const re = new RegExp('(' + terms.map(t => esc(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'gi'); return h.split(/(&[a-z#0-9]+;)/i).map((x, i) => i % 2 ? x : x.replace(re, '<mark>$1</mark>')).join(''); };
  const cls = c => c >= 500 ? 'lst5' : c >= 400 ? 'lst4' : c >= 300 ? 'lst3' : 'lst2', ft = t => new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit' });
  const det = e => '<tr class="u-detail"><td colspan="8"><pre class="log-pre">' + hl(JSON.stringify(e, null, 2)) + '</pre></td></tr>';
  const tbl = d.events.length ? '<div style="overflow-x:auto"><table class="u-tbl log-tbl"><thead><tr><th>Time</th><th>Status</th><th>Method</th><th>Path</th><th>ms</th><th>User</th><th>IP</th><th>Flags / reason</th></tr></thead><tbody>'
    + d.events.map(e => '<tr class="u-row" data-act="logOpen" data-id="' + esc(e.id || e.t) + '" tabindex="0" style="cursor:pointer"><td>' + esc(ft(e.t)) + '</td><td><b class="' + cls(e.status || 500) + '">' + hl(e.status || 'exc') + '</b></td><td>' + hl(e.method || '') + '</td><td class="log-path">' + hl(e.path || e.where || '') + '</td><td>' + (e.ms ?? '') + '</td><td>' + hl(e.uid ?? '') + '</td><td>' + hl(e.ip || '') + '</td><td>' + (e.flags ? e.flags.map(f => '<span class="log-flag">' + hl(f) + '</span>').join(' ') + ' ' : '') + '<small class="muted">' + hl(e.err || '') + '</small></td></tr>').join('') + '</tbody></table></div>' : '<p class="muted small">No matching requests.</p>';
  const pages = Math.max(1, Math.ceil(d.total / PS)), lo = d.total ? d.offset + 1 : 0, hi = d.offset + d.events.length, nf = n => n.toLocaleString('en-US');
  const pnums = [...new Set([1, pages, pg - 2, pg - 1, pg, pg + 1, pg + 2].filter(n => n >= 1 && n <= pages))].sort((a, b) => a - b);
  const pbtn = (n, l, x = '') => '<button class="btn small' + x + '" data-act="logPg" data-p="' + n + '"' + (n < 1 || n > pages ? ' disabled' : '') + (n === pg && !l ? ' aria-current="page"' : '') + '>' + (l || n) + '</button>';
  const pager = (where) => '<nav class="log-pager" aria-label="Request pages (' + where + ')">' + pbtn(pg - 1, '\u2039 Prev', ' pg-nav') + '<span class="pg-nums">' + pnums.map((n, i) => (i && n - pnums[i - 1] > 1 ? '<span class="pg-gap">\u2026</span>' : '') + pbtn(n, '', (n === pg ? ' primary' : '') + (Math.abs(n - pg) > 1 && n !== 1 && n !== pages ? ' pg-far' : ''))).join('') + '</span>' + pbtn(pg + 1, 'Next \u203a', ' pg-nav')
    + '<span class="pg-info muted small">' + (d.total ? nf(lo) + '\u2013' + nf(hi) + ' of ' + nf(d.total) : '0 of 0') + ' \u00b7 page ' + nf(pg) + ' of ' + nf(pages) + '</span><span class="sp"></span><label class="muted small pg-size">Per page <select class="lfPS" aria-label="Requests per page">' + LOGPS.map(n => '<option value="' + n + '"' + (n === PS ? ' selected' : '') + '>' + n + '</option>').join('') + '</select></label></nav>';
  const D = d.disk, MB = b => (b / 1048576).toFixed(b < 1048576 * 10 ? 1 : 0) + ' MB';
  const diskCard = D ? '<div class="card' + (D.warn ? ' log-warn' : '') + '"><h3>Log storage</h3>' + (D.warn ? '<p><b>Warning:</b> the disk is ' + D.pct + '% full (warning at ' + D.warnPct + '%). Logs are never deleted automatically; download or move old log files, or grow the disk.</p>' : '')
    + '<div style="height:10px;border-radius:5px;background:rgba(128,128,128,.2);overflow:hidden;margin:4px 0 8px"><i style="display:block;height:100%;width:' + Math.min(100, D.pct) + '%;background:' + (D.warn ? '#e03131' : 'var(--acc)') + '"></i></div>'
    + row('Disk used', MB(D.usedBytes) + ' of ' + MB(D.totalBytes) + ' (' + D.pct + '%)') + row('Log files', D.files + ' \u00b7 ' + MB(D.logsBytes)) + '<p class="muted small">Every event is kept. Past days are gzipped; today is plain JSONL.</p></div>' : '';
  const L = LS.days, LR = UI.ltRange || '7d', LDN = { '3d': 3, '7d': 7, '14d': 14, '30d': 30 }[LR] || 0, LW = 700, LH = 120;
  const HM = Object.fromEntries(LS.hours || []), firstH = (LS.hours || [])[0], nowH = Math.floor(Date.now() / 36e5) * 36e5;
  const hStart = LDN ? nowH - (LDN * 24 - 1) * 36e5 : firstH ? Math.max(nowH - 90 * 864e5, Math.floor(Date.parse(firstH[0].slice(0, 10) + 'T00:00:00Z') / 36e5) * 36e5 - 864e5) : nowH;
  const HS = []; for (let t = hStart; t <= nowH; t += 36e5) { const k = ptKeyC(t); if (!HS.length || HS[HS.length - 1][0] !== k) HS.push([k, t, HM[k] || { requests: 0, e4xx: 0, e5xx: 0, flagged: 0 }]); }
  const HN = HS.length, hx0 = HS[0][1], hx1 = HS[HN - 1][1] + 36e5, hw = LW / HN, Hmx = Math.max(1, ...HS.map(x => x[2].requests)), DEP = UI.deploys || [];
  const nearDep = t => DEP.some(dp => { const x = Date.parse(dp.t); return x >= t - 6e5 && x <= t + 36e5 + 6e5; });
  const lchart = '<svg id="ltChart" viewBox="0 0 ' + LW + ' ' + LH + '" preserveAspectRatio="none" style="width:100%;height:' + LH + 'px;display:block;border-bottom:1px solid var(--line, rgba(128,128,128,.3))">'
    + HS.map(([k, t, v], i) => { const hh = v.requests ? Math.max(2, v.requests / Hmx * (LH - 10)) : 0, er = v.e4xx + v.e5xx, eh = er ? Math.max(2, hh * er / v.requests) : 0, nd = er && nearDep(t), X = (i * hw + hw * .08).toFixed(2), BW = Math.max(.4, hw * .84).toFixed(2);
      const lab = new Date(t).toLocaleString('en-US', { timeZone: 'America/Los_Angeles', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric' }) + ' PT \u00b7 ' + v.requests + ' requests \u00b7 ' + er + ' errors (' + v.e4xx + ' 4xx, ' + v.e5xx + ' 5xx)' + (v.flagged ? ' \u00b7 ' + v.flagged + ' flagged' : '') + (nd ? ' \u00b7 within 10 min of a deploy' : '');
      return (hh ? '<rect x="' + X + '" y="' + (LH - hh).toFixed(1) + '" width="' + BW + '" height="' + hh.toFixed(1) + '" fill="var(--acc)" opacity=".7"/>' : '') + (eh ? '<rect class="' + (nd ? 'lt-err-dep' : '') + '" x="' + X + '" y="' + (LH - eh).toFixed(1) + '" width="' + BW + '" height="' + eh.toFixed(1) + '" fill="' + (nd ? '#e03131' : '#e8590c') + '"' + (nd ? ' stroke="#a51111" stroke-width="1.5" vector-effect="non-scaling-stroke"' : '') + '/>' : '')
        + '<rect x="' + (i * hw).toFixed(2) + '" y="0" width="' + hw.toFixed(2) + '" height="' + LH + '" fill="transparent"' + tip(lab, false) + '/>'; }).join('') + depMarks(hx0, hx1, LW, LH) + '</svg>'
    + tickAxis(HS.map(([k], i) => { const h = +k.slice(11), mid = h === 0; return [mid || i === 0 || i === HN - 1 ? MON[+k.slice(5, 7) - 1] + ' ' + +k.slice(8, 10) : hr12(h), mid ? 2 : 0, mid]; }));
  const ltBtns = ['3d', '7d', '14d', '30d', 'All'].map(r => '<button class="btn small' + (r === LR ? ' primary' : '') + '" data-act="ltRange" data-r="' + r + '">' + r + '</button>').join(' ');
  const depN = DEP.filter(dp => Date.parse(dp.t) >= hx0 && Date.parse(dp.t) <= hx1).length;
  const tot = L.reduce((a, [, v]) => ({ r: a.r + v.requests, e: a.e + v.e4xx + v.e5xx, f: a.f + v.flagged }), { r: 0, e: 0, f: 0 });
  const ltbl = '<details class="lt-days"' + (UI.ltOpen ? ' open' : '') + '><summary>Per day (Pacific) \u00b7 ' + L.length + ' days</summary><div style="overflow-x:auto;max-height:320px"><table class="u-tbl log-tbl"><thead><tr><th>Day</th><th>Requests</th><th>Error rate</th><th>4xx</th><th>5xx</th><th>p50 ms</th><th>p95 ms</th><th>Visitors (IPs)</th><th>Flagged</th></tr></thead><tbody>' + L.slice().reverse().map(([k, v]) => '<tr><td>' + k + '</td><td>' + v.requests + '</td><td>' + v.errorRate + '%</td><td>' + v.e4xx + '</td><td>' + v.e5xx + '</td><td>' + (v.p50 ?? '\u2014') + '</td><td>' + (v.p95 ?? '\u2014') + '</td><td>' + v.visitors + '</td><td>' + v.flagged + '</td></tr>').join('') + '</tbody></table></div></details>';
  const longCard = '<div class="card"><div class="row" style="margin:0 0 6px;flex-wrap:wrap;gap:6px"><h3 style="margin:0">Long-term stats <small class="muted">per hour, Pacific time</small></h3><span class="sp"></span>' + ltBtns + '</div><div class="row muted small" style="gap:4px 12px;flex-wrap:wrap;margin:0 0 6px"><span><span class="dot" style="background:var(--acc)"></span> Requests</span><span><span class="dot" style="background:#e8590c"></span> Errors (4xx+5xx)</span><span><span class="dot" style="background:#e03131;outline:1.5px solid #a51111"></span> Errors within 10 min of a deploy</span><span><span class="dot" style="background:#7048e8"></span> Deploy finished (' + depN + ')</span><span><span class="dot" style="background:rgba(112,72,232,.25)"></span> Downtime</span><span>' + tot.r + ' requests \u00b7 ' + (tot.r ? Math.round(tot.e / tot.r * 1000) / 10 : 0) + '% errors \u00b7 ' + tot.f + ' flagged since ' + esc(L[0][0]) + '</span></div>' + lchart + ltbl + '</div>';
  return '<h2 class="u-h">Logs</h2><div class="card"><h3>Requests per ' + (byDay ? 'day' : 'hour') + ' <small class="muted">' + d.total + ' matching</small></h3>' + filters + chart + '</div>' + msChart
    + '<div class="grid2"><div class="card"><h3>Status</h3>' + stRow + '<h3 class="mt">Flagged</h3>' + flRow + '</div><div class="card"><h3>Top IPs</h3>' + tops(S.topIps, 'logIp') + '<h3 class="mt">Top 4xx paths</h3>' + tops(S.top4xx, 'logPath') + '</div></div>'
    + '<div class="card" id="logReq"><div class="row" style="margin:0 0 8px"><h3 style="margin:0">Requests <small class="muted">newest first \u00b7 ' + nf(d.total) + ' total \u00b7 tap a row for details</small></h3><span class="sp"></span><a class="btn small" id="logCsv" href="/api/admin/logs/export.csv?' + esc(UI.logQS.replace(/(^|&)(pts|limit|offset)=[^&]*/g, '') + '&range=' + encodeURIComponent(F.from || F.to ? 'custom' : F.range)) + '" download>Export CSV</a> <button id="logNew" class="btn small primary log-pill" data-act="logLoadNew" hidden>New events</button></div>' + pager('top') + tbl + (d.events.length > 10 ? pager('bottom') : '') + '<p class="muted small">' + d.buffered + ' recent events in memory; the full history is kept on disk and searched when needed. Bodies, cookies, passwords and tokens are never logged.</p></div>' + diskCard + longCard; };
AFTER.users = () => { fitAxes(); if (UI.logScroll) { UI.logScroll = false; UI.usersBack = false; requestAnimationFrame(() => $('logsTop')?.scrollIntoView({ block: 'start', behavior: 'smooth' })); } if (UI.usersBack) { UI.usersBack = false; const y = UI.usersScroll || 0; requestAnimationFrame(() => window.scrollTo(0, y)); } if (UI.logPgScroll) { UI.logPgScroll = false; requestAnimationFrame(() => $('logReq')?.scrollIntoView({ block: 'start' })); }
  document.querySelectorAll('.lfPS').forEach(s => s.onchange = () => { const n = +s.value; if (!LOGPS.includes(n)) return; UI.logPage = Math.floor(((UI.logPage || 1) - 1) * UI.logPS / n) + 1; UI.logPS = n; UI.usersHTML = null; UI.logPgScroll = true; render(); });
  logPoll(); const q = $('lfQ'); if (!q) return; if (UI.logFocus) { q.focus(); const n = q.value.length; q.setSelectionRange(n, n); UI.logFocus = false; }
  q.oninput = () => { clearTimeout(UI.logT); UI.logT = setTimeout(() => { UI.logF.q = q.value.trim(); UI.logOpen = null; UI.logFocus = true; render(); }, 350); }; };
// Live updates never re-render the list by themselves: we only count newer events and offer a pill to load them.
function logPoll() { clearInterval(UI.logPollT); UI.logPollT = setInterval(async () => { if (view !== 'users' || document.hidden || !UI.logQS) return clearInterval(UI.logPollT);
  try { const r = await api('/api/admin/logs?' + UI.logQS.replace(/(^|&)pts=\d+/, '').replace(/(^|&)offset=\d+/, '').replace(/(^|&)limit=\d+/, '$1limit=1').replace(/(^|&)to=[^&]*/, '')), n = r.total - (UI.logTotal || 0), pill = $('logNew');
    if (pill && n > 0) { pill.textContent = n + ' new event' + (n === 1 ? '' : 's') + ' \u2014 load'; pill.hidden = false; } } catch { /* ignore */ } }, 20000); }
ACT.logLoadNew = () => { UI.logPage = 1; UI.logAnchor = null; UI.usersHTML = null; render(); };
ACT.logPg = b => { const p = Math.floor(+b.dataset.p); if (!(p >= 1) || b.disabled) return; UI.logPage = p; UI.usersHTML = null; UI.logPgScroll = true; render(); };
ACT.logRange = b => { Object.assign(UI.logF, { range: b.dataset.r, from: '', to: '' }); render(); };
ACT.logApply = () => { const v = id => $(id).value.trim(); Object.assign(UI.logF, { status: v('lfStatus'), method: v('lfMethod'), path: v('lfPath'), ip: v('lfIp'), uid: v('lfUid'), from: v('lfFrom') ? new Date(v('lfFrom')).toISOString() : '', to: v('lfTo') ? new Date(v('lfTo')).toISOString() : '', suspicious: $('lfSus').checked }); render(); };
ACT.logReset = () => { UI.logF = null; UI.logOpen = null; render(); };
ACT.logIp = b => { UI.logF.ip = b.dataset.v; render(); };
ACT.logPath = b => { UI.logF.path = b.dataset.v; render(); };
ACT.logOpen = b => { const id = b.dataset.id; if (!/^[\w-]{1,40}$/.test(id)) return; UI.logFrom = view === 'loglive' ? 'live' : view === 'logev' ? UI.logFrom : 'users'; if (view !== 'logev') UI.usersScroll = window.scrollY; UI.logEv = id; history.pushState({ logev: id }, '', '#/admin/logs/' + id); go('logev'); };
ACT.logBack = () => { if (history.state && history.state.logev) history.back(); else logBack(); };
function logBack() { if (UI.logFrom === 'live') return go('loglive'); UI.usersBack = true; go('users'); }
window.addEventListener('popstate', () => { const m = /^#\/admin\/logs\/([\w-]{1,40})$/.exec(location.hash); if (m && ME && ME.admin) { UI.logEv = m[1]; go('logev'); } else if (location.hash === '#/admin/live' && ME && ME.admin) go('loglive'); else if (view === 'logev' || view === 'loglive') { UI.logFrom = 'users'; logBack(); } });
TITLES.logev = 'Log event';
VIEWS.logev = async () => { if (!ME.admin) return '<p class="muted">Admin only.</p>'; const id = UI.logEv; let r;
  try { r = await api('/api/admin/logs/' + encodeURIComponent(id)); } catch (e) { return '<div class="card"><button class="btn" data-act="logBack">&larr; Back to logs</button><p class="mt">Event ' + esc(id) + ' was not found.</p></div>'; }
  const e = r.event, row = (l, v) => '<div class="subj-row"><span>' + l + '</span><b style="min-width:0;overflow-wrap:anywhere;text-align:right">' + v + '</b></div>', ft = t => new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit' });
  const fields = Object.entries(e).filter(([k]) => k !== 'stack').map(([k, v]) => row(esc(k), k === 't' ? esc(ft(v)) + ' <small class="muted">' + esc(v) + '</small>' : k === 'flags' ? v.map(f => '<span class="log-flag">' + esc(f) + '</span>').join(' ') : esc(typeof v === 'object' ? JSON.stringify(v) : v ?? '\u2014'))).join('');
  const rel = r.related.length ? '<div style="overflow-x:auto"><table class="u-tbl log-tbl"><thead><tr><th>Time</th><th>Status</th><th>Method</th><th>Path</th><th>User</th><th>IP</th><th>Flags / reason</th></tr></thead><tbody>' + r.related.map(x => '<tr class="u-row" data-act="logOpen" data-id="' + esc(x.id || '') + '" tabindex="0" style="cursor:pointer"><td>' + esc(ft(x.t)) + '</td><td>' + esc(x.status ?? 'exc') + '</td><td>' + esc(x.method || '') + '</td><td class="log-path">' + esc(x.path || x.where || '') + '</td><td>' + esc(x.uid ?? '') + '</td><td>' + esc(x.ip || '') + '</td><td>' + (x.flags || []).map(f => '<span class="log-flag">' + esc(f) + '</span>').join(' ') + ' <small class="muted">' + esc(x.err || '') + '</small></td></tr>').join('') + '</tbody></table></div>' : '<p class="muted small">No other requests from this IP or user within 5 minutes.</p>';
  UI.logRaw = JSON.stringify(e, null, 2);
  return '<div class="row" style="margin:0 0 10px"><button class="btn" data-act="logBack">&larr; Back to logs</button><span class="sp"></span><small class="muted">#/admin/logs/' + esc(id) + '</small></div>'
    + '<div class="grid2"><div class="card"><h3>' + esc(e.method || e.kind || 'Event') + ' ' + esc(e.path || e.where || '') + '</h3>' + fields + '</div>'
    + '<div class="card"><h3>Flags</h3>' + ((e.flags || []).length ? e.flags.map(f => '<span class="log-flag">' + esc(f) + '</span>').join(' ') : '<p class="muted small">None.</p>') + (e.err ? '<h3 class="mt">Reason</h3><p>' + esc(e.err) + '</p>' : '')
    + (e.stack ? '<h3 class="mt">Stack trace</h3><pre class="log-pre">' + esc(e.stack) + '</pre>' : '') + '</div></div>'
    + '<div class="card"><h3>Same IP or user, \u00b15 minutes <small class="muted">' + r.related.length + '</small></h3>' + rel + '</div>'
    + '<div class="card"><div class="row" style="margin:0 0 8px"><h3 style="margin:0">Raw JSON</h3><span class="sp"></span><button class="btn small" data-act="logCopy">Copy</button></div><pre class="log-pre">' + esc(UI.logRaw) + '</pre></div>'; };
ACT.logCopy = async () => { try { await navigator.clipboard.writeText(UI.logRaw || ''); toast('Copied'); } catch { toast('Copy failed'); } };
AFTER.logev = () => {};
// ---- admin live request feed (Server-Sent Events from /api/admin/logs/stream) ----
TITLES.loglive = 'Live traffic';
ACT.logLive = () => { history.pushState({ live: 1 }, '', '#/admin/live'); go('loglive'); };
ACT.liveBack = () => { UI.logFrom = 'users'; if (history.state && history.state.live) history.back(); else logBack(); };
ACT.livePause = () => { const L = UI.live; L.paused = !L.paused; if (!L.paused) { L.events = [...L.queue.reverse(), ...L.events].slice(0, 500); L.queue = []; liveDraw(true); } liveStats(); };
ACT.liveMode = () => { UI.live.visits = !UI.live.visits; liveDraw(); liveStats(); };
const LIVE_ASSET = /\.(js|css|png|jpe?g|svg|ico|webp|webmanifest|json|txt|xml|map|woff2?)$/i;
const isVisit = e => e.method === 'GET' && !e.kind && !/^\/api\//.test(e.path || '') && !LIVE_ASSET.test((e.path || '').split('?')[0]) && (e.path || '') !== '/sw.js';
VIEWS.loglive = async () => { if (!ME.admin) return '<p class="muted">Admin only.</p>'; const L = UI.live ||= { events: [], queue: [], paused: false, visits: true, es: null, seen: new Set() };
  return '<div class="row" style="margin:0 0 10px;flex-wrap:wrap;gap:8px"><button class="btn" data-act="liveBack">&larr; Back to logs</button><span class="sp"></span><span id="liveConn" class="live-conn">connecting\u2026</span>'
    + '<button class="btn small" id="liveModeB" data-act="liveMode"></button><button class="btn small" id="livePauseB" data-act="livePause"></button></div>'
    + '<div class="grid2 live-kpis"><div class="card"><small class="muted">Active visitors (unique IPs, last 5 min)</small><div class="live-big" id="liveActive">0</div></div><div class="card"><small class="muted">Requests / min (last minute)</small><div class="live-big" id="liveRpm">0</div></div></div>'
    + '<div class="card"><div style="overflow-x:auto"><table class="u-tbl log-tbl"><thead><tr><th>Time (PT)</th><th>Status</th><th>Method</th><th>Path</th><th>ms</th><th>IP</th><th>Country</th><th>User</th><th>Flags</th></tr></thead><tbody id="liveRows"></tbody></table></div><p class="muted small" id="liveEmpty">Waiting for requests\u2026</p></div>'; };
const liveTime = t => new Date(t).toLocaleTimeString('en-US', { timeZone: 'America/Los_Angeles', hour: 'numeric', minute: '2-digit', second: '2-digit' });
const liveRow = (e, fresh) => '<tr class="u-row' + (fresh ? ' live-new' : '') + '" data-act="logOpen" data-id="' + esc(e.id || '') + '" tabindex="0" style="cursor:pointer"><td>' + esc(liveTime(e.t)) + '</td><td class="lst' + String(e.status || 5)[0] + '">' + esc(e.status ?? 'exc') + '</td><td>' + esc(e.method || e.kind || '') + '</td><td class="log-path">' + esc(e.path || e.where || '') + '</td><td>' + esc(e.ms ?? '') + '</td><td>' + esc(e.ip || '') + '</td><td>' + esc(e.cc || '\u2014') + '</td><td>' + esc(e.uid ?? '') + '</td><td>' + (e.flags || []).map(f => '<span class="log-flag">' + esc(f) + '</span>').join(' ') + '</td></tr>';
function liveDraw(fresh) { const L = UI.live, tb = $('liveRows'); if (!tb) return; const rows = L.events.filter(e => !L.visits || isVisit(e)); tb.innerHTML = rows.map(e => liveRow(e, false)).join(''); $('liveEmpty').hidden = rows.length > 0; }
function liveStats() { const L = UI.live; if (!$('liveActive')) return; const now = Date.now(), all = [...L.queue, ...L.events];
  $('liveActive').textContent = new Set(all.filter(e => isVisit(e) && now - Date.parse(e.t) < 5 * 60e3).map(e => e.ip)).size;
  $('liveRpm').textContent = all.filter(e => (!L.visits || isVisit(e)) && now - Date.parse(e.t) < 60e3).length;
  $('livePauseB').textContent = L.paused ? '\u25b6 Resume' + (L.queue.length ? ' (' + L.queue.length + ' new)' : '') : '\u275a\u275a Pause';
  $('liveModeB').textContent = L.visits ? 'Showing: page visits only' : 'Showing: all requests'; }
function liveAdd(e) { const L = UI.live; if (!e || (e.id && L.seen.has(e.id))) return; if (e.id) L.seen.add(e.id);
  if (L.paused) { L.queue.push(e); if (L.queue.length > 500) L.queue.shift(); return; }
  L.events.unshift(e); if (L.events.length > 500) L.events.length = 500;
  if (L.visits && !isVisit(e)) return; const tb = $('liveRows'); if (!tb) return; tb.insertAdjacentHTML('afterbegin', liveRow(e, true)); while (tb.rows.length > 500) tb.deleteRow(-1); $('liveEmpty').hidden = true; }
AFTER.loglive = () => { const L = UI.live; liveDraw(); liveStats(); if (L.es) L.es.close();
  const es = L.es = new EventSource('/api/admin/logs/stream'), conn = s => { const c = $('liveConn'); if (c) { c.textContent = s; c.classList.toggle('on', s === 'live'); } };
  es.onopen = () => conn('live'); es.onerror = () => conn('reconnecting\u2026');
  es.addEventListener('init', m => { try { const a = JSON.parse(m.data); for (const e of a.sort((x, y) => String(y.t).localeCompare(String(x.t)))) if (e.id && !L.seen.has(e.id)) { L.seen.add(e.id); L.events.push(e); } L.events.sort((x, y) => String(y.t).localeCompare(String(x.t))); L.events.length = Math.min(L.events.length, 500); liveDraw(); liveStats(); } catch { /* ignore */ } });
  es.onmessage = m => { if (view !== 'loglive') { es.close(); return; } try { liveAdd(JSON.parse(m.data)); liveStats(); } catch { /* ignore */ } };
  clearInterval(UI.liveT); UI.liveT = setInterval(() => { if (view !== 'loglive') return clearInterval(UI.liveT); liveStats(); }, 5000); };
// ---- admin usage metrics (English-only, admin-only) ----
const sparkSvg = (v, w = 90, h = 22) => { const mx = Math.max(1, ...v), bw = w / v.length; return '<svg class="u-spark" viewBox="0 0 ' + w + ' ' + h + '" width="' + w + '" height="' + h + '" aria-hidden="true">' + v.map((x, i) => '<rect x="' + (i * bw).toFixed(1) + '" y="' + (h - (x ? Math.max(1.5, x / mx * h) : 0)).toFixed(1) + '" width="' + Math.max(1, bw - 1).toFixed(1) + '" height="' + (x ? Math.max(1.5, x / mx * h) : 0).toFixed(1) + '" fill="var(--acc)"/>').join('') + '</svg>'; };
const ago = t => { if (!t) return '\u2014'; const m = (Date.now() - Date.parse(t)) / 6e4; return m < 60 ? Math.max(0, Math.round(m)) + 'm ago' : m < 1440 ? Math.round(m / 60) + 'h ago' : Math.round(m / 1440) + 'd ago'; };
const usageView = async () => {
  const d = await api('/api/admin/usage'), s = d.summary, row = (l, v) => '<div class="subj-row"><span>' + l + '</span><b>' + v + '</b></div>', P = v => v == null ? '\u2014' : v + '%';
  const R = x => x ? x.pct + '% <small class="muted">of ' + x.of + '</small>' : '<small class="muted">not enough data</small>';
  const W = 700, H = 120, n = s.daily.length, mx = Math.max(1, ...s.daily.map(x => x[1])), w = W / n, fd = k => new Date(k + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const chart = '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" style="width:100%;height:120px;display:block;border-bottom:1px solid var(--line, rgba(128,128,128,.3))">' + s.daily.map(([k, v], i) => '<rect x="' + (i * w + w * .15).toFixed(1) + '" y="' + (H - (v ? Math.max(2, v / mx * (H - 8)) : 0)).toFixed(1) + '" width="' + (w * .7).toFixed(1) + '" height="' + (v ? Math.max(2, v / mx * (H - 8)) : 0).toFixed(1) + '" fill="var(--ok)" opacity=".8"' + tip(fd(k) + ' \u00b7 ' + v + ' active') + '/>').join('') + '</svg>'
    + dayAxis(s.daily.map(x => x[0]));
  const coh = s.cohorts.length ? '<div style="overflow-x:auto"><table class="u-tbl"><thead><tr><th>Signup week</th><th>Users</th>' + [0, 1, 2, 3, 4].map(i => '<th>W' + i + '</th>').join('') + '</tr></thead><tbody>' + s.cohorts.map(c => '<tr><td>' + esc(fd(c.week)) + '</td><td>' + c.size + '</td>' + c.w.map(v => '<td' + (v == null ? ' class="muted"' : ' style="background:color-mix(in srgb, var(--acc) ' + Math.round(v * .6) + '%, transparent)"') + '>' + P(v) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>' : '<p class="muted small">No cohorts yet.</p>';
  const F = s.features, fp = v => v + ' <small class="muted">' + P(s.users ? Math.round(v / s.users * 1000) / 10 : 0) + '</small>';
  const open = UI.usrOpen, us = d.users.slice().sort((a, b) => (Date.parse(b.lastActive) || 0) - (Date.parse(a.lastActive) || 0));
  const detail = x => '<tr class="u-detail"><td colspan="11"><div class="grid2"><div>' + row('Signed up', esc(x.created ? new Date(x.created).toLocaleString() : '\u2014')) + row('Email', x.hasEmail ? 'on file' : 'none') + row('Source', esc(x.source || 'unknown')) + row('Landing page', esc(x.landing || '\u2014')) + row('Landing exam', esc(x.landingExam ? (TEMPLATES.get(x.landingExam) || {}).name || x.landingExam : '\u2014')) + (x.source === 'ChatGPT ad' || x.oaiConv ? row('ChatGPT Ads conversion', esc(x.oaiConv ? 'sent ' + new Date(x.oaiConv).toLocaleString() : x.adsOk ? 'not sent (reporting not configured or pending)' : 'not sent (no ad-cookie consent)')) : '') + row('Signup language', esc(x.signupLang || 'unknown')) + row('App language', esc(x.lang || 'default'))
    + row('Last active', esc(x.lastActive ? new Date(x.lastActive).toLocaleString() : '\u2014')) + row('Plan', esc(x.plan) + (x.trialEnd ? ' <small class="muted">ends ' + esc(new Date(x.trialEnd).toLocaleDateString()) + '</small>' : '')) + '</div><div>'
    + row('Hours, 7 / 30 days / all', x.hours7 + ' / ' + x.hours30 + ' / ' + x.hours) + row('Avg session', x.avgSessionMin + ' min') + row('Streak (current / best)', x.streak + ' / ' + x.bestStreak + ' d')
    + row('Top subjects', esc(x.topSubjects.map(t => t.name + ' ' + t.hours + 'h').join(', ') || '\u2014')) + row('Goals set / goal days met', x.goalsSet + ' / ' + x.goalDaysMet) + row('Trophies', x.trophies)
    + row('Features', esc(['timer ' + x.features.timer, 'manual ' + x.features.manual, 'exams ' + x.features.exams, x.features.settings ? 'settings' : '', x.features.lang ? 'lang ' + x.features.lang : ''].filter(Boolean).join(' \u00b7 '))) + '</div></div>'
    + '<div class="muted small">Daily minutes, last 30 days</div>' + sparkSvg(x.spark, 600, 50).replace('width="600" height="50"', 'preserveAspectRatio="none" style="width:100%;height:60px"') + dayAxis(s.daily.map(x => x[0])) + '</td></tr>';
  const srcN = {}, exN = {}; us.forEach(x => { const k = x.source || 'unknown'; srcN[k] = (srcN[k] || 0) + 1; const e = x.landingExam ? (TEMPLATES.get(x.landingExam) || {}).name || x.landingExam : 'no exam page'; exN[e] = (exN[e] || 0) + 1; });
  const tbl = '<div class="muted small" style="margin-bottom:6px">Email on file: <b>' + us.filter(x => x.hasEmail).length + ' / ' + us.length + '</b> \u00b7 Sources: ' + Object.entries(srcN).sort((p, q) => q[1] - p[1]).map(([k, n]) => esc(k) + ' <b>' + n + '</b>').join(' \u00b7 ') + '<br>By landing exam: ' + Object.entries(exN).sort((p, q) => q[1] - p[1]).map(([k, n]) => esc(k) + ' <b>' + n + '</b>').join(' \u00b7 ') + '</div><div style="overflow-x:auto"><table class="u-tbl"><thead><tr><th>User</th><th>Signed up</th><th>Source</th><th>Last active</th><th>Days 7/30</th><th>Sessions</th><th>Hours</th><th>7d / 30d</th><th>Streak</th><th>Plan</th><th>30 days</th></tr></thead><tbody>'
    + us.map(x => '<tr class="u-row" data-act="usrLogs" data-id="' + x.id + '" data-name="' + esc(x.username) + '" tabindex="0" style="cursor:pointer" title="Show this user\u2019s logs"><td>' + esc(x.username) + (x.hasEmail ? ' <small title="Email on file">\u2709\ufe0f</small>' : ' <small class="muted" title="No email on file">no email</small>') + ' <button class="btn small" data-act="usrOpen" data-id="' + x.id + '" aria-expanded="' + (open === x.id) + '">Details</button>' + (x.admin ? ' <small class="muted">admin</small>' : '') + '</td><td>' + esc(x.created ? new Date(x.created).toLocaleDateString() : '\u2014') + '</td><td>' + esc(x.source || '\u2014') + (x.landingExam ? ' <small class="muted" title="Landing exam page">\u00b7 ' + esc((TEMPLATES.get(x.landingExam) || {}).name || x.landingExam) + '</small>' : '') + '</td><td>' + ago(x.lastActive) + '</td><td>' + x.days7 + ' / ' + x.days30 + '</td><td>' + x.sessions + '</td><td>' + x.hours + '</td><td>' + x.hours7 + ' / ' + x.hours30 + '</td><td>' + x.streak + ' <small class="muted">(' + x.bestStreak + ')</small></td><td>' + esc(x.plan) + (x.trialDaysLeft != null && x.plan === 'trial' ? ' <small class="muted">' + x.trialDaysLeft + 'd</small>' : '') + '</td><td>' + sparkSvg(x.spark) + '</td></tr>' + (open === x.id ? detail(x) : '')).join('') + '</tbody></table></div>';
  return '<h2 class="u-h">Usage</h2>' + statCards([[s.dau, 'DAU'], [s.wau, 'WAU'], [s.mau, 'MAU'], [P(s.dauMau), 'Stickiness (DAU/MAU)']])
    + statCards([[P(s.wauMau), 'WAU/MAU'], [P(s.activationRate), 'Activated (1+ session)'], [s.avgHoursPerActive + 'h', 'Avg hours / active user, 30d'], [s.sessionsPerUser, 'Sessions per user']])
    + '<div class="card"><h3>Active users per day <small class="muted">last 30 days</small></h3>' + chart + '</div>'
    + '<div class="grid2"><div class="card"><h3>Retention</h3>' + row('Day 1', R(s.retention.d1)) + row('Day 7', R(s.retention.d7)) + row('Day 30', R(s.retention.d30)) + '<h3 class="mt">Weekly cohorts</h3>' + coh + '</div>'
    + '<div class="card"><h3>Study &amp; plans</h3>' + row('Total hours studied', s.totalHours) + row('Sessions logged', s.sessions) + row('Activated users', s.activated + ' of ' + s.users) + row('Trial', s.plans.trial) + row('Paid', s.plans.paid) + row('Trial ended', s.plans.ended) + row('Other (comped / early / off)', s.plans.other)
    + '<h3 class="mt">Feature use <small class="muted">users</small></h3>' + row('Timer', fp(F.timer)) + row('Manual sessions', fp(F.manual)) + row('Goals', fp(F.goals)) + row('Practice exams', fp(F.exams)) + row('Achievements earned', fp(F.trophies)) + row('Changed settings', fp(F.settings)) + row('Chose a language', fp(F.lang)) + '</div></div>'
    + '<div class="card"><h3>Users <small class="muted">tap a row for details</small></h3>' + tbl + '<p class="muted small">Excludes the admin from summary numbers. Active = studied or used the app that day. Updated ' + esc(new Date(d.generated).toLocaleString()) + '.</p></div>'; };
ACT.usrOpen = b => { const id = +b.dataset.id; UI.usrOpen = UI.usrOpen === id ? null : id; render(); };
ACT.usrLogs = b => { const id = String(+b.dataset.id); UI.logF ||= { range: '48h', status: '', path: '', ip: '', uid: '', method: '', from: '', to: '', suspicious: false };
  UI.logF.uid = id; UI.logUser = { id, name: b.dataset.name || '#' + id }; UI.logOpen = null; UI.usersHTML = null; UI.logScroll = true; render(); };
ACT.logUserClear = () => { if (UI.logF) UI.logF.uid = ''; UI.logUser = null; UI.usersHTML = null; render(); };
ACT.ltRange = b => { UI.ltRange = b.dataset.r; UI.ltOpen = !!document.querySelector('.lt-days[open]'); UI.usersHTML = null; render(); };
ACT.usrRange = b => { UI.usrRange = +b.dataset.r; render(); };
async function adminHTML() {
  const [cfg, users, reps] = await Promise.all([api('/api/admin/config'), api('/api/admin/users'), api('/api/admin/reports')]), f = UI.repFilter || 'pending';
  const list = reps.filter(r => f === 'all' || r.status === f).reverse();
  return `<div class="card"><h3>Admin</h3><label class="switch"><input type="checkbox" data-chg="openReg" ${cfg.openRegistration ? 'checked' : ''}> Allow new users to register</label>
    <div class="list mt">${users.map(u => `<div class="subj-row"><span>${esc(u.username)}${u.email ? '' : ' <small class="muted">no email</small>'}${u.admin ? ' <small class="muted">admin</small>' : ''}${u.billing ? ` <small class="muted">${u.billing.lifetime ? 'lifetime' : u.billing.subscribed ? 'subscribed' : u.billing.exempt === 'legacy' ? 'legacy' : u.billing.exempt === 'admin' ? '' : u.billing.readOnly ? 'trial ended' : u.billing.trialDaysLeft != null ? u.billing.trialDaysLeft + 'd trial' : ''}</small>` : ''}</span><span class="row" style="margin:0;gap:10px">${u.billing && !u.admin ? `<label class="switch small"><input type="checkbox" data-chg="comp" data-id="${u.id}" ${u.billing.comp ? 'checked' : ''}> Comp</label>` : ''}<small class="muted">${new Date(u.created).toLocaleDateString()}</small>${u.admin ? '' : `<button class="btn small danger" data-act="admDel" data-id="${u.id}" data-name="${esc(u.username)}">Delete</button>`}</span></div>`).join('')}</div></div>
  <div class="card"><div class="row wrap" style="margin:0 0 8px"><h3 class="grow" style="margin:0">Bug reports</h3><div class="tabs">${['pending', 'approved', 'rejected', 'all'].map(s => `<button data-act="repFilter" data-f="${s}" class="${f === s ? 'on' : ''}">${s}${s === 'all' ? '' : ' ' + reps.filter(r => r.status === s).length}</button>`).join('')}</div></div>
    <p class="muted small">Report text is user-submitted and untrusted. Approving only saves it to <code>mcat-tracker-reports/approved/</code> so the developer can read it on request. Nothing is changed automatically.</p>
    ${list.map(r => `<div class="report"><div class="row" style="margin:0"><b class="grow">#${r.id} ${esc(r.title)}</b><span class="pill ${esc(r.status)}">${esc(r.status)}</span></div>
      <div class="muted small">by ${esc(r.username)} · ${new Date(r.created).toLocaleString()} · ${esc(r.meta?.page)} · ${esc(String(r.meta?.userAgent || '').slice(0, 80))}</div>
      <p>${esc(r.description)}</p>${r.steps ? `<div class="muted small">Steps:</div><p>${esc(r.steps)}</p>` : ''}${r.adminNote ? `<div class="muted small">Note: ${esc(r.adminNote)}</div>` : ''}
      <div class="row"><button class="btn" data-act="repReview" data-id="${r.id}">Review / edit</button>${r.status !== 'approved' ? `<button class="btn primary" data-act="repSet" data-id="${r.id}" data-s="approved">Approve</button>` : ''}${r.status !== 'rejected' ? `<button class="btn danger" data-act="repSet" data-id="${r.id}" data-s="rejected">Reject</button>` : ''}</div></div>`).join('') || '<p class="muted small">No reports.</p>'}</div>`;
}
ACT.theme = b => { SHTheme.set(b.dataset.t); render(); };
ACT.accSw = async b => { $('sAccent').value = b.dataset.c; await api('/api/settings', 'POST', { accent: b.dataset.c }); await refresh(); };
ACT.saveAccent = async () => { await api('/api/settings', 'POST', { accent: $('sAccent').value }); await refresh(); };
ACT.resetAccent = async () => { await api('/api/settings', 'POST', { accent: '' }); await refresh(); };
const STD_SRC = s => /aamc/i.test(s) ? 'aamc' : /blueprint|next ?step/i.test(s) ? 'blueprint' : /uworld/i.test(s) ? 'uworld' : /kaplan/i.test(s) ? 'kaplan' : /princeton|tpr/i.test(s) ? 'princeton_review' : /altius/i.test(s) ? 'altius' : s ? 'other' : 'none';
const minRange = (n, lo, hi, label) => (n == null || n < lo || n > hi) ? label + ' must be from ' + Dur.short(lo) + ' to ' + Dur.short(hi) : '';
ACT.saveGoals = async () => { const day = Dur.readClock($('gDS')); track('goal_created', { goal_type: 'time' }); await api('/api/settings', 'POST', { goals: { dailyMin: Dur.read($('gD')) || 0, weekendDailyMin: Dur.read($('gWE')), weeklyMin: Dur.read($('gW')) || 0, monthlyMin: Dur.read($('gM')) || 0, termMin: Dur.read($('gT')) || 0 }, dayStartHour: day.hour, dayStartMinute: day.minute, term: { name: $('tN').value, start: $('tS').value, end: $('tE').value } }); toast('Goals saved'); refresh(); };
ACT.tabTitle = async b => {
  const key = b.dataset.k;
  if (!['timer', 'today', 'subject', 'brand'].includes(key)) return;
  const prev = tabTitlePrefs(S.settings.tabTitle);
  const prefs = { ...prev, [key]: !!b.checked };
  S.settings.tabTitle = prefs; syncTabTitle(Date.now(), true);
  try { await api('/api/settings', 'POST', { tabTitle: prefs }); }
  catch (e) { S.settings.tabTitle = prev; b.checked = !!prev[key]; syncTabTitle(Date.now(), true); toast(e.message); }
};
ACT.saveTimer = async () => { const focusMin = Dur.read($('pF')), shortMin = Dur.read($('pS')), longMin = Dur.read($('pL')); const err = minRange(focusMin, 1, 240, 'Focus') || minRange(shortMin, 1, 60, 'Short break') || minRange(longMin, 1, 120, 'Long break'); if (err) return toast(err);
  const quick = Dur.parseList($('qD').value); if ($('qD').value.trim() && !quick.length) return toast('Quick durations look like 25, 90 or 1:30'); if (quick.some(n => n < 1 || n > 600)) return toast('Each quick duration must be from 1 minute to 10 hours');
  await api('/api/settings', 'POST', { pomodoro: { focusMin, shortMin, longMin, cycles: +$('pC').value, autoStart: $('pA').checked }, quickDurations: quick }); toast('Timer saved'); refresh(); };
ACT.saveMedals = async () => { const medals = {}; for (const m of MEDAL_ORDER) { const n = Dur.read($('md_' + m)) || 0; if (n > 1440) return toast('Medals are capped at 24 hours'); medals[m] = n; } await api('/api/settings', 'POST', { medals }); toast('Medals saved'); refresh(); };
const subjOf = b => b.closest('[data-subj]').dataset.subj;
ACT.subjColor = async b => { const r = window.SubjectColor ? SubjectColor.clamp(b.value) : { color: b.value, adjusted: false }; b.value = r.color; const n = b.parentNode.querySelector('.sc-note');
  if (n) { n.textContent = r.adjusted ? 'Adjusted for readability' : ''; clearTimeout(n._t); if (r.adjusted) n._t = setTimeout(() => { if (n.isConnected) n.textContent = ''; }, 4000); }
  await api('/api/subjects', 'PUT', { name: subjOf(b), color: r.color }); await load(); if (r.adjusted) { const m = document.querySelector('.subj-row[data-subj="' + CSS.escape(subjOf(b)) + '"] .sc-note'); if (m) { m.textContent = 'Adjusted for readability'; setTimeout(() => { if (m.isConnected) m.textContent = ''; }, 4000); } } };
ACT.subjGoal = async b => { const n = Dur.read(b) || 0; if (n > 10080) return toast('Weekly subject goal is capped at 168 hours'); if (n > 0) track('goal_created', { goal_type: 'subject_weekly' }); await api('/api/subjects', 'PUT', { name: subjOf(b), weeklyGoalMin: n }); toast('Weekly subject goal saved'); await load(); };
ACT.subjRename = async b => { const n = subjOf(b), nn = prompt('Rename subject (past sessions are renamed too):', n); if (nn && nn.trim() && nn !== n) { await api('/api/subjects', 'PUT', { name: n, rename: nn.trim() }); if (sel === n) sel = nn.trim(); refresh(); } };
// Same slug as lib/analytics.js. Clears this device's copy of a removed subject's trophies (seen marks,
// the open case, a queued or showing unlock card, and a background notification) without a full reload.
function subjectAchPrefix(name) { const slug = String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'x'; return 'subject:' + slug + ':'; }
function dropSubjectTrophyClient(name) {
  const prefix = subjectAchPrefix(name);
  try { const seen = JSON.parse(localStorage.seenAch || '[]'); if (Array.isArray(seen)) localStorage.seenAch = JSON.stringify(seen.filter(id => !String(id).startsWith(prefix))); } catch { /* ignore */ }
  if (ACH && ACH.A && Array.isArray(ACH.A.personal)) ACH.A.personal = ACH.A.personal.filter(a => !(a.kind === 'subject' && a.key === name));
  if (ACH && ACH.seen) for (const id of [...ACH.seen]) if (String(id).startsWith(prefix)) ACH.seen.delete(id);
  for (let i = achQ.length - 1; i >= 0; i--) if (achQ[i] && ((achQ[i].kind === 'subject' && achQ[i].key === name) || String(achQ[i].id || '').startsWith(prefix))) achQ.splice(i, 1);
  for (const id of [...achQueued]) if (String(id).startsWith(prefix)) achQueued.delete(id);
  document.querySelectorAll('.ach-cele').forEach(el => { if (el.dataset.kind === 'subject' && el.dataset.key === name) el.querySelector('.ach-x')?.click(); });
  document.querySelectorAll('.trophy[data-id]').forEach(el => { if (String(el.dataset.id).startsWith(prefix)) el.remove(); });
  try { navigator.serviceWorker?.getRegistration?.().then(reg => reg?.getNotifications?.().then(ns => { for (const n of ns) if (String(n.tag || '').startsWith('ach-' + prefix)) n.close(); })).catch(() => {}); } catch { /* ignore */ }
}
ACT.subjDel = async b => { const n = subjOf(b); if (confirm(`Remove "${n}" from the list? Past sessions are kept.`)) { await api('/api/subjects', 'DELETE', { name: n }); dropSubjectTrophyClient(n); await refresh(); } };
ACT.addSubj = async () => { const n = $('newSubj').value.trim(); if (n) { await api('/api/subjects', 'POST', { name: n }); refresh(); } };
ACT.tplSwitch = b => { const t = TEMPLATES.get(b.dataset.t); if (!t || t.id === tplOf().id) return;
  dialog(`<h3>Switch to ${esc(t.name)}?</h3><p class="muted small">New subjects</p><p>${t.subjects.length ? t.subjects.map(esc).join(', ') : 'None yet. Add your own in Settings.'}</p><p class="muted small">Subjects and activities you have logged time on are kept. Past sessions are not changed.</p><div class="row"><span class="sp"></span><button class="btn" value="cancel">Cancel</button><button class="btn primary" value="ok">Switch</button></div>`,
    async () => { await api('/api/template', 'POST', { template: t.id }); track('template_switch', { template: t.id }); refresh(); }); };
ACT.actRename = b => { const a = b.dataset.a, n = prompt('Rename activity (past sessions are renamed too)', a); if (n && n.trim() && n.trim() !== a) api('/api/activities', 'PUT', { name: a, rename: n.trim() }).then(refresh).catch(e => toast(e.message)); };
ACT.saveTz = async b => { const z = b.dataset.z || $('sTz').value; await api('/api/settings', 'POST', { timezone: z }); track('timezone_set', { timezone: z }); toast('Saved'); refresh(); };
ACT.addAct = async () => { const n = $('newAct').value.trim(); if (n) { await api('/api/activities', 'POST', { name: n }); refresh(); } };
ACT.actDel = async b => { await api('/api/activities', 'DELETE', { name: b.dataset.a }); refresh(); };
function achNotifRow() { const sec = window.isSecureContext, has = 'Notification' in window, perm = has ? Notification.permission : 'unsupported';
  const st = !sec ? '\u26a0\ufe0f System notifications are unavailable at this address: it is plain HTTP, and browsers only allow notifications on HTTPS (or localhost). Sounds and in-app celebrations still work. For system alerts, open the app through its Tailscale HTTPS address (see README).'
    : !has ? 'This browser does not support system notifications. You still get the in-app celebration.'
    : perm === 'granted' ? 'System notifications are allowed: you get one when a trophy unlocks while the app is in the background.'
    : perm === 'denied' ? 'System notifications are blocked in this browser\u2019s site settings. You still get the in-app celebration.'
    : 'Allow system notifications to hear about trophies while the app is in the background.';
  return '<div class="ach-notif-set"><label class="row" style="gap:8px;margin:0"><input type="checkbox" class="chk" data-chg="achNotif" ' + (achNotifOn() ? 'checked' : '') + '> Achievement notifications</label>' +
    '<p class="muted small" id="achNotifState" data-sec="' + (sec ? 1 : 0) + '">' + esc(st) + '</p>' + '' + '</div>'; }
ACT.achNotif = b => { localStorage.achNotif = b.checked ? 'on' : 'off'; render(); };
ACT.notifPerm = async () => { if (!('Notification' in window)) return toast('Notifications are not supported in this browser'); if (!window.isSecureContext) return toast('Notifications need HTTPS (see README: Tailscale HTTPS)'); await Notification.requestPermission(); render(); };
ACT.saveRem = () => { localStorage.remindAt = $('remT').value; toast($('remT').value ? 'Reminder set' : 'Reminder off'); };
function checkReminder() { const t = localStorage.remindAt; if (!t || !ST || S?.active) return; const now = new Date(), [h, m] = t.split(':').map(Number), np = TZ.parts(now, utz());
  if (np.h * 60 + np.mi < h * 60 + m || localStorage.remindedOn === ik(now) || liveToday() > 0) return; localStorage.remindedOn = ik(now); notify('Time to study 📚', `Nothing logged yet today. Keep your ${liveStreak()}-day streak alive!`); }
ACT.delAcct = () => dialog(`<h3>Delete your account?</h3><p class="muted small">This permanently deletes ${esc(ME.username)} and all study data. Any subscription is canceled immediately, with no refund, and lifetime access isn't refundable. This can't be undone.</p>
  <label for="delConf">Type DELETE (or your email) to confirm</label><input id="delConf" name="confirm" autocomplete="off" autocapitalize="characters" required>
  ${ME.hasPassword ? '<label for="delPw">Password</label><input id="delPw" name="password" type="password" autocomplete="current-password" required>' : ''}
  <div class="row"><button class="btn" value="cancel" formnovalidate>Cancel</button><span class="sp"></span><button class="btn danger" value="del">Delete forever</button></div>`,
  async (v, f) => { await api('/api/account/delete', 'POST', { confirm: f.confirm.value, ...(f.password ? { password: f.password.value } : {}) });
    track('account_deleted'); ME = null; authMode = 'login'; landingDone = false; showAuth(); toast('Your account was deleted'); });
ACT.admDel = b => dialog(`<h3>Delete user ${esc(b.dataset.name)}?</h3><p class="muted small">Deletes the account and all its data. An active subscription is canceled immediately, with no refund. This can't be undone.</p>
  <label for="admDelConf">Type the username to confirm</label><input id="admDelConf" name="confirm" autocomplete="off" required>
  <div class="row"><button class="btn" value="cancel" formnovalidate>Cancel</button><span class="sp"></span><button class="btn danger" value="del">Delete user</button></div>`,
  async (v, f) => { await api('/api/admin/users/' + b.dataset.id + '/delete', 'POST', { confirm: f.confirm.value }); track('account_deleted', { by: 'admin' }); toast('User deleted'); render(); });
ACT.changePw = async () => { await api('/api/password', 'POST', { current: $('pCur').value, password: $('pNew').value }); toast('Password updated; other devices signed out'); render(); };
ACT.bugSend = async () => { await api('/api/reports', 'POST', { title: $('bgT').value, description: $('bgD').value, steps: $('bgS').value, page: '#' + view, userAgent: navigator.userAgent }); toast('Thanks! Report sent for review.'); render(); };
ACT.openReg = async b => { await api('/api/admin/config', 'POST', { openRegistration: b.checked }); toast(b.checked ? 'Registration open' : 'Registration closed'); };
ACT.paywall = () => showPaywall();
ACT.paywallClose = () => { $('paywall')?.remove(); };
ACT.subscribe = async b => { b.disabled = true; const plan = b.dataset.plan; try { window.SHConsent?.selectItem(plan, $('paywall') && !$('paywall').classList.contains('hid') ? 'paywall' : 'settings'); } catch { /* ignore */ } try { window.SHConsent?.ecommerce('begin_checkout', { plan, value: PLAN_VALUE[plan], currency: 'USD' }); } catch { /* ignore */ }
  try { const gaCid = await (window.SHConsent?.clientId?.() || null); const r = await api('/api/billing/checkout', 'POST', { plan, ...(gaCid ? { gaCid } : {}) }); try { window.SHConsent?.ttCheckout?.(plan, PLAN_VALUE[plan], r.id); } catch { /* ignore */ } setTimeout(() => { location.href = r.url; }, window.ttq ? 300 : 0); } catch (e) { b.disabled = false; ($('pwErr') || {}).textContent = e.message; if (!$('pwErr')) toast(e.message); } };
ACT.billPortal = async b => { b.disabled = true; try { location.href = (await api('/api/billing/portal', 'POST', {})).url; } catch (e) { b.disabled = false; toast(e.message); } };
ACT.comp = async b => { await api('/api/admin/users/' + b.dataset.id + '/comp', 'POST', { comp: b.checked }); toast(b.checked ? 'User comped' : 'Comp removed'); };
ACT.repFilter = b => { UI.repFilter = b.dataset.f; render(); };
ACT.repSet = async b => { await api('/api/admin/reports/' + b.dataset.id, 'PUT', { status: b.dataset.s }); toast('Report ' + b.dataset.s); render(); };
ACT.repReview = async b => { const r = (await api('/api/admin/reports')).find(x => x.id === +b.dataset.id);
  dialog(`<h3>Review report #${r.id}</h3><p class="muted small">From ${esc(r.username)}. Edit the wording before approving if needed.</p><label>Title</label><input name="title" value="${esc(r.title)}" maxlength="120"><label>Description</label><textarea name="description" maxlength="4000">${esc(r.description)}</textarea>
    <label>Steps</label><textarea name="steps" maxlength="4000">${esc(r.steps)}</textarea><label>Admin note</label><textarea name="note" maxlength="2000">${esc(r.adminNote)}</textarea>
    <div class="row"><button class="btn danger" value="rejected">Reject</button><span class="sp"></span><button class="btn" value="cancel" formnovalidate>Cancel</button><button class="btn" value="pending">Save as pending</button><button class="btn primary" value="approved">Approve</button></div>`,
  async (v, f) => { await api('/api/admin/reports/' + r.id, 'PUT', { title: f.title.value, description: f.description.value, steps: f.steps.value, adminNote: f.note.value, status: v }); toast('Saved'); render(); }); };

// ---------- onboarding ----------
ACT.onboard = () => tour();
function markFlag(k) { const seen = JSON.parse(localStorage.flagsSent || '[]'); if (seen.includes(k)) return; api('/api/flags', 'POST', { key: k }).then(() => { localStorage.flagsSent = JSON.stringify([...seen, k]); }).catch(() => {}); }
// Welcome tour: a spotlight walk through the main features, then an optional goal / MCAT-date setup.
// Finishing or skipping grants "Ready Room" (flag onboarded). Replay from Settings.
const TOUR = [
  { t: 'Welcome to StudyHertz', b: 'A one-minute tour of what is here. Use Next and Back, or skip any time. You can replay it from Settings.' },
  { sel: '#nav', t: 'Getting around', b: 'Every section lives here. On phones it is the bar at the bottom; swipe it sideways for more.' },
  { v: 'timer', sel: '.mode-tabs', t: 'Timer modes', b: 'Stopwatch for open-ended study, Pomodoro for focus/break cycles, or Countdown for a fixed block. Fullscreen hides everything else.' },
  { v: 'timer', sel: '.chips', t: 'Subjects and colors', b: 'Pick what you are studying before you start. Each subject has its own color, which tints the accent and the background while you work.' },
  { v: 'dash', sel: 'card:Goals', t: 'Dashboard: goals', b: 'Daily, weekly, monthly and term goals with rings and pace, so you can see at a glance whether you are on track.' },
  { mcat: true, v: 'dash', sel: 'card:MCAT practice exams', t: 'Dashboard: MCAT card', b: 'Your latest practice-exam score and percentile, with a shortcut to log a new full-length.' },
  { v: 'dash', sel: '.todo-card', t: 'Dashboard: to-dos', b: 'Add and check off to-dos right here; the card grows with your list.' },
  { v: 'stats', sel: '.cum-wrap', alt: '.hcols', t: 'Stats and charts', b: 'Totals, records, weekday and time-of-day charts, and your study momentum. Hover or tap any bar or line for exact numbers.' },
  { v: 'stats', sel: '.mix-chip', t: 'Background gradient', b: 'This chip shows the subject mix behind the background gradient. Tap it to see how it is calculated.' },
  { mcat: true, v: 'mcat', sel: 'card:Practice exams', t: 'MCAT practice exams', b: 'Log full-length scores by section and watch your total and percentiles trend toward your goal.' },
  { v: 'plan', sel: 'card:Exams', t: 'Exams & to-dos', b: 'Upcoming exams with countdowns, plus a full to-do and study-plan list with due dates and priorities.' },
  { v: 'cal', sel: '.calgrid', t: 'Calendar', b: 'Each day shows study time and to-dos. Tap a day to plan hours, add a to-do, or log a past session.' },
  { v: 'trophy', sel: '.ach-cats', t: 'Trophies', b: 'Earn 3D trophies for streaks, totals, focus and more. Browse by category, and tap any trophy to spin it.' },
  { v: 'set', sel: 'card:Appearance', sm: '.t3dq', t: 'Make it yours', b: 'Theme, accent color and 3D trophy quality live in Settings, along with background options, goals, subjects and notifications.' },
  { setup: true, t: 'Optional: set your targets', b: 'Add a weekly goal and your MCAT date now, or skip and do it later in Settings.' }
];
// Non-MCAT templates skip the MCAT practice-exam steps and ask for their own test date.
const tourSteps = () => isMcat() ? TOUR : TOUR.filter(s => !s.mcat).map(s => s.setup ? { ...s, b: 'Add a weekly goal and your test date now, or skip and do it later in Settings.' } : s);
let tourS = null;
const tourSleep = ms => new Promise(r => setTimeout(r, ms));
function tourFind(sel) { if (!sel) return null; if (sel.startsWith('card:')) { const k = sel.slice(5); return [...document.querySelectorAll('#main .card')].find(c => (c.querySelector('h3')?.textContent || '').trim().startsWith(k)) || null; } return document.querySelector(sel); }
async function tour() { if (tourS || !ME) return; document.querySelectorAll('.ach-cele').forEach(e => e.remove());
  const el = document.createElement('div'); el.className = 'tour init' + (reduceMotion() ? ' still' : ''); el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Welcome tour');
  el.innerHTML = '<div class="tour-hole none"></div><div class="tour-card" tabindex="-1"></div>'; document.body.appendChild(el);
  tourS = { i: 0, back: view, el, tgt: null }; el.addEventListener('click', tourClick); document.addEventListener('keydown', tourKey); addEventListener('resize', tourPlace); addEventListener('scroll', tourPlace, true); addEventListener('scrollend', tourPlace, true);
  await tourShow(0); }
async function tourShow(i) { const s = tourSteps()[i], S0 = tourS; if (!S0) return; S0.i = i; S0.el.classList.add('busy');
  if (s.v && view !== s.v) go(s.v);
  const sel = s.sm && innerWidth < 600 && innerHeight < 720 ? s.sm : s.sel; let tgt = null; for (let k = 0; k < 30 && sel; k++) { tgt = tourFind(sel) || (s.alt && tourFind(s.alt)); if (tgt) break; await tourSleep(100); }
  if (tourS !== S0) return; if (tgt) { const bh = reduceMotion() ? 'auto' : 'smooth'; if (innerWidth < 600 && getComputedStyle(tgt).position !== 'fixed') window.scrollBy({ top: tgt.getBoundingClientRect().top - 72, behavior: bh }); else tgt.scrollIntoView({ block: 'center', behavior: bh }); await tourSleep(reduceMotion() ? 50 : 450); }
  S0.tgt = tgt; const last = i === tourSteps().length - 1, c = S0.el.querySelector('.tour-card'), g = S.settings.goals || {}, mc = (S.exams || []).find(e => (isMcat() ? /mcat/i.test(e.name) : e.name === tplOf().exam) && e.grade == null);
  c.innerHTML = '<div class="tour-dots" aria-hidden="true">' + tourSteps().map((_, k) => '<i class="' + (k === i ? 'on' : k < i ? 'done' : '') + '"></i>').join('') + '</div><small class="muted">Step ' + (i + 1) + ' of ' + tourSteps().length + '</small><h4>' + esc(s.t) + '</h4><p>' + esc(s.b) + '</p>' +
    (s.setup ? '<div class="tour-setup"><label for="tourWk">Weekly goal</label>' + Dur.fields({ id: 'tourWk', label: 'Weekly goal', minutes: g.weeklyMin || null, blank: true, placeholder: 'e.g. 25:00', maxMin: 1000000 }) + '<label>' + (isMcat() ? 'MCAT test date' : 'Test date') + '</label><input type="date" id="tourMcat" value="' + (mc ? mc.date : '') + '"></div>' : '') +
    '<div class="row tour-btns"><button class="btn link" data-tour="skip">' + (s.setup ? 'Skip setup' : 'Skip tour') + '</button><span class="sp"></span>' + (i ? '<button class="btn" data-tour="back">Back</button>' : '') + '<button class="btn primary" data-tour="next">' + (s.setup ? 'Save & finish' : last ? 'Finish' : i ? 'Next' : 'Start tour') + '</button></div>';
  Dur.bind(c); tourPlace(); setTimeout(tourPlace, 300); setTimeout(tourPlace, 900); if (S0.el.classList.contains('init')) { void S0.el.offsetWidth; S0.el.classList.remove('init'); } S0.el.classList.remove('busy'); c.focus({ preventScroll: true }); }
function tourPlace() { if (!tourS) return; const { el, tgt } = tourS, h = el.querySelector('.tour-hole'), c = el.querySelector('.tour-card'), vw = document.documentElement.clientWidth, vh = innerHeight, m = 12;
  let r = tgt && tgt.isConnected ? tgt.getBoundingClientRect() : null; if (r && (r.width < 8 || r.height < 8 || r.bottom < 0 || r.top > vh)) r = null;
  const nv = $('nav'), nr = nv && getComputedStyle(nv).position === 'fixed' ? nv.getBoundingClientRect() : null, floor = nr && nr.top > vh / 2 && !(tgt && tgt.id === 'nav') ? nr.top - 8 : vh - m; // keep the card above the phone tab bar
  if (r) { const p = 6, L = Math.max(4, r.left - p), T = Math.max(4, r.top - p), W = Math.min(vw - 4, r.right + p) - L, H = Math.min(vh - 4, r.bottom + p) - T; Object.assign(h.style, { left: L + 'px', top: T + 'px', width: W + 'px', height: H + 'px' }); h.classList.remove('none'); }
  else { Object.assign(h.style, { left: vw / 2 + 'px', top: vh / 2 + 'px', width: '0px', height: '0px' }); h.classList.add('none'); }
  c.style.maxHeight = ''; let cw = c.offsetWidth, ch = c.offsetHeight, x, y;
  if (!r) { x = (vw - cw) / 2; y = Math.min((vh - ch) / 2, floor - ch); }
  else if (vw < 600) { x = (vw - cw) / 2; const below = floor - (r.bottom + 12), above = r.top - 12 - m;
    if (below >= ch) y = r.bottom + 12; else if (above >= ch) y = r.top - 12 - ch;
    else if (Math.max(below, above) >= 170) { c.style.maxHeight = Math.max(below, above) + 'px'; ch = c.offsetHeight; y = below >= above ? r.bottom + 12 : r.top - 12 - ch; }
    else y = floor - ch; }
  else { x = Math.min(Math.max(m, r.left), vw - cw - m); y = r.bottom + 14 + ch <= vh - m ? r.bottom + 14 : r.top - 14 - ch >= m ? r.top - 14 - ch : Math.max(m, vh - ch - m);
    if (y < r.bottom && y + ch > r.top && r.right + 14 + cw <= vw - m) { x = r.right + 14; y = Math.min(Math.max(m, r.top), vh - ch - m); } }
  c.style.left = Math.round(x) + 'px'; c.style.top = Math.round(y) + 'px'; }
async function tourEnd(saveSetup) { const S0 = tourS; if (!S0) return; tourS = null;
  if (saveSetup) { const wk = $('tourWk') ? Dur.read($('tourWk')) : null, d = $('tourMcat')?.value;
    track('tour_complete', { set_weekly_goal: wk != null, set_mcat_date: !!d });
    try { if (wk != null && wk >= 0) { await api('/api/settings', 'POST', { goals: { weeklyMin: wk } }); track('goal_created', { goal_type: 'weekly_onboarding' }); }
      if (d) { const mc = (S.exams || []).find(e => (isMcat() ? /mcat/i.test(e.name) : e.name === tplOf().exam) && e.grade == null); await api(mc ? '/api/exams/' + mc.id : '/api/exams', mc ? 'PUT' : 'POST', { name: mc ? mc.name : tplOf().exam, date: d }); } } catch (e) { toast(e.message); } }
  S0.el.classList.add('out'); setTimeout(() => S0.el.remove(), reduceMotion() ? 0 : 200);
  document.removeEventListener('keydown', tourKey); removeEventListener('resize', tourPlace); removeEventListener('scroll', tourPlace, true); removeEventListener('scrollend', tourPlace, true);
  api('/api/flags', 'POST', { key: 'onboarded' }).catch(() => {}); await refresh().catch(() => {}); go(S0.back || 'timer'); swFlush(); }
function tourClick(e) { const b = e.target.closest('[data-tour]'); if (!b || !tourS || tourS.el.classList.contains('busy')) return; const a = b.dataset.tour, i = tourS.i, s = tourSteps()[i];
  if (a === 'skip') tourEnd(false); else if (a === 'back') tourShow(Math.max(0, i - 1)); else if (s.setup || i === tourSteps().length - 1) tourEnd(!!s.setup); else tourShow(i + 1); }
function tourKey(e) { if (!tourS) return; if (e.key === 'Escape') { e.preventDefault(); tourEnd(false); } else if (e.key === 'ArrowRight' && !e.target.closest('input')) tourClick({ target: tourS.el.querySelector('[data-tour=next]') }); else if (e.key === 'ArrowLeft' && !e.target.closest('input')) tourClick({ target: tourS.el.querySelector('[data-tour=back]') || document.body }); }

// ---------- periodic refresh ----------
setInterval(() => { if (ME && !document.hidden && !$('dlg').open && ['timer', 'dash'].includes(view)) refresh().catch(() => {}); if (!document.hidden) swPing(true); }, 60000);
setInterval(() => { if (ME && !document.hidden && !$('dlg').open && view === 'stats') refresh().catch(() => {}); }, 30000);
setInterval(() => { if (ME) checkAchievements(); }, 120000); document.addEventListener('visibilitychange', () => { if (!document.hidden && ME) checkAchievements(); });
document.addEventListener('visibilitychange', () => { if (ME && !document.hidden && (view === 'timer' || (S && S.active))) refresh().catch(() => {}); });
boot().catch(e => { console.error('boot', e); if (ME) { toast('Something went wrong loading your data. Please refresh.'); return; } // never wipe the page: fall back to the signed-out landing
  document.documentElement.classList.remove('authed'); $('app').classList.add('hid'); $('auth').classList.add('hid'); $('landing').classList.remove('hid'); });

// ---------- shared chart tooltip (data-tip) ----------
(() => { const el = document.createElement('div'); el.id = 'chartTip'; el.className = 'chart-tip'; el.setAttribute('role', 'tooltip'); document.body.appendChild(el); let cur = null;
  const place = (x, y) => { const w = el.offsetWidth, h = el.offsetHeight; let top = y - h - 14; if (top < 8) top = y + 18; el.style.left = Math.max(8, Math.min(innerWidth - w - 8, x - w / 2)) + 'px'; el.style.top = Math.max(8, Math.min(innerHeight - h - 8, top)) + 'px'; };
  const show = (t, x, y) => { if (cur !== t) { hide(); cur = t; t.classList.add('tip-hot'); t.setAttribute('aria-describedby', 'chartTip'); el.textContent = t.dataset.tip; el.classList.add('on'); } place(x, y); };
  const hide = () => { if (cur) { cur.classList.remove('tip-hot'); cur.removeAttribute('aria-describedby'); } cur = null; el.classList.remove('on'); };
  const at = e => e.target.closest && e.target.closest('[data-tip]');
  document.addEventListener('pointermove', e => { if (e.pointerType === 'touch') return; const t = at(e); t ? show(t, e.clientX, e.clientY) : hide(); }, { passive: true });
  document.addEventListener('pointerdown', e => { const t = at(e); if (e.pointerType === 'mouse') return; t ? show(t, e.clientX, e.clientY) : hide(); }, { passive: true });
  document.addEventListener('focusin', e => { const t = at(e); if (t) { const r = t.getBoundingClientRect(); show(t, r.left + r.width / 2, r.top); } else hide(); });
  document.addEventListener('focusout', () => hide());
  document.addEventListener('keydown', e => { if (e.key === 'Escape') hide(); });
  addEventListener('scroll', hide, { passive: true, capture: true }); addEventListener('resize', hide);
  new MutationObserver(() => { if (cur && !cur.isConnected) hide(); }).observe(document.body, { childList: true, subtree: true });
})();

addEventListener('resize', () => { if (document.querySelector('.ach-cats')) achIndicator(true); });

// ---------- study-mix wallpaper ----------
const WIN_LBL = { day: 'today', week: 'this week', month: 'this month', all: 'across all time' }, WIN_CHIP = { day: 'your day', week: 'your week', month: 'your month', all: 'all time' };
const bgSet = () => ({ mode: 'auto', window: 'week', motion: true, ...(S?.settings.background || {}) });
function currentMix() { const b = bgSet(), o = dayShift(); return StudyMix.studyMix(S?.sessions || [], { win: b.window, h: o.h, m: o.m, tz: utz() }); }
function applyWallpaper() { const wp = $('wallpaper'); if (!wp || !S || !window.StudyMix) return; const b = bgSet(), dots = [...wp.children];
  let list = [];
  if (b.mode === 'auto') list = StudyMix.blobs(currentMix().parts, color);
  else if (b.mode === 'subject' && sel) list = StudyMix.blobs([{ subject: sel, share: 1 }], color);
  else if (b.mode === 'accent') { const a = getComputedStyle(document.documentElement).getPropertyValue('--acc').trim() || '#6c8cff'; list = StudyMix.blobs([{ subject: '_', share: 1 }], () => a); }
  wp.classList.toggle('mix', list.length > 0); wp.classList.toggle('drift', b.motion !== false);
  dots.forEach((el, i) => { const p = list[i]; if (!p) { el.style.cssText = ''; el.classList.remove('on'); return; }
    el.classList.add('on'); el.style.setProperty('--c', p.color); el.style.setProperty('--x', p.x + '%'); el.style.setProperty('--y', p.y + '%'); el.style.setProperty('--s', p.size + 'vmax'); });
  pinIosWash(); }
/* iPhone Safari fills the strip above the URL bar with background-color and clips a fixed layer's image there.
   Grow the default wash through that gap. Mix keeps the CSS box so blob percentages do not move; overflow:visible
   lets the blurs spill, and the absolute root wash covers the strip in both modes. */
function pinIosWash() {
  const wp = $('wallpaper'); if (!wp || !document.documentElement.classList.contains('ios')) return;
  const app = $('app'), on = app && !app.classList.contains('hid');
  if (!on) { if (wp.dataset.iosWash) { wp.style.top = wp.style.height = wp.style.bottom = wp.style.minHeight = ''; delete wp.dataset.iosWash; } return; }
  const vv = window.visualViewport, top = vv ? vv.offsetTop : 0, vis = vv ? vv.height : window.innerHeight;
  const gap = vv ? Math.max(0, window.innerHeight - vis - top) : 0;
  wp.dataset.iosWash = '1';
  if (wp.classList.contains('mix')) { wp.style.top = wp.style.height = wp.style.bottom = wp.style.minHeight = ''; return; }
  wp.style.top = '0px'; wp.style.bottom = 'auto'; wp.style.minHeight = ''; wp.style.height = Math.ceil(top + vis + gap + 220) + 'px';
}
if (window.visualViewport) { visualViewport.addEventListener('resize', pinIosWash); visualViewport.addEventListener('scroll', pinIosWash); }
addEventListener('pageshow', pinIosWash);
function mixLegend(m = currentMix()) { if (!m.parts.length) return '<span class="muted small">No study logged ' + WIN_LBL[m.win] + ' yet, so the default background is shown.</span>';
  return m.parts.map(p => '<span class="mix-item"><i class="dot" style="background:' + color(p.subject) + '"></i>' + esc(p.subject) + ' <b>' + Math.round(p.share * 100) + '%</b></span>').join('') + (m.others ? '<span class="muted small">(smaller subjects folded into the biggest)</span>' : ''); }
function mixChip() { const b = bgSet(); if (b.mode !== 'auto') return '';
  const m = currentMix(); return '<button class="mix-chip glass" data-act="mixInfo" aria-haspopup="dialog" title="Why these colors?"><span class="mix-dots">' + (m.parts.length ? m.parts.map(p => '<i style="background:' + color(p.subject) + '"></i>').join('') : '<i class="def"></i>') + '</span><span>Background: ' + WIN_CHIP[m.win] + '</span></button>'; }
ACT.mixInfo = () => { const m = currentMix();
  dialog('<h3>Your study-mix background</h3><p>Colors come from what you studied ' + WIN_LBL[m.win] + '. Each subject adds a soft blob in its color, sized by its share of your ' + fmtH(m.total) + '.</p><div class="mix-legend">' + mixLegend(m) + '</div><p class="muted small">Change the period, mode or motion in Settings &rarr; Background. Subject colors are set under Subjects.</p><div class="row"><span class="sp"></span><button type="button" class="btn" data-dact="close">Close</button><button type="button" class="btn primary" data-dact="toSettings">Settings</button></div>');
  if (dialog.acts) { dialog.acts.close = () => $('dlg').close(); dialog.acts.toSettings = () => { $('dlg').close(); go('set'); }; } };
async function saveBg(patch) { const r = await api('/api/settings', 'POST', { background: patch }); void r; S.settings.background = { ...bgSet(), ...patch }; applyWallpaper(); render(); }
ACT.bgMode = b => saveBg({ mode: b.dataset.v }); ACT.bgWin = b => saveBg({ window: b.dataset.v }); ACT.bgMotion = b => saveBg({ motion: !!b.checked });
function bgSettingsCard() { const b = bgSet(), tab = (act, v, cur, l) => '<button data-act="' + act + '" data-v="' + v + '" class="' + (cur === v ? 'on' : '') + '">' + l + '</button>';
  return '<div class="card"><h3>Background</h3><div class="row wrap gap"><div class="tabs bg-mode">' + [['auto', 'Auto (study mix)'], ['subject', 'Selected subject'], ['accent', 'Accent'], ['static', 'Static default']].map(([v, l]) => tab('bgMode', v, b.mode, l)).join('') + '</div></div>' +
    '<div class="row wrap gap"><div class="tabs bg-win" role="group" aria-label="Background period">' + [['day', 'Day'], ['week', 'Week'], ['month', 'Month'], ['all', 'All time']].map(([v, l]) => tab('bgWin', v, b.window, l)).join('') + '</div>' +
    '<label class="row" style="gap:8px;margin:0"><input type="checkbox" class="chk" data-chg="bgMotion" ' + (b.motion !== false ? 'checked' : '') + '> Ambient motion</label></div>' +
    '<p class="muted small">' + (b.mode === 'auto' ? 'Colors come from what you studied ' + WIN_LBL[b.window] + ':' : b.mode === 'subject' ? 'Uses the selected subject\'s color.' : b.mode === 'accent' ? 'Uses your accent color.' : 'Uses the default wallpaper.') + '</p>' + (b.mode === 'auto' ? '<div class="mix-legend">' + mixLegend() + '</div>' : '') + '</div>'; }

// ================= MCAT PRACTICE EXAMS =================
const PX_FALLBACK = { cp: '#f59e0b', cars: '#ec4899', bb: '#22c55e', ps: '#6366f1' };
const pxColor = k => { const sec = MCAT.SECTIONS.find(s => s[0] === k), m = S.subjectMeta || {}, hit = Object.keys(m).find(n => n.toLowerCase() === sec[2].toLowerCase() || n.toLowerCase() === sec[1].toLowerCase()); return hit ? color(hit) : PX_FALLBACK[k]; };
const pxDelta = v => v == null ? '' : `<span class="px-d ${v > 0 ? 'up' : v < 0 ? 'down' : ''}">${v > 0 ? '\u25b2 +' + v : v < 0 ? '\u25bc ' + v : '\u00b1 0'}</span>`;
const pxDate = d => fmtDate(k2d(d), { month: 'short', day: 'numeric', year: 'numeric' });
function pxChart(xs, series, lo, hi, goal, tipFn) {
  const n = xs.length, X = i => n > 1 ? 4 + i / (n - 1) * 92 : 50, Y = v => 92 - (v - lo) / (hi - lo) * 84;
  const grid = [0, .25, .5, .75, 1].map(f => Math.round(lo + f * (hi - lo))).map(v => `<span class="px-gl" style="top:${Y(v)}%"><i>${v}</i></span>`).join('');
  const lines = series.map(s => `<polyline vector-effect="non-scaling-stroke" fill="none" stroke="${s.c}" stroke-width="${s.w || 2}" stroke-linejoin="round" stroke-linecap="round" points="${xs.map((x, i) => x[s.k] == null ? '' : X(i) + ',' + Y(x[s.k])).filter(Boolean).join(' ')}"/>`).join('');
  const g = goal != null && goal >= lo && goal <= hi ? `<span class="px-goal" style="top:${Y(goal)}%"><i>Goal ${goal}</i></span>` : '';
  const dots = series.flatMap(s => xs.map((x, i) => { if (x[s.k] == null) return ''; if (tipFn) return `<b class="px-dot" style="left:${X(i)}%;top:${Y(x[s.k])}%;--c:${s.c}"${tip(tipFn(s, x, i))}></b>`; const p = s.k === 'total' ? MCAT.pctTotal(x.total) : MCAT.pctSection(s.k, x[s.k]), pv = i ? x[s.k] - xs[i - 1][s.k] : null;
    return `<b class="px-dot" style="left:${X(i)}%;top:${Y(x[s.k])}%;--c:${s.c}"${tip(esc(x.source) + ' \u00b7 ' + pxDate(x.date) + ' \u00b7 ' + s.l + ' ' + x[s.k] + ' \u00b7 ' + MCAT.fmtPct(p) + 'th percentile' + (pv != null ? ' \u00b7 ' + (pv >= 0 ? '+' : '') + pv + ' vs previous' : ''))}></b>`; })).join('');
  return `<div class="px-chart">${grid}${g}<svg viewBox="0 0 100 100" preserveAspectRatio="none">${lines}</svg>${dots}</div>`;
}
// Scores page: the template's own test plus any custom tests the user added (tabs). MCAT's own view is unchanged.
const ctests = () => S.settings.customTests || [];
function pxCur() { const ct = UI.pxTest && ctests().find(t => t.id === UI.pxTest); if (ct) return { id: ct.id, name: ct.name, ct, sp: PRACTICE.testSpec(ct) };
  UI.pxTest = null; const t = tplOf(); return { id: t.id, name: t.id === 'custom' ? '' : t.name, sp: tplSpec() }; }
function pxTabs() { const T = ctests(), t = tplOf(), cur = pxCur(), hasTpl = isMcat() || !!tplSpec();
  const tabs = (hasTpl ? [[null, t.id === 'custom' ? 'My sections' : t.name]] : []).concat(T.map(x => [x.id, x.name]));
  return `<div class="row wrap gap px-tests" style="margin:0 0 12px">${T.length ? `<div class="tabs" role="tablist" aria-label="Tests">${tabs.map(([id, n]) => `<button role="tab" data-act="pxTest" data-id="${id || ''}" class="${(cur.ct ? cur.id : null) === id ? 'on' : ''}" aria-selected="${(cur.ct ? cur.id : null) === id}">${esc(n)}</button>`).join('')}</div>` : ''}<span class="sp"></span><button class="btn small" data-act="ctEdit">+ Custom test</button></div>`; }
ACT.pxTest = b => { UI.pxTest = b.dataset.id || null; render(); };
VIEWS.mcat = () => pxTabs() + (pxCur().ct || !isMcat() ? gpxView() : mcatView());
// custom test editor: name, sections with min/max, total rule; delete (with its scores) after a confirm
ACT.ctEdit = b => { const ct = b && b.dataset.id ? ctests().find(t => t.id === b.dataset.id) : null, secs = ct ? ct.sections : [];
  const row = (d = {}) => `<div class="row gpx-sec"><input type="hidden" name="sk" value="${esc(d.k || '')}"><div class="grow"><label>Section</label><input name="sl" maxlength="40" value="${esc(d.l || '')}"></div><div><label>Min</label><input type="number" name="smin" step="1" value="${d.min ?? 0}" style="width:90px"></div><div><label>Max</label><input type="number" name="smax" step="1" value="${d.max ?? 100}" style="width:90px"></div></div>`;
  dialog(`<h3>${ct ? 'Edit custom test' : 'Add custom test'}</h3><label>Test name</label><input name="name" maxlength="60" value="${esc(ct?.name || '')}" placeholder="e.g. Organic chemistry final" required>
    <label>Total</label><select name="total">${[['sum', 'Sum of sections'], ['avg', 'Average of sections'], ['none', 'No total (track sections only)']].map(([v, l]) => `<option value="${v}"${(ct?.total || 'sum') === v ? ' selected' : ''}>${l}</option>`).join('')}</select>
    <p class="muted small">Name each scored section with its lowest and highest score. Leave a name blank to remove it.</p>${[...secs, {}, {}, {}].slice(0, Math.max(3, secs.length + 2)).slice(0, 10).map(row).join('')}
    <div class="row">${ct ? '<button class="btn danger" value="del" formnovalidate>Delete test</button>' : ''}<span class="sp"></span><button class="btn" value="cancel" formnovalidate>Cancel</button><button class="btn primary" value="save">Save</button></div>`,
  async (v, f) => { const others = ctests().filter(t => !ct || t.id !== ct.id);
    if (v === 'del') { const n = (S.practice || []).filter(x => x.exam === ct.id).length; if (!confirm(`Delete "${ct.name}"${n ? ` and its ${n} logged score${n > 1 ? 's' : ''}` : ''}? This cannot be undone.`)) return false;
      await api('/api/practice-tests', 'POST', { tests: others }); UI.pxTest = null; return refresh(); }
    const sections = [...f.querySelectorAll('.gpx-sec')].map(r => ({ k: r.querySelector('[name=sk]').value || undefined, l: r.querySelector('[name=sl]').value, min: +r.querySelector('[name=smin]').value, max: +r.querySelector('[name=smax]').value })).filter(d => d.l.trim());
    const me = { ...(ct ? { id: ct.id } : {}), name: f.name.value, total: f.total.value, sections }, list = ct ? ctests().map(t => t.id === ct.id ? me : t) : [...others, me];
    const r = await api('/api/practice-tests', 'POST', { tests: list }); if (!ct && r && r.tests) { UI.pxTest = r.tests[r.tests.length - 1].id; track('custom_test_created', { sections: sections.length }); } refresh(); }); };
function mcatView() {
  const P = MCAT.summary(mcatPx()), goal = S.settings.mcatGoal ?? null, src = MCAT.SOURCE;
  const head = `<div class="card"><div class="row wrap gap" style="margin:0"><h3 class="grow" style="margin:0">Practice exams</h3><button class="btn" data-act="pxGoal">${goal ? 'Goal ' + goal : 'Set goal'}</button><button class="btn primary" data-act="pxEdit">+ Practice exam</button></div>
    <p class="muted small" style="margin:8px 0 0">Log full-length scores (AAMC FL, Blueprint, Kaplan...) to track your score and percentile over time.</p></div>`;
  const foot = `<p class="muted small px-foot">Percentiles: <a class="link" href="${src.url}" target="_blank" rel="noopener">${esc(src.name)}</a>, ranks in effect ${src.effective}. Practice-exam scores only approximate real MCAT scores, so these percentiles are estimates.</p>`;
  if (!P.n) return head + '<div class="card"><p class="muted small">No practice exams yet. Add your first full-length to see your trend and percentiles.</p></div>' + foot;
  const L = P.last, B = P.best, secs = MCAT.SECTIONS;
  const cards = statCards([[L.total + ' <small class="muted">' + MCAT.fmtPct(MCAT.pctTotal(L.total)) + 'th</small>', 'Latest \u00b7 ' + esc(L.source)], [B.total + ' <small class="muted">' + MCAT.fmtPct(MCAT.pctTotal(B.total)) + 'th</small>', 'Best \u00b7 ' + esc(B.source)],
    [(P.change.total.prev == null ? '\u2013' : (P.change.total.prev >= 0 ? '+' : '') + P.change.total.prev), 'vs previous exam'], [(P.change.total.first == null ? '\u2013' : (P.change.total.first >= 0 ? '+' : '') + P.change.total.first), 'vs first exam']]);
  const tl = Math.min(...P.exams.map(x => x.total), goal ?? 528) - 3, th = Math.max(...P.exams.map(x => x.total), goal ?? 472) + 3;
  const tLo = Math.max(472, Math.floor(tl / 2) * 2), tHi = Math.min(528, Math.max(tLo + 8, Math.ceil(th / 2) * 2));
  const sl = Math.min(...P.exams.flatMap(x => secs.map(([k]) => x[k]))) - 1, sh = Math.max(...P.exams.flatMap(x => secs.map(([k]) => x[k]))) + 1;
  const sLo = Math.max(118, sl), sHi = Math.min(132, Math.max(sLo + 4, sh));
  const legend = secs.map(([k, l]) => `<span class="px-leg"><i style="background:${pxColor(k)}"></i>${l}</span>`).join('');
  const secTiles = `<div class="px-secs">${secs.map(([k, l, long]) => { const v = L[k], p = MCAT.pctSection(k, v); return `<div class="stat px-sec" style="--c:${pxColor(k)}"><b>${v}</b><span>${l} \u00b7 ${MCAT.fmtPct(p)}th pct</span><span class="px-ch">${pxDelta(P.change[k].prev)}${P.change[k].first != null ? ' <span class="muted">' + (P.change[k].first >= 0 ? '+' : '') + P.change[k].first + ' since first</span>' : ''}</span></div>`; }).join('')}</div>`;
  const rows = P.exams.slice().reverse().map(x => { const i = P.exams.indexOf(x), pv = i ? P.exams[i - 1] : null;
    return `<div class="item" data-act="pxEdit" data-id="${x.id}"><div class="grow"><div>${esc(x.source)}</div><div class="n">${pxDate(x.date)} \u00b7 ${secs.map(([k, l]) => l + ' ' + x[k]).join(' \u00b7 ')}${x.notes ? ' \u00b7 ' + esc(x.notes) : ''}</div></div><div class="t">${x.total} <span class="muted small">${MCAT.fmtPct(MCAT.pctTotal(x.total))}th</span> ${pv ? pxDelta(x.total - pv.total) : ''}</div></div>`; }).join('');
  return head + cards + `<div class="card"><h3>Total score</h3>${pxChart(P.exams, [{ k: 'total', l: 'Total', c: 'var(--acc)', w: 2.5 }], tLo, tHi, goal)}${goal ? `<p class="muted small">Goal ${goal} (${MCAT.fmtPct(MCAT.pctTotal(goal))}th percentile) \u00b7 ${L.total >= goal ? 'reached' : goal - L.total + ' to go from latest'}</p>` : ''}</div>
    <div class="card"><h3>Sections (latest)</h3>${secTiles}<div class="px-legs">${legend}</div>${pxChart(P.exams, secs.map(([k, l]) => ({ k, l, c: pxColor(k) })), sLo, sHi, null)}</div>
    <div class="card"><h3>All practice exams</h3><div class="list">${rows}</div></div>` + foot;
};
ACT.pxGoal = () => { const g = S.settings.mcatGoal ?? '';
  dialog(`<h3>Goal score</h3><label>Target MCAT total (472\u2013528)</label><input type="number" name="goal" min="472" max="528" step="1" value="${g}" placeholder="e.g. 515">
    <div class="row"><span class="sp"></span><button class="btn" value="cancel" formnovalidate>Cancel</button><button class="btn primary" value="save">Save</button></div>`,
  async (v, f) => { await api('/api/practice-goal', 'POST', { goal: f.goal.value }); track('goal_created', { goal_type: 'mcat_score' }); refresh(); }); };
ACT.pxEdit = b => { const e = b.dataset.id ? (S.practice || []).find(x => x.id === +b.dataset.id) : null;
  const sec = MCAT.SECTIONS.map(([k, l]) => `<div><label>${l}</label><input type="number" name="${k}" min="118" max="132" step="1" inputmode="numeric" value="${e?.[k] ?? ''}" required></div>`).join('');
  dialog(`<h3>${e ? 'Edit practice exam' : 'Add practice exam'}</h3><div class="row"><div><label>Date</label><input type="date" name="date" value="${e?.date || dayKeyNow()}" required></div><div><label>Source</label><input name="source" list="pxSrc" maxlength="80" value="${esc(e?.source || '')}" placeholder="AAMC FL1, Blueprint 2..." required></div></div>
    <datalist id="pxSrc">${['AAMC Sample', 'AAMC FL1', 'AAMC FL2', 'AAMC FL3', 'AAMC FL4', 'AAMC FL5', 'AAMC FL6', 'Blueprint', 'Kaplan', 'Princeton Review', 'Altius', 'Jack Westin'].map(s => `<option value="${s}">`).join('')}</datalist>
    <div class="px-form">${sec}</div><p class="muted small" id="pxTot">Total: ${e ? e.total + ' (' + MCAT.fmtPct(MCAT.pctTotal(e.total)) + 'th percentile)' : '\u2013'}</p><label>Notes</label><input name="notes" maxlength="1000" value="${esc(e?.notes || '')}">
    <div class="row">${e ? '<button class="btn danger" value="del" formnovalidate>Delete</button>' : ''}<span class="sp"></span><button class="btn" value="cancel" formnovalidate>Cancel</button><button class="btn primary" value="save">Save</button></div>`,
  async (v, f) => { if (v === 'del') await api('/api/practice/' + e.id, 'DELETE'); else { const body = { date: f.date.value, source: f.source.value, notes: f.notes.value }; MCAT.SECTIONS.forEach(([k]) => { body[k] = f[k].value; }); await api(e ? '/api/practice/' + e.id : '/api/practice', e ? 'PUT' : 'POST', body); if (!e) track('mcat_exam_logged', { source: STD_SRC(body.source) }); } refresh(); });
  const f = $('dlgForm'); f.oninput = () => { const vs = MCAT.SECTIONS.map(([k]) => +f[k].value), ok = vs.every(v => Number.isInteger(v) && v >= 118 && v <= 132), t = vs.reduce((a, b) => a + b, 0); $('pxTot').textContent = 'Total: ' + (ok ? t + ' (' + MCAT.fmtPct(MCAT.pctTotal(t)) + 'th percentile)' : '\u2013'); }; };

function pxHomeCard() { const P = MCAT.summary(mcatPx()), goal = S.settings.mcatGoal ?? null;
  if (!P.n) return '<div class="card px-home px-empty"><div class="row wrap gap" style="margin:0"><div class="grow"><h3 style="margin:0">MCAT practice exams</h3><p class="muted small" style="margin:4px 0 0">Log a full-length to track your score and percentile over time.</p></div><button class="btn primary" data-act="pxEdit">+ Log first exam</button></div></div>';
  const L = P.last, ch = P.change.total.prev, pct = MCAT.fmtPct(MCAT.pctTotal(L.total)), xs = P.exams.slice(-12);
  const lo = Math.max(472, Math.min(...xs.map(x => x.total), goal ?? 528) - 2), hi = Math.min(528, Math.max(lo + 6, Math.max(...xs.map(x => x.total), goal ?? 472) + 2));
  const gp = goal ? Math.max(0, Math.min(100, Math.round((L.total - 472) / (goal - 472) * 100))) : 0;
  return `<div class="card px-home" data-act="goto" data-v="mcat" role="link" tabindex="0" aria-label="Open MCAT practice exams"><div class="row" style="margin:0 0 6px"><h3 class="grow" style="margin:0">MCAT practice exams</h3><span class="muted small">View all \u2192</span></div>
    <div class="px-home-grid"><div class="px-home-nums"><div><b class="px-big">${L.total}</b> <span class="muted small">${pct}th pct</span> ${ch != null ? pxDelta(ch) : ''}</div><div class="muted small">Latest \u00b7 ${esc(L.source)} \u00b7 ${pxDate(L.date)}</div><div class="small mt-xs">Best <b>${P.best.total}</b> <span class="muted">(${MCAT.fmtPct(MCAT.pctTotal(P.best.total))}th)</span></div>
    ${goal ? `<div class="px-gbar"${tip('Goal ' + goal + ' \u00b7 latest ' + L.total + (L.total >= goal ? ' \u00b7 reached' : ' \u00b7 ' + (goal - L.total) + ' to go'))}><i style="width:${gp}%"></i></div><div class="muted small">${L.total >= goal ? 'Goal ' + goal + ' reached' : (goal - L.total) + ' to goal ' + goal}</div>` : ''}</div>
    <div class="px-spark">${pxChart(xs, [{ k: 'total', l: 'Total', c: 'var(--acc)', w: 2 }], lo, hi, goal)}</div></div></div>`; }

// ================= TEMPLATE-DRIVEN PRACTICE EXAMS (non-MCAT) =================
const mcatPx = () => (S.practice || []).filter(x => !x.exam);
const gpxSpec = () => pxCur().sp;
const tplSpec = () => { const t = tplOf().id; if (t === 'mcat') return null; const sp = PRACTICE.spec(t, S.settings.customSections); return sp && (sp.sections.length || t === 'custom') ? sp : null; };
const GPX_COL = ['#6366f1', '#f59e0b', '#22c55e', '#ec4899', '#06b6d4', '#a855f7', '#f97316', '#84cc16', '#64748b', '#ef4444'];
const gpxCol = (sp, k) => { const i = sp.sections.findIndex(s => s[0] === k), sec = sp.sections[i], m = S.subjectMeta || {}, hit = sec && Object.keys(m).find(n => n.toLowerCase() === sec[2].toLowerCase() || n.toLowerCase() === sec[1].toLowerCase()); return hit ? color(hit) : GPX_COL[i % GPX_COL.length]; };
const gpxGoal = () => (S.settings.practiceGoals || {})[pxCur().id] ?? null;
const gpxFmt = (sp, v) => v == null ? '\u2013' : v + (sp.total.unit || '');
const gpxRange = (vals, lo, hi, pad) => { const a = Math.max(lo, Math.min(...vals) - pad), b = Math.min(hi, Math.max(...vals) + pad); return b > a ? [a, b] : [lo, hi]; };
const gpxTip = (sp, s, x) => esc(x.source) + ' \u00b7 ' + pxDate(x.date) + ' \u00b7 ' + s.l + ' ' + x[s.k];
function gpxPass(sp, x) { return sp.pass && x[sp.pass.key] != null ? (x[sp.pass.key] >= sp.pass.at ? ' <span class="px-d up">Pass range</span>' : ' <span class="px-d down">Below ' + sp.pass.at + '</span>') : ''; }
function gpxView() { const cur = pxCur(), sp = cur.sp, t = cur.ct ? { id: cur.id, name: cur.name } : tplOf(), goal = gpxGoal(), none = sp && sp.total.none;
  const secEd = cur.ct ? `<button class="btn" data-act="ctEdit" data-id="${cur.id}">Edit test</button>` : t.id === 'custom' ? `<button class="btn" data-act="gpxSections">Sections</button>` : '';
  const head = `<div class="card"><div class="row wrap gap" style="margin:0"><h3 class="grow" style="margin:0">${cur.ct ? esc(cur.name) : 'Practice exams'}</h3>${secEd}${sp && sp.sections.length ? `${none ? '' : `<button class="btn" data-act="gpxGoal">${goal != null ? 'Goal ' + gpxFmt(sp, goal) : 'Set goal'}</button>`}<button class="btn primary" data-act="gpxEdit">+ Practice exam</button>` : ''}</div>
    <p class="muted small" style="margin:8px 0 0">${esc(sp ? sp.note : '')}</p></div>`;
  const src = !cur.ct && PRACTICE.SOURCES[t.id], foot = src ? `<p class="muted small px-foot">Score scales: <a class="link" href="${src}" target="_blank" rel="noopener">official ${esc(t.name)} scoring</a>.</p>` : '';
  if (!sp || !sp.sections.length) return head + '<div class="card"><p class="muted small">Add your sections (with their min and max scores) to start logging practice exams.</p></div>';
  const P = PRACTICE.summary(S.practice || [], t.id, sp);
  if (!P.n) return head + '<div class="card"><p class="muted small">No practice exams yet. Add your first one to see your trend.</p></div>' + foot;
  const L = P.last, B = P.best, ch = k => P.change[k] || {}, sg = v => v == null ? '\u2013' : (v >= 0 ? '+' : '') + v;
  const cards = none ? statCards([[P.n, 'Exams logged'], [pxDate(L.date), 'Latest \u00b7 ' + esc(L.source)]]) : statCards([[gpxFmt(sp, L.total) + gpxPass(sp, L), 'Latest \u00b7 ' + esc(L.source)], [gpxFmt(sp, B.total), 'Best \u00b7 ' + esc(B.source)], [sg(ch('total').prev), 'vs previous exam'], [sg(ch('total').first), 'vs first exam']]);
  const tv = P.exams.map(x => x.total).concat(goal != null ? [goal] : []), [tLo, tHi] = gpxRange(tv, sp.total.min, sp.total.max, Math.max(sp.total.step, (sp.total.max - sp.total.min) / 20));
  const secs = sp.sections, sv = P.exams.flatMap(x => secs.map(s => x[s[0]]).filter(v => v != null)), smin = Math.min(...secs.map(s => s[3])), smax = Math.max(...secs.map(s => s[4]));
  const [sLo, sHi] = sv.length ? gpxRange(sv, smin, smax, Math.max(1, (smax - smin) / 20)) : [smin, smax];
  const extra = (sp.extra || []).map(([n]) => { const k = n === 'STEM' ? 'stem' : 'ts'; return L[k] != null ? `<div class="stat px-sec"><b>${L[k]}</b><span>${n}</span><span class="px-ch">${pxDelta(ch(k).prev)}</span></div>` : ''; }).join('');
  const tiles = `<div class="px-secs">${secs.map(([k, l]) => `<div class="stat px-sec" style="--c:${gpxCol(sp, k)}"><b>${L[k] ?? '\u2013'}</b><span>${esc(l)}</span><span class="px-ch">${pxDelta(ch(k).prev)}${ch(k).first != null ? ' <span class="muted">' + sg(ch(k).first) + ' since first</span>' : ''}</span></div>`).join('')}${extra}</div>`;
  const legend = secs.map(([k, l]) => `<span class="px-leg"><i style="background:${gpxCol(sp, k)}"></i>${esc(l)}</span>`).join('');
  const rows = P.exams.slice().reverse().map(x => { const i = P.exams.indexOf(x), pv = i ? P.exams[i - 1] : null;
    return `<div class="item" data-act="gpxEdit" data-id="${x.id}"><div class="grow"><div>${esc(x.source)}</div><div class="n">${pxDate(x.date)} \u00b7 ${secs.filter(s => x[s[0]] != null).map(([k, l]) => esc(l) + ' ' + x[k]).join(' \u00b7 ')}${x.notes ? ' \u00b7 ' + esc(x.notes) : ''}</div></div>${none ? '' : `<div class="t">${gpxFmt(sp, x.total)}${gpxPass(sp, x)} ${pv ? pxDelta(+(x.total - pv.total).toFixed(1)) : ''}</div>`}</div>`; }).join('');
  const tip1 = (s, x) => gpxTip(sp, s, x);
  return head + cards + (none ? '' : `<div class="card"><h3>${esc(sp.total.label)}</h3>${pxChart(P.exams, [{ k: 'total', l: sp.total.label, c: 'var(--acc)', w: 2.5 }], tLo, tHi, goal, tip1)}${goal != null ? `<p class="muted small">Goal ${gpxFmt(sp, goal)} \u00b7 ${L.total >= goal ? 'reached' : +(goal - L.total).toFixed(1) + ' to go from latest'}</p>` : ''}</div>`) + `
    <div class="card"><h3>Sections (latest)</h3>${tiles}<div class="px-legs">${legend}</div>${pxChart(P.exams, secs.map(([k, l]) => ({ k, l, c: gpxCol(sp, k) })), sLo, sHi, null, tip1)}</div>
    <div class="card"><h3>All practice exams</h3><div class="list">${rows}</div></div>` + foot; }
ACT.gpxGoal = () => { const sp = gpxSpec(), g = gpxGoal() ?? '';
  dialog(`<h3>Goal score</h3><label>Target ${esc(sp.total.label)} (${sp.total.min}\u2013${sp.total.max})</label><input type="number" name="goal" min="${sp.total.min}" max="${sp.total.max}" step="any" value="${g}">
    <div class="row"><span class="sp"></span><button class="btn" value="cancel" formnovalidate>Cancel</button><button class="btn primary" value="save">Save</button></div>`,
  async (v, f) => { const c = pxCur(); await api('/api/practice-goal', 'POST', { goal: f.goal.value, ...(c.ct ? { exam: c.id } : {}) }); track('goal_created', { goal_type: 'practice_score' }); refresh(); }); };
ACT.gpxEdit = b => { if (b.dataset.tpl) UI.pxTest = null; const cur = pxCur(), sp = cur.sp, t = cur.ct ? { id: cur.id, name: cur.name } : tplOf(), e = b.dataset.id ? (S.practice || []).find(x => x.id === +b.dataset.id) : null, prov = cur.ct ? [] : PRACTICE.PROVIDERS[t.id] || [];
  const sec = sp.sections.map(([k, l, long, lo, hi, st, req]) => `<div><label title="${esc(long)}">${esc(l)}${req ? '' : ' <small class="muted">(optional)</small>'}</label><input type="number" name="${k}" min="${lo}" max="${hi}" step="${st}" inputmode="decimal" value="${e?.[k] ?? ''}" placeholder="${lo}\u2013${hi}"${req ? ' required' : ''}></div>`).join('');
  const tot = sp.total.entered ? `<div><label>${esc(sp.total.label)}</label><input type="number" name="total" min="${sp.total.min}" max="${sp.total.max}" step="${sp.total.endsIn5 ? 10 : sp.total.step}" value="${e?.total ?? ''}" placeholder="${sp.total.min}\u2013${sp.total.max}" required></div>` : '';
  dialog(`<h3>${e ? 'Edit practice exam' : 'Add practice exam'}</h3><div class="row"><div><label>Date</label><input type="date" name="date" value="${e?.date || dayKeyNow()}" required></div><div><label>Source</label><input name="source" maxlength="80" value="${esc(e?.source || '')}" placeholder="${esc(prov[0] || (t.name || 'Practice') + ' test 1')}"${prov.length ? ' list="gpxSrc"' : ''} required>${prov.length ? `<datalist id="gpxSrc">${prov.map(s => `<option value="${esc(s)}">`).join('')}</datalist>` : ''}</div></div>
    <div class="px-form">${sec}${tot}</div><p class="muted small" id="pxTot"></p><label>Notes</label><input name="notes" maxlength="1000" value="${esc(e?.notes || '')}">
    <div class="row">${e ? '<button class="btn danger" value="del" formnovalidate>Delete</button>' : ''}<span class="sp"></span><button class="btn" value="cancel" formnovalidate>Cancel</button><button class="btn primary" value="save">Save</button></div>`,
  async (v, f) => { if (v === 'del') await api('/api/practice/' + e.id, 'DELETE'); else { const body = { date: f.date.value, source: f.source.value, notes: f.notes.value, ...(cur.ct ? { exam: cur.id } : {}) }; sp.sections.forEach(([k]) => { body[k] = f[k].value; }); if (sp.total.entered) body.total = f.total.value;
    await api(e ? '/api/practice/' + e.id : '/api/practice', e ? 'PUT' : 'POST', body); if (!e) track('practice_exam_logged', { exam: cur.ct ? 'custom_test' : t.id }); } refresh(); });
  const f = $('dlgForm'), upd = () => { if (!$('pxTot')) { f.oninput = null; return; } /* the form is reused by later dialogs */ if (sp.total.entered) return; const x = {}; sp.sections.forEach(([k]) => { x[k] = f[k].value === '' ? null : +f[k].value; }); if (sp.total.none) return; const v = PRACTICE.totalOf(sp, x); $('pxTot').textContent = sp.total.label + ': ' + gpxFmt(sp, v); }; f.oninput = upd; upd(); };
ACT.gpxSections = () => { const cur = S.settings.customSections || [], row = (d = {}) => `<div class="row gpx-sec"><div class="grow"><label>Section</label><input name="sl" maxlength="40" value="${esc(d.l || '')}"></div><div><label>Min</label><input type="number" name="smin" step="1" value="${d.min ?? 0}" style="width:90px"></div><div><label>Max</label><input type="number" name="smax" step="1" value="${d.max ?? 100}" style="width:90px"></div></div>`;
  dialog(`<h3>Practice-exam sections</h3><p class="muted small">Name each scored section with its lowest and highest score. Leave a name blank to remove it. The total is the sum of the sections.</p>${[...cur, {}, {}].slice(0, 10).map(row).join('')}
    <div class="row"><span class="sp"></span><button class="btn" value="cancel" formnovalidate>Cancel</button><button class="btn primary" value="save">Save</button></div>`,
  async (v, f) => { const L = [...f.querySelectorAll('.gpx-sec')].map(r => ({ l: r.querySelector('[name=sl]').value, min: +r.querySelector('[name=smin]').value, max: +r.querySelector('[name=smax]').value })).filter(d => d.l.trim());
    await api('/api/practice-sections', 'POST', { sections: L }); refresh(); }); };
function gpxHomeCard() { const sp = tplSpec(), t = tplOf(); if (!sp || !sp.sections.length) return '';
  const P = PRACTICE.summary(S.practice || [], t.id), goal = (S.settings.practiceGoals || {})[t.id] ?? null, title = esc(t.id === 'custom' ? 'Practice exams' : t.name + ' practice exams');
  if (!P.n) return `<div class="card px-home px-empty"><div class="row wrap gap" style="margin:0"><div class="grow"><h3 style="margin:0">${title}</h3><p class="muted small" style="margin:4px 0 0">Log a practice test to track your score over time.</p></div><button class="btn primary" data-act="gpxEdit" data-tpl="1">+ Log first exam</button></div></div>`;
  const L = P.last, ch = P.change.total.prev, xs = P.exams.slice(-12), [lo, hi] = gpxRange(xs.map(x => x.total).concat(goal != null ? [goal] : []), sp.total.min, sp.total.max, Math.max(sp.total.step, (sp.total.max - sp.total.min) / 30));
  const gp = goal != null && goal > sp.total.min ? Math.max(0, Math.min(100, Math.round((L.total - sp.total.min) / (goal - sp.total.min) * 100))) : 0;
  return `<div class="card px-home" data-act="goto" data-v="mcat" role="link" tabindex="0" aria-label="Open practice exams"><div class="row" style="margin:0 0 6px"><h3 class="grow" style="margin:0">${title}</h3><span class="muted small">View all \u2192</span></div>
    <div class="px-home-grid"><div class="px-home-nums"><div><b class="px-big">${gpxFmt(sp, L.total)}</b> <span class="muted small">${esc(sp.total.label)}</span> ${ch != null ? pxDelta(ch) : ''}${gpxPass(sp, L)}</div><div class="muted small">Latest \u00b7 ${esc(L.source)} \u00b7 ${pxDate(L.date)}</div><div class="small mt-xs">Best <b>${gpxFmt(sp, P.best.total)}</b></div>
    ${goal != null ? `<div class="px-gbar"><i style="width:${gp}%"></i></div><div class="muted small">${L.total >= goal ? 'Goal ' + gpxFmt(sp, goal) + ' reached' : +(goal - L.total).toFixed(1) + ' to goal ' + gpxFmt(sp, goal)}</div>` : ''}</div>
    <div class="px-spark">${pxChart(xs, [{ k: 'total', l: sp.total.label, c: 'var(--acc)', w: 2 }], lo, hi, goal, (s, x) => gpxTip(sp, s, x))}</div></div></div>`; }

// ================= DASHBOARD TO-DOS =================
function todoCard() { const T = dayKeyNow(), wk = dk(addD(k2d(T), 7)), open = S.tasks.filter(x => !x.done), by = (a, b) => (a.due || '').localeCompare(b.due || '') || PRI[a.priority] - PRI[b.priority] || a.id - b.id;
  const groups = [['overdue', open.filter(x => x.due && x.due < T).sort(by)], ['today', open.filter(x => x.due === T).sort(by)], ['soon', open.filter(x => x.due > T && x.due <= wk).sort(by)], ['inbox', open.filter(x => !x.due).sort(by).slice(0, 3)]];
  const lbl = (g, x) => g === 'overdue' ? 'Overdue' : g === 'today' ? 'Today' : g === 'soon' ? fmtDate(k2d(x.due), { weekday: 'short', day: 'numeric' }) : 'Inbox';
  const items = groups.flatMap(([g, xs]) => xs.map(x => `<div class="todo-it ${g}" data-id="${x.id}"><input type="checkbox" class="chk" data-chg="todoChk" data-id="${x.id}" aria-label="Mark done: ${esc(x.title)}"><span class="todo-t">${esc(x.title)}</span>${x.subject ? `<span class="dot" style="background:${color(x.subject)}" title="${esc(x.subject)}"></span>` : ''}<span class="pill todo-when ${g === 'overdue' ? 'high' : ''}">${lbl(g, x)}</span></div>`)).join('');
  const later = open.filter(x => x.due > wk).length;
  return `<div class="card todo-card"><div class="row" style="margin:0 0 8px"><h3 class="grow" style="margin:0">To-dos</h3><button class="btn" data-act="todoAll">See all \u2192</button></div>
    <div class="todo-add"><input id="tdT" placeholder="Add a to-do..." maxlength="200" data-inp="todoKey" aria-label="New to-do"><input type="date" id="tdD" aria-label="Due date"><select id="tdS" aria-label="Subject">${opt(S.subjects, '', 'Subject')}</select><button class="btn primary" data-act="todoAdd">Add</button></div>
    <div class="todo-list" id="todoList">${items || '<p class="muted small todo-empty">Nothing due. Add a to-do above, or plan your week on the <a href="#" class="link" data-act="todoAll">To-dos page</a>.</p>'}</div>
    <div class="todo-more muted small" id="todoMore" hidden></div>${later ? `<span hidden id="todoLater" data-n="${later}"></span>` : ''}</div>`; }
const todoRO = window.ResizeObserver ? new ResizeObserver(() => todoFit()) : null;
function todoFit() { const L = $('todoList'), M = $('todoMore'); if (!L || !M) return; if (todoRO && !L._ro) { L._ro = 1; todoRO.observe(L); } const its = [...L.querySelectorAll('.todo-it')]; its.forEach(i => { i.hidden = false; }); M.hidden = false; M.innerHTML = '+0 more';
  const later = +($('todoLater')?.dataset.n || 0), lim = L.clientHeight; let hid = 0;
  for (const i of its) if (hid || i.offsetTop + i.offsetHeight > lim + 0.5) { i.hidden = true; hid++; }
  const n = hid + later; M.hidden = !n; M.innerHTML = n ? `+${n} more \u00b7 <a href="#" class="link" data-act="todoAll">see all</a>` : ''; }
addEventListener('resize', () => { if (view === 'dash') todoFit(); });
ACT.todoAll = () => { UI.taskView = 'scheduled'; go('plan'); };
ACT.todoAdd = async () => { const t = $('tdT').value.trim(); if (!t) return $('tdT').focus(); await api('/api/tasks', 'POST', { title: t, due: $('tdD').value, subject: $('tdS').value }); track('todo_created', { source: 'dashboard' }); toast('To-do added'); await refresh(); $('tdT')?.focus(); };
ACT.todoKey = (b, e) => { b.onkeydown ||= ev => { if (ev.key === 'Enter') { ev.preventDefault(); ACT.todoAdd(); } }; };
ACT.todoChk = async b => { const row = b.closest('.todo-it'); if (b.checked && row) { row.classList.add('done'); await new Promise(r => setTimeout(r, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 420)); } return ACT.taskDone(b); };
