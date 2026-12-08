'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { createApp } = require('../server');
const stats = require('../lib/stats');
const { readSnapshot, dbPath } = require('../lib/store');
const rawStore = f => [dbPath(f), dbPath(f) + '-wal'].filter(p => fs.existsSync(p)).map(p => fs.readFileSync(p, 'latin1')).join('');

async function start(opts = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mcat-')), dataFile = path.join(dir, 'data.json');
  if (opts.seed) fs.writeFileSync(dataFile, JSON.stringify(opts.seed));
  const server = createApp({ dataFile, minSessionSec: 0, ...opts });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const client = () => {
    let cookie = '';
    return async (p, method = 'GET', body) => {
      const r = await fetch(base + p, { method, headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined });
      const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0].endsWith('=') ? '' : sc.split(';')[0];
      const text = await r.text(); let json; try { json = JSON.parse(text); } catch { json = text; }
      return { status: r.status, body: json, headers: r.headers };
    };
  };
  return { server, base, client, dataFile, dir, close: () => new Promise(r => server.close(r)) };
}

test('auth flow, admin, registration lock, isolation, logout', async t => {
  const app = await start(); t.after(app.close);
  const a = app.client(), b = app.client(), anon = app.client();
  assert.deepEqual((await anon('/api/me')).body, { user: null, needsSetup: true, registrationOpen: true, oauth: [] });
  assert.equal((await anon('/api/state')).status, 401);
  assert.equal((await a('/api/register', 'POST', { email: 'u' + Math.random().toString(36).slice(2) + '@example.com', agree: true, birthYear: 1990, username: 'al', password: '12345678' })).status, 400);
  assert.equal((await a('/api/register', 'POST', { email: 'u' + Math.random().toString(36).slice(2) + '@example.com', agree: true, birthYear: 1990, username: 'alaric', password: 'short' })).status, 400);
  const r = await a('/api/register', 'POST', { email: 'u' + Math.random().toString(36).slice(2) + '@example.com', agree: true, birthYear: 1990, username: 'alaric', password: 'secret-pass-1' });
  assert.equal(r.status, 200); assert.equal(r.body.user.admin, true);
  assert.match(r.headers.get('set-cookie'), /HttpOnly/); assert.match(r.headers.get('set-cookie'), /SameSite=Lax/);
  // password is not stored in plaintext
  const raw = rawStore(app.dataFile); assert.ok(raw.length > 0); assert.ok(!raw.includes('secret-pass-1')); assert.ok(!raw.includes(r.headers.get('set-cookie').split(';')[0].slice(4)));
  // registration stays open after the first user; an admin can close it
  assert.equal((await a('/api/admin/config', 'POST', { openRegistration: false })).body.openRegistration, false);
  assert.equal((await b('/api/register', 'POST', { email: 'u' + Math.random().toString(36).slice(2) + '@example.com', agree: true, birthYear: 1990, username: 'bob', password: '12345678' })).status, 403);
  assert.equal((await b('/api/admin/config', 'POST', { openRegistration: true })).status, 401);
  assert.equal((await a('/api/admin/config', 'POST', { openRegistration: true })).body.openRegistration, true);
  assert.equal((await b('/api/register', 'POST', { email: 'u' + Math.random().toString(36).slice(2) + '@example.com', agree: true, birthYear: 1990, username: 'alaric', password: '12345678' })).status, 409);
  const rb = await b('/api/register', 'POST', { email: 'u' + Math.random().toString(36).slice(2) + '@example.com', agree: true, birthYear: 1990, username: 'bob', password: '12345678' });
  assert.equal(rb.body.user.admin, false); assert.equal((await b('/api/admin/users')).status, 403);
  // isolation
  await a('/api/sessions', 'POST', { subject: 'CARS', start: '2026-10-20T16:00:00Z', end: '2026-10-20T17:00:00Z' });
  await a('/api/settings', 'POST', { dailyGoalMin: 240, busyIp: '10.0.0.5', busyToken: 'tok' });
  await a('/api/subjects', 'POST', { name: 'Anki' });
  const sb = (await b('/api/state')).body;
  assert.equal(sb.sessions.length, 0); assert.equal(sb.settings.dailyGoalMin, 360); assert.equal(sb.settings.busyIp, undefined); assert.ok(!sb.subjects.includes('Anki'));
  const sa = (await a('/api/state')).body;
  assert.equal(sa.sessions.length, 1); assert.equal(sa.settings.busyToken, undefined); assert.equal(sa.settings.busyIp, undefined); // Busy Bar removed: never stored or returned assert.ok(sa.subjects.includes('Anki'));
  assert.equal((await b('/api/sessions/' + sa.sessions[0].id, 'DELETE')).status, 404);
  // login / logout
  const a2 = app.client();
  assert.equal((await a2('/api/login', 'POST', { username: 'alaric', password: 'nope-nope' })).status, 401);
  assert.equal((await a2('/api/login', 'POST', { username: 'ALARIC', password: 'secret-pass-1' })).status, 200);
  assert.equal((await a2('/api/me')).body.user.username, 'alaric');
  assert.equal((await a2('/api/logout', 'POST')).status, 200);
  assert.equal((await a2('/api/state')).status, 401);
  assert.equal((await a('/api/state')).status, 200); // other session unaffected
});

