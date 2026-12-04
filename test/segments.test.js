'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { createApp } = require('../server');
const { migrateUserData, blankUserData } = require('../lib/store');
const stats = require('../lib/stats');
const analytics = require('../lib/analytics');
const Segments = require('../public/segments.js');

const iso = n => new Date(n).toISOString();
const at = (h, m) => new Date(2026, 9, 19, h, m).toISOString();

async function start() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mcat-seg-')), dataFile = path.join(dir, 'data.json');
  const server = createApp({ dataFile, minSessionSec: 0, quiet: true });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const client = () => { let cookie = '';
    return async (p, method = 'GET', body) => {
      const r = await fetch(base + p, { method, headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined });
      const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0].endsWith('=') ? '' : sc.split(';')[0];
      const text = await r.text(); let json; try { json = JSON.parse(text); } catch { json = text; }
      return { status: r.status, body: json };
    }; };
  const admin = client();
  await admin('/api/register', 'POST', { email: 'u' + Math.random().toString(36).slice(2) + '@example.com', agree: true, birthYear: 1990, username: 'alaric', password: 'secret-pass-1' });
  return { server, admin, close: () => new Promise(r => server.close(r)) };
}

test('pause then stop later ends at the pause, not at Stop', async t => {
  const app = await start(); t.after(app.close); const c = app.admin;
  const t0 = Date.now() - 3 * 3600e3, pause = t0 + 5 * 60e3, stop = t0 + 2 * 3600e3;
  assert.equal((await c('/api/timer/start', 'POST', { subject: 'CARS', activity: 'Passages', at: iso(t0) })).status, 200);
  const paused = (await c('/api/timer/pause', 'POST', { at: iso(pause) })).body;
  assert.equal(paused.paused, true);
  assert.equal(paused.pausedAt, iso(pause));
  assert.equal(paused.segments.length, 1);
  assert.equal(paused.segments[0].start, iso(t0));
  assert.equal(paused.segments[0].end, iso(pause));
  assert.equal(paused.segments[0].subject, 'CARS');
  const reloaded = (await c('/api/state')).body.active; // a reload reads the stored timer, it does not restamp
  assert.equal(reloaded.pausedAt, iso(pause));
  assert.deepEqual(reloaded.segments, paused.segments);
  assert.equal(reloaded.start, paused.start);
  const session = (await c('/api/timer/stop', 'POST', { at: iso(stop) })).body.session;
  assert.equal(session.start, iso(t0));
  assert.equal(session.end, iso(pause), 'end is the last active moment');
  assert.notEqual(session.end, iso(stop));
  assert.equal(session.segments.length, 1);
  assert.equal(stats.secs(session), 300);
  assert.equal((new Date(session.end) - new Date(session.start)) / 1000, 300);
});

test('pause and resume produce one segment per run; duration is their sum', async t => {
  const app = await start(); t.after(app.close); const c = app.admin;
  const t0 = Date.now() - 4 * 3600e3;
  await c('/api/timer/start', 'POST', { subject: 'Chem/Phys', at: iso(t0) });
  await c('/api/timer/pause', 'POST', { at: iso(t0 + 5 * 60e3) });
  const resumed = (await c('/api/timer/start', 'POST', { at: iso(t0 + 20 * 60e3) })).body;
  assert.equal(resumed.paused, false);
  assert.equal(resumed.start, iso(t0 + 20 * 60e3));
  assert.equal(resumed.segments.length, 1);
  assert.equal(resumed.accum, 300);
  await c('/api/timer/pause', 'POST', { at: iso(t0 + 30 * 60e3) });
  const mid = (await c('/api/state')).body.active;
  assert.equal(mid.paused, true);
  assert.equal(mid.segments.length, 2);
  assert.equal(mid.segments[1].start, iso(t0 + 20 * 60e3));
  assert.equal(mid.segments[1].end, iso(t0 + 30 * 60e3));
  const session = (await c('/api/timer/stop', 'POST', { at: iso(t0 + 3 * 3600e3) })).body.session;
  assert.equal(session.start, iso(t0));
  assert.equal(session.end, iso(t0 + 30 * 60e3));
  assert.equal(session.segments.length, 2);
  assert.equal(stats.secs(session), 15 * 60);
  assert.ok((new Date(session.end) - new Date(session.start)) / 1000 > stats.secs(session), 'wall span includes the pause');
});

