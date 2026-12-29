'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { createApp } = require('../server');
const a = require('../lib/analytics');
const { blankUserData, readSnapshot, dbPath } = require('../lib/store');
const { SqlBackend } = require('../lib/sqlstore');
const N = require('../lib/achnotify');

const H = 3600e3;
const sess = (start, hours, extra = {}) => ({ subject: 'CARS', activity: 'Passages', start, end: new Date(Date.parse(start) + hours * H).toISOString(), breakSec: 0, ...extra });
const earnedIds = A => [...A.global, ...A.personal].filter(x => x.earned).map(x => x.id).sort();
const byId = A => Object.fromEntries([...A.global, ...A.personal].map(x => [x.id, x]));

function withKeepAndLong() {
  const ud = blankUserData();
  ud.settings.timezone = 'UTC';
  ud.sessions = [
    sess('2026-10-01T10:00:00.000Z', 2),
    sess('2026-10-03T00:00:00.000Z', 23),
  ];
  return ud;
}

test('a 23h session earns long-session, hour and medal trophies that a 2h session does not', () => {
  const ud = withKeepAndLong(), A = byId(a.achievements(ud, 0));
  for (const id of ['first', 'h1', 'h10', 'sess1h', 'sess2h', 'marathon', 'sess4h', 'day2', 'day8', 'bronze', 'gold', 'plat', 'subject:cars:h1', 'subject:cars:h10', 'activity:passages:h1', 'activity:passages:h10'])
    assert.equal(A[id].earned, true, id);
});

test('deleting the 23h session revokes trophies it alone supported and keeps the rest', () => {
  const ud = withKeepAndLong();
  const before = earnedIds(a.achievements(ud, 0));
  ud.achNotified = before.slice();
  ud.sessions = ud.sessions.filter(s => s.start !== '2026-10-03T00:00:00.000Z');
  const A = byId(a.achievements(ud, 0));
  for (const id of ['first', 'h1', 'sess1h', 'sess2h', 'day2', 'bronze', 'subject:cars:h1', 'activity:passages:h1'])
    assert.equal(A[id].earned, true, id + ' stays earned');
  for (const id of ['h10', 'marathon', 'sess4h', 'day8', 'gold', 'plat', 'subject:cars:h10', 'activity:passages:h10'])
    assert.equal(A[id].earned, false, id + ' is revoked');
  assert.equal(a.revokeUnearnedTrophies(ud, 0), true);
  for (const id of ['first', 'h1', 'sess2h', 'day2', 'bronze']) assert.ok(ud.achNotified.includes(id), id + ' stays notified');
  for (const id of ['h10', 'marathon', 'sess4h', 'day8', 'plat']) assert.ok(!ud.achNotified.includes(id), id + ' is dropped from notified');
  assert.equal(a.revokeUnearnedTrophies(ud, 0), false);
  const pending = N.pending(ud, a.achievements(ud, 0));
  assert.deepEqual(pending.ids, [], 'still-earned trophies do not re-notify');
});

test('revokeUnearnedTrophies is a no-op until notified state exists', () => {
  const ud = withKeepAndLong();
  assert.equal(ud.achNotified, undefined);
  assert.equal(a.revokeUnearnedTrophies(ud, 0), false);
  assert.equal(ud.achNotified, undefined);
});

test('shortening a 23h session to 2h revokes the same long-session trophies', () => {
  const ud = withKeepAndLong();
  ud.achNotified = earnedIds(a.achievements(ud, 0));
  const long = ud.sessions.find(s => s.start === '2026-10-03T00:00:00.000Z');
  long.end = '2026-10-03T02:00:00.000Z';
  const A = byId(a.achievements(ud, 0));
  assert.equal(A.marathon.earned, false); assert.equal(A.sess4h.earned, false); assert.equal(A.sess2h.earned, true);
  assert.equal(A.h10.earned, false); assert.equal(A.h1.earned, true);
  a.revokeUnearnedTrophies(ud, 0);
  assert.ok(!ud.achNotified.includes('marathon') && !ud.achNotified.includes('h10'));
  assert.ok(ud.achNotified.includes('sess2h') && ud.achNotified.includes('first'));
});