test('login rate limiting returns 429', async t => {
  const app = await start({ userMaxAttempts: 3 }); t.after(app.close);
  const c = app.client();
  await c('/api/register', 'POST', { email: 'u' + Math.random().toString(36).slice(2) + '@example.com', agree: true, birthYear: 1990, username: 'alaric', password: 'secret-pass-1' });
  for (let i = 0; i < 3; i++) assert.equal((await c('/api/login', 'POST', { username: 'alaric', password: 'bad-pass' })).status, 401);
  assert.equal((await c('/api/login', 'POST', { username: 'alaric', password: 'secret-pass-1' })).status, 429);
});

test('timer, sessions CRUD, stats, import/export, no busy bar calls', async t => {
  const calls = [];
  const app = await start({ fetch: async (url, o) => { calls.push({ url, ...o }); return { ok: true }; } }); t.after(app.close);
  const c = app.client();
  await c('/api/register', 'POST', { email: 'u' + Math.random().toString(36).slice(2) + '@example.com', agree: true, birthYear: 1990, username: 'alaric', password: 'secret-pass-1' });
  assert.equal((await c('/api/timer/stop', 'POST', {})).status, 409);
  await c('/api/timer/start', 'POST', { subject: 'CARS', note: 'p1' });
  assert.equal(calls.length, 0); // busy bar not configured -> no call
  assert.equal((await c('/api/timer/pause', 'POST')).body.paused, true);
  await c('/api/timer/start', 'POST', {});
  const stop = await c('/api/timer/stop', 'POST', { note: 'done' });
  assert.equal(stop.body.session.subject, 'CARS'); assert.equal(stop.body.session.note, 'done');
  assert.equal((await c('/api/sessions', 'POST', { subject: 'X', start: '2026-10-20T17:00:00Z', end: '2026-10-20T16:00:00Z' })).status, 400);
  const todayStart = stats.dayStart(stats.dayKey(new Date(), stats.ctxOf({})), stats.ctxOf({}));
  const hourIn = new Date(+todayStart + 60e3), hourOut = new Date(+hourIn + 3600e3); // fully inside today, even just after the boundary
  const s = (await c('/api/sessions', 'POST', { subject: 'Bio/Biochem', start: hourIn.toISOString(), end: hourOut.toISOString() })).body;
  assert.equal((await c('/api/sessions/' + s.id, 'PUT', { subject: 'Psych/Soc', note: 'edited', start: s.start, end: s.end })).status, 200);
  let st = (await c('/api/stats')).body; assert.ok(st.today >= 3599); assert.ok(st.bySubject.week['Psych/Soc'] >= 3599); assert.equal(st.streak, 1);
  assert.equal((await c('/api/sessions/' + s.id, 'DELETE')).status, 200);
  assert.equal((await c('/api/sessions')).body.length, 1);
  const imp = (await c('/api/import', 'POST', { csv: 'Date,Start,End,Category\n2026-10-01,09:00,10:00,Anki\n2026-10-02,09:00,,CARS' })).body;
  assert.equal(imp.added, 1); assert.equal(imp.skipped, 1); assert.ok((await c('/api/state')).body.subjects.includes('Anki'));
  const ex = await c('/api/export.csv'); assert.match(ex.headers.get('content-type'), /text\/csv/); assert.match(ex.body, /Anki/);
  assert.equal((await c('/api/import', 'POST', 'x')).status, 400);
  // Busy Bar removed: settings no longer accept it and the timer never calls out
  await c('/api/settings', 'POST', { busyIp: 'http://192.168.0.50/', busyToken: 'secret' });
  await c('/api/timer/start', 'POST', { subject: 'CARS' }); await c('/api/timer/stop', 'POST', {});
  await new Promise(r => setTimeout(r, 20));
  assert.equal(calls.length, 0); assert.equal(app.server.store.data(1).settings.busyIp || '', '');
});

