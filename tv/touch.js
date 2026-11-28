/* Touch controls: an on-screen gamepad when the TV app is opened on a phone or tablet.
 * Menus: D-pad + ✕ ○ □ △ + L1 R1 L2 R2, exactly like a controller (same handler as a real pad's buttons).
 * Beat mode: two thumb clusters. Full layout = left hand L1 + bass diamond, right hand drum diamond + R1 (the highway's own
 * symbols and colours); simple layout = the 4 lanes split two per thumb. Multi-touch, slide between buttons, holds.
 * Top-right corner: Hide controls (back to plain tapping on the screen) / Show controls, and Pause during a song.
 * While the Beat pad is up, stray taps outside the buttons are ignored (a missed thumb never pauses the song).
 * Settings (Auto / On / Off, button size) live in the Controls panel (tv/keys.js); saved per browser.
 * ES5 (Tizen). Talks to app.js only through window.KaraokeTVInput. Load before keys.js (it needs to see every key press). */
(function (win) {
  'use strict';
  var doc = win.document, STORE = 'karaoke.touch';
  var SIZES = { s: 52, m: 62, l: 74 }, SIZE_NAME = { s: 'Small', m: 'Medium', l: 'Large' }, SHOW_NAME = { auto: 'Auto', on: 'On', off: 'Off' };
  var cfg = load();
  var touchSeen = false, hiddenBy = '';   // hiddenBy: 'key' | 'pad' when a keyboard / controller took over (until the next touch)
  try { touchSeen = win.matchMedia('(pointer: coarse)').matches || ((win.navigator.maxTouchPoints || 0) > 0 && win.matchMedia('(hover: none)').matches); } catch (e) {}

  function load() {
    var d = { show: 'auto', size: 'm', collapsed: false };
    try { var s = JSON.parse(win.localStorage.getItem(STORE) || 'null'); if (s) { if (SHOW_NAME[s.show]) d.show = s.show; if (SIZES[s.size]) d.size = s.size; d.collapsed = !!s.collapsed; } } catch (e) {}
    return d;
  }
  function save() { try { win.localStorage.setItem(STORE, JSON.stringify(cfg)); } catch (e) {} }
  function I() { return win.KaraokeTVInput; }
  function lanes() { return (win.KaraokeBeat && win.KaraokeBeat.LANES) || []; }

  // ---------- what to show ----------
  function visible() { return cfg.show === 'on' || (cfg.show === 'auto' && touchSeen && !hiddenBy); }
  function startScreenUp() { var s = doc.querySelector('.ktv-start'); return !!(s && !s.classList.contains('gone') && s.style.display !== 'none'); }   // hosted site's START screen
  function mode() {
    var In = I(); if (!In || !visible()) return 'off';
    if (startScreenUp() || (win.KaraokeKeys && win.KaraokeKeys.isOpen())) return 'off';
    if (cfg.collapsed) return 'collapsed';
    if (In.playing()) return In.full() ? 'full' : 'simple';
    var g = doc.getElementById('game'), paused = !!(g && g.classList.contains('paused'));
    if (In.screen() === 'game' && !paused) return 'bare';          // singing: nothing to press but Pause
    if (In.screen() === 'home' && In.typing()) return 'bare';      // search box + on-screen keyboard
    return 'menu';
  }

  // ---------- DOM ----------
  var root = doc.createElement('div'); root.id = 'touchPad';
  var corner = doc.createElement('div'); corner.className = 'tp-corner';
  var pauseBtn = doc.createElement('div'); pauseBtn.className = 'tp-cbtn tp-pause'; pauseBtn.setAttribute('data-c', 'pause'); pauseBtn.innerHTML = '⏸'; pauseBtn.title = 'Pause';
  var foldBtn = doc.createElement('div'); foldBtn.className = 'tp-cbtn tp-fold'; foldBtn.setAttribute('data-c', 'fold');
  corner.appendChild(pauseBtn); corner.appendChild(foldBtn);
  var leftC = doc.createElement('div'); leftC.className = 'tp-cluster tp-left';
  var rightC = doc.createElement('div'); rightC.className = 'tp-cluster tp-right';
  var rotate = doc.createElement('div'); rotate.className = 'tp-rotate'; rotate.textContent = '↻ Turn your device sideways to play';
  root.appendChild(leftC); root.appendChild(rightC); root.appendChild(corner); root.appendChild(rotate);

  // A button: kind 'btn' (controller button i), 'lane' (Beat lane), 'dir' (D-pad: controller button with auto-repeat).
  function mk(parent, kind, id, label, x, y, w, h, col, extra) {
    var b = doc.createElement('div'); b.className = 'tp-b' + (extra ? ' ' + extra : ''); b.setAttribute('data-k', kind); b.setAttribute('data-id', id);
    b.style.left = x + 'px'; b.style.top = y + 'px'; b.style.width = w + 'px'; b.style.height = h + 'px';
    b.style.fontSize = Math.round(h * (String(label).length > 2 ? 0.3 : 0.42)) + 'px';
    if (col) { b.style.borderColor = col; b.style.color = col; b.style.boxShadow = '0 0 ' + Math.round(h * 0.25) + 'px ' + col + '66'; }
    b.textContent = label; parent.appendChild(b); return b;
  }
  // diamond of 4 around a centre: [top, left, right, bottom]
  function diamond(parent, B, cx, cy, items) {
    var D = Math.round(B * 0.94), pos = [[0, -D], [-D, 0], [D, 0], [0, D]];
    items.forEach(function (it, i) { if (it) mk(parent, it[0], it[1], it[2], cx + pos[i][0] - B / 2, cy + pos[i][1] - B / 2, B, B, it[3], it[4]); });
  }
  var built = '';
  function build(m) {
    var key = m + ':' + cfg.size + ':' + unit().toFixed(3); if (key === built) return; built = key;
    releaseAll(); leftC.innerHTML = ''; rightC.innerHTML = '';
    // A diamond fills a (2D+B) square; its four corners are empty, so the shoulder buttons sit there instead of above it.
    var B = Math.round(SIZES[cfg.size] * unit()), D = Math.round(B * 0.94), W = 2 * D + B, sw = Math.round(B * 0.9), sh = Math.round(B * 0.6), gap = Math.round(B * 0.3);
    var Hd = W, L = lanes();
    function lane(l) { var x = L[l] || { sym: '?', col: '#fff' }; return ['lane', l, x.sym, x.col]; }
    leftC.style.width = rightC.style.width = W + 'px'; leftC.style.height = rightC.style.height = Hd + 'px';
    var cy = W / 2, cx = W / 2;
    if (m === 'menu') {
      mk(leftC, 'btn', 4, 'L1', 0, 0, sw, sh, null, 'sh'); mk(leftC, 'btn', 6, 'L2', W - sw, 0, sw, sh, null, 'sh');
      diamond(leftC, B, cx, cy, [['dir', 12, '▲'], ['dir', 14, '◀'], ['dir', 15, '▶'], ['dir', 13, '▼']]);
      mk(rightC, 'btn', 7, 'R2', 0, 0, sw, sh, null, 'sh'); mk(rightC, 'btn', 5, 'R1', W - sw, 0, sw, sh, null, 'sh');
      diamond(rightC, B, cx, cy, [['btn', 3, '△', '#2fe6c8'], ['btn', 2, '□', '#a66bff'], ['btn', 1, '○', '#ff4fa8'], ['btn', 0, '✕', '#4f9dff']]);
    } else if (m === 'full') {   // L1 on the outer top corner of the left hand, R1 on the outer top corner of the right hand
      var l8 = lane(8), l9 = lane(9);
      mk(leftC, 'lane', 8, l8[2], 0, 0, sw, sh, l8[3], 'sh');
      diamond(leftC, B, cx, cy, [lane(4), lane(6), lane(7), lane(5)]);
      mk(rightC, 'lane', 9, l9[2], W - sw, 0, sw, sh, l9[3], 'sh');
      diamond(rightC, B, cx, cy, [lane(3), lane(2), lane(1), lane(0)]);
    } else if (m === 'simple') {   // the highway's column order, left to right: hi-hat, crash | kick, snare
      var Bs = Math.round(B * 1.25), y = Hd - Bs - gap, h2 = lane(2), c3 = lane(3), k0 = lane(0), s1 = lane(1);
      mk(leftC, 'lane', 2, h2[2], cx - Bs - gap / 2, y, Bs, Bs, h2[3]); mk(leftC, 'lane', 3, c3[2], cx + gap / 2, y - Bs * 0.45, Bs, Bs, c3[3]);
      mk(rightC, 'lane', 0, k0[2], cx - Bs - gap / 2, y - Bs * 0.45, Bs, Bs, k0[3]); mk(rightC, 'lane', 1, s1[2], cx + gap / 2, y, Bs, Bs, s1[3]);
    }
  }
  // One CSS px in real device px: the page asks for a 1920-wide viewport, so on a phone a CSS px is much smaller than a finger thinks.
  function unit() {
    var sw = (win.screen && win.screen.width) || win.innerWidth, sh = (win.screen && win.screen.height) || win.innerHeight;
    var land = win.innerWidth >= win.innerHeight, devW = land ? Math.max(sw, sh) : Math.min(sw, sh);
    return Math.max(1, Math.min(4, win.innerWidth / (devW || win.innerWidth)));
  }
  function paint() {
    var m = mode(), u = unit();
    var portrait = win.innerHeight > win.innerWidth;
    root.className = 'tp-' + m + (portrait ? ' tp-port' : '');   // portrait: the clusters would collide, show only the rotate prompt
    root.style.setProperty('--u', u + 'px');
    if (m === 'off') { releaseAll(); return; }
    var In = I(), inSong = In && In.screen() === 'game' && m !== 'menu';
    pauseBtn.style.display = inSong && m !== 'collapsed' ? '' : 'none';
    foldBtn.innerHTML = m === 'collapsed' ? '🎮 Show controls' : '▼ Hide controls';
    rotate.style.display = portrait && m !== 'collapsed' ? '' : 'none';
    if (m === 'menu' || m === 'full' || m === 'simple') build(m); else { if (built) { releaseAll(); leftC.innerHTML = ''; rightC.innerHTML = ''; built = ''; } }
  }

  // ---------- pressing ----------
  var ptrs = {};   // pointerId -> button element
  function down(b) {
    var In = I(); if (!In || !b) return; b.classList.add('on');
    var k = b.getAttribute('data-k'), id = +b.getAttribute('data-id');
    if (k === 'lane') { In.press(id); try { if (win.navigator.vibrate) win.navigator.vibrate(8); } catch (e) {} }
    else if (k === 'btn') In.button(id);
    else if (k === 'dir') { In.button(id); b._rep = setTimeout(function rep() { In.button(id); b._rep = setTimeout(rep, 150); }, 420); }
  }
  function up(b) {
    if (!b) return; b.classList.remove('on');
    if (b._rep) { clearTimeout(b._rep); b._rep = null; }
    if (b.getAttribute('data-k') === 'lane' && I()) I().release(+b.getAttribute('data-id'));
  }
  function held(b) { for (var p in ptrs) if (ptrs[p] === b) return true; return false; }
  function releaseAll() { for (var p in ptrs) { var b = ptrs[p]; delete ptrs[p]; if (!held(b)) up(b); } }
  function hit(x, y) { var e = doc.elementFromPoint(x, y); return e && e.closest ? e.closest('#touchPad .tp-b') : null; }
  function corner_(c) {
    if (c === 'fold') { cfg.collapsed = !cfg.collapsed; save(); paint(); }
    else if (c === 'pause' && I()) I().key(10252);
  }
  root.addEventListener('pointerdown', function (e) {
    e.preventDefault(); e.stopPropagation();
    var c = e.target.closest && e.target.closest('.tp-cbtn'); if (c) { corner_(c.getAttribute('data-c')); return; }
    var b = hit(e.clientX, e.clientY); if (!b) return;   // Beat pad: a tap between buttons does nothing
    try { root.setPointerCapture(e.pointerId); } catch (er) {}
    var was = held(b); ptrs[e.pointerId] = b; if (!was) down(b);
  });
  root.addEventListener('pointermove', function (e) {
    if (!(e.pointerId in ptrs)) return;
    var b = hit(e.clientX, e.clientY), old = ptrs[e.pointerId]; if (b === old) return;
    delete ptrs[e.pointerId]; if (!held(old)) up(old);                    // slide off a button releases it ...
    if (b) { var was = held(b); ptrs[e.pointerId] = b; if (!was) down(b); }   // ... and onto another presses that one
  });
  function lift(e) { var b = ptrs[e.pointerId]; if (!b) return; delete ptrs[e.pointerId]; if (!held(b)) up(b); }
  root.addEventListener('pointerup', lift); root.addEventListener('pointercancel', lift); root.addEventListener('lostpointercapture', lift);
  // touches on the pad must never turn into the clicks/mouse events the app reads as "tap the screen" (pause, pick a card)
  root.addEventListener('touchstart', function (e) { e.preventDefault(); }, { passive: false });
  ['click', 'mousedown', 'mouseup', 'mousemove', 'dblclick', 'contextmenu'].forEach(function (t) {
    win.addEventListener(t, function (e) { if (root.contains(e.target) && e.target !== root) { e.preventDefault(); e.stopPropagation(); } }, true);
  });
  win.addEventListener('blur', releaseAll);

  // ---------- who is playing: touch, keyboard or a controller ----------
  win.addEventListener('pointerdown', function (e) { if (e.pointerType === 'touch') { var was = visible(); touchSeen = true; hiddenBy = ''; if (!was) paint(); } }, true);
  win.addEventListener('keydown', function () { if (cfg.show === 'auto' && touchSeen && !hiddenBy) { hiddenBy = 'key'; paint(); } }, true);
  win.addEventListener('gamepadconnected', function () { if (cfg.show === 'auto') { hiddenBy = 'pad'; paint(); } });

  var css = doc.createElement('style');
  css.textContent =
    '#touchPad{position:fixed;inset:0;z-index:95;pointer-events:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;touch-action:none;font-family:inherit}' +
    '#touchPad.tp-off{display:none} #touchPad.tp-port .tp-cluster{display:none}' +
    '#touchPad.tp-full,#touchPad.tp-simple{pointer-events:auto}' +   /* Beat pad: catch stray taps */
    '#touchPad .tp-cluster{position:absolute;bottom:calc(var(--u)*14);touch-action:none}' +
    '#touchPad .tp-left{left:calc(var(--u)*18)} #touchPad .tp-right{right:calc(var(--u)*18)}' +
    '#touchPad .tp-b{position:absolute;box-sizing:border-box;display:flex;align-items:center;justify-content:center;border-radius:50%;border:calc(var(--u)*2.5) solid rgba(255,255,255,.55);' +
      'background:rgba(20,10,48,.42);color:#fff;font-weight:800;pointer-events:auto;touch-action:none;transition:transform .05s,background .05s}' +
    '#touchPad .tp-b.sh{border-radius:calc(var(--u)*14)}' +
    '#touchPad .tp-b.on{background:rgba(255,255,255,.35);transform:scale(.92)}' +
    '#touchPad .tp-corner{position:absolute;top:calc(var(--u)*6);right:calc(var(--u)*6);display:flex;gap:calc(var(--u)*6);pointer-events:auto}' +
    '#touchPad .tp-pause{font-size:calc(var(--u)*14);padding:calc(var(--u)*5) calc(var(--u)*12)}' +
    '#touchPad .tp-cbtn{font-size:calc(var(--u)*12);font-weight:700;color:#fff;padding:calc(var(--u)*6) calc(var(--u)*11);border-radius:calc(var(--u)*18);line-height:1.2;' +
      'background:rgba(20,10,48,.72);border:calc(var(--u)*2) solid rgba(255,255,255,.5);white-space:nowrap;cursor:pointer}' +
    '#touchPad .tp-fold{border-color:var(--cyan,#3ff2ff)}' +
    '#touchPad.tp-collapsed .tp-fold{background:rgba(63,242,255,.22)}' +
    '#touchPad .tp-rotate{position:absolute;left:50%;top:40%;transform:translate(-50%,-50%);font-size:calc(var(--u)*22);font-weight:800;color:#fff;background:rgba(10,4,30,.85);' +
      'padding:calc(var(--u)*16) calc(var(--u)*22);border-radius:calc(var(--u)*18);pointer-events:none;text-align:center}';
  (doc.head || doc.documentElement).appendChild(css);

  function mount() { doc.body.appendChild(root); paint(); setInterval(paint, 200); win.addEventListener('resize', function () { built = ''; paint(); }); }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', mount); else mount();

  win.KaraokeTouch = {
    active: function () { var m = mode(); return m !== 'off' && m !== 'collapsed'; },   // the gamepad is on screen (highway shows controller symbols)
    visible: visible, mode: mode,
    config: function () { return { show: cfg.show, size: cfg.size, collapsed: cfg.collapsed }; },
    set: function (c) { if (c && SHOW_NAME[c.show]) cfg.show = c.show; if (c && SIZES[c.size]) cfg.size = c.size; if (c && 'collapsed' in c) cfg.collapsed = !!c.collapsed; if (cfg.show !== 'auto') hiddenBy = ''; save(); built = ''; paint(); return this.config(); },
    cycleShow: function () { var o = ['auto', 'on', 'off']; return this.set({ show: o[(o.indexOf(cfg.show) + 1) % 3] }); },
    cycleSize: function () { var o = ['s', 'm', 'l']; return this.set({ size: o[(o.indexOf(cfg.size) + 1) % 3] }); },
    SHOW_NAME: SHOW_NAME, SIZE_NAME: SIZE_NAME
  };
})(window);
