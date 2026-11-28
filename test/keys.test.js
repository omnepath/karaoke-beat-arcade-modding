// Keyboard keymap (tv/keys.js): defaults, saved-settings merge, rebinding with clash handling, reserved keys, key names.
const test = require('node:test');
const assert = require('node:assert');
const K = require('../tv/keys.js');

test('defaults: every action bound, no clashes inside a live context, layout simple', () => {
  const d = K.defaults();
  assert.strictEqual(d.layout, 'simple');
  for (const a of K.ACTIONS) assert.ok(typeof d.map[a.id] === 'number', a.id);
  const lanes = g => K.ACTIONS.filter(a => a.group === g).map(a => a.lane).sort((x, y) => x - y);
  assert.deepStrictEqual(lanes('full'), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.deepStrictEqual(lanes('simple'), [0, 1, 2, 3]);
  for (const ctx of [['full', 'game'], ['simple', 'game'], ['home']]) {
    const codes = K.ACTIONS.filter(a => ctx.includes(a.group)).map(a => d.map[a.id]);
    assert.strictEqual(new Set(codes).size, codes.length, ctx.join('+'));
    for (const a of K.ACTIONS.filter(x => ctx.includes(x.group))) assert.strictEqual(K.reservedFor(a.group, d.map[a.id]), null, a.id + ' default is reserved');
  }
  assert.strictEqual(K.find(d, 'full', 75).lane, 0);    // K = kick
  assert.strictEqual(K.find(d, 'simple', 40).lane, 0);  // down arrow = kick, like the remote
  assert.strictEqual(K.find(d, 'home', 75), null);
});

test('normalize: merges saved over defaults, drops junk, keeps explicit unbinds', () => {
  const n = K.normalize({ layout: 'full', map: { f0: 70, f1: null, nope: 5, f2: 'x', f3: -1, f4: 1.5 } });
  const d = K.defaults();
  assert.strictEqual(n.layout, 'full');
  assert.strictEqual(n.map.f0, 70); assert.strictEqual(n.map.f1, null);
  assert.strictEqual(n.map.f2, d.map.f2); assert.strictEqual(n.map.f3, d.map.f3); assert.strictEqual(n.map.f4, d.map.f4);
  assert.ok(!('nope' in n.map));
  assert.deepStrictEqual(K.normalize(null), d); assert.deepStrictEqual(K.normalize({ layout: 'weird' }).layout, 'simple');
});

test('assign: rebinding steals the key from a clashing action only, never mutates the input', () => {
  const d = K.defaults(), before = JSON.stringify(d);
  let r = K.assign(d, 'f0', 76);   // kick -> L, which snare had
  assert.ok(r.ok); assert.strictEqual(r.cfg.map.f0, 76); assert.strictEqual(r.cfg.map.f1, null); assert.deepStrictEqual(r.cleared, ['f1']);
  assert.strictEqual(JSON.stringify(d), before);
  r = K.assign(d, 'f0', 40);       // full-layout kick on the down arrow: simple layout keeps its own down arrow (never live together)
  assert.ok(r.ok); assert.strictEqual(r.cfg.map.s0, 40); assert.deepStrictEqual(r.cleared, []);
  r = K.assign(d, 'pause', 75);    // pause on K clashes with both lane layouts
  assert.deepStrictEqual(r.cleared.sort(), ['f0']);
  r = K.assign(d, 'diff', 75);     // song-select keys don't clash with lane keys
  assert.ok(r.ok); assert.deepStrictEqual(r.cleared, []); assert.strictEqual(r.cfg.map.f0, 75);
});

test('assign: reserved keys refused with a reason', () => {
  const d = K.defaults();
  for (const [id, code] of [['f0', 13], ['f0', 27], ['f0', 8], ['f0', 32], ['diff', 38], ['diff', 191], ['fav', 81]]) {
    const r = K.assign(d, id, code); assert.strictEqual(r.ok, false, id + ' ' + code); assert.match(r.reason, /used for/);
  }
  assert.ok(K.assign(d, 'f0', 38).ok, 'arrows are free during a song');
  assert.strictEqual(K.assign(d, 'nope', 65).ok, false);
});

test('keyName', () => {
  assert.strictEqual(K.keyName(65), 'A'); assert.strictEqual(K.keyName(55), '7'); assert.strictEqual(K.keyName(32), 'Space');
  assert.strictEqual(K.keyName(38), '↑'); assert.strictEqual(K.keyName(219), '['); assert.strictEqual(K.keyName(113), 'F2');
  assert.strictEqual(K.keyName(null), '—'); assert.strictEqual(K.keyName(999), 'Key 999');
});