test('a subject switch while paused is the next segment, not a rewrite of the one already closed', async t => {
  const app = await start(); t.after(app.close); const c = app.admin;
  const t0 = Date.now() - 2 * 3600e3;
  await c('/api/timer/start', 'POST', { subject: 'CARS', activity: 'Passages', at: iso(t0) });
  await c('/api/timer/pause', 'POST', { at: iso(t0 + 10 * 60e3) });
  assert.equal((await c('/api/timer/subject', 'POST', { subject: 'Bio/Biochem' })).body.subject, 'Bio/Biochem');
  await c('/api/timer/start', 'POST', { at: iso(t0 + 25 * 60e3) });
  const session = (await c('/api/timer/stop', 'POST', { at: iso(t0 + 40 * 60e3) })).body.session;
  assert.equal(session.subject, 'Bio/Biochem');
  assert.equal(session.segments[0].subject, 'CARS');
  assert.equal(session.segments[1].subject, 'Bio/Biochem');
  assert.equal(session.segments[0].end, iso(t0 + 10 * 60e3));
  assert.equal(session.segments[1].start, iso(t0 + 25 * 60e3));
  assert.equal(stats.secs(session), 25 * 60);
});

test('a stamp from before the open interval is ignored', async t => {
  const app = await start(); t.after(app.close); const c = app.admin;
  const t0 = Date.now() - 60e3;
  await c('/api/timer/start', 'POST', { subject: 'CARS', at: iso(t0) });
  assert.equal((await c('/api/timer/pause', 'POST', { at: iso(t0 - 3600e3) })).status, 409);
  const still = (await c('/api/state')).body.active;
  assert.equal(still.paused, false);
  assert.equal(still.segments.length, 0);
});

test('legacy sessions migrate to one segment and keep their duration', () => {
  const ud = { sessions: [{ id: 1, subject: 'CARS', note: 'old', start: '2026-10-01T16:00:00.000Z', end: '2026-10-01T17:30:00.000Z', breakSec: 600 }], subjects: ['CARS'], subjectMeta: {}, exams: [], tasks: [] };
  migrateUserData(ud);
  assert.deepEqual(ud.sessions[0].segments, [{ start: '2026-10-01T16:00:00.000Z', end: '2026-10-01T17:30:00.000Z' }]);
  assert.equal(stats.secs(ud.sessions[0]), 90 * 60 - 600);
  const again = ud.sessions[0].segments;
  migrateUserData(ud);
  assert.equal(ud.sessions[0].segments, again, 'migration is idempotent');
  const startAt = new Date(Date.now() - 3600e3), pausedAt = new Date(+startAt + 600e3);
  ud.active = { subject: 'CARS', start: startAt.toISOString(), accum: 600 + 300, paused: true, pausedAt: pausedAt.toISOString() };
  migrateUserData(ud);
  assert.equal(ud.active.segments.length, 2);
  assert.equal(ud.active.segments[1].start, startAt.toISOString());
  assert.equal(ud.active.segments[1].end, pausedAt.toISOString());
  assert.equal(Segments.sumSeg(ud.active.segments), 900);
});

test('a stored session with no segments gains one on the next read', async t => {
  const app = await start(); t.after(app.close); const c = app.admin;
  const body = { subject: 'CARS', start: '2026-10-01T16:00:00.000Z', end: '2026-10-01T17:00:00.000Z' };
  const made = (await c('/api/sessions', 'POST', body)).body;
  assert.deepEqual(made.segments, [{ start: body.start, end: body.end }]);
  const ud = app.server.store.data(1);
  delete ud.sessions[0].segments;
  app.server.store.save();
  const read = (await c('/api/sessions')).body[0];
  assert.deepEqual(read.segments, [{ start: body.start, end: body.end }]);
  assert.equal(stats.secs(read), 3600);
});

test('editing the clock trims the first interval; a note edit keeps the runs', async t => {
  const app = await start(); t.after(app.close); const c = app.admin;
  const t0 = Date.now() - 5 * 3600e3;
  await c('/api/timer/start', 'POST', { subject: 'CARS', at: iso(t0) });
  await c('/api/timer/pause', 'POST', { at: iso(t0 + 10 * 60e3) });
  await c('/api/timer/start', 'POST', { at: iso(t0 + 40 * 60e3) });
  const session = (await c('/api/timer/stop', 'POST', { at: iso(t0 + 55 * 60e3) })).body.session;
  assert.equal(session.segments.length, 2);
  const noted = (await c('/api/sessions/' + session.id, 'PUT', { note: 'kept the runs' })).body;
  assert.equal(noted.note, 'kept the runs');
  assert.equal(noted.segments.length, 2);
  assert.equal(noted.start, session.start);
  assert.equal(noted.end, session.end);
  assert.equal(stats.secs(noted), 25 * 60);
  const moved = iso(+new Date(session.start) + 5 * 60e3);
  const edited = (await c('/api/sessions/' + session.id, 'PUT', { start: moved, end: session.end })).body;
  assert.equal(edited.segments.length, 2, 'the second run stays');
  assert.equal(edited.segments[0].start, moved);
  assert.equal(edited.segments[0].end, iso(t0 + 10 * 60e3));
  assert.equal(edited.segments[1].start, session.segments[1].start);
  assert.equal(edited.segments[1].end, session.segments[1].end);
  assert.equal(edited.start, moved);
  assert.equal(edited.end, session.end);
  assert.equal(stats.secs(edited), 20 * 60);
  const cut = await c('/api/sessions/' + session.id, 'PUT', { start: iso(t0 + 15 * 60e3), end: session.end });
  assert.equal(cut.status, 400);
  assert.match(cut.body.error, /first interval/i);
  const kept = (await c('/api/sessions')).body.find(s => s.id === session.id);
  assert.equal(kept.start, moved, 'a rejected trim does not save');
});

