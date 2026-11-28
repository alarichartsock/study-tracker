// Active-time segments for the study timer. Shared by the server (require) and the page (window.Segments).
// A segment is a closed interval the timer was actually running: { start, end, subject?, activity? }.
// Pauses are the gaps between segments. Legacy sessions have no list and count as one segment from start to end.
(function (root) {
  'use strict';
  const SKEW = 2 * 60 * 1000; // a client clock may sit slightly ahead of the server
  const MAX_AGE = 14 * 864e5; // offline replay: keep a stamp captured up to two weeks before it arrives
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
      const end = +t > +start ? t : new Date(+start + 1);
      const seg = { start: iso(start), end: iso(end) };
      if (next.subject) seg.subject = next.subject;
      if (next.activity) seg.activity = next.activity;
      next.segments.push(seg);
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
  const api = { stamp, segmentsOf, sumSeg, studySec, applyEvent, finish, migrateActive, migrateSession, cleanSeg };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.Segments = api;
})(typeof self !== 'undefined' ? self : this);
