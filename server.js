'use strict';
// StudyHertz - zero-dependency Node server
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const auth = require('./lib/auth'), csv = require('./lib/csv'), stats = require('./lib/stats'), analytics = require('./lib/analytics');
const reqlog = require('./lib/reqlog'), usage = require('./lib/usage'), reports = require('./lib/reports'), achN = require('./lib/achnotify'), TSpec = require('./public/trophy-spec.js');
const mix = require('./public/mix.js');
const Segments = require('./public/segments.js');
const MCAT = require('./public/mcat.js');
const PRACTICE = require('./public/practice.js');
const { Store, PALETTE, TEMPLATES } = require('./lib/store');
const SubjectColor = require('./public/color-clamp.js');
const oauthLib = require('./lib/oauth');
const billing = require('./lib/billing');

// Google Ads sign-up conversion label (empty = no conversion event). Env var or oauth.config.json-style ads.config.json.
const ADS_SIGNUP_LABEL = String(process.env.CONVERSION_LABEL_SIGNUP || (() => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'ads.config.json'), 'utf8')).CONVERSION_LABEL_SIGNUP || ''; } catch { return ''; } })()).replace(/[^A-Za-z0-9_-]/g, '');
// Google Analytics 4 measurement ID (empty = GA off). Loaded client-side only after cookie consent.
// GA4 Measurement Protocol API secret (GA Admin > Data streams > Measurement Protocol API secrets). Empty = no server-side purchase events.
const GA_API_SECRET = String(process.env.GA_API_SECRET || '').trim();
const GA_ID = /^G-[A-Z0-9]{4,20}$/.test(String(process.env.GA_MEASUREMENT_ID || '').trim()) ? String(process.env.GA_MEASUREMENT_ID).trim() : '';
// Terms/Privacy versions. Bump terms to require every user to re-accept on next visit.
const LEGAL = { terms: '1.1', privacy: '1.1', effective: '2026-10-27',
  checkbox: 'I agree to the Terms of Service and acknowledge the Privacy Policy.',
  summary: 'We updated our Terms of Service (v1.1) and Privacy Policy (v1.1) for paid plans: new accounts get a 30-day free trial, then StudyHertz costs US$4.99/month or US$39/year. The new section covers automatic renewal, how to cancel, refunds, and what happens if you don\'t subscribe (your account becomes read-only; your data is never deleted). Stripe now processes payments. Accounts created before October 28, 2026 keep free access.' };
// Neutral birth-year gate: only years that guarantee age 13+ pass (COPPA). The birth year itself is not stored.
const ageOk = by => { const y = Number(by), now = new Date().getUTCFullYear(); return Number.isInteger(y) && y >= 1900 && y <= now && now - y >= 14; };
const AGE_BLOCK = "Sorry, we can't create an account for you right now.";
const SESSION_DAYS = 30, PUBLIC = path.join(__dirname, 'public');
const DAY = 864e5;
const INDEXNOW = require('./lib/indexnow');
const i18n = require('./lib/i18n');
const affiliates = require('./lib/affiliates');
const openaiAds = require('./lib/openai-ads');
const tiktokAds = require('./lib/tiktok-ads');
const EXAMS = require('./lib/exams');
const STATIC = { '/': 'index.html', ...Object.fromEntries(EXAMS.ORDER.map(s => ['/' + s, 'index.html'])), '/i18n.js': 'i18n.js', ...Object.fromEntries(Object.keys(require('./lib/i18n').ROUTES).map(r => [r, 'index.html'])), ...Object.fromEntries(require('./lib/i18n').LANGS.filter(l => l !== 'en').map(l => ['/i18n/' + l.toLowerCase() + '.json', 'i18n/' + l.toLowerCase() + '.json'])), '/BingSiteAuth.xml': 'BingSiteAuth.xml', '/index.html': 'index.html', '/app.js': 'app.js', '/mix.js': 'mix.js', '/mcat.js': 'mcat.js', '/templates.js': 'templates.js', '/tz.js': 'tz.js', '/practice.js': 'practice.js', '/trophy-spec.js': 'trophy-spec.js', '/trophy-tier.js': 'trophy-tier.js', '/trophy-art.js': 'trophy-art.js', '/color-clamp.js': 'color-clamp.js', '/segments.js': 'segments.js', '/duration.js': 'duration.js', '/html-duration-picker.js': 'html-duration-picker.js',
  '/style.css': 'style.css', '/favicon.svg': 'favicon.svg',
  '/manifest.webmanifest': 'manifest.webmanifest', '/sw.js': 'sw.js', '/icon-192.png': 'icon-192.png', '/icon-512.png': 'icon-512.png', '/apple-touch-icon.png': 'apple-touch-icon.png', '/favicon.ico': 'favicon.ico', '/favicon-32.png': 'favicon-32.png', '/terms': 'terms.html', '/terms.html': 'terms.html', '/terms/v1.0': 'terms-v1.0.html', '/terms/v1.1': 'terms.html', '/consent.js': 'consent.js', '/privacy': 'privacy.html', '/affiliates': 'affiliates.html', '/privacy.html': 'privacy.html', '/pricing': 'index.html', '/og-image.png': 'og-image.png' };
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon', '': 'text/plain; charset=utf-8' };
// ---- SEO: per-page head for /pricing (same SPA shell), robots.txt, sitemap.xml
const SITE = 'https://studyhertz.com';
const PRICING_DESC = 'StudyHertz pricing: every account starts with a 30-day free trial, no card required. Then US$4.99 per month or US$39 per year. Cancel anytime.';
const pricingHead = html => html.replace(/<title>[^<]*<\/title>/, '<title>Pricing: 30-Day Free Trial, then $4.99/month | StudyHertz</title>')
  .replace(/(<meta name="description" content=")[^"]*/, '$1' + PRICING_DESC).replace(/(<link rel="canonical" href=")[^"]*/, '$1' + SITE + '/pricing')
  .replace(/(<meta property="og:url" content=")[^"]*/, '$1' + SITE + '/pricing').replace(/(<meta property="og:title" content=")[^"]*/, '$1StudyHertz Pricing')
  .replace(/(<meta property="og:description" content=")[^"]*/, '$1' + PRICING_DESC).replace(/(<meta name="twitter:title" content=")[^"]*/, '$1StudyHertz Pricing').replace(/(<meta name="twitter:description" content=")[^"]*/, '$1' + PRICING_DESC);
// Real 404 page for unknown non-API paths (status 404, noindex)
const NOT_FOUND_HTML = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Page not found | StudyHertz</title><link rel="stylesheet" href="/style.css"></head><body><main style="max-width:560px;margin:15vh auto;padding:20px;text-align:center"><h1>Page not found</h1><p class="muted">That page does not exist.</p><p><a class="btn primary" href="/">Go to StudyHertz</a></p></main></body></html>\n';
const SEO = require('./lib/seo');
const str = (v, max = 200) => String(v ?? '').trim().slice(0, max);
const isDateKey = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));
const numIn = (v, lo, hi) => { const n = Number(v); if (!Number.isFinite(n) || n < lo || n > hi) throw new Error(`value must be between ${lo} and ${hi}`); return n; };
const COLOR = /^#[0-9a-fA-F]{6}$/;
// Build id for /api/version and the studyhertz-build meta tag. Content hash of the shell files
// the service worker must refresh; memoized on size+mtime so a deploy is visible without a restart.
const BUILD_FILES = ['public/sw.js', 'public/index.html', 'public/app.js', 'public/style.css'];
let buildMemo = { sig: '', id: '' };
function buildId() {
  const sig = BUILD_FILES.map(rel => { const st = fs.statSync(path.join(__dirname, rel)); return st.size + ':' + st.mtimeMs; }).join('|');
  if (sig === buildMemo.sig) return buildMemo.id;
  const h = crypto.createHash('sha1'); for (const rel of BUILD_FILES) h.update(fs.readFileSync(path.join(__dirname, rel)));
  buildMemo = { sig, id: h.digest('base64url').slice(0, 16) }; return buildMemo.id;
}
function stampBuild(html) {
  const id = buildId();
  if (html.includes('name="studyhertz-build"')) return html.replace(/(<meta name="studyhertz-build" content=")[^"]*/, '$1' + id);
  return html.replace('<head>', '<head><meta name="studyhertz-build" content="' + id + '">');
}
// Tab icon for one accent: same tile + contrasting wave as the in-app mark. The hex is the path, so the URL can be cached forever.
function accentIconSvg(hex) {
  const n = parseInt(hex, 16), lin = c => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const L = 0.2126 * lin(n >> 16) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  const wave = (1.05 / (L + 0.05)) >= ((L + 0.05) / 0.0535) ? '#ffffff' : '#0b0d18';
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#' + hex.toLowerCase() + '"/><path d="M4 16c2-7 4-7 6 0s4 7 6 0 4-7 6 0 4 7 6 0" fill="none" stroke="' + wave + '" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
}

// days on which the daily goal was met (weekend goal honored)
function goalDaysMet(ud, h = stats.ctxOf(ud.settings)) { const g = (ud.settings && ud.settings.goals) || {}, by = stats.computeStats(ud.sessions || [], { dayStartHour: h }).byDay;
  return Object.keys(by).filter(k => { const gs = stats.goalFor(stats.keyToDate(k), g); return gs > 0 && by[k] >= gs; }).length; }