test('Busy Bar endpoint is gone', async t => {
  const app = await start(); t.after(app.close);
  const c = app.client();
  await c('/api/register', 'POST', { email: 'u' + Math.random().toString(36).slice(2) + '@example.com', agree: true, birthYear: 1990, username: 'alaric', password: 'secret-pass-1' });
  assert.notEqual((await c('/api/busybar/test', 'POST')).status, 200);
});

test('legacy v1 data.json is migrated to the first (admin) user with a backup', async t => {
  const seed = { sessions: [{ id: 1, subject: 'CARS', note: 'old', start: '2026-10-01T16:00:00.000Z', end: '2026-10-01T17:00:00.000Z' }], subjects: ['CARS', 'Custom'], settings: { dailyGoalMin: 300, busyIp: '', busyToken: '' }, active: null, nextId: 2 };
  const app = await start({ seed }); t.after(app.close);
  assert.ok(fs.readdirSync(app.dir).some(f => /^data\.v1-backup-\d+\.json$/.test(f)));
  const c = app.client();
  await c('/api/register', 'POST', { email: 'u' + Math.random().toString(36).slice(2) + '@example.com', agree: true, birthYear: 1990, username: 'alaric', password: 'secret-pass-1' });
  const s = (await c('/api/state')).body;
  assert.equal(s.sessions[0].note, 'old'); assert.deepEqual(s.subjects, ['CARS', 'Custom']); assert.equal(s.settings.dailyGoalMin, 300);
  assert.equal(readSnapshot(app.dataFile).version, 3);
});

test('static UI and JSON content-type guard', async t => {
  const app = await start(); t.after(app.close);
  const r = await fetch(app.base + '/'); assert.equal(r.status, 200); assert.match(await r.text(), /StudyHertz/);
  assert.equal((await fetch(app.base + '/app.js')).status, 200); assert.equal((await fetch(app.base + '/style.css')).status, 200);
  assert.equal((await fetch(app.base + '/../server.js')).status, 404);
  const f = await fetch(app.base + '/api/register', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: '{"username":"x"}' });
  assert.equal(f.status, 415);
});

test('sign-up is rate limited per IP and new users only get Ready Room after the tour', async () => {
  const app = await start({ regMax: 3 }); const a = app.client();
  assert.equal((await a('/api/register', 'POST', { email: 'u' + Math.random().toString(36).slice(2) + '@example.com', agree: true, birthYear: 1990, username: 'owner', password: 'pass-12345' })).status, 200);
  const c = app.client(); const r = await c('/api/register', 'POST', { email: 'u' + Math.random().toString(36).slice(2) + '@example.com', agree: true, birthYear: 1990, username: 'NewUser', password: 'pass-12345' });
  assert.equal(r.status, 200, 'public sign-up open after the first user'); assert.equal(r.body.onboarding, true);
  assert.equal((await app.client()('/api/register', 'POST', { email: 'u' + Math.random().toString(36).slice(2) + '@example.com', agree: true, birthYear: 1990, username: 'newuser', password: 'pass-12345' })).status, 409, 'case-insensitive duplicate');
  assert.equal((await app.client()('/api/register', 'POST', { email: 'u' + Math.random().toString(36).slice(2) + '@example.com', agree: true, birthYear: 1990, username: 'third', password: 'pass-12345' })).status, 429);
  const rr = async () => (await c('/api/achievements')).body.global.find(x => x.id === 'onboard').earned;
  assert.equal(await rr(), false, 'no Ready Room before the tour');
  assert.equal((await c('/api/flags', 'POST', { key: 'onboarded' })).status, 200);
  assert.equal(await rr(), true, 'Ready Room after finishing the tour');
  await app.close();
});

