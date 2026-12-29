'use strict';
// Which earned achievements has this user not been told about yet? State lives in ud.achNotified (array of ids).
// First call for a user (no state yet) records everything already earned as notified, so nobody gets a flood.
const earnedIds = A => [...new Set([...A.global, ...A.personal].filter(a => a.earned).map(a => a.id))];
function dedupeNotified(ud) {
  if (!Array.isArray(ud.achNotified)) return false;
  const next = [], seen = new Set();
  for (const id of ud.achNotified) { const s = String(id); if (seen.has(s)) continue; seen.add(s); next.push(s); }
  if (next.length === ud.achNotified.length && next.every((id, i) => id === ud.achNotified[i])) return false;
  ud.achNotified = next; return true;
}
function pending(ud, A) {
  dedupeNotified(ud);
  const ids = earnedIds(A);
  if (!Array.isArray(ud.achNotified)) { ud.achNotified = ids; return { ids: [], init: true }; }
  const seen = new Set(ud.achNotified); return { ids: ids.filter(id => !seen.has(id)), init: false };
}
// Take the pending unlocks and record them as notified in the same step, so a second poll cannot
// announce the same ids again while the client is still posting /seen.
function claim(ud, A) {
  const r = pending(ud, A);
  if (!r.init && r.ids.length) markSeen(ud, A, r.ids);
  return r;
}
// mark ids as notified (only ids that are actually earned, deduped); returns how many were added
function markSeen(ud, A, ids) {
  const ok = new Set(earnedIds(A)), cur = new Set(Array.isArray(ud.achNotified) ? ud.achNotified : []), before = cur.size;
  for (const id of ids || []) if (ok.has(String(id))) cur.add(String(id));
  ud.achNotified = [...cur]; return cur.size - before;
}
module.exports = { pending, claim, markSeen, earnedIds, dedupeNotified };
