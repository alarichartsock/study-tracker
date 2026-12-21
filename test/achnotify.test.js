'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), N = require('../lib/achnotify'), analytics = require('../lib/analytics');
const fs = require('fs'), os = require('os'), path = require('path');
const { createApp } = require('../server');
const { readSnapshot } = require('../lib/store');
const mk = () => ({ sessions: [], exams: [], tasks: [], plan: {}, subjects: ['Bio'], subjectMeta: { Bio: { color: '#00ff00' } }, activities: ['Reading'], settings: { medals: {}, goals: {}, dailyGoalMin: 0, dayStartHour: 0 }, flags: {} });
const sess = (d, h) => ({ subject: 'Bio', activity: 'Reading', start: d + 'T10:00:00Z', end: d + 'T' + String(10 + h).padStart(2, '0') + ':00:00Z', breakSec: 0 });
test('first run marks everything already earned as notified (no flood)', () => {
  const ud = mk(); ud.sessions.push(sess('2026-10-01', 2), sess('2026-10-02', 2)); const A = analytics.achievements(ud);
  assert.ok(N.earnedIds(A).length > 0); const r = N.pending(ud, A); assert.equal(r.init, true); assert.deepEqual(r.ids, []);
  assert.deepEqual(N.pending(ud, A).ids, [], 'still nothing new on the next poll');
});
test('newly earned achievements show up once, then are marked seen', () => {
  const ud = mk(); N.pending(ud, analytics.achievements(ud));
  ud.sessions.push(sess('2026-10-01', 2)); const A = analytics.achievements(ud), r = N.pending(ud, A);
  assert.equal(r.init, false); assert.ok(r.ids.length >= 1, 'first session unlocks something');
  assert.equal(N.markSeen(ud, A, [...r.ids, 'bogus-id']), r.ids.length, 'unknown/unearned ids are ignored');
  assert.deepEqual(N.pending(ud, A).ids, []);
});
test('claim announces each unlock once and drops duplicate stored ids', () => {
  const ud = mk(); N.pending(ud, analytics.achievements(ud));
  ud.sessions.push(sess('2026-10-01', 2)); const A = analytics.achievements(ud);
  const first = N.claim(ud, A); assert.equal(first.init, false); assert.ok(first.ids.length >= 1);
  assert.equal(new Set(first.ids).size, first.ids.length);
  assert.deepEqual(N.claim(ud, A).ids, [], 'a second claim is empty');
  ud.achNotified = [...ud.achNotified, ud.achNotified[0], ud.achNotified[0]];
  assert.equal(N.dedupeNotified(ud), true);
  assert.equal(ud.achNotified.length, new Set(ud.achNotified).size);
  assert.deepEqual(N.pending(ud, A).ids, []);
});
test('earnedIds are unique even if the payload lists the same id twice', () => {
  const A = { global: [{ id: 'first', earned: true }, { id: 'first', earned: true }], personal: [{ id: 'subject:cars:h1', earned: true }, { id: 'subject:cars:h1', earned: true }] };
  assert.deepEqual(N.earnedIds(A), ['first', 'subject:cars:h1']);
});

async function start() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sh-ach-dup-'));
  const file = path.join(dir, 'data.json');
  const server = createApp({ dataFile: file, minSessionSec: 0, quiet: true });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  let cookie = '';
  const client = async (p, method = 'GET', body) => {
    const r = await fetch(base + p, { method, headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined });
    const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
    return { status: r.status, body: await r.json() };
  };
  return { client, file, close: () => new Promise(r => server.close(r)) };
}

test('GET /api/achievements/new claims unlocks so a second or overlapping poll is empty', async t => {
  const app = await start(); t.after(app.close);
  const c = app.client;
  assert.equal((await c('/api/register', 'POST', { email: 'dup@example.com', agree: true, birthYear: 1990, username: 'dupuser', password: 'secret-pass-1' })).status, 200);
  assert.deepEqual((await c('/api/achievements/new')).body.new, []);
  assert.equal((await c('/api/sessions', 'POST', { subject: 'CARS', activity: 'Practice questions', start: '2026-10-01T10:00:00.000Z', end: '2026-10-01T12:00:00.000Z' })).status, 200);
  const [a, b] = await Promise.all([c('/api/achievements/new'), c('/api/achievements/new')]);
  const idsA = a.body.new.map(x => x.id), idsB = b.body.new.map(x => x.id);
  assert.ok(idsA.length + idsB.length >= 1, 'the unlock is announced');
  assert.equal(idsA.filter(id => idsB.includes(id)).length, 0, 'overlapping polls do not share ids');
  assert.equal(new Set([...idsA, ...idsB]).size, idsA.length + idsB.length);
  assert.deepEqual((await c('/api/achievements/new')).body.new, [], 'a later poll stays empty without a client /seen');
  const listed = (await c('/api/achievements')).body;
  const all = [...listed.global, ...listed.personal];
  assert.equal(new Set(all.map(x => x.id)).size, all.length, 'trophy payload ids are unique');
});

test('JSON import and migrateUserData drop duplicate stored notification ids', async t => {
  const { Store, migrateUserData, blankUserData } = require('../lib/store');
  const ud = migrateUserData({ ...blankUserData(), achNotified: ['first', 'h1', 'first', 'onboard', 'h1'] });
  assert.deepEqual(ud.achNotified, ['first', 'h1', 'onboard']);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sh-ach-store-'));
  const file = path.join(dir, 'data.json');
  fs.writeFileSync(file, JSON.stringify({
    version: 3, users: [{ id: 1, username: 'dupstore', salt: 's', hash: 'h', admin: true, created: '2026-01-01T00:00:00.000Z' }],
    tokens: {}, config: { openRegistration: false }, nextUserId: 2,
    userData: { 1: { ...blankUserData(), achNotified: ['first', 'first', 'h1', 'h1'] } },
  }));
  const store = new Store(file); t.after(() => store.close());
  assert.deepEqual(readSnapshot(file).userData[1].achNotified, ['first', 'h1']);
});

test('client serializes unlock checks and skips ids already queued', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app.js'), 'utf8');
  assert.match(src, /if \(achChecking\) \{ achAgain = true; return; \}/);
  assert.match(src, /achQueued\.has\(a\.id\)/);
  assert.match(src, /function achUniq/);
});
