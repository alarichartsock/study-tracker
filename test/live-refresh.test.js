'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('fs'), path = require('path'), vm = require('node:vm');

const app = fs.readFileSync(path.join(__dirname, '..', 'public', 'app.js'), 'utf8');

function loadLiveHelpers(state) {
  const start = app.indexOf('function liveStructKey(');
  const end = app.indexOf('// Page load-in');
  assert.ok(start > 0 && end > start);
  const ctx = {
    S: state.S, ST: state.ST, view: state.view, sel: state.sel, UI: state.UI,
    goalSecNow: () => state.goalSec || 0,
    liveToday: () => state.today || 0,
    liveWeek: () => state.week || 0,
    liveMonth: () => state.month || 0,
    liveStreak: () => state.streak || 0,
    fmtH: s => { s = Math.round((s || 0) / 60); const h = Math.floor(s / 60), m = s % 60; return h ? h + 'h ' + String(m).padStart(2, '0') + 'm' : m + 'm'; },
    $: id => state.els[id] || null,
    document: { activeElement: state.activeEl || null, querySelector: () => null, querySelectorAll: () => [] },
    closedBetween: () => 0, goalLiveAdd: () => 0, dayKeyNow: () => '2026-12-29', activeParts: () => ({}),
    addD: d => d, k2d: () => new Date(), dk: () => '2026-12-29', GA: { live() {} },
  };
  vm.createContext(ctx);
  vm.runInContext(app.slice(start, end) + '\nthis.liveStructKey = liveStructKey; this.captureTimerDraft = captureTimerDraft; this.restoreTimerDraft = restoreTimerDraft; this.paintLive = paintLive;', ctx);
  return ctx;
}

test('timer and dashboard polls key off session structure, not live elapsed totals', () => {
  assert.match(app, /function liveStructKey\(/);
  assert.match(app, /sig = view \+ '\\n' \+ \(live \? liveStructKey\(\) : html\)/);
  assert.match(app, /function paintLive\(/);
  assert.match(app, /function captureTimerDraft\(/);
  assert.match(app, /restoreTimerDraft\(draft\)/);
  assert.match(app, /if \(S && \(view === 'dash' \|\| view === 'timer'\)\) paintLive\(\)/);
  assert.match(app, /setInterval\(\(\) => \{ if \(ME && !document\.hidden && !\$\('dlg'\)\.open && \['timer', 'dash'\]\.includes\(view\)\) refresh\(\)/);
  assert.match(app, /'stToday'/);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'public', 'sw.js'), 'utf8'), /studyhertz-shell-v188/);

  const base = {
    view: 'timer', sel: 'CARS', goalSec: 7200, today: 60, week: 60, streak: 1,
    UI: { mode: 'stopwatch', target: 25, pomo: null },
    S: { subjects: ['CARS'], activities: ['Lecture'], subjectMeta: {}, settings: { quickDurations: [25], pomodoro: { focusMin: 25 } },
      sessions: [], active: { start: '2026-12-29T12:00:00.000Z', paused: false, subject: 'CARS', activity: 'Lecture', note: '', mode: 'stopwatch', accum: 0 } },
    ST: { todayKey: '2026-12-29', suggestion: 0 },
    els: {},
  };
  const a = loadLiveHelpers(base);
  const key1 = a.liveStructKey();
  base.today = 3600; base.week = 3600; // a minute later the live totals moved
  const b = loadLiveHelpers(base);
  assert.equal(b.liveStructKey(), key1, 'elapsed study time must not change the rebuild key');
  base.S.active = { ...base.S.active, paused: true, accum: 90 };
  const c = loadLiveHelpers(base);
  assert.notEqual(c.liveStructKey(), key1, 'pause is a structural change and may rebuild');
});

test('a dirty timer note survives a structural re-render', () => {
  const note = { value: 'keep this note', defaultValue: '' };
  const act = { value: 'Lecture', defaultValue: 'Lecture' };
  const state = {
    view: 'timer', sel: 'CARS', UI: { mode: 'stopwatch', target: 25, pomo: null },
    S: { subjects: [], activities: [], sessions: [], active: null, settings: {} },
    ST: { todayKey: '2026-12-29' },
    els: { tNote: note, tAct: act },
    activeEl: note,
  };
  const h = loadLiveHelpers(state);
  const draft = h.captureTimerDraft();
  assert.equal(draft.noteDirty, true);
  assert.equal(draft.noteFocus, true);
  note.value = '';
  note.focus = () => { state.focused = true; };
  note.setSelectionRange = (a, b) => { state.sel = [a, b]; };
  h.restoreTimerDraft(draft);
  assert.equal(note.value, 'keep this note');
  assert.equal(state.focused, true);
});

test('paintLive writes timer stat cards without rebuilding the view', () => {
  const els = { tw: {}, stToday: { textContent: '0m' }, stWeek: { textContent: '0m' }, stStreak: { textContent: '0 days' }, stGoal: { textContent: '0%' } };
  const h = loadLiveHelpers({
    view: 'timer', sel: 'CARS', today: 3600, week: 7200, streak: 2, goalSec: 7200,
    UI: { mode: 'stopwatch', target: 25, pomo: null },
    S: { subjects: [], activities: [], sessions: [], active: { start: 'x' }, settings: {} },
    ST: { todayKey: '2026-12-29', bestStreak: 2 },
    els,
  });
  h.paintLive();
  assert.equal(els.stToday.textContent, '1h 00m');
  assert.equal(els.stWeek.textContent, '2h 00m');
  assert.equal(els.stStreak.textContent, '2 days');
  assert.equal(els.stGoal.textContent, '50%');
});
