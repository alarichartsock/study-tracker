'use strict';
const fs = require('fs');
const { SqlBackend, jsonCounts } = require('./sqlstore');
const dbPath = file => file.replace(/\.json$/i, '') + '.db';
const SCHEMA = 3;
const DEFAULT_SUBJECTS = ['Chem/Phys', 'CARS', 'Bio/Biochem', 'Psych/Soc'];
const DEFAULT_ACTIVITIES = ['Content review', 'Practice questions', 'Full-length exam', 'Flashcards', 'Review mistakes'];
const PALETTE = ['#6c8cff', '#f59f00', '#3ecf8e', '#e64980', '#22b8cf', '#ae3ec9', '#fd7e14', '#94d82d', '#868e96', '#f03e3e'];
const defaultSettings = () => ({
  dailyGoalMin: 360, busyIp: '', busyToken: '',
  goals: { dailyMin: 360, weekendDailyMin: null, weeklyMin: 0, monthlyMin: 0, termMin: 0 },
  term: { name: '', start: '', end: '' },
  medals: { bronze: 60, silver: 180, gold: 300, platinum: 480 },
  dayStartHour: 0,
  dayStartMinute: 0,
  timezone: '', // IANA zone; '' = not set yet (treated as America/Los_Angeles until the browser backfills it)
  pomodoro: { focusMin: 25, shortMin: 5, longMin: 15, cycles: 4, autoStart: false },
  quickDurations: [25, 50, 90],
  accent: '',
  background: { mode: 'auto', window: 'week', motion: true },
  // Browser tab: running clock, today's total, subject name, app name. Absent on old accounts -> these defaults.
  tabTitle: { timer: true, today: true, subject: false, brand: true },
});
const TEMPLATES = require('../public/templates.js');
const Segments = require('../public/segments.js');
const blankUserData = () => ({ template: 'mcat', sessions: [], subjects: DEFAULT_SUBJECTS.slice(), subjectMeta: {}, activities: DEFAULT_ACTIVITIES.slice(),
  exams: [], tasks: [], plan: {}, settings: defaultSettings(), active: null, nextId: 1 });

// Idempotent upgrade of one user's data to the current schema. Never drops existing values.
function migrateUserData(ud) {
  const d = blankUserData(), def = defaultSettings();
  for (const k of Object.keys(d)) if (ud[k] === undefined) ud[k] = d[k];
  const s = (ud.settings ||= {});
  delete ud.athenifyFeed; delete s.feedToken; // removed features (Athenify feed import, iCal feed)
  for (const k of Object.keys(def)) if (s[k] === undefined) s[k] = def[k];
  if (!s.tabTitle || typeof s.tabTitle !== 'object' || Array.isArray(s.tabTitle)) s.tabTitle = { ...def.tabTitle };
  for (const k of ['goals', 'term', 'medals', 'pomodoro', 'background', 'tabTitle']) for (const [kk, v] of Object.entries(def[k])) if (s[k][kk] === undefined) s[k][kk] = v;
  if (s.dailyGoalMin !== undefined && s.goals.dailyMin === def.goals.dailyMin && s.dailyGoalMin !== def.dailyGoalMin) s.goals.dailyMin = s.dailyGoalMin;
  ud.subjects.forEach((n, i) => { const m = (ud.subjectMeta[n] ||= {}); if (!m.color) m.color = PALETTE[i % PALETTE.length]; if (m.weeklyGoalMin === undefined) m.weeklyGoalMin = 0; if (m.credits === undefined) m.credits = 0; });
  for (const e of ud.exams) if (typeof e.scheduled !== 'boolean') e.scheduled = false; // upcoming sittings; existing rows stay scored
  for (const s of ud.sessions || []) Segments.migrateSession(s); // old rows = one segment from start to end
  if (ud.active) Segments.migrateActive(ud.active);
  if (Array.isArray(ud.achNotified)) { const next = [], seen = new Set(); for (const id of ud.achNotified) { const s = String(id); if (seen.has(s)) continue; seen.add(s); next.push(s); } ud.achNotified = next; }
  let maxId = 0; for (const x of [...ud.sessions, ...ud.exams, ...ud.tasks]) maxId = Math.max(maxId, +x.id || 0);
  if (!(ud.nextId > maxId)) ud.nextId = maxId + 1;
  return ud;
}

