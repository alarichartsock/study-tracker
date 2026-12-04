// Active-time segments for the study timer. Shared by the server (require) and the page (window.Segments).
// A segment is a closed interval the timer was actually running: { start, end, subject?, activity? }.
// Pauses are the gaps between segments. Legacy sessions have no list and count as one segment from start to end.
(function (root) {
  'use strict';
  const SKEW = 2 * 60 * 1000; // a client clock may sit slightly ahead of the server
  const MAX_AGE = 14 * 864e5; // offline replay: keep a stamp captured up to two weeks before it arrives
  const MIN_RUN = 30 * 1000; // under 30s displays as 0m; a stop right after resume is not an interval
  let TZ = null;
  try { TZ = (typeof module === 'object' && module.exports) ? require('./tz.js') : root.TZ; } catch { TZ = null; }
  const parseAt = v => { if (v == null || v === '') return null; const t = v instanceof Date ? v : new Date(v); return isNaN(+t) ? null : t; };
  const iso = d => (d instanceof Date ? d : new Date(d)).toISOString();
  // Prefer the instant the user acted, when it is a real time near `now`. Otherwise the server clock.
  function stamp(at, now, notBefore) {
    const n = parseAt(now) || new Date();
    const t = parseAt(at);
    if (!t) return n;
    if (+t > +n + SKEW) return n;
    if (+n - +t > MAX_AGE) return n;
    const b = parseAt(notBefore);
    if (b && +t + 1000 < +b) return n;
    return t;
  }
  function cleanSeg(g) {
    const a = parseAt(g && g.start), b = parseAt(g && g.end);
    if (!a || !b || +b <= +a) return null;
    const seg = { start: iso(a), end: iso(b) };
    if (g.subject) seg.subject = String(g.subject).slice(0, 60);
    if (g.activity) seg.activity = String(g.activity).slice(0, 60);
    return seg;
  }
  // Closed active intervals. Missing or empty list = the session's own start/end, when those are a real span.
  function segmentsOf(s) {
    if (s && Array.isArray(s.segments) && s.segments.length) {
      const out = [];
      for (const g of s.segments) { const c = cleanSeg(g); if (c) out.push(c); }
      if (out.length) return out;
    }
    if (s && s.start && s.end) { const c = cleanSeg(s); if (c) return [c]; }
    return [];
  }
  function sumSeg(segs) { let n = 0; for (const g of segs || []) n += Math.max(0, (new Date(g.end) - new Date(g.start)) / 1000); return n; }
  // Study seconds: active intervals minus an explicit break. One legacy segment matches (end - start) - breakSec.
  function studySec(s) { return Math.max(0, sumSeg(segmentsOf(s)) - (+(s && s.breakSec) || 0)); }
  // Active study intervals after an explicit break shortens the tail. Pauses are already the gaps
  // between segments, so they contribute nothing. The pieces sum to studySec.
  function studyIntervals(s) {
    let budget = studySec(s) * 1000;
    const out = [];
    if (!(budget > 0.5)) return out;
    for (const g of segmentsOf(s)) {
      if (!(budget > 0.5)) break;
      const a = +new Date(g.start), b = +new Date(g.end), len = Math.max(0, b - a);
      const take = Math.min(len, budget);
      if (take > 0.5) out.push({
        start: a, end: a + take,
        subject: g.subject || (s && s.subject) || '',
        activity: g.activity || (s && s.activity) || '',
      });
      budget -= take;
    }
    return out;
  }
  // Cut those intervals on study-day boundaries. dayOf(ms) is the day key; boundaryAfter(ms) is the
  // next study-day start, strictly after ms. One helper so today, week, streaks, charts and export agree.
  // A session is shown on every day it touches; each day keeps only the active time inside that day.
  function splitSlices(s, dayOf, boundaryAfter) {
    const out = [];
    if (typeof dayOf !== 'function' || typeof boundaryAfter !== 'function') return out;
    for (const iv of studyIntervals(s)) {
      let t = iv.start, guard = 0;
      while (t < iv.end - 0.5 && guard++ < 4000) {
        let day; try { day = dayOf(t); } catch { break; }
        let b = +boundaryAfter(t);
        if (!(b > t)) b = t + 864e5;
        const cut = Math.min(iv.end, b);
        if (!(cut > t)) break;
        out.push({
          day, start: t, end: cut, sec: (cut - t) / 1000,
          subject: iv.subject || (s && s.subject) || 'Other',
          activity: iv.activity || (s && s.activity) || '',
        });
        t = cut;
      }
    }
    return out;
  }
  function splitByDay(s, dayOf, boundaryAfter) {
    const by = {};
    for (const sl of splitSlices(s, dayOf, boundaryAfter)) {
      const row = by[sl.day] ||= { sec: 0, subjects: {}, start: sl.start, end: sl.end };
      row.sec += sl.sec;
      row.start = Math.min(row.start, sl.start);
      row.end = Math.max(row.end, sl.end);
      row.subjects[sl.subject] = (row.subjects[sl.subject] || 0) + sl.sec;
    }
    return by;
  }
  // Active seconds of s whose study time overlaps [fromMs, toMs). The break is already off the tail.
  function studySecBetween(s, fromMs, toMs) {
    let n = 0;
    for (const iv of studyIntervals(s)) {
      const a = Math.max(iv.start, +fromMs), b = Math.min(iv.end, +toMs);
      if (b > a) n += (b - a) / 1000;
    }
    return n;
  }
  // The open timer as a session: closed segments, plus the live run while it is not paused.
  // Older timers have no segment list; accum is the closed block immediately before `start`.
  function openSession(active, now) {
    if (!active) return null;
    const nowMs = +new Date(now), segs = [];
    const push = (a, b) => { if (b > a) segs.push({ start: new Date(a).toISOString(), end: new Date(b).toISOString(), subject: active.subject || '', activity: active.activity || '' }); };
    if (Array.isArray(active.segments)) {
      for (const g of active.segments) { const c = cleanSeg(g); if (c) segs.push(c); }
      if (!active.paused && active.start) push(+new Date(active.start), nowMs);
    } else {
      const startMs = +new Date(active.start);
      if (active.accum > 0 && isFinite(startMs)) push(startMs - (+active.accum) * 1000, startMs);
      else if (active.accum > 0 && !isFinite(startMs)) push(nowMs - (+active.accum) * 1000, nowMs);
      if (!active.paused && isFinite(startMs)) push(startMs, nowMs);
    }
    return { subject: active.subject || '', activity: active.activity || '', breakSec: 0, segments: segs, start: segs[0] && segs[0].start, end: segs.length ? segs[segs.length - 1].end : null };
  }
  function copyActive(active) {
    const next = { ...active, segments: (active.segments || []).map(g => ({ ...g })) };
    if (!Array.isArray(next.segments)) next.segments = [];
    return next;
  }
  // Apply one client-stamped event to the running timer. `at` is already a trusted Date.
  // Returns { active, stale }. A stale event must not move the clock (a delayed duplicate from another tab).
  function applyEvent(active, type, at, extra) {
    extra = extra || {};
    const t = parseAt(at);
    if (!t) return { active: active || null, stale: true };
    if ((type === 'start' || type === 'resume') && !active) {
      if (type === 'resume') return { active: null, stale: true };
      return { stale: false, active: {
        subject: extra.subject || 'Study', activity: extra.activity || '', note: extra.note || '',
        start: iso(t), startedAt: iso(t), accum: 0, paused: false, pausedAt: null, breakSec: 0, segments: [],
        mode: extra.mode || 'stopwatch', targetSec: extra.targetSec == null ? null : extra.targetSec,
      } };
    }
    if (!active) return { active: null, stale: true };
    if (type === 'start' && !active.paused) return { active, stale: true };
    const next = copyActive(active);
    if (type === 'resume' || (type === 'start' && next.paused)) {
      if (!next.paused) return { active: next, stale: true };
      if (next.pausedAt && +t + 1000 < +new Date(next.pausedAt)) return { active, stale: true };
      next.start = iso(t); next.paused = false; next.pausedAt = null;
      return { active: next, stale: false };
    }
    if (type === 'pause') {
      if (next.paused) return { active, stale: true };
      const start = parseAt(next.start);
      if (!start || +t + 500 < +start) return { active, stale: true };
      const end = new Date(Math.max(+t, +start));
      // A stop in the same moment as resume, after a real run, used to store 07:25–07:25. The first
      // run is kept even when it is short, so the session minimum can still decide whether to save it.
      const shortTail = +end - +start < MIN_RUN && next.segments.length > 0;
      if (+end > +start && !shortTail) {
        const seg = { start: iso(start), end: iso(end) };
        if (next.subject) seg.subject = next.subject;
        if (next.activity) seg.activity = next.activity;
        next.segments.push(seg);
      }
      next.accum = sumSeg(next.segments);
      next.paused = true; next.pausedAt = iso(end);
      return { active: next, stale: false };
    }
    return { active: next, stale: true };
  }
  // Close the open interval (unless already paused) and read the session window off the segments.
  // End is the last active moment, never a later Stop pressed while paused.
  function finish(active, at) {
    if (!active) return null;
    let next = copyActive(active);
    if (!next.paused) {
      const r = applyEvent(next, 'pause', at);
      if (r.stale) return { stale: true, active: next, segments: next.segments, start: null, end: null, sec: sumSeg(next.segments) };
      next = r.active;
    }
    const segs = (next.segments || []).map(g => ({ ...g })).filter(g => +new Date(g.end) > +new Date(g.start));
    return { stale: false, active: next, segments: segs, sec: sumSeg(segs), start: segs.length ? segs[0].start : null, end: segs.length ? segs[segs.length - 1].end : null };
  }
  // In-progress timer from before segments existed. Closed time we can still place on the clock becomes segments;
  // earlier pause/resume gaps were never stored, so that prior active time sits in one block just before the open interval.
  function migrateActive(a) {
    if (!a || typeof a !== 'object' || Array.isArray(a.segments)) return a;
    const segs = [], start = parseAt(a.start), pausedAt = parseAt(a.pausedAt);
    const push = (a0, b0) => { const g = cleanSeg({ start: a0, end: b0, subject: a.subject, activity: a.activity }); if (g) segs.push(g); };
    if (a.paused && pausedAt && start && +pausedAt > +start) {
      const segSec = (+pausedAt - +start) / 1000, prior = Math.max(0, (+a.accum || 0) - segSec);
      if (prior > 0.5) push(new Date(+start - prior * 1000), start);
      push(start, pausedAt);
    } else if (!a.paused && start && +a.accum > 0.5) push(new Date(+start - (+a.accum) * 1000), start);
    a.segments = segs;
    if (!a.startedAt) a.startedAt = (segs[0] && segs[0].start) || (start ? iso(start) : null);
    return a;
  }
  function migrateSession(s) {
    if (!s || typeof s !== 'object') return s;
    if (Array.isArray(s.segments) && s.segments.length) return s;
    const g = s.start && s.end ? cleanSeg(s) : null;
    if (g) s.segments = [{ start: g.start, end: g.end }];
    return s;
  }
  // A run shorter than a displayed minute, or start and end on the same wall-clock minute, is not an interval.
  function zeroLen(start, end, tz) {
    const a = parseAt(start), b = parseAt(end);
    if (!a || !b) return true;
    const ms = +b - +a;
    if (!(ms >= MIN_RUN)) return true;
    const zone = tz && TZ && TZ.valid(tz) ? tz : '';
    if (!zone) return false;
    const pa = TZ.parts(a, zone), pb = TZ.parts(b, zone);
    return pa.y === pb.y && pa.mo === pb.mo && pa.d === pb.d && pa.h === pb.h && pa.mi === pb.mi;
  }
  function gapSec(segs) {
    const s = [];
    for (const g of segs || []) { const a = parseAt(g && g.start), b = parseAt(g && g.end); if (a && b && +b > +a) s.push({ start: +a, end: +b }); }
    s.sort((a, b) => a.start - b.start || a.end - b.end);
    let n = 0;
    for (let i = 1; i < s.length; i++) if (s[i].start > s[i - 1].end) n += (s[i].start - s[i - 1].end) / 1000;
    return n;
  }
  function byStart(a, b) { return +new Date(a.start) - +new Date(b.start) || +new Date(a.end) - +new Date(b.end); }
  // Draft check for the editor: nothing is dropped, so a 0-minute row or an overlap can be explained in place.
  function validateSegments(list, tz) {
    const rows = Array.isArray(list) ? list : [];
    const issues = rows.map(() => '');
    if (!rows.length) return { ok: false, error: 'Keep at least one interval.', issues };
    const parsed = [];
    for (let i = 0; i < rows.length; i++) {
      const g = rows[i], a = parseAt(g && g.start), b = parseAt(g && g.end);
      if (!a || !b) { issues[i] = 'missing'; continue; }
      if (+b <= +a) { issues[i] = 'order'; continue; }
      if (zeroLen(a, b, tz)) { issues[i] = 'zero'; continue; }
      parsed.push({ i, start: +a, end: +b });
    }
    parsed.sort((a, b) => a.start - b.start || a.end - b.end);
    for (let k = 1; k < parsed.length; k++) {
      if (parsed[k].start < parsed[k - 1].end) { issues[parsed[k].i] ||= 'overlap'; issues[parsed[k - 1].i] ||= 'overlap'; }
    }
    let error = '';
    if (issues.includes('missing')) error = 'Enter a start and end for each interval.';
    else if (issues.includes('order')) error = 'Each interval needs an end after its start.';
    else if (issues.includes('zero')) error = 'An interval can\'t be 0 minutes. Change the times or delete it.';
    else if (issues.includes('overlap')) error = 'Intervals overlap. Change the times so they don\'t overlap.';
    else if (!parsed.length) error = 'Keep at least one interval.';
    return { ok: !error, error, issues };
  }
  // Sort, drop 0-minute runs, merge intervals that only touch, and reject any overlap.
  function normalizeSegments(list, tz) {
    const raw = [];
    for (const g of list || []) { const c = cleanSeg(g); if (c && !zeroLen(c.start, c.end, tz)) raw.push(c); }
    raw.sort(byStart);
    const out = [];
    for (const g of raw) {
      const prev = out[out.length - 1];
      if (prev && +new Date(g.start) < +new Date(prev.end)) return { ok: false, error: 'Intervals overlap. Change the times so they don\'t overlap.', segments: [] };
      if (prev && +new Date(g.start) === +new Date(prev.end) && (prev.subject || '') === (g.subject || '') && (prev.activity || '') === (g.activity || '')) { prev.end = g.end; continue; }
      out.push({ ...g });
    }
    if (!out.length) return { ok: false, error: 'Keep at least one interval.', segments: [] };
    return { ok: true, error: '', segments: out, start: out[0].start, end: out[out.length - 1].end, gapSec: gapSec(out), activeSec: sumSeg(out) };
  }
  // Move the window by rewriting the first start and the last end. The runs in between stay put.
  function trimWindow(segments, start, end, tz) {
    const segs = [];
    for (const g of segments || []) { const c = cleanSeg(g); if (c) segs.push({ ...c }); }
    segs.sort(byStart);
    const a = parseAt(start), b = parseAt(end);
    if (!a || !b || +b <= +a) return { ok: false, error: 'Each interval needs an end after its start.', segments: [] };
    if (!segs.length) return normalizeSegments([{ start: iso(a), end: iso(b) }], tz);
    const first = segs[0], last = segs[segs.length - 1];
    const nextFirst = { ...first, start: iso(a) };
    const nextLast = segs.length === 1 ? { ...nextFirst, end: iso(b) } : { ...last, end: iso(b) };
    if (zeroLen(nextFirst.start, segs.length === 1 ? nextLast.end : first.end, tz)) return { ok: false, error: 'That start removes the first interval. Edit the intervals instead.', segments: [] };
    if (segs.length > 1 && zeroLen(last.start, nextLast.end, tz)) return { ok: false, error: 'That end removes the last interval. Edit the intervals instead.', segments: [] };
    if (+new Date(nextFirst.start) >= +new Date(segs.length === 1 ? nextLast.end : first.end)) return { ok: false, error: 'Each interval needs an end after its start.', segments: [] };
    if (segs.length > 1 && +new Date(nextLast.end) <= +new Date(last.start)) return { ok: false, error: 'Each interval needs an end after its start.', segments: [] };
    if (segs.length === 1) segs[0] = nextLast; else { segs[0] = nextFirst; segs[segs.length - 1] = nextLast; }
    return normalizeSegments(segs, tz);
  }
  // A new run inside the largest gap, inset so it does not touch either side, or just after the last run.
  function suggestSegment(list) {
    const segs = [];
    for (const g of list || []) { const a = parseAt(g && g.start), b = parseAt(g && g.end); if (a && b && +b > +a) segs.push({ start: +a, end: +b, subject: g.subject || '', activity: g.activity || '' }); }
    segs.sort((a, b) => a.start - b.start || a.end - b.end);
    if (!segs.length) return null;
    const MIN = 60 * 1000, ceilMin = ms => Math.ceil(ms / MIN) * MIN, floorMin = ms => Math.floor(ms / MIN) * MIN;
    let best = null;
    for (let i = 1; i < segs.length; i++) {
      const gap = segs[i].start - segs[i - 1].end;
      if (!best || gap > best.gap) best = { gap, after: segs[i - 1].end, before: segs[i].start, subject: segs[i - 1].subject, activity: segs[i - 1].activity };
    }
    if (best && best.gap >= 3 * MIN) {
      const a = ceilMin(best.after + MIN), b = floorMin(best.before - MIN);
      if (b - a >= MIN) return { start: iso(a), end: iso(b), subject: best.subject, activity: best.activity };
    }
    const last = segs[segs.length - 1], start = ceilMin(last.end + 15 * MIN);
    return { start: iso(start), end: iso(start + 30 * MIN), subject: last.subject, activity: last.activity };
  }
  const api = { stamp, segmentsOf, sumSeg, studySec, studyIntervals, splitSlices, splitByDay, studySecBetween, openSession, applyEvent, finish, migrateActive, migrateSession, cleanSeg, gapSec, zeroLen, validateSegments, normalizeSegments, trimWindow, suggestSegment };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.Segments = api;
})(typeof self !== 'undefined' ? self : this);
