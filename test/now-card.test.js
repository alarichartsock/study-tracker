'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const pub = f => fs.readFileSync(path.join(__dirname, '..', 'public', f), 'utf8');

function loadPlace() {
  const js = pub('app.js');
  const start = js.indexOf('function nowAnchorPlace(');
  const end = js.indexOf('\nfunction nowReadPos(');
  assert.ok(start > 0 && end > start);
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(js.slice(start, end) + '\nthis.nowAnchorPlace = nowAnchorPlace;', ctx);
  return ctx.nowAnchorPlace;
}

test('now-studying expand keeps the default bottom-right corner and stays in view', () => {
  const place = loadPlace();
  const view = { width: 1280, height: 800 };
  const pill = { left: 1115, top: 734, width: 145, height: 46, right: 1260, bottom: 780 };
  const expanded = place(pill, { width: 300, height: 144.5 }, view);
  assert.equal(expanded.keepRight, true);
  assert.equal(expanded.keepBottom, true);
  assert.equal(expanded.left, 960);
  assert.equal(expanded.top, 635.5);
  assert.equal(expanded.left + 300, pill.right);
  assert.equal(expanded.top + 144.5, pill.bottom);
  const collapsed = place({ left: expanded.left, top: expanded.top, width: 300, height: 144.5, right: 1260, bottom: 780 }, { width: 145, height: 46 }, view);
  assert.equal(collapsed.left, pill.left);
  assert.equal(collapsed.top, pill.top);
});

test('now-studying expand keeps a dragged corner and clamps back into the viewport', () => {
  const place = loadPlace();
  const view = { width: 390, height: 844 };
  const dragged = { left: 24, top: 40, width: 140, height: 45, right: 164, bottom: 85 };
  const expanded = place(dragged, { width: 285, height: 140 }, view);
  assert.equal(expanded.keepRight, false);
  assert.equal(expanded.keepBottom, false);
  assert.equal(expanded.left, 24);
  assert.equal(expanded.top, 40);
  const nearEdge = place({ left: 300, top: 760, width: 80, height: 40, right: 380, bottom: 800 }, { width: 285, height: 140 }, view);
  assert.ok(nearEdge.left >= 8);
  assert.ok(nearEdge.top >= 8);
  assert.ok(nearEdge.left + 285 <= view.width - 8);
  assert.ok(nearEdge.top + 140 <= view.height - 8);
});

test('now-studying card anchors expand and collapse instead of jumping to a sheet', () => {
  const js = pub('app.js'), css = pub('style.css');
  assert.match(js, /function nowAnchorPlace\(/);
  assert.match(js, /nowAnchorPlace\(from, size, viewBox\(\)\)/);
  assert.match(js, /localStorage\.nowPos/);
  assert.match(js, /if \(anchor\) place\(hold && hold\.width \? hold : null, true\)/);
  assert.match(js, /animationName === 'now-in' && !el\.hidden && !placed/);
  assert.match(css, /\.now-card\.placed\{right:auto;bottom:auto\}/);
  assert.match(css, /@media\(max-width:699px\)\{\.now-card\{right:12px;bottom:calc\(88px/);
  assert.doesNotMatch(css, /html\[data-now="l"\] \.now-card:not\(\.min\)\{left:0;right:0/);
  assert.match(css, /@media\(max-width:699px\)\{html\[data-now="l"\]\{--nz:1\.12\}html\[data-now="m"\]\{--nz:\.95\}\}/);
  assert.match(pub('sw.js'), /studyhertz-shell-v188/);
});