test('stopping right after resume does not store a zero-length interval', async t => {
  const app = await start(); t.after(app.close); const c = app.admin;
  const t0 = Date.now() - 3 * 3600e3;
  await c('/api/timer/start', 'POST', { subject: 'CARS', at: iso(t0) });
  await c('/api/timer/pause', 'POST', { at: iso(t0 + 10 * 60e3) });
  await c('/api/timer/start', 'POST', { at: iso(t0 + 20 * 60e3) });
  const session = (await c('/api/timer/stop', 'POST', { at: iso(t0 + 20 * 60e3 + 5e3) })).body.session;
  assert.equal(session.segments.length, 1);
  assert.equal(session.segments[0].start, iso(t0));
  assert.equal(session.segments[0].end, iso(t0 + 10 * 60e3));
  assert.equal(session.end, iso(t0 + 10 * 60e3));
  assert.equal(stats.secs(session), 10 * 60);
  const again = Segments.applyEvent(Segments.applyEvent(null, 'start', new Date(t0), { subject: 'CARS' }).active, 'pause', new Date(t0 + 10 * 60e3)).active;
  const resumed = Segments.applyEvent(again, 'resume', new Date(t0 + 20 * 60e3)).active;
  const stopped = Segments.finish(resumed, new Date(t0 + 20 * 60e3 + 200));
  assert.equal(stopped.segments.length, 1);
  assert.equal(stopped.segments[0].end, iso(t0 + 10 * 60e3));
});

test('normalizeSegments drops a 0-minute run, merges a touch, and rejects an overlap', () => {
  const tz = 'UTC';
  const a = '2026-10-01T16:00:00.000Z', b = '2026-10-01T17:00:00.000Z', d = '2026-10-01T18:00:00.000Z';
  const merged = Segments.normalizeSegments([{ start: a, end: b }, { start: b, end: d, subject: '' }], tz);
  assert.equal(merged.ok, true);
  assert.equal(merged.segments.length, 1);
  assert.equal(merged.start, a);
  assert.equal(merged.end, d);
  assert.equal(merged.gapSec, 0);
  assert.equal(merged.activeSec, 2 * 3600);
  const kept = Segments.normalizeSegments([{ start: a, end: b, subject: 'CARS' }, { start: b, end: d, subject: 'Bio/Biochem' }], tz);
  assert.equal(kept.segments.length, 2, 'a different subject does not merge');
  const gap = Segments.normalizeSegments([{ start: a, end: b }, { start: '2026-10-01T17:30:00.000Z', end: d }], tz);
  assert.equal(gap.ok, true);
  assert.equal(gap.segments.length, 2);
  assert.equal(gap.gapSec, 30 * 60);
  assert.equal(gap.start, a);
  assert.equal(gap.end, d);
  const over = Segments.normalizeSegments([{ start: a, end: d }, { start: b, end: '2026-10-01T17:30:00.000Z' }], tz);
  assert.equal(over.ok, false);
  assert.match(over.error, /overlap/i);
  const dropped = Segments.normalizeSegments([{ start: a, end: b }, { start: '2026-10-01T18:00:00.000Z', end: '2026-10-01T18:00:20.000Z' }], tz);
  assert.equal(dropped.ok, true);
  assert.equal(dropped.segments.length, 1);
  assert.equal(dropped.end, b);
  const sameMinute = Segments.normalizeSegments([{ start: '2026-10-01T19:25:05.000Z', end: '2026-10-01T19:25:50.000Z' }], tz);
  assert.equal(sameMinute.ok, false, '07:25–07:25 is not an interval');
  const cross = Segments.normalizeSegments([{ start: '2026-10-01T23:30:00.000Z', end: '2026-10-02T00:45:00.000Z' }], tz);
  assert.equal(cross.ok, true);
  assert.equal(cross.activeSec, 75 * 60);
  const bad = Segments.validateSegments([{ start: a, end: d }, { start: b, end: '2026-10-01T17:15:00.000Z' }], tz);
  assert.equal(bad.ok, false);
  assert.equal(bad.issues[0], 'overlap');
  assert.equal(bad.issues[1], 'overlap');
  const zero = Segments.validateSegments([{ start: a, end: a }], tz);
  assert.equal(zero.ok, false);
  assert.match(zero.error, /end after its start|0 minutes/);
  const touch = Segments.validateSegments([{ start: a, end: b }, { start: b, end: d }], tz);
  assert.equal(touch.ok, true, 'touching is allowed');
  const sug = Segments.suggestSegment([{ start: a, end: b }, { start: '2026-10-01T19:00:00.000Z', end: '2026-10-01T20:00:00.000Z' }]);
  assert.equal(sug.start, '2026-10-01T17:01:00.000Z');
  assert.equal(sug.end, '2026-10-01T18:59:00.000Z');
  const after = Segments.suggestSegment([{ start: a, end: b }]);
  assert.equal(after.start, '2026-10-01T17:15:00.000Z');
  assert.equal(after.end, '2026-10-01T17:45:00.000Z');
  const trimmed = Segments.trimWindow([{ start: a, end: b }, { start: '2026-10-01T17:30:00.000Z', end: d }], '2026-10-01T16:10:00.000Z', d, tz);
  assert.equal(trimmed.ok, true);
  assert.equal(trimmed.segments[0].start, '2026-10-01T16:10:00.000Z');
  assert.equal(trimmed.segments[1].end, d);
  assert.equal(trimmed.start, '2026-10-01T16:10:00.000Z');
});