test('public config exposes an empty sign-up conversion label by default; privacy page is served', async () => {
  const app = await start(); const c = app.client();
  const r = await c('/api/public-config'); assert.equal(r.status, 200); assert.equal(typeof r.body.signupLabel, 'string');
  const pp = await fetch(app.base + '/privacy'); assert.equal(pp.status, 200); assert.match(await pp.text(), /Google Ads/);
  await app.close();
});

test('DATA_DIR holds the database; health endpoint; forwarded client IP only when trusted', async t => {
  const os = require('os'), dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'dd-')), 'disk'), { createApp } = require('../server');
  const s = createApp({ dataDir: dir, trustProxy: true, secureCookies: true, regMax: 1, quiet: true }); await new Promise(r => s.listen(0, '127.0.0.1', r)); t.after(() => s.close()); const B = 'http://127.0.0.1:' + s.address().port;
  assert.deepEqual(await (await fetch(B + '/api/health')).json(), { ok: true, users: false });
  const reg = (ip, u) => fetch(B + '/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ip + ', 10.0.0.1' }, body: JSON.stringify({ email: 'u' + Math.random().toString(36).slice(2) + '@example.com', username: u, password: 'pass-12345', agree: true, birthYear: 1990 }) });
  const r1 = await reg('1.1.1.1', 'one'); assert.equal(r1.status, 200); assert.match(r1.headers.get('set-cookie'), /; Secure/);
  assert.equal((await reg('1.1.1.1', 'two')).status, 429); assert.equal((await reg('2.2.2.2', 'three')).status, 200, 'separate limit per forwarded client');
  assert.ok(fs.existsSync(path.join(dir, 'data.db'))); s.close();
});

test('sign-up clickwrap, neutral under-13 block, append-only consent log, re-acceptance gate', async t => {
  const { Store } = require('../lib/store'); const app = await start(); t.after(() => app.close());
  const c = app.client(), y = new Date().getUTCFullYear();
  assert.equal((await c('/api/register', 'POST', { email: 'u' + Math.random().toString(36).slice(2) + '@example.com', username: 'nobox', password: 'pass-12345', birthYear: 1990 })).status, 400, 'unchecked box');
  const kid = await c('/api/register', 'POST', { email: 'u' + Math.random().toString(36).slice(2) + '@example.com', username: 'kiddo', password: 'pass-12345', agree: true, birthYear: y - 12 });
  assert.equal(kid.status, 403); assert.doesNotMatch(kid.body.error, /13|age|old/i);
  assert.equal((await c('/api/register', 'POST', { email: 'u' + Math.random().toString(36).slice(2) + '@example.com', username: 'edge', password: 'pass-12345', agree: true, birthYear: y - 13 })).status, 403, 'birth year that may be 12 is blocked');
  const ok = await c('/api/register', 'POST', { email: 'u' + Math.random().toString(36).slice(2) + '@example.com', username: 'adult', password: 'pass-12345', agree: true, birthYear: 1990 }, { 'User-Agent': 'ua-test' });
  assert.equal(ok.status, 200); assert.equal((await c('/api/me')).body.termsRequired, undefined);
  const st = new Store(app.dataFile), rows = st.sql.consents(ok.body.user.id);
  assert.equal(rows.length, 1); assert.equal(rows[0].method, 'password'); assert.equal(rows[0].terms_version, '1.1'); assert.equal(rows[0].privacy_version, '1.1');
  assert.match(rows[0].ts, /Z$/); assert.ok(rows[0].ip); assert.equal(rows[0].checkbox_text, 'I agree to the Terms of Service and acknowledge the Privacy Policy.');
  assert.ok(!JSON.stringify(st.db.users).includes('1990'), 'birth year not stored');
  assert.throws(() => st.sql.db.prepare('UPDATE consents SET method = ?').run('x'), /append-only/);
  assert.throws(() => st.sql.db.prepare('DELETE FROM consents').run(), /append-only/);
  // an existing user without an accepted version is gated until they accept
  const u = st.db.users.find(x => x.id === ok.body.user.id); delete u.termsVersion; st.save(); st.close();
  const app2 = await start({ dataFile: app.dataFile }); t.after(() => app2.close()); const c2 = app2.client();
  assert.equal((await c2('/api/login', 'POST', { username: 'adult', password: 'pass-12345' })).status, 200);
  const me = (await c2('/api/me')).body; assert.equal(me.termsRequired.terms, '1.1'); assert.ok(me.termsRequired.summary);
  assert.equal((await c2('/api/state')).status, 403);
  assert.equal((await c2('/api/terms/accept', 'POST', {})).status, 400);
  assert.equal((await c2('/api/terms/accept', 'POST', { agree: true })).status, 200);
  assert.equal((await c2('/api/state')).status, 200); assert.equal((await c2('/api/me')).body.termsRequired, undefined);
  const st2 = new Store(app.dataFile); assert.deepEqual(st2.sql.consents(ok.body.user.id).map(r => r.method), ['password', 'reaccept']); st2.close();
  for (const p of ['/terms', '/terms/v1.0', '/terms/v1.1', '/privacy']) { const r = await fetch(app.base + p); assert.equal(r.status, 200); const h = await r.text(); assert.ok(!/\[(DATE|CONTACT EMAIL|SECURITY EMAIL)\]/.test(h), p + ' placeholders filled'); }
  assert.match(await (await fetch(app.base + '/privacy')).text(), /Render[\s\S]*Cloudflare[\s\S]*Google Ads/);
});