class Store {
  // Storage lives in SQLite (<name>.db next to the JSON file). data.json is imported once and then left untouched as a fallback.
  constructor(file) {
    this.file = file; this.dbFile = dbPath(file);
    this.sql = new SqlBackend(this.dbFile);
    if (this.sql.imported) { this.db = this.sql.load(); this.sql.prime(this.db); this.migrateTemplates(); return; }
    this._importing = true;
    let raw = null, text = null;
    try { text = fs.readFileSync(file, 'utf8'); raw = JSON.parse(text); } catch (e) { if (text) throw new Error(`Refusing to start: ${file} is not valid JSON (${e.message})`); }
    const backup = tag => { if (text) fs.writeFileSync(file.replace(/\.json$/, '') + `.${tag}-backup-${Date.now()}.json`, text); };
    if (raw && raw.version >= 2) {
      this.db = raw;
      let stale = false; for (const ud of [...Object.values(raw.userData || {}), raw.legacy].filter(Boolean)) { if ('athenifyFeed' in ud || (ud.settings && 'feedToken' in ud.settings)) { stale = true; delete ud.athenifyFeed; if (ud.settings) delete ud.settings.feedToken; } }
      if (stale && raw.version >= SCHEMA) this.save();
      if (raw.version < SCHEMA) { backup('v' + raw.version); for (const ud of Object.values(this.db.userData)) migrateUserData(ud); if (this.db.legacy) migrateUserData(this.db.legacy); this.db.version = SCHEMA; this.save(); }
    } else {
      this.db = { version: SCHEMA, users: [], tokens: {}, config: { openRegistration: true }, userData: {}, nextUserId: 1 };
      if (raw && Array.isArray(raw.sessions)) { backup('v1'); this.db.legacy = migrateUserData({ ...raw, settings: { ...raw.settings } }); }
    }
    this._importing = false;
    this.sql.save(this.db, { at: new Date().toISOString(), from: text ? file : null, counts: jsonCounts(this.db) });
  }
  // One-time, idempotent: accounts from before exam templates are MCAT users. Only the `template` tag is added
  // (subjects, activities and sessions are untouched). A full SQLite copy is written next to the DB first.
  migrateTemplates() {
    const todo = Object.values(this.db.userData || {}).filter(ud => ud && !TEMPLATES.get(ud.template));
    if (!todo.length) return null;
    const file = this.sql.backup('pre-templates');
    for (const ud of todo) ud.template = 'mcat';
    this.save(); return { migrated: todo.length, backup: file };
  }
  save() { if (!this._importing) this.sql.save(this.db); }
  close() { this.sql.close(); }
  findUser(username) { return this.db.users.find(u => u.username.toLowerCase() === String(username).toLowerCase()); }
  userById(id) { return this.db.users.find(u => u.id === id); }
  addUser({ username, salt, hash }) {
    const first = this.db.users.length === 0;
    const u = { id: this.db.nextUserId++, username, salt, hash, admin: first, created: new Date().toISOString() };
    this.db.users.push(u);
    if (first && this.db.legacy) { this.db.userData[u.id] = this.db.legacy; delete this.db.legacy; }
    else this.db.userData[u.id] = blankUserData();
    this.save(); return u;
  }
  // Remove one account and everything tied to it (user row, login tokens, study data, bug reports, subscription row)
  // in ONE SQLite transaction. Other users' records (e.g. referral credits already granted) are kept. Consent records
  // are an append-only legal log and stay. On failure the in-memory state is restored and the error is rethrown.
  deleteUser(uid) {
    const d = this.db, keep = { users: d.users, tokens: d.tokens, reports: d.reports, ud: d.userData[uid] };
    d.users = d.users.filter(x => x.id !== uid);
    d.tokens = Object.fromEntries(Object.entries(d.tokens || {}).filter(([, t]) => t.uid !== uid));
    if (Array.isArray(d.reports)) d.reports = d.reports.filter(r => r.uid !== uid);
    delete d.userData[uid];
    try { this.sql.save(d, null, run => run('DELETE FROM subscriptions WHERE user_id = ?', uid)); }
    catch (e) { d.users = keep.users; d.tokens = keep.tokens; d.reports = keep.reports; if (keep.ud) d.userData[uid] = keep.ud; throw e; }
  }
  data(uid) { return migrateUserData(this.db.userData[uid] ||= blankUserData()); }
}
// Read-only snapshot of a store's current contents (used by tests and tooling).
function readSnapshot(file) { const b = new SqlBackend(dbPath(file)); try { return b.load(); } finally { b.close(); } }
module.exports = { TEMPLATES, Store, readSnapshot, dbPath, blankUserData, migrateUserData, defaultSettings, DEFAULT_SUBJECTS, DEFAULT_ACTIVITIES, PALETTE, SCHEMA };
