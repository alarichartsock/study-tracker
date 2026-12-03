'use strict';
// A session that crosses a study-day boundary keeps its active time on each day it touches.
// The boundary is the user's day-start (default midnight) in their time zone, not the server's.
const test = require('node:test'), assert = require('node:assert/strict');
const Segments = require('../public/segments.js');
const TZ = require('../public/tz.js');
const stats = require('../lib/stats');
const analytics = require('../lib/analytics');
const csv = require('../lib/csv');
const mix = require('../public/mix.js');
const usage = require('../lib/usage');
const LA = 'America/Los_Angeles';
const ctx = (hour, minute = 0) => stats.ctx(hour, LA, minute);
const at = (day, hm) => TZ.toUtc('2026-12-' + day, hm, LA).toISOString();
const sess = (start, end, extra = {}) => ({ subject: 'CARS', start, end, breakSec: 0, segments: [{ start, end }], ...extra });
const parts = (s, h) => stats.dayParts(s, h == null ? ctx(0) : h);
const sec = (s, day, h) => (parts(s, h)[day] || {}).sec || 0;

test('23:30–00:45 with no pause splits 30m / 45m at midnight', () => {
  const s = sess(at('02', '23:30'), at('03', '00:45'));
  assert.equal(Segments.studySec(s), 75 * 60);
  assert.equal(sec(s, '2026-12-02'), 30 * 60);
  assert.equal(sec(s, '2026-12-03'), 45 * 60);
  assert.equal(sec(s, '2026-12-02') + sec(s, '2026-12-03'), Segments.studySec(s));
});

test('23:30–00:45 with a pause counts only the active slices', () => {
  const s = sess(at('02', '23:30'), at('03', '00:45'), {
    segments: [
      { start: at('02', '23:30'), end: at('02', '23:50') },
      { start: at('03', '00:10'), end: at('03', '00:45') },
    ],
  });
  assert.equal(Segments.studySec(s), 55 * 60);
  assert.equal(sec(s, '2026-12-02'), 20 * 60);
  assert.equal(sec(s, '2026-12-03'), 35 * 60);
  assert.equal(Object.keys(parts(s)).length, 2);
});

test('a run that starts before the day-start and ends after it splits there', () => {
  const h = ctx(4, 0);
  const s = sess(at('03', '03:30'), at('03', '04:45'));
  assert.equal(stats.dayKey(s.start, h), '2026-12-02');
  assert.equal(stats.dayKey(s.end, h), '2026-12-03');
  assert.equal(sec(s, '2026-12-02', h), 30 * 60);
  assert.equal(sec(s, '2026-12-03', h), 45 * 60);
});

test('an explicit break shortens the tail, including across the boundary', () => {
  const s = sess(at('02', '23:30'), at('03', '00:45'), { breakSec: 15 * 60, segments: undefined });
  delete s.segments;
  assert.equal(Segments.studySec(s), 60 * 60);
  assert.equal(sec(s, '2026-12-02'), 30 * 60);
  assert.equal(sec(s, '2026-12-03'), 30 * 60);
});

test('computeStats, streaks and the daily goal use each day’s portion', () => {
  const h = ctx(0);
  const cross = sess(at('02', '23:30'), at('03', '00:45'));
  const now = new Date(at('03', '12:00'));
  const r = stats.computeStats([cross], { now, dayStartHour: h, goals: { dailyMin: 40 } });
  assert.equal(r.byDay['2026-12-02'], 30 * 60);
  assert.equal(r.byDay['2026-12-03'], 45 * 60);
  assert.equal(r.today, 45 * 60);
  assert.equal(r.todayKey, '2026-12-03');
  assert.equal(r.total, 75 * 60);
  assert.equal(r.streak, 2, 'any positive time counts, so both days continue the streak');
  assert.equal(r.goalPct, 100);
  assert.equal(r.bySubject.all.CARS, 75 * 60);
  assert.ok(r.byDay['2026-12-02'] < 40 * 60 && r.byDay['2026-12-03'] >= 40 * 60);
  // Dec 6 2026 is a Sunday, Dec 7 a Monday. From Monday, only the Monday portion is this week.
  const week = stats.computeStats([sess(at('06', '23:30'), at('07', '00:45'))], { now: new Date(at('07', '12:00')), dayStartHour: h });
  assert.equal(week.byDay['2026-12-06'], 30 * 60);
  assert.equal(week.byDay['2026-12-07'], 45 * 60);
  assert.equal(week.week, 45 * 60);
});