test('terms v1.1 adds the subscription section; v1.0 stays archived', async t => {
  const app = await start(); t.after(app.close);
  const cur = await (await fetch(app.base + '/terms')).text(), old = await (await fetch(app.base + '/terms/v1.0')).text();
  assert.match(cur, /Version 1\.1/); assert.match(cur, /id="subscriptions"/); assert.match(cur, /renews automatically/); assert.match(cur, /US\$4\.99 per month/); assert.match(cur, /US\$39 per year/);
  assert.match(old, /Version 1\.0/); assert.doesNotMatch(old, /id="subscriptions"/);
  assert.match(await (await fetch(app.base + '/privacy')).text(), /Stripe/);
});

test('GA4 measurement ID is exposed only when configured', async t => {
  const a = await start({ gaId: 'G-TEST1234' }); t.after(a.close); assert.equal((await a.client()('/api/public-config')).body.gaId, 'G-TEST1234');
  const b = await start(); t.after(b.close); assert.equal((await b.client()('/api/public-config')).body.gaId, '');
  const cj = fs.readFileSync(path.join(__dirname, '..', 'public', 'consent.js'), 'utf8');
  assert.match(cj, /analytics_storage: 'granted'/); assert.equal((cj.match(/googletagmanager\.com\/gtag\/js/g) || []).length, 1, 'single shared loader');
  assert.match(await (await fetch(b.base + '/privacy')).text(), /Google Analytics/);
});