function createApp(opts = {}) {
  // DATA_DIR (e.g. a mounted disk) holds data.db and approved reports; defaults to the repo folder for local installs.
  const dataDir = opts.dataDir || process.env.DATA_DIR || null; if (dataDir) fs.mkdirSync(dataDir, { recursive: true });
  const store = new Store(opts.dataFile || path.join(dataDir || __dirname, 'data.json'));
  const fetchImpl = opts.fetch || globalThis.fetch;
  let SMS = null, SMT = 0; const sitemapState = () => { if (!SMS || Date.now() - SMT > 3600e3) { SMS = SEO.computeState({ dir: dataDir }); SMT = Date.now(); } return SMS; };
  const logDir = opts.logDir !== undefined ? opts.logDir : (dataDir ? path.join(dataDir, 'logs') : null);
  const deploys = require('./lib/deploys').createDeploys({ dir: dataDir });
  const rlog = reqlog.createLogger({ dir: logDir, stdout: opts.requestLog ?? (!opts.quiet && !process.env.NODE_TEST_CONTEXT), ...(opts.logOut ? { out: opts.logOut } : {}) });
  const reportsDir = opts.reportsDir || (dataDir ? path.join(dataDir, 'reports', 'approved') : path.join(__dirname, '..', 'mcat-tracker-reports', 'approved'));
  // behind a reverse proxy (Render, Cloudflare) the socket address is the proxy's; TRUST_PROXY=1 uses the forwarded client IP
  const trustProxy = opts.trustProxy ?? process.env.TRUST_PROXY === '1';
  const clientIp = req => (trustProxy && (String(req.headers['cf-connecting-ip'] || '').trim() || String(req.headers['x-forwarded-for'] || '').split(',')[0].trim())) || req.socket.remoteAddress || '?';
  const secureCookies = opts.secureCookies ?? process.env.NODE_ENV === 'production';
  const minSessionSec = opts.minSessionSec ?? 30;
  const ipLimiter = new auth.RateLimiter(opts.ipMaxAttempts || 20, 15 * 60e3);
  const userLimiter = new auth.RateLimiter(opts.userMaxAttempts || 5, 15 * 60e3);
  const reportLimiter = new auth.RateLimiter(opts.reportMax || 5, 60 * 60e3);
  const regLimiter = new auth.RateLimiter(opts.regMax || 10, 60 * 60e3); // sign-up attempts per IP per hour
  const oauthLimiter = new auth.RateLimiter(opts.oauthMax || 30, 15 * 60e3);
  const oauth = new oauthLib.OAuth(opts.oauth || oauthLib.loadConfig(process.env, path.join(__dirname, 'oauth.config.json')), { fetchFn: opts.fetch || fetch });
  const oauthProviders = () => oauth.enabled().map(id => ({ id, label: oauthLib.PROVIDERS[id].label }));
  // Find or create the account for a verified provider identity. Links to an existing account only by a verified email.
  function oauthAccount(id, ip) {
    const same = i => i.provider === id.provider && i.sub === id.sub;
    let u = store.db.users.find(x => (x.identities || []).some(same)), created = false;
    if (!u && id.email && id.emailVerified) u = store.db.users.find(x => (x.email && x.emailVerified && x.email === id.email) || (x.identities || []).some(i => i.emailVerified && i.email === id.email));
    if (!u && !(ip && ip.create)) { if (store.db.users.length && !store.db.config.openRegistration) throw new Error('Registration is disabled'); return { pending: true }; }
    if (!u) {
      if (store.db.users.length && !store.db.config.openRegistration) throw new Error('Registration is disabled');
      const seed = (id.login || (id.email && !id.privateRelay ? id.email.split('@')[0] : '') || id.name || id.provider).replace(/[^a-zA-Z0-9_.-]+/g, '').slice(0, 24) || id.provider;
      let name = seed.length >= 3 ? seed : seed + '-user', n = 1; while (store.findUser(name)) name = seed.slice(0, 24) + '-' + (++n);
      u = store.addUser({ username: name, salt: null, hash: null }); created = true;
      if (id.email && id.emailVerified) { u.email = id.email; u.emailVerified = true; }
    }
    u.identities ||= []; const ex = u.identities.find(same);
    if (ex) Object.assign(ex, { email: id.email, emailVerified: id.emailVerified, lastLogin: new Date().toISOString() });
    else u.identities.push({ provider: id.provider, sub: id.sub, email: id.email, emailVerified: id.emailVerified, ...(id.privateRelay ? { privateRelay: true } : {}), linked: new Date().toISOString() });
    if (id.name && !u.displayName) u.displayName = String(id.name).slice(0, 80); // Apple sends the name only once: keep the first one we get
    store.save(); return { u, created };
  }
  // first-touch attribution + browser language, saved once when an account is created (email or OAuth).
  // Sources: the sign-up body (localStorage copy), else the sh_ft cookie set on the very first page load.
  const ATTR_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid', 'fbclid', 'msclkid', 'ttclid', 'oppref', 'olref', 'ts', 'referrer', 'landing'];
  function cleanAttr(x) { const a = {}; if (!x || typeof x !== 'object') return a;
    for (const k of ATTR_KEYS) if (typeof x[k] === 'string' && x[k] && !x[k].includes('@')) a[k] = x[k].slice(0, k === 'referrer' || k === 'landing' ? 200 : k === 'oppref' || k === 'olref' || k === 'ttclid' ? 2000 : 100); // oppref is OpenAI's opaque click id: kept unmodified
    if (a.referrer && !/^https?:\/\//.test(a.referrer)) delete a.referrer; if (a.landing && !a.landing.startsWith('/')) delete a.landing;
    // landing_exam: template id of the per-test landing (/lsat, ?exam=lsat); validated, else derived from the landing path
    const le = EXAMS.idFor(x.landing_exam) || (a.landing ? EXAMS.idFor((/^\/([a-z0-9]+)\/?(?:\?|$)/.exec(a.landing) || [])[1] || (/[?&]exam=([a-z0-9]+)/i.exec(a.landing) || [])[1]) : null);
    if (le) a.landing_exam = le; else delete a.landing_exam; return a; }
  const cleanLang = l => { const s = String(l || '').split(',')[0].split(';')[0].trim(); return /^[A-Za-z]{2,3}(-[A-Za-z0-9]{1,8}){0,3}$/.test(s) ? s.slice(0, 35) : ''; };
  function saveSignupMeta(u, req, j) { let changed = false;
    if (!u.attribution) { let a = cleanAttr(j && j.ft); if (!Object.keys(a).length) { try { a = cleanAttr(JSON.parse(auth.parseCookies(req.headers.cookie).sh_ft || 'null')); } catch { a = {}; } }
      if (Object.keys(a).length) { u.attribution = a; changed = true; } }
    if (!u.signupLang) { const l = cleanLang(j && j.lang) || cleanLang(req.headers['accept-language']); if (l) { u.signupLang = l; changed = true; } }
    if (j && j.ads === true && !u.adsOk) { u.adsOk = true; changed = true; }
    if (changed) store.save(); oaiSignup(u); ttSignup(u); }
  // ChatGPT Ads conversions (Conversions API), only for people who accepted advertising cookies. Sent once per account.
  const oai = openaiAds.create(opts.oaiEnv || process.env, { fetch: opts.oaiFetch });
  const oaiPending = new Set();
  // signup conversions point at the per-test landing page when there was one (OpenAI has no category field; source_url carries it)
  const examUrl = a => { const s = EXAMS.slugFor(a && a.landing_exam); return SITE + '/' + (s || ''); };
  function oaiSignup(u) { if (!oai.enabled || !u || !u.adsOk || (u.oai && u.oai.reg) || oaiPending.has(u.id)) return;
    const at = Date.parse(u.created) || Date.now(); if (Date.now() - at > 6.5 * 864e5) return; // the API accepts events from the last 7 days
    const a = u.attribution || {}, base = { at, url: examUrl(a), oppref: a.oppref, uid: u.id }; oaiPending.add(u.id);
    oai.send([{ ...base, id: 'reg_u' + u.id, type: 'registration_completed' }, { ...base, id: 'trial_u' + u.id, type: 'trial_started', plan: 'trial' }])
      .then(r => { if (r.sent) { u.oai = { ...(u.oai || {}), reg: new Date().toISOString(), ...(oai.validateOnly ? { validateOnly: true } : {}) }; store.save(); } }).finally(() => oaiPending.delete(u.id)); }
  function oaiPurchase(u, c) { if (!oai.enabled || !u || !u.adsOk || !c || !c.txn) return Promise.resolve(false);
    const a = u.attribution || {};
    const b = { id: c.txn, at: Date.now(), url: SITE + '/', oppref: a.oppref, uid: u.id, plan: c.plan, amount: Math.round((Number(c.value) || 0) * 100), currency: c.currency || 'USD' };
    return oai.send([{ ...b, type: 'order_created' }, ...(c.plan === 'lifetime' ? [] : [{ ...b, type: 'subscription_created' }])]).then(r => r.sent); } // order_created id = checkout session, shared with the browser pixel
  function oaiCheckout(u, sid, plan) { if (!oai.enabled || !u || !u.adsOk || !sid) return; const a = u.attribution || {};
    oai.send([{ id: 'ic_' + sid, type: 'checkout_started', at: Date.now(), url: SITE + '/', oppref: a.oppref, uid: u.id, plan, amount: Math.round((Number((billing.PLANS[plan] || billing.PLANS.monthly).amount) || 0) * 100), currency: 'USD' }]).catch(() => {}); }
  // TikTok Events API, same rules: ad-cookie consent only, once per account; event_id matches the browser ttq event for dedup
  const tt = tiktokAds.create(opts.ttEnv || process.env, { fetch: opts.ttFetch });
  const ttPending = new Set();
  function ttSignup(u) { if (!tt.enabled || !u || !u.adsOk || (u.tt && u.tt.reg) || ttPending.has(u.id)) return;
    const at = Date.parse(u.created) || Date.now(); if (Date.now() - at > 6.5 * 864e5) return; // the API accepts events from the last 7 days
    const a = u.attribution || {}; ttPending.add(u.id);
    tt.send([{ id: 'reg_u' + u.id, event: 'CompleteRegistration', at, url: examUrl(a), ttclid: a.ttclid, uid: u.id, email: u.email, ...(a.landing_exam ? { props: { content_category: 'exam_' + a.landing_exam } } : {}) }])
      .then(r => { if (r.sent) { u.tt = { ...(u.tt || {}), reg: new Date().toISOString() }; store.save(); } }).finally(() => ttPending.delete(u.id)); }
  function ttPurchase(u, c) { if (!tt.enabled || !u || !u.adsOk || !c || !c.txn) return Promise.resolve(false);
    const a = u.attribution || {};
    const base = { at: Date.now(), url: SITE + '/', ttclid: a.ttclid, uid: u.id, email: u.email, plan: c.plan, value: Number(c.value) || 0, currency: c.currency || 'USD' };
    return tt.send([{ ...base, id: c.txn, event: 'Purchase' }, ...(c.plan === 'lifetime' ? [] : [{ ...base, id: 'sub_' + c.txn, event: 'Subscribe' }])]).then(r => r.sent); }
  function ttCheckout(u, sid, plan) { if (!tt.enabled || !u || !u.adsOk || !sid) return; const a = u.attribution || {};
    tt.send([{ id: 'ic_' + sid, event: 'InitiateCheckout', url: SITE + '/', ttclid: a.ttclid, uid: u.id, email: u.email, plan, value: Number((billing.PLANS[plan] || billing.PLANS.monthly).amount) || 0, currency: 'USD' }]).catch(() => {}); }
  const ttViews = new Set(), ttHits = new Map();
  function ttRate(ip) { const now = Date.now(), h = ttHits.get(ip) || { t: now, n: 0 }; if (now - h.t > 6e4) { h.t = now; h.n = 0; } h.n++; ttHits.set(ip, h); if (ttHits.size > 5000) ttHits.clear(); return h.n <= 30; }
  function ttViewProps(path, title, exam) { const id = 'page' + (path === '/' ? '_home' : path.replace(/[^a-z0-9]+/gi, '_').toLowerCase()).slice(0, 60), cat = EXAMS.idFor(exam) || EXAMS.idFor(path.slice(1));
    const p = { content_type: 'product', content_id: id, content_name: title || 'StudyHertz', currency: 'USD', value: 0, contents: [{ content_id: id, content_name: title || 'StudyHertz', quantity: 1, price: 0 }] };
    if (cat) { p.content_category = 'exam_' + cat; p.contents[0].content_category = p.content_category; } return p; }
  function recordConsent(u, method, req) {
    store.sql.addConsent({ user_id: u.id, terms_version: LEGAL.terms, privacy_version: LEGAL.privacy, ts: new Date().toISOString(), method, ip: clientIp(req), ua: String(req.headers['user-agent'] || '').slice(0, 400), checkbox_text: LEGAL.checkbox });
    u.termsVersion = LEGAL.terms; u.privacyVersion = LEGAL.privacy; store.save();
  }
  // ---- billing (Stripe, TEST mode unless STRIPE_ALLOW_LIVE=1). Off entirely unless all keys are set.
  const bcfg = opts.billing ? { ...billing.loadConfig({}), ...opts.billing } : billing.loadConfig();
  if (billing.liveKey(bcfg) && !bcfg.allowLive && !opts.quiet) console.warn('Stripe LIVE key detected: billing stays OFF (test mode only).');
  const stripe = billing.client(bcfg, opts.stripeFetch || globalThis.fetch);
  const bstat = u => billing.status(u, store.sql.subscription(u.id), bcfg);
  // ---- referrals: friend gets +30 trial days at sign-up; referrer gets +30 days when the friend logs a first study session.
  const REF_DAYS = 30, REF_CAP = Number(opts.referralCap || process.env.REFERRAL_CAP || 12), REF_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const refNorm = c => { const s = String(c || '').trim().toUpperCase(); return /^[A-Z0-9]{6,12}$/.test(s) ? s : ''; };
  const refUser = c => { const s = refNorm(c); return s ? store.db.users.find(x => x.refCode === s) : null; };
  function refCodeOf(u) { if (!u.refCode) { let c; do { c = ''; for (const b of crypto.randomBytes(8)) c += REF_ABC[b % 32]; } while (store.db.users.some(x => x.refCode === c)); u.refCode = c; store.save(); } return u.refCode; }
  const emailsOf = u => new Set([u.email, ...(u.identities || []).map(i => i.email)].filter(Boolean).map(e => String(e).toLowerCase()));
  // Called once, right after a NEW account is created. Returns true when the referral was accepted.
  function applyReferral(nu, code) {
    const ref = refUser(code); if (!ref || ref.id === nu.id || nu.referral) return false;
    const a = emailsOf(nu), b = emailsOf(ref); for (const e of a) if (b.has(e)) return false; // same email = self-referral
    if ((nu.identities || []).some(i => (ref.identities || []).some(k => k.provider === i.provider && k.sub === i.sub))) return false; // same OAuth identity
    nu.referral = { by: ref.id, code: ref.refCode, at: new Date().toISOString(), status: 'pending' };
    nu.billing ||= {}; nu.billing.trialBonusDays = (Number(nu.billing.trialBonusDays) || 0) + REF_DAYS; store.save(); return true;
  }
  // Called after the referred user logs a study session; rewards the referrer once.
  function rewardReferral(u) {
    const r = u.referral; if (!r || r.status !== 'pending') return;
    const ref = store.userById(r.by); if (!ref) { r.status = 'void'; return; }
    const credits = ref.referralCredits ||= [];
    if (credits.some(c => c.from === u.id)) { r.status = 'rewarded'; return; }
    if (credits.length >= REF_CAP) { r.status = 'capped'; r.cappedAt = new Date().toISOString(); return; }
    const st = bstat(ref), now = Date.now(), c = { from: u.id, days: REF_DAYS, at: new Date(now).toISOString(), unseen: true };
    if (st.subscribed) c.kind = 'stripe_pending'; // recorded only; applied to the Stripe subscription by an admin step (see docs/referrals.md)
    else if (st.exempt) c.kind = 'exempt'; // admin / comped / early users: nothing to extend
    else { const b = ref.billing ||= {}, prev = Number(b.trialBonusDays) || 0;
      if (st.enabled) { const base = (Date.parse(b.trialStart || ref.created) || now) + bcfg.trialDays * DAY, newEnd = Math.max(Date.parse(st.trialEnds) || now, now) + REF_DAYS * DAY;
        b.trialBonusDays = Math.round((newEnd - base) / DAY); } else b.trialBonusDays = prev + REF_DAYS;
      c.kind = 'trial'; c.addedDays = b.trialBonusDays - prev; }
    credits.push(c); r.status = 'rewarded'; r.rewardedAt = c.at;
  }
  const checkoutLimiter = new auth.RateLimiter(opts.checkoutMax || 20, 60 * 60e3);
  const baseUrl = req => String(opts.baseUrl || process.env.PUBLIC_BASE_URL || process.env.OAUTH_BASE_URL || ('http://' + (req.headers.host || 'localhost'))).replace(/\/$/, '');
  // paths an expired trial may still POST to (read-only otherwise; data is never deleted)
  const READONLY_OK = new Set(['/api/password', '/api/account/email', '/api/reports', '/api/achievements/seen', '/api/flags', '/api/timer/stop', '/api/timer/discard', '/api/referral/seen', '/api/attribution', '/api/affiliates/apply', '/api/affiliates/connect']);
  // affiliate program (Connect payouts: test key only unless AFFILIATE_PAYOUTS_LIVE=1)
  const aff = affiliates.create(store.sql.db, { env: process.env, connectKey: opts.affConnectKey, payoutsLive: opts.affPayoutsLive, fetch: opts.affFetch, now: opts.now,
    secret: 'aff:' + (process.env.SESSION_SECRET || store.dbFile || 'sh'), secure: /^https:/.test(String(opts.baseUrl || process.env.PUBLIC_BASE_URL || 'https://studyhertz.com')), emailsOfUser: id => { const x = store.userById(id); return x ? emailsOf(x) : new Set(); } });
  const clearAff = 'sh_aff=; Path=/; HttpOnly; Max-Age=0; SameSite=Lax';
  async function ensureCustomer(user) {
    const prev = store.sql.subscription(user.id); if (prev && prev.customer_id) return prev.customer_id;
    const c = await stripe('POST', '/customers', { name: user.username, ...(user.email ? { email: user.email } : {}), metadata: { uid: String(user.id) } }, 'sh-cust-' + user.id + '-' + user.created);
    store.sql.upsertSub({ user_id: user.id, customer_id: c.id, updated: new Date().toISOString() }); return c.id;
  }
  function applySub(uid, sub, extra = {}) {
    const prev = store.sql.subscription(uid) || {};
    store.sql.upsertSub({ user_id: uid, customer_id: (typeof sub.customer === 'string' ? sub.customer : sub.customer && sub.customer.id) || prev.customer_id, subscription_id: sub.id, status: sub.status,
      plan: billing.planOf(sub, bcfg), price_id: (sub.items && sub.items.data && sub.items.data[0] && sub.items.data[0].price && sub.items.data[0].price.id) || null, current_period_end: billing.periodEnd(sub),
      cancel_at_period_end: sub.cancel_at_period_end ? 1 : 0, payment_failed: extra.payment_failed !== undefined ? extra.payment_failed : sub.status === 'active' ? 0 : prev.payment_failed || 0, updated: new Date().toISOString() });
  }
  // Account deletion: cancel any live Stripe subscription first (immediately, no refund). If Stripe fails, nothing is deleted.
  async function deleteAccount(target) {
    const sub = store.sql.subscription(target.id);
    if (sub && sub.subscription_id && !['canceled', 'incomplete_expired'].includes(sub.status)) {
      if (!bcfg.secretKey) throw Object.assign(new Error('billing not configured'), { stripe: true });
      try { await stripe('DELETE', '/subscriptions/' + encodeURIComponent(sub.subscription_id)); }
      catch (e) { if (e.status !== 404) { e.stripe = true; throw e; } } // 404: already gone at Stripe
    }
    store.deleteUser(target.id);
  }
  const deleteFailed = (res, e) => { if (!opts.quiet) console.error('account delete', e.status || '', e.message);
    return send(res, e.stripe ? 502 : 500, { error: e.stripe ? 'We could not cancel the subscription with Stripe, so nothing was deleted. Please try again in a few minutes.' : 'Deleting the account failed, so nothing was deleted. Please try again.' }); };
  const delLimiter = new auth.RateLimiter(5, 15 * 60e3);
  const emailLimiter = new auth.RateLimiter(10, 15 * 60e3);
  const uidFor = (cid, meta) => { const m = Number(meta && meta.uid); if (m && store.userById(m)) return m; const r = cid && store.sql.subByCustomer(typeof cid === 'string' ? cid : cid.id); return r ? r.user_id : null; };
  // Server-side GA4 purchase via the Measurement Protocol. Only when an API secret is configured AND the browser passed its
  // GA client id at checkout (it does that only after analytics consent was granted). Never throws; returns true when sent.
  const gaItems = c => [{ item_id: 'studyhertz_' + c.plan, item_name: 'StudyHertz ' + ({ yearly: 'Yearly', lifetime: 'Lifetime' }[c.plan] || 'Monthly'), item_category: 'subscription', price: c.value, quantity: 1 }];
  const gaCampaign = u => { const a = (u && u.attribution) || {}, o = {}; if (a.utm_source) o.campaign_source = o.first_source = a.utm_source; if (a.utm_medium) o.campaign_medium = o.first_medium = a.utm_medium; if (a.utm_campaign) o.campaign_name = o.first_campaign = a.utm_campaign; if (a.utm_term) o.campaign_term = a.utm_term; if (a.utm_content) o.campaign_content = a.utm_content; if (a.gclid) o.first_click = 'gclid'; else if (a.fbclid) o.first_click = 'fbclid'; return o; };
  async function gaPurchase(cid, c, u) {
    const secret = opts.gaApiSecret ?? GA_API_SECRET, gaId = opts.gaId ?? GA_ID;
    if (!secret || !gaId || !/^\d{1,12}\.\d{1,12}$/.test(String(cid || ''))) return false;
    try { const r = await (opts.mpFetch || globalThis.fetch)('https://www.google-analytics.com/mp/collect?measurement_id=' + encodeURIComponent(gaId) + '&api_secret=' + encodeURIComponent(secret), { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ client_id: String(cid), ...(u ? { user_id: 'u' + u.id } : {}), events: [{ name: 'purchase', params: { transaction_id: c.txn, value: c.value, currency: c.currency, items: gaItems(c), ...gaCampaign(u), engagement_time_msec: 1 } }] }), signal: AbortSignal.timeout(5000) });
      return r.ok || r.status === 204; } catch { return false; }
  }
  async function handleStripeEvent(ev) {
    const o = (ev.data && ev.data.object) || {};
    if (ev.type === 'checkout.session.completed' && o.mode === 'payment') { // Lifetime: one-time $100 payment
      const meta = o.metadata || {}; if (meta.plan !== 'lifetime' || o.payment_status !== 'paid') return;
      const uid = Number(o.client_reference_id) || uidFor(o.customer, meta); if (!uid || !store.userById(uid)) return;
      const u = store.userById(uid); u.billing ||= {};
      if (!u.billing.lifetime) { u.billing.lifetime = { at: new Date().toISOString(), txn: o.id, amount: (o.amount_total || 0) / 100, currency: String(o.currency || 'usd').toUpperCase() };
        const conv = { value: (o.amount_total || 0) / 100, currency: String(o.currency || 'usd').toUpperCase(), txn: o.id, plan: 'lifetime' };
        if (await gaPurchase(meta.ga_cid, conv, store.userById(uid))) conv.mp = true; if (await oaiPurchase(u, conv)) conv.oai = true; if (await ttPurchase(u, conv)) conv.tt = true; u.billing.conversion = conv; store.save(); }
      aff.commission({ uid, source: o.id, amount: o.amount_total || 0, paymentIntent: typeof o.payment_intent === 'string' ? o.payment_intent : o.payment_intent && o.payment_intent.id, kind: 'lifetime', livemode: ev.livemode });
      // an existing monthly/yearly subscription stops renewing at the end of its paid period (never refunded). A Stripe error
      // makes the webhook fail so Stripe retries; the lifetime grant above is idempotent.
      const sub = store.sql.subscription(uid);
      if (sub && sub.subscription_id && billing.ACTIVE.has(sub.status) && !sub.cancel_at_period_end) applySub(uid, await stripe('POST', '/subscriptions/' + encodeURIComponent(sub.subscription_id), { cancel_at_period_end: true }, 'sh-life-cancel-' + sub.subscription_id));
      return;
    }
    if (ev.type === 'checkout.session.completed') {
      if (o.mode !== 'subscription' || !o.subscription) return;
      const uid = Number(o.client_reference_id) || uidFor(o.customer, o.metadata); if (!uid || !store.userById(uid)) return;
      applySub(uid, await stripe('GET', '/subscriptions/' + (typeof o.subscription === 'string' ? o.subscription : o.subscription.id)), { payment_failed: 0 });
      const u = store.userById(uid), meta = o.metadata || {}, plan = billing.PLANS[meta.plan] ? meta.plan : (store.sql.subscription(uid) || {}).plan || 'monthly';
      const conv = { value: (o.amount_total || 0) / 100, currency: String(o.currency || 'usd').toUpperCase(), txn: o.id, plan };
      if (await gaPurchase(meta.ga_cid, conv, store.userById(uid))) conv.mp = true; if (await oaiPurchase(u, conv)) conv.oai = true; if (await ttPurchase(u, conv)) conv.tt = true; // sent server-side: the browser must not send it again
      u.billing ||= {}; u.billing.conversion = conv; store.save();
    } else if (ev.type === 'customer.subscription.updated' || ev.type === 'customer.subscription.deleted') {
      const uid = uidFor(o.customer, o.metadata); if (uid) applySub(uid, o);
    } else if (ev.type === 'invoice.paid') { // affiliate commission on every paid subscription invoice (amount actually paid, after discounts)
      const uid = uidFor(o.customer, null); if (!uid || !(o.amount_paid > 0)) return;
      const pi = o.payment_intent || (o.payments && o.payments.data && o.payments.data[0] && o.payments.data[0].payment && o.payments.data[0].payment.payment_intent);
      aff.commission({ uid, source: o.id, amount: o.amount_paid, paymentIntent: typeof pi === 'string' ? pi : pi && pi.id, kind: 'invoice', livemode: ev.livemode });
    } else if (ev.type === 'charge.refunded') { // refunds reverse the affiliate commission proportionally
      const pi = typeof o.payment_intent === 'string' ? o.payment_intent : o.payment_intent && o.payment_intent.id;
      const r = aff.refund({ paymentIntent: pi, amountRefunded: o.amount_refunded || 0, amountTotal: o.amount || 0 });
      if (!r && pi) { try { const ip = await stripe('GET', '/invoice_payments?limit=1&payment[type]=payment_intent&payment[payment_intent]=' + encodeURIComponent(pi)); const inv = ip && ip.data && ip.data[0] && ip.data[0].invoice;
          if (inv) aff.refund({ source: typeof inv === 'string' ? inv : inv.id, amountRefunded: o.amount_refunded || 0, amountTotal: o.amount || 0 }); } catch { /* no invoice link: nothing to reverse */ } }
    } else if (ev.type === 'invoice.payment_failed') {
      const uid = uidFor(o.customer, null); if (!uid) return;
      const sid = o.subscription || (o.parent && o.parent.subscription_details && o.parent.subscription_details.subscription);
      if (sid) applySub(uid, await stripe('GET', '/subscriptions/' + (typeof sid === 'string' ? sid : sid.id)), { payment_failed: 1 });
      else store.sql.upsertSub({ user_id: uid, payment_failed: 1, updated: new Date().toISOString() });
    }
  }
  async function stripeWebhook(req, res) {
    if (!billing.enabled(bcfg)) return send(res, 404, { error: 'not found' });
    const raw = await readBody(req, 1e6);
    if (!billing.verifySignature(raw, req.headers['stripe-signature'], bcfg.webhookSecret)) return (res.log && res.log.flags.push('bad_webhook_signature'), send(res, 400, { error: 'invalid signature' }));
    let ev; try { ev = JSON.parse(raw); } catch { return send(res, 400, { error: 'invalid payload' }); }
    if (ev.livemode && !bcfg.allowLive) return send(res, 200, { ignored: 'livemode' });
    if (!ev.id || !store.sql.eventNew(ev.id, String(ev.type))) return send(res, 200, { duplicate: true });
    try { await handleStripeEvent(ev); } catch (e) { store.sql.eventForget(ev.id); if (!opts.quiet) console.error('stripe webhook', ev.type, e.message); return send(res, 500, { error: 'retry later' }); }
    return send(res, 200, { received: true });
  }
  const pendingSignups = new Map(); // short-lived: social identities waiting for the clickwrap + age gate before an account exists
  async function oauthRoute(req, res, p, step) {
    const ip = clientIp(req), back = (q, cookies = []) => { res.writeHead(302, { Location: '/' + q, 'Set-Cookie': [...cookies, 'oa=; Path=/api/oauth; HttpOnly; Max-Age=0'], 'Cache-Control': 'no-store' }); res.end(); };
    if (oauthLimiter.blocked(ip)) return back('?oauth_error=' + encodeURIComponent('Too many attempts. Try again in 15 minutes.'));
    oauthLimiter.fail(ip);
    if (!oauth.enabled().includes(p)) return back('?oauth_error=' + encodeURIComponent('That sign-in option is not available'));
    if (step === 'start') { const s = oauth.start(p), secure = oauth.cfg.base.startsWith('https:');
      res.writeHead(302, { Location: s.url, 'Set-Cookie': `oa=${s.bind}; Path=/api/oauth; HttpOnly; Max-Age=600; ${secure ? 'SameSite=None; Secure' : 'SameSite=Lax'}`, 'Cache-Control': 'no-store' }); return res.end(); }
    try {
      const params = Object.fromEntries(new URL(req.url, 'http://x').searchParams);
      if (req.method === 'POST') Object.assign(params, Object.fromEntries(new URLSearchParams(await readBody(req))));
      const id = await oauth.callback(p, params, auth.parseCookies(req.headers.cookie).oa);
      const r = oauthAccount(id, ip);
      if (r.pending) { for (const [k, v] of pendingSignups) if (Date.now() - v.at > 15 * 60e3) pendingSignups.delete(k);
        const t = auth.newToken(); pendingSignups.set(t, { id, at: Date.now() });
        return back('?complete_signup=1', [`ps=${t}; Path=/api/oauth; HttpOnly; Max-Age=900; SameSite=Lax${secureCookies ? '; Secure' : ''}`]); }
      if (r.created) saveSignupMeta(r.u, req, null);
      return back(r.created ? '?welcome=1' : '', [startSession(r.u.id)]);
    } catch (e) { return back('?oauth_error=' + encodeURIComponent(e.message || 'Sign-in failed')); }
  }
  store.db.reports ||= []; store.db.nextReportId ||= 1;
  // one-time: open public self sign-up (admins can still close it in Settings)
  if (!(store.db.config ||= {}).publicRegistration) { store.db.config.openRegistration = true; store.db.config.publicRegistration = { at: new Date().toISOString() }; store.save(); }
  if (!store.db.config.billingGrant) { // one-time: every account that exists before paid plans is comped for life (legacy)
    let n = 0; for (const x of store.db.users) { x.billing ||= {}; if (!x.billing.legacy) { x.billing.legacy = true; n++; } }
    store.db.config.billingGrant = { at: new Date().toISOString(), users: n }; store.save(); }
  if (!(store.db.config ||= {}).readyRoomGrant) { // idempotent: runs once per data file; new users after this must take the tour
    let n = 0; for (const ud of Object.values(store.db.userData || {})) { const fl = ud.flags ||= {}; if (!fl.onboarded) { fl.onboarded = 1; n++; }
      if (Array.isArray(ud.achNotified) && !ud.achNotified.includes('onboard')) ud.achNotified.push('onboard'); } // silent: already "notified"
    store.db.config.readyRoomGrant = { at: new Date().toISOString(), users: n }; store.save(); if (n && !opts.quiet) console.log('Granted Ready Room to ' + n + ' existing user(s)'); }
  { // sessions deleted before trophy revocation left notified ids behind; drop anything remaining data no longer earns
    let n = 0;
    for (const uid of Object.keys(store.db.userData || {})) {
      const ud = store.data(uid), hc = stats.ctxOf(ud.settings);
      const pruned = analytics.pruneOrphanTrophies(ud), revoked = analytics.revokeUnearnedTrophies(ud, hc);
      if (pruned || revoked) n++;
    }
    if (n) store.save();
  }

  const send = (res, code, body, type = 'application/json', extra = {}) => {
    if (code >= 400 && res.log && body && typeof body === 'object' && body.error && !res.log.err) res.log.err = String(body.error);
    res.writeHead(code, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store', 'Referrer-Policy': 'same-origin', ...extra });
    res.end(type === 'application/json' ? JSON.stringify(body) : body);
  };
  const readBody = (req, max = 20e6) => new Promise((resolve, reject) => { let b = ''; req.on('data', c => { b += c; if (b.length > max) { reject(new Error('body too large')); req.destroy(); } }); req.on('end', () => resolve(b)); });
  const cookie = (token, maxAge) => `sid=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${secureCookies ? '; Secure' : ''}`;

  function currentUser(req) {
    const t = auth.parseCookies(req.headers.cookie).sid; if (!t) return null;
    const k = auth.tokenKey(t), s = store.db.tokens[k];
    if (!s) return null;
    if (s.exp < Date.now()) { delete store.db.tokens[k]; store.save(); return null; }
    return store.userById(s.uid) || null;
  }
  function startSession(uid) {
    const t = auth.newToken(), now = Date.now();
    for (const [k, v] of Object.entries(store.db.tokens)) if (v.exp < now) delete store.db.tokens[k];
    store.db.tokens[auth.tokenKey(t)] = { uid, exp: now + SESSION_DAYS * 864e5 }; store.save();
    return cookie(t, SESSION_DAYS * 86400);
  }
  const publicUser = u => ({ id: u.id, username: u.username, admin: !!u.admin, hasPassword: !!u.hash, email: u.email || null, emailVerified: !!(u.email && u.emailVerified), ...(u.displayName ? { displayName: u.displayName } : {}) });
  // Email for username/password accounts: normalized (trim + lowercase), basic shape check, unique across every account's
  // primary and linked-provider emails. Self-entered emails are stored unverified, so they never auto-link an OAuth login.
  const normEmail = e => String(e == null ? '' : e).trim().toLowerCase();
  const validEmail = e => e.length <= 254 && /^[^\s@<>()",;:]{1,64}@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(e) && /\.[a-z]{2,}$/.test(e);
  const emailTaken = (e, exceptId) => store.db.users.some(x => x.id !== exceptId && [x.email, ...(x.identities || []).map(i => i.email)].some(m => m && String(m).toLowerCase() === e));
  const EMAIL_BAD = 'Enter a valid email address', EMAIL_TAKEN = 'That email is already used by another account';
  const maskedState = ud => { const { athenifyFeed, ...rest } = ud; void athenifyFeed; const { feedToken, ...settings } = ud.settings; void feedToken;
    return { ...rest, settings: (({ busyIp, busyToken, ...x }) => x)(settings) } /* Busy Bar removed: stored values are kept but never read or returned */; };
  const ensureSubject = (ud, name) => { if (name && !ud.subjects.includes(name)) { ud.subjects.push(name); ud.subjectMeta[name] ||= { color: PALETTE[(ud.subjects.length - 1) % PALETTE.length], weeklyGoalMin: 0, credits: 0 }; } };
  // Exam templates: set a user's study template. On a fresh account the lists are replaced; on a switch, subjects and
  // activities that past sessions/tasks still use are kept (appended) so no history is orphaned. Sessions never change.
  const applyTemplate = (ud, j, { keepUsed = false } = {}) => { const r = TEMPLATES.resolve(j.template, j.subjects, j.activities);
    let subs = r.subjects, acts = r.activities;
    if (keepUsed) { const has = (l, n) => l.some(x => x.toLowerCase() === String(n).toLowerCase());
      for (const n of ud.subjects) if ((ud.sessions.some(x => x.subject === n) || ud.tasks.some(x => x.subject === n)) && !has(subs, n)) subs = [...subs, n];
      for (const n of ud.activities) if (ud.sessions.some(x => x.activity === n) && !has(acts, n)) acts = [...acts, n]; }
    const meta = {}; subs.forEach((n, i) => { meta[n] = ud.subjectMeta[n] || { color: PALETTE[i % PALETTE.length], weeklyGoalMin: 0, credits: 0 }; });
    ud.template = r.id; ud.subjects = subs; ud.subjectMeta = meta; ud.activities = acts; return ud; };
  const ensureActivity = (ud, name) => { if (name && !ud.activities.includes(name)) ud.activities.push(name); };
  // Segments are the session when the client sends them. They are ordered, 0-minute runs are dropped,
  // touching runs of the same subject merge, and an overlap is rejected. Start and end then follow the
  // first and last interval. A plain manual entry with no list still gets one segment and cannot exceed 24h.
  // Each run is at most 7 days; the whole window (including pauses) at most 31.
  const cleanSession = (j, tz) => {
    let st = new Date(j.start), en = new Date(j.end), segs = null;
    if (Array.isArray(j.segments)) {
      const norm = Segments.normalizeSegments(j.segments.slice(0, 200), tz);
      if (!norm.ok) throw new Error(norm.error);
      for (const g of norm.segments) if (+new Date(g.end) - +new Date(g.start) > 7 * 864e5) throw new Error('invalid start/end');
      segs = norm.segments; st = new Date(norm.start); en = new Date(norm.end);
    }
    const span = +en - +st;
    if (isNaN(span) || !(span > 0) || span > 31 * 864e5 || (!segs && span > 864e5)) throw new Error('invalid start/end');
    let breakSec = Math.round(numIn(j.breakSec || 0, 0, span / 1000));
    if (segs && Segments.gapSec(segs) > 0) breakSec = 0; // the gaps are the break; study time is the intervals themselves
    const out = { subject: str(j.subject || 'Other', 60), activity: str(j.activity, 60), note: str(j.note, 1000), start: st.toISOString(), end: en.toISOString(), breakSec,
      segments: segs && segs.length ? segs : [{ start: st.toISOString(), end: en.toISOString() }] };
    for (const k of ['focus', 'progress']) out[k] = j[k] ? Math.round(numIn(j[k], 1, 5)) : null;
    if (j.mode) out.mode = ['stopwatch', 'pomodoro', 'countdown', 'manual'].includes(j.mode) ? j.mode : 'manual';
    return out;
  };
  // Generic per-user collection CRUD (exams, tasks)
  function crud(ud, coll, p, M, j, clean, res) {
    if (p === `/api/${coll}` && M === 'GET') return send(res, 200, ud[coll]);
    if (p === `/api/${coll}` && M === 'POST') { const x = { id: ud.nextId++, created: new Date().toISOString(), ...clean(j, {}) }; ud[coll].push(x); store.save(); return send(res, 200, x); }
    const m = new RegExp(`^/api/${coll}/(\\d+)$`).exec(p); if (!m) return false;
    const i = ud[coll].findIndex(x => x.id === +m[1]); if (i < 0) return send(res, 404, { error: 'not found' });
    if (M === 'DELETE') ud[coll].splice(i, 1); else if (M === 'PUT') Object.assign(ud[coll][i], clean(j, ud[coll][i])); else return send(res, 405, { error: 'method' });
    store.save(); return send(res, 200, M === 'DELETE' ? { ok: true } : ud[coll][i]);
  }
  // Exams are sittings on the active template's scale (MCAT 472-528, and the same field for Step 2, the Bar, and the rest).
  // Legacy subject/weight fields are no longer written or used, but are left in place on existing records (PUT merges).
  // scheduled marks an upcoming sitting: the score is stored empty and left out of averages. Missing flag = false.
  const examScheduled = v => v === true || v === 1 || v === '1' || v === 'true' || v === 'on';
  const cleanExam = (j, old, ud) => { const tests = (ud && ud.settings && ud.settings.customTests) || [], tid = j.test !== undefined ? j.test : old.test;
    const ct = PRACTICE.isTest(tid) ? tests.find(t => t.id === tid) : null; if (PRACTICE.isTest(tid) && !ct) throw new Error('unknown test');
    const sp = ct ? PRACTICE.testSpec(ct) : null, [lo, hi] = sp ? (sp.total.none ? [0, 100000] : [Math.floor(sp.total.min), Math.ceil(sp.total.max)]) : TEMPLATES.scoreRange(ud && ud.template); const date = j.date ?? old.date; if (!isDateKey(date)) throw new Error('exam date required (YYYY-MM-DD)');
    let grade = old.grade ?? null; if (j.grade !== undefined) { if (j.grade === '' || j.grade === null) grade = null; else { const g = Number(j.grade); if (!Number.isInteger(g) || g < lo || g > hi) throw new Error(`score must be a whole number from ${lo} to ${hi}`); grade = g; } }
    const scheduled = j.scheduled !== undefined ? examScheduled(j.scheduled) : examScheduled(old.scheduled);
    if (scheduled) grade = null;
    return { name: str(j.name ?? old.name, 100) || 'Exam', date, notes: str(j.notes ?? old.notes, 1000), grade, scheduled, ...(ct ? { test: ct.id } : {}) }; };
  const cleanTask = (j, old) => { const due = j.due !== undefined ? j.due : old.due; if (due && !isDateKey(due)) throw new Error('due must be YYYY-MM-DD');
    const done = j.done !== undefined ? !!j.done : !!old.done;
    return { title: str(j.title ?? old.title, 200) || 'Task', due: due || '', priority: ['low', 'normal', 'high'].includes(j.priority) ? j.priority : old.priority || 'normal',
      subject: str(j.subject ?? old.subject, 60), done, doneAt: done ? old.doneAt || new Date().toISOString() : null }; };

  // Static assets: ETag + 304, gzip/brotli for text, cache policy by type (HTML/JS/CSS revalidate; images 1 day; vendor immutable).
  const SCACHE = new Map();
  function asset(p) {
    const rel = STATIC[p], f = path.join(PUBLIC, rel), m = fs.statSync(f).mtimeMs, shell = rel === 'index.html', b = shell ? buildId() : '';
    const hit = SCACHE.get(p); if (hit && hit.m === m && hit.b === b) return hit;
    let buf = fs.readFileSync(f); if (p === '/pricing') buf = Buffer.from(pricingHead(buf.toString('utf8')));
    else if (EXAMS.EXAMS[p.slice(1)]) buf = Buffer.from(EXAMS.examHead(buf.toString('utf8'), p.slice(1), SITE)); // per-test landing (English only, so no hreflang set)
    else if (p === '/' || p === '/index.html' || i18n.ROUTES[p]) { const h = i18n.withAlternates(buf.toString('utf8'), SITE); buf = Buffer.from(i18n.ROUTES[p] ? i18n.localize(h, i18n.ROUTES[p], SITE) : h); }
    if (shell) buf = Buffer.from(stampBuild(buf.toString('utf8')));
    const type = MIME[path.extname(f)] || 'application/octet-stream', text = /text|javascript|json|svg|xml|manifest/.test(type) && buf.length > 860;
    const a = { m, b, buf, type, etag: '"' + crypto.createHash('sha1').update(buf).digest('base64url').slice(0, 22) + '"',
      br: text ? zlib.brotliCompressSync(buf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 10 } }) : null, gz: text ? zlib.gzipSync(buf, { level: 9 }) : null };
    SCACHE.set(p, a); return a;
  }
  function serveStatic(req, res, p) {
    const a = asset(p), ext = path.extname(STATIC[p]);
    // sw.js, the HTML shell, app.js and styles must revalidate. A CDN that serves a stale copy is why a deploy used to need several refreshes.
    const cc = p.startsWith('/vendor/') ? 'public, max-age=31536000, immutable' : (p === '/sw.js' || p === '/app.js' || p === '/style.css' || STATIC[p] === 'index.html') ? 'no-cache, must-revalidate' : ['.png', '.svg', '.webp'].includes(ext) ? 'public, max-age=86400' : 'no-cache';
    const hd = { 'Content-Type': a.type, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'Cache-Control': cc, ETag: a.etag, Vary: 'Accept-Encoding', ...(p === '/sw.js' ? { 'Service-Worker-Allowed': '/' } : {}) };
    if (req.headers['if-none-match'] === a.etag) { res.writeHead(304, hd); return res.end(); }
    const ae = String(req.headers['accept-encoding'] || ''), body = a.br && /\bbr\b/.test(ae) ? (hd['Content-Encoding'] = 'br', a.br) : a.gz && /\bgzip\b/.test(ae) ? (hd['Content-Encoding'] = 'gzip', a.gz) : a.buf;
    hd['Content-Length'] = body.length; res.writeHead(200, hd); res.end(req.method === 'HEAD' ? undefined : body);
  }
  const server = http.createServer(async (req, res) => {
    rlog.begin(req, res, clientIp(req));
    const u = new URL(req.url, 'http://x'), p = u.pathname, M = req.method;
    try {
      if ((M === 'GET' || M === 'HEAD') && i18n.ROUTES[p + '/']) { res.writeHead(301, { Location: p + '/' + (u.search || '') }); return res.end(); }
      if ((M === 'GET' || M === 'HEAD') && (p === '/zh' || p === '/zh/')) { res.writeHead(301, { Location: '/zh-cn/' }); return res.end(); }
      if ((M === 'GET' || M === 'HEAD') && STATIC[p]) return serveStatic(req, res, p);
      const plain = (code, body, type, cc) => { const b = Buffer.from(body); res.writeHead(code, { 'Content-Type': type, 'Content-Length': b.length, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': cc }); res.end(M === 'HEAD' ? undefined : b); };
      const accentIcon = /^\/accent-icon\/([0-9a-fA-F]{6})\.svg$/.exec(p);
      if ((M === 'GET' || M === 'HEAD') && accentIcon) return plain(200, accentIconSvg(accentIcon[1]), 'image/svg+xml', 'public, max-age=31536000, immutable');
      if ((M === 'GET' || M === 'HEAD') && p === INDEXNOW.KEY_PATH) return plain(200, INDEXNOW.KEY, 'text/plain; charset=utf-8', 'public, max-age=86400');
      if ((M === 'GET' || M === 'HEAD') && p === '/robots.txt') return plain(200, SEO.robots(), 'text/plain; charset=utf-8', 'public, max-age=3600');
      if ((M === 'GET' || M === 'HEAD') && p === '/sitemap.xml') return plain(200, SEO.sitemap(sitemapState().lastmod), 'application/xml; charset=utf-8', 'public, max-age=3600');
      if (p.startsWith('/api/')) res.setHeader('X-Robots-Tag', 'noindex');
      if (!p.startsWith('/api/')) return (res.log.err = 'not found', plain(404, NOT_FOUND_HTML, 'text/html; charset=utf-8', 'no-cache'));
      if (p === '/api/stripe/webhook' && M === 'POST') return stripeWebhook(req, res); // raw body: verified before parsing
      const om = /^\/api\/oauth\/([a-z]+)\/(start|callback)$/.exec(p);
      if (om && (M === 'GET' || (M === 'POST' && om[2] === 'callback'))) return oauthRoute(req, res, om[1], om[2]);
      let j = {};
      if (M !== 'GET' && M !== 'HEAD') {
        const raw = await readBody(req);
        if (raw) { if (!/application\/json/.test(req.headers['content-type'] || '')) { res.log.flags.push('bad_content_type'); return send(res, 415, { error: 'JSON required' }); } j = JSON.parse(raw); if (!j || typeof j !== 'object') j = {}; }
      }
      const user = currentUser(req);
      if (user) res.log.uid = user.id;
      if (user) { try { if (usage.touch(user)) store.save(); } catch { /* activity tracking must never break a request */ } }

      // ---- public auth endpoints ----
      if (p === '/api/health') return send(res, 200, { ok: true, users: store.db.users.length > 0 });
      if (p === '/api/version' && M === 'GET') return send(res, 200, { version: buildId() });
      if (p === '/api/public-config') return send(res, 200, { signupLabel: ADS_SIGNUP_LABEL, gaId: opts.gaId ?? GA_ID, billing: billing.enabled(bcfg) ? { trialDays: bcfg.trialDays, plans: billing.plansFor(bcfg) } : null });
      if (p === '/api/me') return send(res, 200, { user: user && publicUser(user), needsSetup: store.db.users.length === 0, registrationOpen: store.db.users.length === 0 || !!store.db.config.openRegistration, oauth: oauthProviders(), ...(user ? { billing: bstat(user) } : {}), ...(user && user.termsVersion !== LEGAL.terms ? { termsRequired: { terms: LEGAL.terms, privacy: LEGAL.privacy, summary: LEGAL.summary, checkbox: LEGAL.checkbox } } : {}) });
      if (p === '/api/referral/check' && M === 'GET') return send(res, 200, { valid: !!refUser(u.searchParams.get('code')), days: REF_DAYS, trialDays: bcfg.trialDays + REF_DAYS });
      // TikTok ViewContent mirror (browser sends only after ad-cookie consent); event_id shared with the pixel for dedup
      if (p === '/api/tt/view' && M === 'POST') { const id = String(j.id || ''), path = String(j.path || '/');
        if (j.consent !== true || (user && !user.adsOk) || !/^vc_[a-z0-9]{6,40}$/.test(id) || !path.startsWith('/') || path.length > 100 || ttViews.has(id) || !ttRate(clientIp(req))) return send(res, 200, { ok: false });
        if (ttViews.size > 5000) ttViews.clear(); ttViews.add(id);
        const a = (user && user.attribution) || {}, ttclid = typeof j.ttclid === 'string' && /^[\w.\-]{1,500}$/.test(j.ttclid) ? j.ttclid : a.ttclid;
        tt.send([{ id, event: 'ViewContent', url: SITE + path, ttclid, uid: user && user.id, email: user && user.email, ip: clientIp(req), ua: req.headers['user-agent'], props: ttViewProps(path, String(j.title || '').slice(0, 80), j.exam) }]).catch(() => {});
        return send(res, 200, { ok: true }); }
      if (p === '/api/aff/click' && M === 'POST') { const c = aff.click(String(j.code || '').toUpperCase(), clientIp(req));
        return c ? send(res, 200, { ok: true }, 'application/json', { 'Set-Cookie': c.cookie }) : send(res, 200, { ok: false }); }
      if (p === '/api/register' && M === 'POST') {
        if (store.db.users.length && !store.db.config.openRegistration) return send(res, 403, { error: 'Registration is disabled' });
        const rip = clientIp(req); if (regLimiter.blocked(rip)) return send(res, 429, { error: 'Too many sign-up attempts. Try again later.' }); regLimiter.fail(rip);
        if (!auth.validUsername(j.username)) return send(res, 400, { error: 'Username: 3-32 chars, letters/numbers/._-' });
        if (!auth.validPassword(j.password)) return send(res, 400, { error: 'Password must be at least 8 characters' });
        if (j.agree !== true) return send(res, 400, { error: 'Please agree to the Terms of Service and Privacy Policy' });
        if (!ageOk(j.birthYear)) return send(res, 403, { error: AGE_BLOCK });
        const em = normEmail(j.email); if (!em) return send(res, 400, { error: 'Email is required' }); if (!validEmail(em)) return send(res, 400, { error: EMAIL_BAD });
        if (store.findUser(j.username)) return send(res, 409, { error: 'Username taken' });
        if (emailTaken(em)) return send(res, 409, { error: EMAIL_TAKEN });
        let tpl = null; if (j.template !== undefined) { try { tpl = TEMPLATES.resolve(j.template, j.subjects, j.activities); } catch (e) { return send(res, 400, { error: e.message }); } }
        const nu = store.addUser({ username: j.username, ...(await auth.hashPassword(j.password)) }); nu.email = em; nu.emailVerified = false; if (tpl) applyTemplate(store.data(nu.id), j); if (stats.TZ.valid(j.timezone)) store.data(nu.id).settings.timezone = j.timezone; store.save();
        recordConsent(nu, 'password', req); saveSignupMeta(nu, req, j); const affd = aff.attribute(nu, auth.parseCookies(req.headers.cookie).sh_aff, rip, emailsOf(nu)); const referred = !affd && j.ref ? applyReferral(nu, j.ref) : false;
        return send(res, 200, { user: publicUser(nu), onboarding: true, ...(referred ? { referral: true } : {}), ...(affd ? { affiliate: true } : {}) }, 'application/json', { 'Set-Cookie': [startSession(nu.id), ...(affd ? [clearAff] : [])] });
      }
      if (p === '/api/oauth/pending' && M === 'GET') { const t = auth.parseCookies(req.headers.cookie).ps, pe = t && pendingSignups.get(t);
        return send(res, 200, pe ? { pending: true, provider: oauthLib.PROVIDERS[pe.id.provider].label } : { pending: false }); }
      if (p === '/api/oauth/complete' && M === 'POST') {
        const t = auth.parseCookies(req.headers.cookie).ps, pe = t && pendingSignups.get(t);
        if (!pe || Date.now() - pe.at > 15 * 60e3) return send(res, 400, { error: 'Sign-in expired, please try again' });
        if (j.agree !== true) return send(res, 400, { error: 'Please agree to the Terms of Service and Privacy Policy' });
        if (!ageOk(j.birthYear)) { pendingSignups.delete(t); return send(res, 403, { error: AGE_BLOCK }, 'application/json', { 'Set-Cookie': 'ps=; Path=/api/oauth; HttpOnly; Max-Age=0' }); }
        const ip = clientIp(req); if (regLimiter.blocked(ip)) return send(res, 429, { error: 'Too many sign-up attempts. Try again later.' }); regLimiter.fail(ip);
        if (j.template !== undefined) { try { TEMPLATES.resolve(j.template, j.subjects, j.activities); } catch (e) { return send(res, 400, { error: e.message }); } }
        let r; try { r = oauthAccount(pe.id, { create: true }); } catch (e) { return send(res, 403, { error: e.message }); }
        pendingSignups.delete(t); if (r.created) { if (j.template !== undefined) applyTemplate(store.data(r.u.id), j); if (stats.TZ.valid(j.timezone)) store.data(r.u.id).settings.timezone = j.timezone; store.save(); } recordConsent(r.u, 'oauth:' + pe.id.provider, req); if (r.created) saveSignupMeta(r.u, req, j); const affd = r.created ? aff.attribute(r.u, auth.parseCookies(req.headers.cookie).sh_aff, ip, emailsOf(r.u)) : null; const referred = !affd && r.created && j.ref ? applyReferral(r.u, j.ref) : false;
        return send(res, 200, { user: publicUser(r.u), onboarding: true, ...(referred ? { referral: true } : {}), ...(affd ? { affiliate: true } : {}) }, 'application/json', { 'Set-Cookie': [startSession(r.u.id), 'ps=; Path=/api/oauth; HttpOnly; Max-Age=0', ...(affd ? [clearAff] : [])] });
      }
      if (p === '/api/login' && M === 'POST') {
        const ip = clientIp(req), uk = 'u:' + String(j.username || '').toLowerCase();
        if (ipLimiter.blocked(ip) || userLimiter.blocked(uk)) return send(res, 429, { error: 'Too many attempts. Try again in 15 minutes.' });
        const found = store.findUser(j.username || '');
        const ok = found && found.hash ? await auth.verifyPassword(j.password || '', found.salt, found.hash) : (await auth.hashPassword('x'), false); // equalize timing
        if (!ok) { ipLimiter.fail(ip); userLimiter.fail(uk); res.log.flags.push('failed_login'); return send(res, 401, { error: 'Invalid username or password' }); }
        userLimiter.reset(uk);
        return send(res, 200, { user: publicUser(found) }, 'application/json', { 'Set-Cookie': startSession(found.id) });
      }
      if (p === '/api/logout' && M === 'POST') {
        const t = auth.parseCookies(req.headers.cookie).sid; if (t) { delete store.db.tokens[auth.tokenKey(t)]; store.save(); }
        return send(res, 200, { ok: true }, 'application/json', { 'Set-Cookie': cookie('', 0) });
      }
      if (!user) return send(res, 401, { error: 'Not logged in' });
      if (p === '/api/account/delete' && M === 'POST') { // JSON-only body + SameSite=Lax cookie, same CSRF posture as every other POST
        if (user.admin) return send(res, 403, { error: 'The admin account cannot be deleted from Settings.' });
        const conf = String(j.confirm || '').trim();
        if (!(conf === 'DELETE' || (user.email && conf.toLowerCase() === String(user.email).toLowerCase()))) return send(res, 400, { error: 'Type DELETE to confirm.' });
        if (user.hash) { const k = 'del:' + user.id; if (delLimiter.blocked(k)) return send(res, 429, { error: 'Too many attempts. Try again later.' });
          if (!(await auth.verifyPassword(j.password || '', user.salt, user.hash))) { delLimiter.fail(k); return send(res, 403, { error: 'That password is not correct.' }); } }
        try { await deleteAccount(user); } catch (e) { return deleteFailed(res, e); }
        return send(res, 200, { ok: true }, 'application/json', { 'Set-Cookie': cookie('', 0) });
      }
      if (p === '/api/account/email' && M === 'POST') { // add or change the account email (JSON body + SameSite=Lax session, like every POST)
        const k = 'em:' + user.id; if (emailLimiter.blocked(k)) return send(res, 429, { error: 'Too many attempts. Try again later.' }); emailLimiter.fail(k);
        const em = normEmail(j.email); if (!validEmail(em)) return send(res, 400, { error: EMAIL_BAD });
        if (user.email && String(user.email).toLowerCase() === em) return send(res, 200, { user: publicUser(user) });
        if (user.email && user.hash && !(await auth.verifyPassword(j.password || '', user.salt, user.hash))) return send(res, 403, { error: 'Enter your current password to change your email.' });
        if (emailTaken(em, user.id)) return send(res, 409, { error: EMAIL_TAKEN });
        user.email = em; user.emailVerified = false; user.emailAdded = new Date().toISOString(); store.save(); if (res.log) res.log.flags.push('email_set');
        return send(res, 200, { user: publicUser(user) });
      }
      if (p === '/api/terms/accept' && M === 'POST') { if (j.agree !== true) return send(res, 400, { error: 'Please check the box to continue' }); recordConsent(user, 'reaccept', req); return send(res, 200, { ok: true }); }
      if (user.termsVersion !== LEGAL.terms) return send(res, 403, { error: 'Please review and accept the updated Terms', termsRequired: true });

      // ---- billing ----
      if (p === '/api/billing' && M === 'GET') { const st = bstat(user), c = user.billing && user.billing.conversion;
        return send(res, 200, { ...st, ...(st.enabled ? { plans: billing.plansFor(bcfg) } : {}), ...(c ? { conversion: { ...(bcfg.purchaseLabel ? { label: bcfg.purchaseLabel } : {}), ...c } } : {}) }); }
      // first-touch marketing attribution (UTM / gclid / fbclid), stored once, only for accounts created in the last 2 days
      if (p === '/api/attribution' && M === 'POST') { if (Date.now() - new Date(user.created || 0) < 2 * 864e5) saveSignupMeta(user, req, { ft: j, lang: j.lang, ads: j.ads }); // backfill only; never overwrites
        return send(res, 200, { ok: true }); }
      // advertising consent accepted after sign-up: lets the ChatGPT Ads sign-up conversion go out (once, within 7 days)
      if (p === '/api/ads-consent' && M === 'POST') { const ok = j.ok === true; if (ok !== !!user.adsOk) { if (ok) user.adsOk = true; else delete user.adsOk; store.save(); } if (ok) { oaiSignup(user); ttSignup(user); } return send(res, 200, { ok: true }); }
      if (p === '/api/billing/conversion-seen' && M === 'POST') { if (user.billing && user.billing.conversion) { delete user.billing.conversion; store.save(); } return send(res, 200, { ok: true }); }
      if ((p === '/api/billing/checkout' || p === '/api/billing/portal') && M === 'POST') {
        if (!billing.enabled(bcfg)) return send(res, 404, { error: 'Billing is not enabled' });
        const ck = 'b:' + user.id; if (checkoutLimiter.blocked(ck)) return send(res, 429, { error: 'Too many attempts. Try again later.' }); checkoutLimiter.fail(ck);
        try {
          if (p === '/api/billing/portal') { const r = store.sql.subscription(user.id); if (!r || !r.customer_id) return send(res, 400, { error: 'No subscription to manage yet' });
            return send(res, 200, { url: (await stripe('POST', '/billing_portal/sessions', { customer: r.customer_id, return_url: baseUrl(req) + '/?billing=portal' })).url }); }
          const plan = ['yearly', 'lifetime'].includes(j.plan) ? j.plan : 'monthly', st0 = bstat(user), gaMeta = /^\d{1,12}\.\d{1,12}$/.test(String(j.gaCid || '')) ? { ga_cid: String(j.gaCid) } : {};
          if (st0.lifetime) return send(res, 409, { error: 'You already have lifetime access.' });
          if (plan === 'lifetime') { if (!bcfg.prices.lifetime) return send(res, 400, { error: 'The lifetime plan is not available.' });
            const customer = await ensureCustomer(user), base = baseUrl(req);
            const cs = await stripe('POST', '/checkout/sessions', { mode: 'payment', customer, client_reference_id: String(user.id), line_items: [{ price: bcfg.prices.lifetime, quantity: 1 }],
              success_url: base + '/?billing=success', cancel_url: base + '/?billing=cancel', metadata: { uid: String(user.id), plan, ...gaMeta }, payment_intent_data: { metadata: { uid: String(user.id), plan } },
              integration_identifier: 'studyhertz-lifetime-qhxmzpta' });
            ttCheckout(user, cs.id, plan); oaiCheckout(user, cs.id, plan); return send(res, 200, { url: cs.url, id: cs.id }); }
          if (st0.subscribed) return send(res, 409, { error: 'You already have a subscription. Use Manage subscription to change it.' });
          const customer = await ensureCustomer(user), base = baseUrl(req);
          const cs = await stripe('POST', '/checkout/sessions', { mode: 'subscription', customer, client_reference_id: String(user.id), line_items: [{ price: bcfg.prices[plan], quantity: 1 }],
            success_url: base + '/?billing=success', cancel_url: base + '/?billing=cancel', metadata: { uid: String(user.id), plan, ...gaMeta }, subscription_data: { metadata: { uid: String(user.id) } },
            integration_identifier: 'studyhertz-subscribe-qhxmzpta' });
          ttCheckout(user, cs.id, plan); oaiCheckout(user, cs.id, plan); return send(res, 200, { url: cs.url, id: cs.id });
        } catch (e) { if (!opts.quiet) console.error('stripe', p, e.status, e.message); return send(res, 502, { error: 'Billing is temporarily unavailable. Please try again.' }); }
      }
      if (M !== 'GET' && !READONLY_OK.has(p) && !p.startsWith('/api/admin/') && !bstat(user).active)
        return send(res, 402, { error: 'Your free trial has ended. Subscribe to keep tracking. Your data is safe and you can still view and export it.', paywall: true });

      // ---- authenticated, per-user data ----
      const ud = store.data(user.id), save = () => store.save(), h = stats.ctxOf(ud.settings);
      const syncTrophies = () => { analytics.pruneOrphanTrophies(ud); analytics.revokeUnearnedTrophies(ud, h); };
      if (p === '/api/password' && M === 'POST') {
        if (!(await auth.verifyPassword(j.current || '', user.salt, user.hash))) return send(res, 401, { error: 'Current password is wrong' });
        if (!auth.validPassword(j.password)) return send(res, 400, { error: 'Password must be at least 8 characters' });
        Object.assign(user, await auth.hashPassword(j.password));
        for (const [k, v] of Object.entries(store.db.tokens)) if (v.uid === user.id) delete store.db.tokens[k];
        save(); return send(res, 200, { ok: true }, 'application/json', { 'Set-Cookie': startSession(user.id) });
      }
      if (p === '/api/referral' && M === 'GET') { const code = refCodeOf(user), cr = user.referralCredits || [];
        return send(res, 200, { code, link: baseUrl(req) + '/?ref=' + code, days: REF_DAYS, cap: REF_CAP, credits: cr.length, daysEarned: cr.reduce((a, c) => a + (c.kind === 'trial' ? c.addedDays || 0 : c.days), 0),
          pendingStripe: cr.filter(c => c.kind === 'stripe_pending').length, invited: store.db.users.filter(x => x.referral && x.referral.by === user.id).length, unseen: cr.filter(c => c.unseen).length }); }
      if (p === '/api/referral/seen' && M === 'POST') { for (const c of user.referralCredits || []) delete c.unseen; save(); return send(res, 200, { ok: true }); }
      if (p === '/api/state') return send(res, 200, maskedState(ud));
      if (p === '/api/stats') return send(res, 200, { ...stats.computeStats(ud.sessions, { goals: ud.settings.goals, dayStartHour: h }), goals: analytics.goalProgress(ud),
        suggestion: analytics.suggestDuration(ud.sessions, u.searchParams.get('subject') || undefined) });
      if (p === '/api/report') {
        const from = u.searchParams.get('from') || undefined, to = u.searchParams.get('to') || undefined;
        if ((from && !isDateKey(from)) || (to && !isDateKey(to))) return send(res, 400, { error: 'from/to must be YYYY-MM-DD' });
        const subj = u.searchParams.get('subject'), list = subj ? ud.sessions.filter(s => s.subject === subj) : ud.sessions, o = { h, medals: ud.settings.medals };
        const r = from && to ? analytics.compare(list, from, to, o) : { current: analytics.report(list, { ...o, from, to }) };
        return send(res, 200, { ...r, cumulative: analytics.cumulative(list, h, from && to ? { from, to } : undefined) });
      }
      const achFull = () => { let dirty = analytics.pruneOrphanTrophies(ud); const A = analytics.achievements(ud, h);
        if (analytics.revokeUnearnedTrophies(ud, h, A)) dirty = true; if (dirty) save();
        const E = analytics.earnedCounts(store.db.users.map(x => { const d = store.data(x.id); return [d, stats.ctxOf(d.settings)]; })); // aggregate counts only
        for (const x of A.global) { const n = E.counts[x.id] || 0; x.earnedBy = { count: n, users: E.users, pct: E.users ? Math.round(n / E.users * 100) : 0 }; }
        return A; };
      if (p === '/api/achievements') return send(res, 200, achFull());
      // newly earned since last notification (first call silently records what's already earned).
      // Later calls claim the pending ids in the same request so overlapping polls cannot announce twice.
      // achFull revokes ids remaining sessions no longer earn, so a later legitimate unlock can be claimed again.
      if (p === '/api/achievements/new' && M === 'GET') { const A = achFull(), r = achN.claim(ud, A); if (r.init || r.ids.length) save();
        const all = [...A.global, ...A.personal], tiers = TSpec.tiers(all), want = new Set(r.ids), seen = new Set(), neu = [];
        for (const a of all) if (want.has(a.id) && !seen.has(a.id)) { seen.add(a.id); neu.push({ ...a, spec: TSpec.spec(a, tiers[a.id], a.kind === 'subject' ? ud.subjectMeta[a.key]?.color : null) }); }
        return send(res, 200, { new: neu }); }
      if (p === '/api/achievements/seen' && M === 'POST') { const A = achFull(), n = achN.markSeen(ud, A, Array.isArray(j.ids) ? j.ids.slice(0, 500) : []); if (n) save(); return send(res, 200, { ok: true, marked: n }); }
      if (p === '/api/flags' && M === 'POST') { const fl = ud.flags ||= {}, k = String(j.key || '');
        if (k === 'onboarded') fl.onboarded = 1; else if (k.startsWith('view:') && analytics.VIEW_KEYS.includes(k.slice(5))) { fl.views ||= []; if (!fl.views.includes(k.slice(5))) fl.views.push(k.slice(5)); }
        else { res.log.err = 'unknown flag: ' + k.replace(/[^\w:.-]/g, '').slice(0, 40); return send(res, 400, { error: 'unknown flag' }); }
        save(); return send(res, 200, { ok: true }); }
      if (p === '/api/export.csv') return send(res, 200, csv.sessionsToCSV(ud.sessions, h.tz, { hour: +h || 0, minute: h.minute || 0 }), 'text/csv; charset=utf-8', { 'Content-Disposition': 'attachment; filename="mcat-sessions.csv"' });
      if (p === '/api/export.json') { const { active, ...data } = maskedState(ud); void active;
        return send(res, 200, { app: 'mcat-tracker', exported: new Date().toISOString(), user: user.username, data }, 'application/json', { 'Content-Disposition': 'attachment; filename="mcat-tracker-export.json"' }); }
      // Imports are historic data: snapshot achievements/goal days first, then mark everything newly earned as already
      // notified so the client shows ONE summary instead of a card, system notification and GA event per trophy.
      const importSnap = () => { const A = analytics.achievements(ud, h); return { ids: new Set(achN.earnedIds(A)), goal: goalDaysMet(ud, h), streak: stats.computeStats(ud.sessions, { dayStartHour: h }).bestStreak }; };
      const importDone = before => { const A = analytics.achievements(ud, h); if (!Array.isArray(ud.achNotified)) achN.pending(ud, A); achN.markSeen(ud, A, achN.earnedIds(A));
        const trophies = [...A.global, ...A.personal].filter(a => a.earned && !before.ids.has(a.id)).map(a => ({ id: a.id, name: a.name, desc: a.desc, ...(a.key ? { key: a.key } : {}) }));
        return { trophies, goalDays: Math.max(0, goalDaysMet(ud, h) - before.goal), bestStreak: stats.computeStats(ud.sessions, { dayStartHour: h }).bestStreak, prevBestStreak: before.streak }; };
      if (p === '/api/import.json' && M === 'POST') { const before = importSnap(); // merge a JSON export back in (dedupes sessions by start+end+subject)
        const d = (j.data || j); const key = s => `${s.start}|${s.end}|${s.subject}`, have = new Set(ud.sessions.map(key)); let added = 0, skipped = 0;
        for (const s of Array.isArray(d.sessions) ? d.sessions : []) { let c; try { c = cleanSession(s); } catch { skipped++; continue; } if (have.has(key(c))) { skipped++; continue; }
          ensureSubject(ud, c.subject); ensureActivity(ud, c.activity); ud.sessions.push({ id: ud.nextId++, ...c, ...(s.extUid ? { extUid: str(s.extUid, 210) } : {}) }); have.add(key(c)); added++; }
        for (const e of Array.isArray(d.exams) ? d.exams : []) { try { let x; try { x = cleanExam(e, {}, ud); } catch { x = cleanExam({ ...e, grade: null }, {}, ud); } ud.exams.push({ id: ud.nextId++, ...x }); } catch { /* skip */ } }
        for (const t of Array.isArray(d.tasks) ? d.tasks : []) { try { ud.tasks.push({ id: ud.nextId++, ...cleanTask(t, {}) }); } catch { /* skip */ } }
        const sum = importDone(before); save(); return send(res, 200, { added, skipped, summary: sum });
      }
      if (p === '/api/import' && M === 'POST') {
        if (typeof j.csv !== 'string') return send(res, 400, { error: 'csv (string) required' });
        const r = csv.csvToSessions(j.csv, j.map, undefined, h.tz), before = importSnap();
        for (const s of r.sessions) { ensureSubject(ud, s.subject); ud.sessions.push({ id: ud.nextId++, ...s, source: 'import' }); }
        const sum = importDone(before); save(); return send(res, 200, { added: r.sessions.length, skipped: r.skipped, columns: r.columns, summary: sum });
      }
      // ---- timer ----
      // `at` is the client clock at the click (ISO). The server keeps that instant on the active timer,
      // so a reload reads it back instead of inventing one when the session is saved. A missing or wild
      // stamp falls back to the server clock. A stamp from before the open interval is a stale retry.
      const timerAt = (notBefore) => Segments.stamp(j.at, new Date(), notBefore);
      if (p === '/api/timer/start' && M === 'POST') {
        if (!ud.active) {
          const mode = ['stopwatch', 'pomodoro', 'countdown'].includes(j.mode) ? j.mode : 'stopwatch';
          const started = Segments.applyEvent(null, 'start', timerAt(), { subject: str(j.subject || ud.subjects[0] || 'Study', 60), activity: str(j.activity, 60), note: str(j.note, 1000), mode, targetSec: j.targetSec ? Math.round(numIn(j.targetSec, 60, 86400)) : null });
          ud.active = started.active;
        } else if (ud.active.paused) {
          const raw = j.at ? new Date(j.at) : null;
          if (raw && !isNaN(+raw) && ud.active.pausedAt && +raw + 1000 < +new Date(ud.active.pausedAt)) return send(res, 409, { error: 'stale timer event' });
          const resumed = Segments.applyEvent(ud.active, 'resume', timerAt(ud.active.pausedAt));
          if (resumed.stale) return send(res, 409, { error: 'stale timer event' });
          ud.active = resumed.active;
        }
        save(); return send(res, 200, ud.active);
      }
      if (p === '/api/timer/pause' && M === 'POST') {
        if (!ud.active || ud.active.paused) return send(res, 409, { error: 'Timer not running' });
        const raw = j.at ? new Date(j.at) : null;
        if (raw && !isNaN(+raw) && +raw + 1000 < +new Date(ud.active.start)) return send(res, 409, { error: 'stale timer event' });
        const paused = Segments.applyEvent(ud.active, 'pause', timerAt(ud.active.start));
        if (paused.stale) return send(res, 409, { error: 'Timer not running' });
        ud.active = paused.active; save(); return send(res, 200, ud.active);
      }
      // Subject stays paused-only (the client asks you to pause first). Activity may change while
      // running or paused. Pause clock, mode and target are left alone so this is not a new session.
      if (p === '/api/timer/subject' && M === 'POST') {
        if (!ud.active) return send(res, 409, { error: 'Pause the timer to switch subjects' });
        const hasAct = j.activity !== undefined, sub = str(j.subject, 60), wantsSub = j.subject !== undefined && !!sub;
        if (!wantsSub && !hasAct) return send(res, 400, { error: 'unknown subject' });
        if (wantsSub && !ud.active.paused) return send(res, 409, { error: 'Pause the timer to switch subjects' });
        if (wantsSub && !ud.subjects.includes(sub)) return send(res, 400, { error: 'unknown subject' });
        let act = '';
        if (hasAct) { act = str(j.activity, 60); if (act && !ud.activities.includes(act)) return send(res, 400, { error: 'unknown activity' }); }
        if (wantsSub) ud.active.subject = sub; if (hasAct) ud.active.activity = act; save(); return send(res, 200, ud.active);
      }
      if (p === '/api/timer/stop' && M === 'POST') {
        const a = ud.active; if (!a) return send(res, 409, { error: 'Timer not running' });
        if (j.note !== undefined) a.note = str(j.note, 1000); if (j.subject) a.subject = str(j.subject, 60); if (j.activity !== undefined) a.activity = str(j.activity, 60);
        // While paused, the open interval is already closed: end is that pause, not this request.
        const at = a.paused ? new Date(a.pausedAt || a.start) : timerAt(a.start);
        const fin = Segments.finish(a, at);
        const norm = fin && !fin.stale ? Segments.normalizeSegments(fin.segments || [], ud.settings && ud.settings.timezone) : null;
        // A lone short run is still a session when it clears the minimum. normalizeSegments drops it as 0 minutes,
        // which is right for an edit, but the timer stop is what decides that minimum.
        const segs = norm && norm.ok ? norm.segments : (fin && !fin.stale ? fin.segments : []);
        const start = norm && norm.ok ? norm.start : (segs[0] && segs[0].start);
        const end = norm && norm.ok ? norm.end : (segs.length ? segs[segs.length - 1].end : null);
        const secs = norm && norm.ok ? norm.activeSec : (fin && !fin.stale ? fin.sec : 0);
        let session = null;
        if (fin && !fin.stale && secs >= minSessionSec && start && end) {
          session = { id: ud.nextId++, subject: a.subject, activity: a.activity || '', note: a.note, start, end, breakSec: 0, segments: segs, mode: a.mode || 'stopwatch',
            focus: j.focus ? Math.round(numIn(j.focus, 1, 5)) : null, progress: j.progress ? Math.round(numIn(j.progress, 1, 5)) : null };
          ud.sessions.push(session); ensureSubject(ud, a.subject); ensureActivity(ud, a.activity); }
        if (session) rewardReferral(user); ud.active = null; save(); return send(res, 200, { ok: true, session });
      }
      if (p === '/api/timer/discard' && M === 'POST') { ud.active = null; save(); return send(res, 200, { ok: true }); }

      // ---- sessions ----
      if (p === '/api/sessions' && M === 'GET') return send(res, 200, ud.sessions);
      if (p === '/api/sessions' && M === 'POST') { const s = { id: ud.nextId++, mode: 'manual', ...cleanSession(j, ud.settings && ud.settings.timezone) }; ud.sessions.push(s); ensureSubject(ud, s.subject); ensureActivity(ud, s.activity); rewardReferral(user); save(); return send(res, 200, s); }
      if (p === '/api/sessions/bulk' && M === 'POST') {
        const ids = new Set((Array.isArray(j.ids) ? j.ids : []).map(Number)), hit = ud.sessions.filter(s => ids.has(s.id));
        if (j.action === 'delete') { ud.sessions = ud.sessions.filter(s => !ids.has(s.id)); syncTrophies(); save(); return send(res, 200, { deleted: hit.length, removed: hit }); }
        if (j.action === 'update') { const set = {}; if (j.set?.subject) set.subject = str(j.set.subject, 60); if (j.set?.activity !== undefined) set.activity = str(j.set.activity, 60);
          hit.forEach(s => Object.assign(s, set)); ensureSubject(ud, set.subject); ensureActivity(ud, set.activity); syncTrophies(); save(); return send(res, 200, { updated: hit.length }); }
        if (j.action === 'restore') { let n = 0; for (const s of Array.isArray(j.sessions) ? j.sessions.slice(0, 1000) : []) { try { ud.sessions.push({ id: ud.nextId++, ...cleanSession(s, ud.settings && ud.settings.timezone), ...(s.extUid ? { extUid: str(s.extUid, 210) } : {}) }); n++; } catch { /* skip */ } } syncTrophies(); save(); return send(res, 200, { restored: n }); }
        return send(res, 400, { error: 'action must be delete, update or restore' });
      }
      let m = /^\/api\/sessions\/(\d+)$/.exec(p);
      if (m) {
        const i = ud.sessions.findIndex(s => s.id === +m[1]); if (i < 0) return send(res, 404, { error: 'not found' });
        if (M === 'DELETE') { const [gone] = ud.sessions.splice(i, 1); syncTrophies(); save(); return send(res, 200, { ok: true, removed: gone }); }
        if (M === 'PUT') {
          const prev = ud.sessions[i], tz = ud.settings && ud.settings.timezone;
          const moved = (j.start !== undefined && Math.abs(+new Date(j.start) - +new Date(prev.start)) >= 60000) || (j.end !== undefined && Math.abs(+new Date(j.end) - +new Date(prev.end)) >= 60000);
          let merged = { ...prev, ...j };
          // A save that names intervals uses that list. Moving only the session clock trims or extends
          // the first start and the last end, and leaves the runs in between. A note edit keeps them.
          if (!Array.isArray(j.segments)) {
            if (moved) {
              const base = Array.isArray(prev.segments) && prev.segments.length ? prev.segments : [{ start: prev.start, end: prev.end }];
              const trimmed = Segments.trimWindow(base, j.start !== undefined ? j.start : prev.start, j.end !== undefined ? j.end : prev.end, tz);
              if (!trimmed.ok) throw new Error(trimmed.error);
              merged = { ...merged, start: trimmed.start, end: trimmed.end, segments: trimmed.segments };
            } else if (Array.isArray(prev.segments) && prev.segments.length) { merged.segments = prev.segments; merged.start = prev.start; merged.end = prev.end; }
          }
          const next = cleanSession(merged, tz);
          Object.assign(prev, next); ensureSubject(ud, prev.subject); ensureActivity(ud, prev.activity); syncTrophies(); save(); return send(res, 200, prev);
        }
        return send(res, 405, { error: 'method' });
      }
      // ---- subjects & activities ----
      if (p === '/api/subjects' && M === 'POST') { ensureSubject(ud, str(j.name, 60)); save(); return send(res, 200, ud.subjects); }
      if (p === '/api/subjects' && M === 'DELETE') { // sessions stay (they still feed general trophies); this subject's ladder and earned-notification rows go in the same save
        const name = ud.subjects.find(s => s === j.name); ud.subjects = ud.subjects.filter(s => s !== j.name); if (name) analytics.dropSubjectTrophies(ud, name); syncTrophies(); save(); return send(res, 200, ud.subjects); }
      if (p === '/api/subjects' && M === 'PUT') { // update meta and/or rename (renames past sessions too)
        const name = str(j.name, 60); if (!ud.subjects.includes(name)) return send(res, 404, { error: 'unknown subject' });
        const meta = ud.subjectMeta[name] ||= {};
        if (j.color !== undefined) { if (!COLOR.test(j.color)) return send(res, 400, { error: 'color must be #rrggbb' }); meta.color = SubjectColor.color(j.color); } // nothing too light or too dark (>= 3:1 on both card themes)
        if (j.weeklyGoalMin !== undefined) meta.weeklyGoalMin = Math.round(numIn(j.weeklyGoalMin, 0, 10080));
        if (j.credits !== undefined) meta.credits = numIn(j.credits, 0, 100);
        const nn = str(j.rename, 60);
        if (nn && nn !== name) { if (ud.subjects.includes(nn)) return send(res, 409, { error: 'subject exists' });
          ud.subjects[ud.subjects.indexOf(name)] = nn; ud.subjectMeta[nn] = meta; delete ud.subjectMeta[name];
          for (const c of [ud.sessions, ud.exams, ud.tasks]) c.forEach(x => { if (x.subject === name) x.subject = nn; }); if (ud.active?.subject === name) ud.active.subject = nn; }
        if (Array.isArray(j.order)) { const o = j.order.filter(x => ud.subjects.includes(x)); if (o.length === ud.subjects.length) ud.subjects = o; }
        syncTrophies(); save(); return send(res, 200, { subjects: ud.subjects, subjectMeta: ud.subjectMeta });
      }
      if (p === '/api/activities' && M === 'POST') { ensureActivity(ud, str(j.name, 60)); save(); return send(res, 200, ud.activities); }
      if (p === '/api/activities' && M === 'PUT') { const name = str(j.name, 60), nn = str(j.rename, 60); const i = ud.activities.indexOf(name); if (i < 0) return send(res, 404, { error: 'unknown activity' });
        if (nn && nn !== name) { if (ud.activities.includes(nn)) return send(res, 409, { error: 'activity exists' }); ud.activities[i] = nn; ud.sessions.forEach(x => { if (x.activity === name) x.activity = nn; }); if (ud.active?.activity === name) ud.active.activity = nn; }
        save(); return send(res, 200, ud.activities); }
      if (p === '/api/template' && M === 'POST') { try { applyTemplate(ud, j, { keepUsed: true }); } catch (e) { return send(res, 400, { error: e.message }); } save(); return send(res, 200, { template: ud.template, subjects: ud.subjects, activities: ud.activities }); }
      if (p === '/api/activities' && M === 'DELETE') { ud.activities = ud.activities.filter(a => a !== j.name); save(); return send(res, 200, ud.activities); }
      // ---- planning ----
      if (p === '/api/plan' && M === 'POST') { if (!isDateKey(j.date)) return send(res, 400, { error: 'date required' });
        if (j.minutes === null || j.minutes === '') delete ud.plan[j.date]; else ud.plan[j.date] = Math.round(numIn(j.minutes, 0, 1440)); save(); return send(res, 200, ud.plan); }
      const r1 = crud(ud, 'exams', p, M, j, (a, b) => cleanExam(a, b, ud), res); if (r1 !== false) return r1;
      // ---- MCAT practice exams ----
      if (p === '/api/practice' || p.startsWith('/api/practice/')) ud.practice ||= [];
      // MCAT keeps its own validator and record shape; other templates use the template-driven tracker (records tagged exam: <id>)
      // practice records: the template's own test (MCAT keeps mcat.js; records without exam are MCAT) or one of the user's custom tests (ct_N)
      const pxMcat = (ud.template || 'mcat') === 'mcat', tpl = ud.template || 'mcat', ctests = ud.settings.customTests || [];
      const pxClean = (a, b) => { const ex = b && b.id ? (b.exam || 'mcat') : PRACTICE.isTest(a.exam) ? a.exam : tpl;
        if (PRACTICE.isTest(ex)) { if (!ctests.some(t => t.id === ex)) throw new Error('That custom test no longer exists'); return PRACTICE.clean(ex, a, b, null, ctests); }
        if (ex !== tpl) throw new Error('That practice exam belongs to another template');
        return pxMcat ? MCAT.cleanPractice(a, b) : PRACTICE.clean(tpl, a, b, ud.settings.customSections); };
      if (p === '/api/practice-tests' && M === 'POST') { let next; try { next = PRACTICE.cleanTests(j.tests, ctests); } catch (e) { return send(res, 400, { error: e.message }); }
        const gone = ctests.filter(t => !next.some(n => n.id === t.id)).map(t => t.id); // deleting a test also deletes its logged scores and goal (the UI confirms first)
        if (gone.length) { ud.practice = (ud.practice || []).filter(x => !gone.includes(x.exam)); for (const id of gone) if (ud.settings.practiceGoals) delete ud.settings.practiceGoals[id]; for (const e of ud.exams || []) if (gone.includes(e.test)) delete e.test; } // exam dates stay, just unlinked
        ud.settings.customTests = next; save(); return send(res, 200, { tests: next, removed: gone }); }
      if (p === '/api/practice-sections' && M === 'POST') { try { ud.settings.customSections = PRACTICE.cleanCustomSections(j.sections); } catch (e) { return send(res, 400, { error: e.message }); } save(); return send(res, 200, { sections: ud.settings.customSections }); }
      const r3 = p.startsWith('/api/practice') && p !== '/api/practice-goal' && p !== '/api/practice-sections' && p !== '/api/practice-tests' ? crud(ud, 'practice', p, M, j, pxClean, res) : false; if (r3 !== false) return r3;
      if (p === '/api/practice-goal' && M === 'POST' && PRACTICE.isTest(j.exam)) { if (!ctests.some(t => t.id === j.exam)) return send(res, 400, { error: 'unknown test' });
        let g; try { g = PRACTICE.cleanGoal(j.exam, j.goal, null, ctests); } catch (e) { return send(res, 400, { error: e.message }); } (ud.settings.practiceGoals ||= {})[j.exam] = g; save(); return send(res, 200, { goal: g }); }
      if (p === '/api/practice-goal' && M === 'POST') { if (pxMcat) { ud.settings.mcatGoal = MCAT.cleanGoal(j.goal); save(); return send(res, 200, { goal: ud.settings.mcatGoal }); }
        const g = PRACTICE.cleanGoal(ud.template, j.goal, ud.settings.customSections); (ud.settings.practiceGoals ||= {})[ud.template] = g; save(); return send(res, 200, { goal: g }); }
      const r2 = crud(ud, 'tasks', p, M, j, cleanTask, res); if (r2 !== false) return r2;
      // ---- settings ----
      if (p === '/api/settings' && M === 'POST') {
        const s = ud.settings; (ud.flags ||= {}).tinker = 1;
        if (j.dailyGoalMin !== undefined) { s.dailyGoalMin = s.goals.dailyMin = Math.round(numIn(j.dailyGoalMin, 0, 1440)); }
        if (j.goals) { const g = j.goals;
          for (const k of ['dailyMin', 'weeklyMin', 'monthlyMin', 'termMin']) if (g[k] !== undefined) s.goals[k] = Math.round(numIn(g[k] || 0, 0, k === 'dailyMin' ? 1440 : 1e6));
          if (g.weekendDailyMin !== undefined) s.goals.weekendDailyMin = g.weekendDailyMin === null || g.weekendDailyMin === '' ? null : Math.round(numIn(g.weekendDailyMin, 0, 1440));
          s.dailyGoalMin = s.goals.dailyMin; }
        if (j.term) { for (const k of ['start', 'end']) if (j.term[k] !== undefined) { if (j.term[k] && !isDateKey(j.term[k])) return send(res, 400, { error: 'term dates must be YYYY-MM-DD' }); s.term[k] = j.term[k] || ''; }
          if (j.term.name !== undefined) s.term.name = str(j.term.name, 60); }
        if (j.medals) for (const k of ['bronze', 'silver', 'gold', 'platinum']) if (j.medals[k] !== undefined) s.medals[k] = Math.round(numIn(j.medals[k], 0, 1440));
        if (j.pomodoro) { const pm = j.pomodoro; for (const [k, lo, hi] of [['focusMin', 1, 240], ['shortMin', 1, 60], ['longMin', 1, 120], ['cycles', 1, 12]]) if (pm[k] !== undefined) s.pomodoro[k] = Math.round(numIn(pm[k], lo, hi));
          if (pm.autoStart !== undefined) s.pomodoro.autoStart = !!pm.autoStart; }
        if (j.timezone !== undefined) { if (!stats.TZ.valid(j.timezone)) return send(res, 400, { error: 'unknown time zone' }); s.timezone = j.timezone; }
        if (j.dayStartHour !== undefined || j.dayStartMinute !== undefined) {
          // Hour alone still means H:00, so older clients that only send dayStartHour keep working.
          let hour = +s.dayStartHour || 0, minute = +s.dayStartMinute || 0;
          if (j.dayStartHour !== undefined) hour = Math.round(numIn(j.dayStartHour, 0, 6));
          if (j.dayStartMinute !== undefined) minute = Math.round(numIn(j.dayStartMinute, 0, 59));
          else if (j.dayStartHour !== undefined) minute = 0;
          s.dayStartHour = hour; s.dayStartMinute = minute; }
        if (j.tabTitle !== undefined) {
          if (!j.tabTitle || typeof j.tabTitle !== 'object' || Array.isArray(j.tabTitle)) return send(res, 400, { error: 'tabTitle must be an object' });
          const base = { timer: true, today: true, subject: false, brand: true };
          const cur = s.tabTitle && typeof s.tabTitle === 'object' && !Array.isArray(s.tabTitle) ? s.tabTitle : {};
          const next = {};
          for (const k of Object.keys(base)) next[k] = cur[k] === undefined ? base[k] : !!cur[k];
          for (const k of Object.keys(base)) if (j.tabTitle[k] !== undefined) next[k] = !!j.tabTitle[k];
          s.tabTitle = next;
        }
        if (Array.isArray(j.quickDurations)) s.quickDurations = j.quickDurations.slice(0, 6).map(x => Math.round(numIn(x, 1, 600)));
        if (j.nowSize !== undefined) { if (!['s', 'm', 'l'].includes(j.nowSize)) return send(res, 400, { error: 'nowSize must be s, m or l' }); s.nowSize = j.nowSize; }
        if (j.accent !== undefined) { if (j.accent && !COLOR.test(j.accent)) return send(res, 400, { error: 'accent must be #rrggbb' }); s.accent = j.accent || ''; }
        if (j.background !== undefined) { if (!j.background || typeof j.background !== 'object' || Array.isArray(j.background)) return send(res, 400, { error: 'background must be an object' });
          try { s.background = mix.cleanBackground(j.background, s.background); } catch (e) { return send(res, 400, { error: e.message }); } }
        if (j.lang !== undefined) { if (j.lang && !i18n.LANGS.includes(j.lang)) return send(res, 400, { error: 'unsupported language' }); s.lang = j.lang || ''; }
        syncTrophies(); save(); return send(res, 200, { ok: true });
      }

      // ---- bug reports (any user submits; only admins review) ----
      if (p === '/api/reports' && M === 'POST') {
        const rk = 'r:' + user.id; if (reportLimiter.blocked(rk)) return send(res, 429, { error: 'Too many reports. Try again later.' });
        const r = reports.validateReport(j); reportLimiter.fail(rk);
        const rep = { id: store.db.nextReportId++, uid: user.id, username: user.username, ...r, status: 'pending', adminNote: '', created: new Date().toISOString(), reviewedAt: null };
        store.db.reports.push(rep); save(); return send(res, 200, reports.publicView(rep));
      }
      if (p === '/api/reports' && M === 'GET') return send(res, 200, store.db.reports.filter(r => r.uid === user.id).map(reports.publicView));
      // ---- affiliate program (user side) ----
      if (p === '/api/affiliates/apply' && M === 'POST') { try { const a = aff.apply(user, j, clientIp(req)); return send(res, 201, { affiliate: aff.publicView(a) }); } catch (e) { return send(res, e.status || 400, { error: e.message }); } }
      if (p === '/api/affiliates/me' && M === 'GET') { let a = aff.byUser(user.id); if (a && a.connect_account && !a.payouts_enabled && u.searchParams.get('sync')) { try { a = await aff.syncAccount(a.id); } catch { /* keep */ } }
        return send(res, 200, { affiliate: aff.publicView(a), stats: a && a.status === 'approved' ? aff.summary(a.id) : null, link: a && a.status === 'approved' ? baseUrl(req) + '/?aff=' + a.code : null, minPayout: aff.MIN_PAYOUT, holdDays: aff.HOLD_DAYS, cookieDays: aff.COOKIE_DAYS }); }
      if (p === '/api/affiliates/connect' && M === 'POST') { const a = aff.byUser(user.id); if (!a) return send(res, 404, { error: 'not an affiliate' });
        try { return send(res, 200, await aff.onboard(a.id, baseUrl(req))); } catch (e) { return send(res, e.status || 502, { error: e.message }); } }
      if (p.startsWith('/api/admin/')) {
        if (!user.admin) { res.log.flags.push('admin_denied'); return send(res, 403, { error: 'Admin only' }); }
        if (p === '/api/admin/logs/export.csv' && M === 'GET') { // all matching events (cap 100k), streamed; no bodies, cookies or secrets are ever logged
          const q = Object.fromEntries(u.searchParams), cap = 100000, r = rlog.query({ ...q, pts: '', suspicious: q.suspicious === '1' }, cap), names = new Map(store.db.users.map(x => [x.id, x.username]));
          const rng = String(q.range || 'custom').replace(/[^\w-]/g, '').slice(0, 12) || 'custom', fn = 'studyhertz-logs-' + rng + '-' + new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' }) + '.csv';
          const PT = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false, timeZoneName: 'short' });
          const cell = v => { v = String(v ?? ''); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
          res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="' + fn + '"', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Total-Count': String(r.total), 'X-Truncated': r.total > cap ? '1' : '0' });
          res.write('\ufeffid,time_utc,time_pacific,status,method,path,ms,user_id,username,ip,country,user_agent,referrer,flags,reason\n');
          const ev = r.events; let chunk = '';
          for (let i = 0; i < ev.length; i++) { const e = ev[i], t = new Date(e.t);
            chunk += [e.id, e.t, isNaN(t) ? '' : PT.format(t), e.status ?? '', e.method || e.kind || '', e.path || e.where || '', e.ms ?? '', e.uid ?? '', e.uid != null ? names.get(e.uid) || '' : '', e.ip, e.cc, e.ua, e.ref, (e.flags || []).join(' '), e.err].map(cell).join(',') + '\n';
            if (chunk.length > 65536) { if (!res.write(chunk)) await new Promise(ok => res.once('drain', ok)); chunk = ''; } }
          return res.end(chunk); }
        if (p === '/api/admin/logs/stream' && M === 'GET') { // Server-Sent Events: live request feed (admin only)
          res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no', Connection: 'keep-alive' });
          if (res.socket) res.socket.setNoDelay(true); const lean = e => { const { stack, ...r } = e; return r; };
          const since = Date.now() - 5 * 60e3; res.write('retry: 3000\nevent: init\ndata: ' + JSON.stringify(rlog.buffer.filter(e => Date.parse(e.t) >= since).slice(-500).map(lean)) + '\n\n');
          const off = rlog.subscribe(e => res.write('data: ' + JSON.stringify(lean(e)) + '\n\n')), hb = setInterval(() => res.write(': hb ' + Date.now() + '\n\n'), 15000);
          const stop = () => { off(); clearInterval(hb); }; req.on('close', stop); res.on('close', stop); return; }
        { const lm = /^\/api\/admin\/logs\/([\w-]{1,40})$/.exec(p); if (lm && lm[1] !== 'stats' && M === 'GET') { const r = rlog.find(lm[1]); return r ? send(res, 200, r) : send(res, 404, { error: 'log event not found' }); } }
        if (p === '/api/admin/logs/stats' && M === 'GET') return send(res, 200, { ...rlog.longStats(), deploys: deploys.list() });
        if (p === '/api/admin/logs' && M === 'GET') { const q = Object.fromEntries(u.searchParams); return send(res, 200, rlog.query({ ...q, suspicious: q.suspicious === '1' }, Math.min(2000, Math.max(1, +q.limit || 500)))); }
        if (p === '/api/admin/config' && M === 'GET') return send(res, 200, store.db.config);
        if (p === '/api/admin/affiliates' && M === 'GET') return send(res, 200, { affiliates: aff.list().map(a => ({ ...a, username: (store.userById(a.user_id) || {}).username || null })), payoutsMode: aff.connectMode() });
        { const m = /^\/api\/admin\/affiliates\/(\d+)$/.exec(p); if (m && M === 'POST') { try { return send(res, 200, aff.decide(+m[1], j)); } catch (e) { return send(res, e.status || 400, { error: e.message }); } } }
        if (p === '/api/admin/affiliates/payouts' && M === 'POST') { if (aff.connectMode() !== 'test') return send(res, 400, { error: 'Manual payout runs are test-mode only' }); return send(res, 200, await aff.runPayouts({ force: true })); }
        if (p === '/api/admin/config' && M === 'POST') { if (j.openRegistration !== undefined) store.db.config.openRegistration = !!j.openRegistration; save(); return send(res, 200, store.db.config); }
        if (p === '/api/admin/users' && M === 'GET') return send(res, 200, store.db.users.map(x => { const b = bstat(x); return { ...publicUser(x), created: x.created, billing: b.enabled ? { exempt: b.exempt || null, comp: !!(x.billing && x.billing.comp), subscribed: !!b.subscribed, lifetime: !!b.lifetime, trialDaysLeft: b.trialDaysLeft ?? null, readOnly: !!b.readOnly } : null }; }));
        { const dm = /^\/api\/admin\/users\/(\d+)\/delete$/.exec(p); if (dm && M === 'POST') { const x = store.userById(+dm[1]); if (!x) return send(res, 404, { error: 'not found' });
          if (x.id === user.id || x.admin) return send(res, 403, { error: 'Admin accounts cannot be deleted here.' });
          if (String(j.confirm || '') !== x.username) return send(res, 400, { error: 'Type the username to confirm.' });
          try { await deleteAccount(x); } catch (e) { return deleteFailed(res, e); }
          return send(res, 200, { ok: true }); } }
        { const cm = /^\/api\/admin\/users\/(\d+)\/comp$/.exec(p); if (cm && M === 'POST') { const x = store.userById(+cm[1]); if (!x) return send(res, 404, { error: 'not found' });
          x.billing ||= {}; x.billing.comp = !!j.comp; store.save(); return send(res, 200, { ok: true, comp: x.billing.comp }); } }
        if (p === '/api/admin/usage' && M === 'GET') { // admin-only usage metrics (email presence only, never the address)
          const now = new Date(), rows = store.db.users.map(x => ({ ...usage.perUser(x, store.db.userData[x.id], { now, bstat, achievements: analytics.achievements }), hasEmail: !!x.email }));
          return send(res, 200, { generated: now.toISOString(), summary: usage.summary(rows, now), users: rows }); }
        if (p === '/api/admin/stats' && M === 'GET') { // aggregate counts only, no personal data
          const now = Date.now(), DAYMS = 864e5, dk = t => new Date(t).toISOString().slice(0, 10), us = store.db.users, ago = t => (now - (Date.parse(t) || 0)) / DAYMS;
          const days = 90, series = []; for (let i = days - 1; i >= 0; i--) series.push([dk(now - i * DAYMS), 0]);
          const idx = new Map(series.map((x, i) => [x[0], i])); for (const x of us) { const i = idx.get(x.created ? dk(Date.parse(x.created) || 0) : ''); if (i !== undefined) series[i][1]++; }
          const today = dk(now), subs = { trialing: 0, monthly: 0, yearly: 0, lifetime: 0, otherPaid: 0, comped: 0, legacy: 0, admin: 0, expired: 0, billingOff: 0 };
          const act = { d1: 0, d7: 0, d30: 0 }; let sessions = 0, studySec = 0, studied = 0;
          for (const x of us) { const b = bstat(x);
            if (!b.enabled) subs.billingOff++; else if (b.exempt === 'admin') subs.admin++; else if (b.exempt === 'comp') subs.comped++; else if (b.exempt === 'legacy') subs.legacy++;
            else if (b.lifetime) subs.lifetime++; // paid: one-time purchase
            else if (b.subscribed) { const pl = b.subscription && b.subscription.plan; subs[pl === 'yearly' ? 'yearly' : pl === 'monthly' ? 'monthly' : 'otherPaid']++; } else if (b.trial) subs.trialing++; else subs.expired++;
            const ss = (store.db.userData[x.id] && store.db.userData[x.id].sessions) || []; let last = 0;
            for (const s of ss) { const e = Date.parse(s.end || s.start) || 0; if (e > last) last = e; studySec += stats.secs(s); }
            sessions += ss.length; if (ss.length) studied++;
            if (last) { const a = (now - last) / DAYMS; if (a <= 1) act.d1++; if (a <= 7) act.d7++; if (a <= 30) act.d30++; } }
          const signedIn = new Set(Object.values(store.db.tokens || {}).filter(t => t.exp > now).map(t => t.uid)).size;
          return send(res, 200, { generated: new Date(now).toISOString(), total: us.length, newToday: us.filter(x => x.created && dk(Date.parse(x.created) || 0) === today).length,
            new7: us.filter(x => ago(x.created) <= 7).length, new30: us.filter(x => ago(x.created) <= 30).length, activeStudy: act, signedIn, studied, sessions, studyHours: Math.round(studySec / 360) / 10,
            baseline: us.filter(x => !x.created || (Date.parse(x.created) || 0) < Date.parse(series[0][0])).length, subscriptions: subs, registrationOpen: !!store.db.config.openRegistration, signups: series });
        }
        if (p === '/api/admin/reports' && M === 'GET') { const st = u.searchParams.get('status'); return send(res, 200, store.db.reports.filter(r => !st || r.status === st)); }
        m = /^\/api\/admin\/reports\/(\d+)$/.exec(p);
        if (m && M === 'PUT') {
          const rep = store.db.reports.find(r => r.id === +m[1]); if (!rep) return send(res, 404, { error: 'not found' });
          if (j.title !== undefined || j.description !== undefined || j.steps !== undefined) Object.assign(rep, reports.validateReport({ ...rep, ...rep.meta, ...j }), { meta: rep.meta });
          if (j.adminNote !== undefined) rep.adminNote = reports.clean(j.adminNote, reports.LIMITS.adminNote);
          if (j.status !== undefined) { if (!reports.STATUSES.includes(j.status)) return send(res, 400, { error: 'bad status' }); rep.status = j.status; rep.reviewedAt = j.status === 'pending' ? null : new Date().toISOString(); }
          if (rep.status === 'approved') reports.writeApproved(reportsDir, rep); else reports.removeApproved(reportsDir, rep.id);
          save(); return send(res, 200, rep);
        }
      }
      send(res, 404, { error: 'not found' });
    } catch (e) { if (res.log && e instanceof Error && e.constructor !== Error && !(e instanceof SyntaxError)) { res.log.stack = e.stack; res.log.flags.push('exception'); } if (!res.headersSent) send(res, 400, { error: String(e.message || e) }); else res.end(); }
  });
  server.store = store; server.aff = aff; server.rlog = rlog; server.deploys = deploys;
  server.on('close', () => rlog.close());
  return server;
}

module.exports = { createApp };
if (require.main === module) {
  const port = +process.env.PORT || 3000, app = createApp();
  process.on('unhandledRejection', e => app.rlog.error(e, { where: 'unhandledRejection' }));
  process.on('uncaughtException', e => { app.rlog.error(e, { where: 'uncaughtException' }); app.rlog.close(); setTimeout(() => process.exit(1), 200); });
  app.listen(port, process.env.HOST || '0.0.0.0', () => console.log(new Date().toISOString(), 'StudyHertz on :' + port));
  setTimeout(() => INDEXNOW.onDeploy().catch(() => {}), 15000).unref();
  if (process.env.RENDER) { app.deploys.recordBoot(); setTimeout(() => app.deploys.refreshFromApi().catch(() => {}), 60000).unref(); } // durable deploy markers for the admin charts
  // monthly affiliate payouts: checked every 6 hours, runs once per calendar month in the first days (no-op unless Connect is enabled)
  setInterval(() => { if (new Date().getUTCDate() <= 3 && app.aff) app.aff.runPayouts().then(r => { if (r && r.payouts) console.log('affiliate payouts', r.mode, r.month, r.payouts.length); }).catch(e => console.error('affiliate payouts', e.message)); }, 6 * 3600e3).unref();
}