test('removing intervals that drop study time below a threshold revokes those trophies', () => {
  const ud = blankUserData(); ud.settings.timezone = 'UTC';
  ud.sessions = [{
    subject: 'CARS', activity: 'Passages', start: '2026-10-03T00:00:00.000Z', end: '2026-10-03T23:00:00.000Z', breakSec: 0,
    segments: [{ start: '2026-10-03T00:00:00.000Z', end: '2026-10-03T20:00:00.000Z' }, { start: '2026-10-03T21:00:00.000Z', end: '2026-10-03T23:00:00.000Z' }],
  }];
  assert.equal(byId(a.achievements(ud, 0)).h10.earned, true);
  assert.equal(byId(a.achievements(ud, 0)).marathon.earned, true);
  ud.achNotified = earnedIds(a.achievements(ud, 0));
  ud.sessions[0].segments = [{ start: '2026-10-03T21:00:00.000Z', end: '2026-10-03T23:00:00.000Z' }];
  ud.sessions[0].start = '2026-10-03T21:00:00.000Z';
  const A = byId(a.achievements(ud, 0));
  assert.equal(A.h10.earned, false); assert.equal(A.marathon.earned, false); assert.equal(A.sess2h.earned, true); assert.equal(A.first.earned, true);
  a.revokeUnearnedTrophies(ud, 0);
  assert.ok(!ud.achNotified.includes('h10') && !ud.achNotified.includes('marathon'));
  assert.ok(ud.achNotified.includes('first') && ud.achNotified.includes('sess2h'));
});

async function start(dataFile) {
  const server = createApp({ dataFile, minSessionSec: 0, quiet: true });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  let cookie = '';
  const client = async (p, method = 'GET', body) => {
    const r = await fetch(base + p, { method, headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined });
    const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0].endsWith('=') ? '' : sc.split(';')[0];
    const text = await r.text(); let json; try { json = JSON.parse(text); } catch { json = text; }
    return { status: r.status, body: json };
  };
  return { server, client, dataFile, close: () => new Promise(r => server.close(r)) };
}