test('favicons: every page points at the wave logo; /favicon.ico and touch icon are served', async t => {
  const app = await start(); t.after(app.close);
  for (const p of ['/', '/terms', '/privacy', '/terms/v1.0']) { const h = await (await fetch(app.base + p)).text();
    for (const l of ['href="/favicon.svg?v=3"', 'href="/favicon-32.png?v=3"', 'href="/favicon.ico?v=3"', 'sizes="180x180" href="/apple-touch-icon.png?v=3"']) assert.ok(h.includes(l), p + ' ' + l); }
  const ico = await fetch(app.base + '/favicon.ico'); assert.equal(ico.status, 200); assert.equal(ico.headers.get('content-type'), 'image/x-icon'); const ib = Buffer.from(await ico.arrayBuffer()); assert.equal(ib.readUInt16LE(2), 1); assert.equal(ib.readUInt16LE(4), 3);
  const at = Buffer.from(await (await fetch(app.base + '/apple-touch-icon.png')).arrayBuffer()); assert.equal(at.readUInt32BE(16), 180);
  const f32 = Buffer.from(await (await fetch(app.base + '/favicon-32.png')).arrayBuffer()); assert.equal(f32.readUInt32BE(16), 32);
  const svg = await fetch(app.base + '/accent-icon/4c6ef5.svg'); assert.equal(svg.status, 200); assert.equal(svg.headers.get('content-type'), 'image/svg+xml'); assert.match(svg.headers.get('cache-control'), /immutable/);
  const body = await svg.text(); assert.match(body, /fill="#4c6ef5"/); assert.match(body, /xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  const dark = await (await fetch(app.base + '/accent-icon/0B0D18.svg')).text(); assert.match(dark, /fill="#0b0d18"/); assert.match(dark, /stroke="#ffffff"/);
  const light = await (await fetch(app.base + '/accent-icon/ffffff.svg')).text(); assert.match(light, /fill="#ffffff"/); assert.match(light, /stroke="#0b0d18"/);
  assert.equal((await fetch(app.base + '/accent-icon/zzzzzz.svg')).status, 404); assert.equal((await fetch(app.base + '/accent-icon/4c6ef5.png')).status, 404);
  assert.match(await (await fetch(app.base + '/')).text(), /apple-touch-icon\.png/); assert.match(await (await fetch(app.base + '/')).text(), /manifest\.webmanifest/);
});

test('SEO: per-page titles/canonicals, robots, sitemap, og image, JSON-LD, compression and caching', async t => {
  const app = await start(); t.after(app.close); const g = (p, h = {}) => fetch(app.base + p, { headers: h });
  const pages = { '/': 'https://studyhertz.com/', '/pricing': 'https://studyhertz.com/pricing', '/terms': 'https://studyhertz.com/terms', '/privacy': 'https://studyhertz.com/privacy' }, titles = new Set(), descs = new Set();
  for (const [p, canon] of Object.entries(pages)) { const html = await (await g(p)).text();
    assert.ok(html.includes('<link rel="canonical" href="' + canon + '">'), p + ' canonical'); titles.add(/<title>([^<]+)/.exec(html)[1]); descs.add(/<meta name="description" content="([^"]+)/.exec(html)[1]);
    assert.match(html, /og:image" content="https:\/\/studyhertz\.com\/og-image\.png"/); assert.match(html, /twitter:card" content="summary_large_image"/); assert.doesNotMatch(html, /name="robots" content="noindex"/, p + ' indexable'); }
  assert.equal(titles.size, 4); assert.equal(descs.size, 4);
  const ld = JSON.parse(/<script type="application\/ld\+json">([^<]+)<\/script>/.exec(await (await g('/')).text())[1])['@graph'];
  const appLd = ld.find(x => x['@type'] === 'SoftwareApplication'); assert.deepEqual(appLd.offers.map(o => o.price), ['0', '4.99', '39.00']); assert.ok(ld.find(x => x['@type'] === 'Organization'));
  const robots = await (await g('/robots.txt')).text(); assert.match(robots, /Disallow: \/api\//); assert.match(robots, /Sitemap: https:\/\/studyhertz\.com\/sitemap\.xml/);
  const sm = await (await g('/sitemap.xml')).text(); for (const u of Object.values(pages)) assert.ok(sm.includes('<loc>' + u + '</loc>'), u);
  const og = await g('/og-image.png'); assert.equal(og.headers.get('content-type'), 'image/png'); const ob = Buffer.from(await og.arrayBuffer()); assert.equal(ob.readUInt32BE(16), 1200); assert.equal(ob.readUInt32BE(20), 630);
  const r = await g('/app.js', { 'Accept-Encoding': 'gzip, br' }); assert.equal(r.headers.get('content-encoding'), 'br'); assert.equal(r.headers.get('cache-control'), 'no-cache, must-revalidate'); const et = r.headers.get('etag'); assert.ok(et);
  assert.equal((await g('/app.js', { 'If-None-Match': et })).status, 304);
  assert.equal((await g('/style.css', { 'Accept-Encoding': 'gzip' })).headers.get('content-encoding'), 'gzip');
  assert.equal((await g('/vendor/three/three.module.min.js')).status, 404, '3D renderer removed: trophies are SVG line art');
  assert.equal((await g('/sw.js')).headers.get('service-worker-allowed'), '/');
  assert.equal((await g('/api/me')).headers.get('x-robots-tag'), 'noindex');
  assert.match(await (await g('/terms/v1.0')).text(), /name="robots" content="noindex"/);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'public', 'app.js'), 'utf8'), /name="robots" content="noindex"/);
});