test('the API rejects an overlap and drops a zero-length interval on create and update', async t => {
  const app = await start(); t.after(app.close); const c = app.admin;
  const a = '2026-10-01T16:00:00.000Z', b = '2026-10-01T17:00:00.000Z', c2 = '2026-10-01T17:30:00.000Z', d = '2026-10-01T18:30:00.000Z';
  const over = await c('/api/sessions', 'POST', { subject: 'CARS', start: a, end: d, segments: [{ start: a, end: d }, { start: b, end: c2 }] });
  assert.equal(over.status, 400);
  assert.match(over.body.error, /overlap/i);
  assert.equal((await c('/api/sessions')).body.length, 0);
  const made = await c('/api/sessions', 'POST', { subject: 'CARS', start: a, end: '2026-10-01T18:00:20.000Z', breakSec: 600, segments: [{ start: a, end: b }, { start: '2026-10-01T18:00:00.000Z', end: '2026-10-01T18:00:20.000Z' }] });
  assert.equal(made.status, 200);
  assert.equal(made.body.segments.length, 1);
  assert.equal(made.body.start, a);
  assert.equal(made.body.end, b);
  assert.equal(made.body.breakSec, 600, 'one remaining interval keeps an explicit break');
  const none = await c('/api/sessions', 'POST', { subject: 'CARS', start: a, end: a, segments: [{ start: a, end: '2026-10-01T16:00:10.000Z' }] });
  assert.equal(none.status, 400);
  assert.match(none.body.error, /at least one interval/i);
  const edited = await c('/api/sessions/' + made.body.id, 'PUT', { segments: [{ start: a, end: b, subject: 'CARS' }, { start: c2, end: d, subject: 'CARS' }], note: 'split' });
  assert.equal(edited.status, 200);
  assert.equal(edited.body.segments.length, 2);
  assert.equal(edited.body.start, a);
  assert.equal(edited.body.end, d);
  assert.equal(edited.body.breakSec, 0, 'the gap is the break, not a second subtraction');
  assert.equal(stats.secs(edited.body), 2 * 3600);
  assert.equal(Segments.gapSec(edited.body.segments), 30 * 60);
  const again = await c('/api/sessions/' + made.body.id, 'PUT', { segments: [{ start: a, end: d }, { start: b, end: c2 }] });
  assert.equal(again.status, 400);
  const kept = (await c('/api/sessions')).body.find(s => s.id === made.body.id);
  assert.equal(kept.segments.length, 2);
});