async function signIn(app, username) {
  const email = username + '-' + Math.random().toString(36).slice(2) + '@example.com';
  const r = await app.client('/api/register', 'POST', { email, agree: true, birthYear: 1990, username, password: 'secret-pass-1' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal((await app.client('/api/settings', 'POST', { timezone: 'UTC' })).status, 200);
  return r.body.user.id;
}

function editDb(file, fn) {
  const b = new SqlBackend(dbPath(file));
  const db = b.load(); b.prime(db); fn(db); b.save(db); b.close();
}

const earnedMap = list => Object.fromEntries(list.map(x => [x.id, x.earned]));

test('DELETE of a 23h session revokes its trophies, keeps still-earned ones, and lets them be re-earned later', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sh-sess-tro-'));
  const file = path.join(dir, 'data.json');
  const app = await start(file); t.after(app.close);
  const uid = await signIn(app, 'alaric');
  const c = app.client;
  const keep = (await c('/api/sessions', 'POST', sess('2026-10-01T10:00:00.000Z', 2))).body;
  const long = (await c('/api/sessions', 'POST', sess('2026-10-03T00:00:00.000Z', 23))).body;
  assert.equal(keep.id > 0 && long.id > 0, true);
  assert.equal((await c('/api/achievements/new')).status, 200);
  const seen = (await c('/api/achievements/new')).body;
  assert.deepEqual(seen.new, []);
  const before = (await c('/api/achievements')).body;
  const beforeEarned = earnedMap([...before.global, ...before.personal]);
  assert.equal(beforeEarned.marathon, true); assert.equal(beforeEarned.h10, true); assert.equal(beforeEarned.plat, true); assert.equal(beforeEarned.first, true);
  const notifiedBefore = readSnapshot(file).userData[String(uid)].achNotified.slice();
  assert.ok(notifiedBefore.includes('marathon') && notifiedBefore.includes('first'));

  assert.equal((await c('/api/sessions/' + long.id, 'DELETE')).status, 200);
  const after = (await c('/api/achievements')).body;
  const afterBy = byId(after);
  assert.equal(afterBy.first.earned, true); assert.equal(afterBy.h1.earned, true); assert.equal(afterBy.sess2h.earned, true);
  assert.equal(afterBy.marathon.earned, false); assert.equal(afterBy.h10.earned, false); assert.equal(afterBy.plat.earned, false); assert.equal(afterBy.sess4h.earned, false);
  const notified = readSnapshot(file).userData[String(uid)].achNotified;
  assert.ok(notified.includes('first') && notified.includes('h1') && notified.includes('sess2h'));
  assert.ok(!notified.includes('marathon') && !notified.includes('h10') && !notified.includes('plat') && !notified.includes('sess4h'));
  assert.deepEqual((await c('/api/achievements/new')).body.new, [], 'still-earned trophies are not announced again');

  const again = (await c('/api/sessions', 'POST', sess('2026-10-03T00:00:00.000Z', 23))).body;
  assert.ok(again.id);
  const re = (await c('/api/achievements')).body;
  assert.equal(byId(re).marathon.earned, true); assert.equal(byId(re).h10.earned, true); assert.equal(byId(re).plat.earned, true);
  const fresh = (await c('/api/achievements/new')).body.new.map(x => x.id);
  assert.ok(fresh.includes('marathon') && fresh.includes('h10') && fresh.includes('plat'), 'revoked trophies announce again when legitimately re-earned');
  assert.ok(!fresh.includes('first') && !fresh.includes('sess2h'), 'trophies that never left stay quiet');
});

test('PUT shorten and removing intervals revoke trophies in the same save', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sh-sess-edit-'));
  const file = path.join(dir, 'data.json');
  const app = await start(file); t.after(app.close);
  const uid = await signIn(app, 'alaric');
  const c = app.client;
  const long = (await c('/api/sessions', 'POST', sess('2026-10-03T00:00:00.000Z', 23))).body;
  await c('/api/achievements/new');
  assert.equal((await c('/api/sessions/' + long.id, 'PUT', { start: long.start, end: '2026-10-03T02:00:00.000Z' })).status, 200);
  let A = byId((await c('/api/achievements')).body);
  assert.equal(A.marathon.earned, false); assert.equal(A.sess2h.earned, true); assert.equal(A.first.earned, true);
  let notified = readSnapshot(file).userData[String(uid)].achNotified;
  assert.ok(!notified.includes('marathon') && notified.includes('sess2h'));

  const split = (await c('/api/sessions', 'POST', {
    subject: 'CARS', activity: 'Passages', start: '2026-10-05T00:00:00.000Z', end: '2026-10-05T23:00:00.000Z',
    segments: [{ start: '2026-10-05T00:00:00.000Z', end: '2026-10-05T20:00:00.000Z' }, { start: '2026-10-05T21:00:00.000Z', end: '2026-10-05T23:00:00.000Z' }],
  })).body;
  await c('/api/achievements/new');
  await c('/api/achievements/seen', 'POST', { ids: earnedIds((await c('/api/achievements')).body) });
  assert.equal(byId((await c('/api/achievements')).body).h10.earned, true);
  const cut = await c('/api/sessions/' + split.id, 'PUT', {
    start: '2026-10-05T21:00:00.000Z', end: '2026-10-05T23:00:00.000Z',
    segments: [{ start: '2026-10-05T21:00:00.000Z', end: '2026-10-05T23:00:00.000Z' }],
  });
  assert.equal(cut.status, 200, JSON.stringify(cut.body));
  A = byId((await c('/api/achievements')).body);
  assert.equal(A.h10.earned, false); assert.equal(A.sess2h.earned, true);
  notified = readSnapshot(file).userData[String(uid)].achNotified;
  assert.ok(!notified.includes('h10') && notified.includes('first'));
});