test('report, goals, momentum, trophies and admin metrics follow the same split', () => {
  const h = ctx(0);
  const cross = sess(at('02', '23:30'), at('03', '00:45'));
  const rep = analytics.report([cross], { h, from: '2026-12-01', to: '2026-12-04' });
  assert.equal(rep.count, 1);
  assert.equal(rep.total, 75 * 60);
  assert.equal(rep.byDay['2026-12-02'], 30 * 60);
  assert.equal(rep.byDay['2026-12-03'], 45 * 60);
  assert.equal(rep.byHour[23], 30 * 60);
  assert.equal(rep.byHour[0], 45 * 60);
  assert.equal(rep.longestSession, 75 * 60);
  const ud = { sessions: [cross], subjects: ['CARS'], subjectMeta: {}, plan: {}, flags: {}, settings: { timezone: LA, dayStartHour: 0, dayStartMinute: 0, goals: { dailyMin: 40 }, medals: {} } };
  const g = analytics.goalProgress(ud, new Date(at('03', '12:00')));
  assert.equal(g.day.done, 45 * 60);
  const cum = analytics.cumulative([cross], h, { from: '2026-12-02', to: '2026-12-03' });
  const d2 = cum.filter(row => row[0] === '2026-12-02').at(-1), d3 = cum.filter(row => row[0] === '2026-12-03').at(-1);
  assert.equal(d2[1], 30 * 60);
  assert.equal(d3[1], 75 * 60);
  const A = analytics.achievements(ud, h);
  const by = Object.fromEntries(A.global.map(x => [x.id, x]));
  assert.equal(by.s3.earned, false);
  assert.equal(by.night.earned, true, '23:30 is after 11pm');
  const row = usage.perUser({ id: 1, username: 'owl', activeDays: [] }, ud, { now: new Date(at('03', '12:00')) });
  assert.equal(row.hours, 1.3);
  assert.ok(row.activeDays.includes('2026-12-02') && row.activeDays.includes('2026-12-03'));
  assert.equal(row.streak, 2);
});

test('CSV export writes one row per study day; a single-day session stays one row', () => {
  const cross = sess(at('02', '23:30'), at('03', '00:45'));
  const lines = csv.sessionsToCSV([cross], LA, { hour: 0, minute: 0 }).trim().split('\n').slice(1);
  assert.equal(lines.length, 2);
  assert.equal(lines[0].split(',')[0], '2026-12-02');
  assert.equal(lines[0].split(',')[3], '30.0');
  assert.equal(lines[1].split(',')[0], '2026-12-03');
  assert.equal(lines[1].split(',')[3], '45.0');
  const same = sess(at('03', '09:00'), at('03', '10:00'));
  const one = csv.sessionsToCSV([same], LA).trim().split('\n');
  assert.equal(one.length, 2);
  assert.equal(one[1].split(',')[1], same.start);
  assert.equal(one[1].split(',')[3], '60.0');
});

test('study mix keeps only the portion inside the window', () => {
  const s = sess(at('03', '03:30'), at('03', '04:45'));
  const now = new Date(at('03', '12:00'));
  const day = mix.studyMix([s], { win: 'day', now, h: 4, tz: LA });
  assert.equal(day.total, 45 * 60);
});

test('DST: the split follows dayKey, including the spring-forward offset and the 25-hour fall-back day', () => {
  const h = stats.ctx(3, LA, 0);
  // Day start is midnight plus 3 real hours. On the spring-forward morning that instant is 4:00 AM PDT, and dayKey says the same.
  assert.equal(stats.dayStart('2026-03-08', h).toISOString(), '2026-03-08T11:00:00.000Z');
  assert.equal(stats.dayKey('2026-03-08T10:59:00Z', h), '2026-03-07');
  assert.equal(stats.dayKey('2026-03-08T11:00:00Z', h), '2026-03-08');
  const cross = { subject: 'CARS', start: '2026-03-08T10:30:00.000Z', end: '2026-03-08T11:30:00.000Z' };
  assert.equal(stats.dayParts(cross, h)['2026-03-07'].sec, 30 * 60);
  assert.equal(stats.dayParts(cross, h)['2026-03-08'].sec, 30 * 60);
  const boundary = TZ.nextDayStart('2026-11-01T07:30:00Z', LA, 0, 0); // 00:30 PDT; next midnight is 25h later
  assert.equal(new Date(boundary).toISOString(), '2026-11-02T08:00:00.000Z');
  const overnight = { subject: 'CARS', start: '2026-11-02T07:30:00.000Z', end: '2026-11-02T08:45:00.000Z' };
  const p = stats.dayParts(overnight, stats.ctx(0, LA));
  assert.equal(p['2026-11-01'].sec, 30 * 60);
  assert.equal(p['2026-11-02'].sec, 45 * 60);
});

test('resolveSpan rolls an earlier end clock onto the next day and does not reject it', () => {
  const r = TZ.resolveSpan('2026-12-02', '23:30', '00:45', LA);
  assert.equal(r.rolled, true);
  assert.equal(r.endKey, '2026-12-03');
  assert.equal(r.start.toISOString(), at('02', '23:30'));
  assert.equal(r.end.toISOString(), at('03', '00:45'));
  const same = TZ.resolveSpan('2026-12-02', '09:00', '10:15', LA);
  assert.equal(same.rolled, false);
  assert.equal(same.endKey, '2026-12-02');
});

test('an open timer crossing midnight contributes only the new day to today', () => {
  const h = ctx(0);
  const active = { subject: 'CARS', paused: false, accum: 30 * 60, start: at('03', '00:00'), segments: [{ start: at('02', '23:30'), end: at('03', '00:00') }] };
  const now = +new Date(at('03', '00:10'));
  const open = Segments.openSession(active, now);
  const by = Segments.splitByDay(open, t => stats.dayKey(t, h), t => stats.nextBoundary(t, h));
  assert.equal(by['2026-12-02'].sec, 30 * 60);
  assert.equal(Math.round(by['2026-12-03'].sec), 10 * 60);
  assert.equal(Math.round(Segments.studySec(open)), 40 * 60);
});
