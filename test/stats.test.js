'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const st = require('../lib/stats');
const sess = (d, h, mins, subject = 'CARS') => { const s = new Date(2026, 9, d, h); return { subject, start: s.toISOString(), end: new Date(+s + mins * 60e3).toISOString() }; };
const NOW = new Date(2026, 9, 22, 18); // Thu Oct 22 2026

test('dayKey / week / month boundaries', () => {
  assert.equal(st.dayKey(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
  assert.equal(st.dayKey(st.startOfWeek(NOW)), '2026-10-19'); // Monday
  assert.equal(st.dayKey(st.startOfWeek(new Date(2026, 9, 25))), '2026-10-19'); // Sunday belongs to prior week
  assert.equal(st.dayKey(st.startOfMonth(NOW)), '2026-10-01');
});
test('totals today/week/month and per subject', () => {
  const s = [sess(22, 9, 60), sess(22, 11, 30, 'Bio/Biochem'), sess(20, 9, 120), sess(15, 9, 45, 'Psych/Soc'), sess(2, 9, 15), { subject: 'X', start: new Date(2026, 8, 30, 9).toISOString(), end: new Date(2026, 8, 30, 10).toISOString() }];
  const r = st.computeStats(s, { now: NOW, goalMin: 180 });
  assert.equal(r.today, 90 * 60); assert.equal(r.week, 210 * 60); assert.equal(r.month, (90 + 120 + 45 + 15) * 60); assert.equal(r.total, (270 + 60) * 60);
  assert.equal(r.bySubject.week.CARS, 180 * 60); assert.equal(r.bySubject.week['Bio/Biochem'], 30 * 60); assert.equal(r.bySubject.month['Psych/Soc'], 45 * 60);
  assert.equal(r.goalSec, 180 * 60); assert.equal(r.goalPct, 50); assert.equal(r.sessions, 6);
  assert.ok(r.byDaySubject['2026-10-15']); assert.equal(r.byDaySubject['2026-10-02'], undefined); // outside 14-day window
});
test('streak counts back from today, or yesterday if nothing today yet', () => {
  const s = [sess(22, 9, 10), sess(21, 9, 10), sess(20, 9, 10), sess(18, 9, 10), sess(17, 9, 10), sess(16, 9, 10), sess(15, 9, 10)];
  const r = st.computeStats(s, { now: NOW }); assert.equal(r.streak, 3); assert.equal(r.bestStreak, 4);
  assert.equal(st.computeStats(s.slice(1), { now: NOW }).streak, 2);
  assert.equal(st.computeStats(s.slice(2), { now: NOW }).streak, 0);
  assert.equal(st.computeStats([], { now: NOW }).streak, 0);
});
test('goalPct caps at 100 and handles zero goal; negative durations ignored', () => {
  assert.equal(st.computeStats([sess(22, 1, 600)], { now: NOW, goalMin: 60 }).goalPct, 100);
  assert.equal(st.computeStats([sess(22, 1, 600)], { now: NOW, goalMin: 0 }).goalPct, 0);
  assert.equal(st.secs({ start: '2026-10-22T10:00:00Z', end: '2026-10-22T09:00:00Z' }), 0);
});
test('a two-interval session of 26m over a 2h26m span counts active time in totals, goals, streak, trophies, admin and CSV', () => {
  const start = new Date(2026, 9, 22, 17, 1), end = new Date(2026, 9, 22, 19, 27);
  const local = {
    subject: 'Chem/Phys', start: start.toISOString(), end: end.toISOString(), breakSec: 0,
    segments: [
      { start: start.toISOString(), end: new Date(2026, 9, 22, 17, 17).toISOString() },
      { start: new Date(2026, 9, 22, 19, 17).toISOString(), end: end.toISOString() },
    ],
  };
  assert.equal((+end - +start) / 1000, 2 * 3600 + 26 * 60);
  assert.equal(st.secs(local), 26 * 60);
  const r = st.computeStats([local], { now: new Date(2026, 9, 22, 20), goals: { dailyMin: 120 } });
  assert.equal(r.today, 26 * 60);
  assert.equal(r.week, 26 * 60);
  assert.equal(r.month, 26 * 60);
  assert.equal(r.total, 26 * 60);
  assert.equal(r.byDay[st.dayKey(start)], 26 * 60);
  assert.equal(r.bySubject.all['Chem/Phys'], 26 * 60);
  assert.equal(r.streak, 1);
  assert.equal(r.goalSec, 120 * 60);
  assert.equal(r.goalPct, (26 / 120) * 100);
  const analytics = require('../lib/analytics');
  const csv = require('../lib/csv');
  const usage = require('../lib/usage');
  const utc = {
    subject: 'Chem/Phys', breakSec: 0,
    start: '2026-10-22T17:01:00.000Z', end: '2026-10-22T19:27:00.000Z',
    segments: [
      { start: '2026-10-22T17:01:00.000Z', end: '2026-10-22T17:17:00.000Z' },
      { start: '2026-10-22T19:17:00.000Z', end: '2026-10-22T19:27:00.000Z' },
    ],
  };
  const rep = analytics.report([utc], {});
  assert.equal(rep.total, 26 * 60);
  assert.equal(rep.longestSession, 26 * 60);
  const ud = { sessions: [utc], subjects: ['Chem/Phys'], subjectMeta: {}, plan: {}, flags: {}, settings: { timezone: 'UTC', dayStartHour: 0, goals: { dailyMin: 120, weeklyMin: 10 }, medals: {} } };
  const g = analytics.goalProgress(ud, new Date('2026-10-22T21:00:00.000Z'));
  assert.equal(g.day.done, 26 * 60);
  assert.equal(g.day.goal, 120 * 60);
  assert.equal(g.week.done, 26 * 60);
  const earned = analytics.achievements(ud, st.ctx(0, 'UTC'));
  const A = Object.fromEntries(earned.global.map(x => [x.id, x]));
  assert.equal(A.first.earned, true);
  assert.equal(A.h1.earned, false);
  assert.equal(A.h1.value, 26 * 60);
  assert.equal(A.sess1h.earned, false);
  assert.equal(A.sess2h.earned, false);
  const ladder = earned.personal.find(x => x.kind === 'subject' && x.key === 'Chem/Phys' && x.target === 3600);
  assert.equal(ladder.value, 26 * 60);
  assert.equal(ladder.earned, false);
  const row = usage.perUser({ id: 1, username: 'chem' }, ud, { now: new Date('2026-10-22T21:00:00.000Z') });
  assert.equal(row.avgSessionMin, 26);
  assert.equal(row.hours, 0.4);
  assert.equal(row.hours7, 0.4);
  assert.equal(row.streak, 1);
  assert.equal(csv.sessionsToCSV([utc], 'UTC').trim().split('\n')[1].split(',')[3], '26.0');
  const legacy = { subject: 'CARS', start: '2026-10-22T10:00:00.000Z', end: '2026-10-22T11:30:00.000Z', breakSec: 600 };
  assert.equal(st.secs(legacy), 80 * 60);
  assert.equal(csv.sessionsToCSV([legacy], 'UTC').trim().split('\n')[1].split(',')[3], '80.0');
});