test('bulk delete revokes trophies from the removed sessions only', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sh-sess-bulk-'));
  const file = path.join(dir, 'data.json');
  const app = await start(file); t.after(app.close);
  const uid = await signIn(app, 'alaric');
  const c = app.client;
  await c('/api/sessions', 'POST', sess('2026-10-01T10:00:00.000Z', 2));
  const long = (await c('/api/sessions', 'POST', sess('2026-10-03T00:00:00.000Z', 23))).body;
  await c('/api/achievements/new');
  const del = await c('/api/sessions/bulk', 'POST', { ids: [long.id], action: 'delete' });
  assert.equal(del.body.deleted, 1);
  const A = byId((await c('/api/achievements')).body);
  assert.equal(A.first.earned, true); assert.equal(A.marathon.earned, false);
  const notified = readSnapshot(file).userData[String(uid)].achNotified;
  assert.ok(notified.includes('first') && !notified.includes('marathon'));
});

test('startup reconciles notified trophies left behind by a session deleted before this fix', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sh-sess-orphan-'));
  const file = path.join(dir, 'data.json');
  const app = await start(file);
  const uid = await signIn(app, 'alaric');
  const c = app.client;
  await c('/api/sessions', 'POST', sess('2026-10-01T10:00:00.000Z', 2));
  const long = (await c('/api/sessions', 'POST', sess('2026-10-03T00:00:00.000Z', 23))).body;
  await c('/api/achievements/new');
  await app.close();
  editDb(file, db => {
    const ud = db.userData[String(uid)];
    ud.sessions = ud.sessions.filter(s => s.id !== long.id); // old delete: session gone, notified ids left behind
    assert.ok(ud.achNotified.includes('marathon') && ud.achNotified.includes('h10') && ud.achNotified.includes('first'));
  });
  const again = await start(file); t.after(again.close);
  const login = await again.client('/api/login', 'POST', { username: 'alaric', password: 'secret-pass-1' });
  assert.equal(login.status, 200);
  const ud = readSnapshot(file).userData[String(uid)];
  assert.ok(!ud.sessions.some(s => s.id === long.id));
  assert.ok(ud.achNotified.includes('first') && ud.achNotified.includes('sess2h'));
  assert.ok(!ud.achNotified.includes('marathon') && !ud.achNotified.includes('h10') && !ud.achNotified.includes('plat'));
  const A = byId((await again.client('/api/achievements')).body);
  assert.equal(A.first.earned, true); assert.equal(A.marathon.earned, false); assert.equal(A.h10.earned, false);
  assert.deepEqual((await again.client('/api/achievements/new')).body.new, []);
  const relog = (await again.client('/api/sessions', 'POST', sess('2026-10-03T00:00:00.000Z', 23))).body;
  assert.ok(relog.id);
  const fresh = (await again.client('/api/achievements/new')).body.new.map(x => x.id);
  assert.ok(fresh.includes('marathon') && fresh.includes('h10'));
  assert.ok(!fresh.includes('first'));
});

test('client drops seen marks and unlock cards for trophies that are no longer earned and the shell cache is v186', () => {
  const app = fs.readFileSync(path.join(__dirname, '..', 'public', 'app.js'), 'utf8');
  assert.match(app, /function pruneSeenAch/);
  assert.match(app, /function dropUnearnedTrophyClient/);
  assert.match(app, /dropUnearnedTrophyClient\(A\)/);
  assert.match(app, /await refresh\(\); checkAchievements\(\); return undoToast\('Session deleted'/);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'public', 'sw.js'), 'utf8'), /studyhertz-shell-v186/);
});