test('hour-of-day and early/late trophies follow active segments, not the pause', () => {
  const morning = { subject: 'CARS', start: at(9, 0), end: at(9, 5), breakSec: 0, segments: [{ start: at(9, 0), end: at(9, 5), subject: 'CARS' }] };
  const r = analytics.report([morning], { from: '2026-10-19', to: '2026-10-19' });
  assert.equal(r.total, 300);
  assert.equal(r.byHour[9], 300);
  assert.equal(r.byHour[10], 0);
  assert.equal(r.byHour[11], 0, 'stopping at 11:00 must not move the five minutes');
  const split = { subject: 'Bio/Biochem', start: at(9, 0), end: at(11, 0), breakSec: 0, segments: [
    { start: at(9, 0), end: at(9, 5), subject: 'CARS' },
    { start: at(10, 30), end: at(11, 0), subject: 'Bio/Biochem' },
  ] };
  const r2 = analytics.report([split], { from: '2026-10-19', to: '2026-10-19' });
  assert.equal(r2.total, 35 * 60);
  assert.equal(r2.byHour[9], 300);
  assert.equal(r2.byHour[10], 30 * 60);
  assert.equal(r2.byHour[11], 0);
  assert.equal(r2.byHourSubject[9].CARS, 300);
  assert.equal(r2.byHourSubject[10]['Bio/Biochem'], 1800);
  for (let i = 0; i < 24; i++) assert.equal(Object.values(r2.byHourSubject[i] || {}).reduce((s, n) => s + n, 0), r2.byHour[i], 'hour ' + i);
  const ud = blankUserData();
  ud.sessions = [split, { subject: 'CARS', start: at(5, 10), end: at(5, 40), segments: [{ start: at(5, 10), end: at(5, 40), subject: 'CARS' }] }];
  // a later block the same day, far from the morning run, must not fill the hours in between
  const later = (h, m) => new Date(2026, 9, 20, h, m).toISOString();
  ud.sessions.push({ subject: 'CARS', start: later(8, 0), end: later(20, 30), segments: [{ start: later(8, 0), end: later(8, 30) }, { start: later(20, 0), end: later(20, 30) }] });
  const A = Object.fromEntries(analytics.achievements(ud).global.map(x => [x.id, x]));
  assert.equal(A.early.earned, true, 'a segment that starts at 5:10 is Dawn Patrol');
  assert.equal(A.night.earned, false, 'nothing ran after 11pm');
  assert.equal(A.spectrum.value, 2, 'the pause between 8:30 and 20:00 is not study');
  assert.equal(A.spectrum.earned, false);
});

test('a client pause stamp survives a reload in the persisted timer mirror', () => {
  const js = fs.readFileSync(path.join(__dirname, '..', 'public', 'app.js'), 'utf8');
  assert.match(js, /function timerAt\(\)/);
  assert.match(js, /shTimer/);
  assert.match(js, /flushTimerQueue/);
  assert.match(js, /Active intervals/);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'public', 'sw.js'), 'utf8'), /studyhertz-shell-v184/);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'public', 'sw.js'), 'utf8'), /'\/segments\.js'/);
  const names = ['timerAt', 'timerSlot', 'timerQueue', 'timerQueueSave', 'timerRemember', 'timerRecall'];
  const src = names.map(n => { const s = js.indexOf('function ' + n + '('); const open = js.indexOf('{', s); let d = 0;
    for (let i = open; i < js.length; i++) { if (js[i] === '{') d++; else if (js[i] === '}') { d--; if (!d) return js.slice(s, i + 1); } } throw new Error(n); }).join('\n');
  const bag = {};
  const localStorage = { removeItem(k) { delete bag[k]; } };
  const box = new Proxy(localStorage, { get(t, p) { return p in t ? t[p] : bag[p]; }, set(t, p, v) { bag[p] = String(v); return true; } });
  const ME = { id: 7 };
  const api = new Function('localStorage', 'ME', `${src}\nreturn { timerAt, timerQueue, timerQueueSave, timerRemember, timerRecall };`)(box, ME);
  const t0 = Date.now() - 60e3, pause = t0 + 5 * 60e3;
  let active = Segments.applyEvent(null, 'start', new Date(t0), { subject: 'CARS' }).active;
  active = Segments.applyEvent(active, 'pause', new Date(pause)).active;
  api.timerRemember(active);
  const back = JSON.parse(JSON.stringify(api.timerRecall())); // drop the in-memory object, as a reload would
  assert.equal(back.pausedAt, iso(pause));
  assert.equal(back.segments[0].end, iso(pause));
  assert.equal(back.segments[0].start, iso(t0));
  api.timerQueueSave([{ path: '/api/timer/pause', at: iso(pause), body: { at: iso(pause) } }]);
  assert.equal(api.timerQueue()[0].at, iso(pause));
  assert.match(Object.keys(bag).join(' '), /shTimerQ:7/);
});
