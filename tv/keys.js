/* Keyboard controls (desktop browser, or a TV with a USB keyboard).
 * Beat mode: a simple 4-lane layout (arrows, like the TV remote) or the full 10-lane layout (like a controller:
 * left hand Q + WASD = pad + bass diamond, right hand IJKL + O = drum diamond + accent). Song select: shortcuts for the
 * controller-only actions (category, play style, difficulty, favourite). In game: P = pause.
 * Every binding can be changed in the Controls panel (button in the song-select bottom row); saved per browser.
 * ES5 (Tizen). Talks to app.js only through window.KaraokeTVInput / KaraokeTVHost; the pure keymap part also loads in Node (tests). */
(function (root, factory) {
  var K = factory();
  if (typeof module === 'object' && module.exports) module.exports = K; else { root.KaraokeKeys = K; K.install(root); }
})(this, function () {
  'use strict';
  var STORE = 'karaoke.keys';

  // group: full = 10-lane highway, simple = 4-lane highway, home = song select, game = during a song (any layout).
  // lane = KaraokeBeat lane id; btn = the controller button it stands in for; key = the remote key it stands in for.
  var ACTIONS = [
    { id: 'f8', group: 'full', lane: 8, name: 'Pad (hold)', def: 81 },
    { id: 'f4', group: 'full', lane: 4, name: 'Bass ↑', def: 87 },
    { id: 'f6', group: 'full', lane: 6, name: 'Bass =', def: 65 },
    { id: 'f5', group: 'full', lane: 5, name: 'Bass ↓', def: 83 },
    { id: 'f7', group: 'full', lane: 7, name: 'Bass jump', def: 68 },
    { id: 'f3', group: 'full', lane: 3, name: 'Crash', def: 73 },
    { id: 'f2', group: 'full', lane: 2, name: 'Hi-hat', def: 74 },
    { id: 'f0', group: 'full', lane: 0, name: 'Kick', def: 75 },
    { id: 'f1', group: 'full', lane: 1, name: 'Snare', def: 76 },
    { id: 'f9', group: 'full', lane: 9, name: 'Accent', def: 79 },
    { id: 's3', group: 'simple', lane: 3, name: 'Crash', def: 38 },
    { id: 's2', group: 'simple', lane: 2, name: 'Hi-hat', def: 37 },
    { id: 's0', group: 'simple', lane: 0, name: 'Kick', def: 40 },
    { id: 's1', group: 'simple', lane: 1, name: 'Snare', def: 39 },
    { id: 'catPrev', group: 'home', btn: 4, name: 'Previous category', def: 219 },
    { id: 'catNext', group: 'home', btn: 5, name: 'Next category', def: 221 },
    { id: 'playPrev', group: 'home', btn: 6, name: 'Previous play style', def: 90 },
    { id: 'playNext', group: 'home', btn: 7, name: 'Next play style', def: 67 },
    { id: 'diff', group: 'home', btn: 3, name: 'Difficulty', def: 88 },
    { id: 'fav', group: 'home', btn: 2, name: 'Favourite', def: 72 },
    { id: 'pause', group: 'game', key: 10252, name: 'Pause / resume', def: 80 }
  ];
  var GROUP_NAME = { full: 'Beat · full layout (10 lanes)', simple: 'Beat · simple layout (4 lanes)', home: 'Song select', game: 'During a song' };
  // Groups that are live at the same time, so they can't share a key.
  var CLASH = { full: ['full', 'game'], simple: ['simple', 'game'], game: ['game', 'full', 'simple'], home: ['home'] };
  // Keys the app already uses in that context (navigation, Back, pause, its own shortcuts).
  var RESERVED = {
    all: { 13: 'OK', 27: 'Back', 8: 'Back', 10009: 'Back' },
    home: { 37: 'menu navigation', 38: 'menu navigation', 39: 'menu navigation', 40: 'menu navigation', 191: 'Search', 81: 'song queue', 71: 'guide vocals', 66: 'Add phone', 70: 'FPS overlay' },
    game: { 32: 'pause' }
  };
  var NAMES = { 8: 'Backspace', 9: 'Tab', 13: 'Enter', 16: 'Shift', 17: 'Ctrl', 18: 'Alt', 20: 'Caps', 27: 'Esc', 32: 'Space', 33: 'PgUp', 34: 'PgDn', 35: 'End', 36: 'Home',
    37: '←', 38: '↑', 39: '→', 40: '↓', 45: 'Ins', 46: 'Del', 186: ';', 187: '=', 188: ',', 189: '-', 190: '.', 191: '/', 192: '`', 219: '[', 220: '\\', 221: ']', 222: "'",
    403: 'RED', 404: 'GREEN', 405: 'YELLOW', 406: 'BLUE' };

  function byId(id) { for (var i = 0; i < ACTIONS.length; i++) if (ACTIONS[i].id === id) return ACTIONS[i]; return null; }
  function keyName(code) {
    if (code == null) return '—';
    if (NAMES[code]) return NAMES[code];
    if ((code >= 65 && code <= 90) || (code >= 48 && code <= 57)) return String.fromCharCode(code);
    if (code >= 96 && code <= 105) return 'Num ' + (code - 96);
    if (code >= 112 && code <= 123) return 'F' + (code - 111);
    return 'Key ' + code;
  }
  function defaults() { var m = {}; ACTIONS.forEach(function (a) { m[a.id] = a.def; }); return { layout: 'simple', map: m }; }
  // Saved settings merged over the defaults: unknown actions dropped, new actions get their default, bad values ignored.
  function normalize(saved) {
    var d = defaults();
    if (!saved || typeof saved !== 'object') return d;
    if (saved.layout === 'full' || saved.layout === 'simple') d.layout = saved.layout;
    var m = saved.map || {};
    ACTIONS.forEach(function (a) { if (!(a.id in m)) return; var v = m[a.id]; if (v === null) d.map[a.id] = null; else if (typeof v === 'number' && v > 0 && v < 70000 && v % 1 === 0) d.map[a.id] = v; });
    return d;
  }
  function reservedFor(group, code) {
    if (RESERVED.all[code]) return RESERVED.all[code];
    var ctx = group === 'home' ? 'home' : 'game';
    return (RESERVED[ctx] && RESERVED[ctx][code]) || null;
  }
  // Bind action -> code. Returns { ok, cfg, cleared: [action ids that lost this key], reason }. Never mutates cfg.
  function assign(cfg, id, code) {
    var a = byId(id); if (!a) return { ok: false, reason: 'unknown action' };
    var why = reservedFor(a.group, code); if (why) return { ok: false, reason: keyName(code) + ' is used for ' + why };
    var map = {}, k; for (k in cfg.map) map[k] = cfg.map[k];
    var cleared = [];
    ACTIONS.forEach(function (b) { if (b.id !== id && CLASH[a.group].indexOf(b.group) >= 0 && map[b.id] === code) { map[b.id] = null; cleared.push(b.id); } });
    map[id] = code;
    return { ok: true, cfg: { layout: cfg.layout, map: map }, cleared: cleared };
  }
  function find(cfg, group, code) { for (var i = 0; i < ACTIONS.length; i++) { var a = ACTIONS[i]; if (a.group === group && cfg.map[a.id] === code) return a; } return null; }

  var K = { ACTIONS: ACTIONS, GROUP_NAME: GROUP_NAME, defaults: defaults, normalize: normalize, assign: assign, find: find, keyName: keyName, reservedFor: reservedFor };

  // ---------------- browser part ----------------
  K.install = function (win) {
    var doc = win.document; if (!doc) return;
    var cfg = load(), held = {}, P = null;   // P = the open Controls panel state

    function load() { try { return normalize(JSON.parse(win.localStorage.getItem(STORE) || 'null')); } catch (e) { return defaults(); } }
    function save() { try { win.localStorage.setItem(STORE, JSON.stringify(cfg)); } catch (e) {} }
    function I() { return win.KaraokeTVInput; }
    function stop(e) { if (e.preventDefault) e.preventDefault(); if (e.stopImmediatePropagation) e.stopImmediatePropagation(); }
    function padConnected() { try { var g = win.navigator.getGamepads ? win.navigator.getGamepads() : []; for (var i = 0; g && i < g.length; i++) if (g[i] && g[i].connected !== false) return true; } catch (e) {} return false; }
    function queueOpen() { try { return !!(win.KTVQueue && win.KTVQueue.state().ov); } catch (e) { return false; } }
    function toast(m, ms) { try { win.KaraokeTVHost.toast(m, ms); } catch (e) {} }

    K.full = function () { return cfg.layout === 'full'; };
    K.config = function () { return normalize(cfg); };
    K.set = function (c) { cfg = normalize(c); save(); paintButton(); if (P) render(); return K.config(); };
    K.isOpen = function () { return !!P; };
    // Highway caption for a lane: the bound key, or null to keep the built-in label (controller connected, or the remote's own arrows).
    K.label = function (lane, input) {
      if (padConnected() || (win.KaraokeTouch && win.KaraokeTouch.active())) return null;   // controller / touch pad: keep the controller symbols
      var a = null; ACTIONS.forEach(function (x) { if (x.lane === lane && x.group === (input === 'pad' ? 'full' : 'simple')) a = x; });
      if (!a) return null;
      var c = cfg.map[a.id];
      if (input !== 'pad' && c === a.def) return null;
      return c == null ? '—' : keyName(c);
    };
    // Called from app.js onKey for keys that did not come from the keyboard (controller / pointer): drives the panel, and OK on the Controls button.
    K.key = function (e) {
      if (P) { panelKey(e.keyCode, e); return true; }
      if (e.keyCode === 13 && buttonFocused()) { open(); return true; }
      return false;
    };

    function onDown(e) {
      if (P) { stop(e); if (!e.repeat || P.cap == null) panelKey(e.keyCode, e); return; }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      var In = I(); if (!In) return;
      var k = e.keyCode, a;
      if (In.playing()) {
        a = find(cfg, In.full() ? 'full' : 'simple', k);
        if (a) { stop(e); if (!e.repeat && held[k] == null) { held[k] = a.lane; In.press(a.lane); } return; }
        if (k >= 37 && k <= 40) { stop(e); return; }   // arrows only hit lanes when bound to one
        a = find(cfg, 'game', k); if (a) { stop(e); if (!e.repeat) In.key(a.key); }
        return;
      }
      if (In.screen() === 'game') { a = find(cfg, 'game', k); if (a) { stop(e); if (!e.repeat) In.key(a.key); } return; }   // e.g. P resumes from the pause menu
      if (In.screen() === 'home' && !In.typing() && !In.busy() && !queueOpen()) {
        a = find(cfg, 'home', k); if (a) { stop(e); if (!e.repeat) In.button(a.btn); return; }
        if (k === 13 && buttonFocused()) { stop(e); if (!e.repeat) open(); }
      }
    }
    function onUp(e) { var k = e.keyCode; if (held[k] == null) return; var lane = held[k]; delete held[k]; stop(e); if (I()) I().release(lane); }
    function releaseAll() { var In = I(); for (var k in held) { if (In) In.release(held[k]); } held = {}; }
    win.addEventListener('keydown', onDown, true);
    win.addEventListener('keyup', onUp, true);
    win.addEventListener('blur', releaseAll);

    // ---------- Controls button (song-select bottom row) ----------
    var btn = null;
    function addButton() {
      var row = doc.getElementById('homeRow'); if (!row || btn) return;
      btn = doc.createElement('div'); btn.id = 'keysBtn'; btn.className = 'hbtn'; btn.setAttribute('data-act', 'keys');
      btn.innerHTML = '<span class="hb-ico">⌨</span><span class="hb-txt"><b>Controls</b><small id="keysBtnVal"></small></span>';
      row.appendChild(btn); paintButton();
      btn.addEventListener('click', function () { open(); });
    }
    function paintButton() { var v = doc.getElementById('keysBtnVal'); if (v) v.textContent = cfg.layout === 'full' ? '10 lanes' : '4 lanes'; }
    function buttonFocused() { var In = I(); return !!(btn && btn.classList.contains('focused') && In && In.screen() === 'home'); }

    // ---------- Controls panel ----------
    // rows: layout toggle, one row per action (grouped), Reset, Close
    function rows() {
      var r = [{ t: 'layout' }], last = null;
      if (win.KaraokeTouch) r.push({ t: 'head', g: 'touch' }, { t: 'tshow' }, { t: 'tsize' });
      ACTIONS.forEach(function (a) { if (a.group !== last) { r.push({ t: 'head', g: a.group }); last = a.group; } r.push({ t: 'act', a: a }); });
      r.push({ t: 'reset' }, { t: 'close' });
      return r;
    }
    function focusable(r) { return r.t !== 'head'; }
    function open() {
      if (P) return;
      var R = rows(), i = 0; while (!focusable(R[i])) i++;
      P = { rows: R, i: i, cap: null, msg: '' };
      var el = doc.createElement('div'); el.id = 'keysPanel'; el.className = 'kp-dim';
      el.addEventListener('click', onPanelClick);
      (doc.getElementById('stage') || doc.body).appendChild(el); P.el = el;
      render();
    }
    function close() { if (!P) return; P.el.parentNode && P.el.parentNode.removeChild(P.el); P = null; paintButton(); }
    function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    function render() {
      var h = '<div class="kp-card"><div class="kp-title">⌨ Controls</div><div class="kp-list">';
      P.rows.forEach(function (r, i) {
        var f = i === P.i ? ' focused' : '';
        if (r.t === 'head') h += '<div class="kp-head">' + esc(GROUP_NAME[r.g] || 'Touch screen') + '</div>';
        else if (r.t === 'tshow' || r.t === 'tsize') { var T = win.KaraokeTouch, tc = T.config(), opts = r.t === 'tshow' ? ['auto', 'on', 'off'] : ['s', 'm', 'l'], nm = r.t === 'tshow' ? T.SHOW_NAME : T.SIZE_NAME, cur = r.t === 'tshow' ? tc.show : tc.size;
          h += '<div class="kp-row' + f + '" data-i="' + i + '"><span>' + (r.t === 'tshow' ? 'On-screen gamepad' : 'Button size') + '</span><span class="kp-seg">' + opts.map(function (o) { return '<i class="' + (o === cur ? 'on' : '') + '">' + nm[o] + '</i>'; }).join('') + '</span></div>'; }
        else if (r.t === 'layout') h += '<div class="kp-row kp-layout' + f + '" data-i="' + i + '"><span>Beat mode layout</span><span class="kp-seg"><i class="' + (cfg.layout === 'simple' ? 'on' : '') + '">Simple · 4 lanes</i><i class="' + (cfg.layout === 'full' ? 'on' : '') + '">Full · 10 lanes</i></span></div>';
        else if (r.t === 'act') h += '<div class="kp-row' + f + (P.cap === i ? ' cap' : '') + '" data-i="' + i + '"><span>' + esc(r.a.name) + '</span><span class="kp-key">' + (P.cap === i ? 'press a key…' : esc(keyName(cfg.map[r.a.id]))) + '</span></div>';
        else if (r.t === 'reset') h += '<div class="kp-row kp-btn' + f + '" data-i="' + i + '"><span>Reset all to defaults</span></div>';
        else h += '<div class="kp-row kp-btn' + f + '" data-i="' + i + '"><span>Close</span></div>';
      });
      h += '</div><div class="kp-msg">' + esc(P.msg) + '</div><div class="kp-hint">' + (P.cap != null ? 'Press the new key · Esc cancels' :
        '↑↓ choose · Enter change · Esc close. Enter, Esc and Backspace are fixed; arrows always move in menus. A connected controller always uses the full layout. Gamepad Auto = shown on touch screens.') + '</div></div>';
      P.el.innerHTML = h;
      var fe = P.el.querySelector('.kp-row.focused'), list = P.el.querySelector('.kp-list');
      if (fe && list) { var top = fe.offsetTop - list.offsetTop; if (top < list.scrollTop + 40) list.scrollTop = Math.max(0, top - 40); else if (top + fe.offsetHeight > list.scrollTop + list.clientHeight - 40) list.scrollTop = top + fe.offsetHeight - list.clientHeight + 40; }
    }
    function move(d) { var n = P.rows.length, i = P.i; do { i = (i + d + n) % n; } while (!focusable(P.rows[i])); P.i = i; P.msg = ''; render(); }
    function activate() {
      var r = P.rows[P.i];
      if (r.t === 'layout') { cfg.layout = cfg.layout === 'full' ? 'simple' : 'full'; save(); P.msg = 'Beat mode: ' + (cfg.layout === 'full' ? 'full 10-lane layout' : 'simple 4-lane layout'); render(); }
      else if (r.t === 'tshow') { var st = win.KaraokeTouch.cycleShow(); P.msg = 'On-screen gamepad: ' + win.KaraokeTouch.SHOW_NAME[st.show]; render(); }
      else if (r.t === 'tsize') { var sz = win.KaraokeTouch.cycleSize(); P.msg = 'Button size: ' + win.KaraokeTouch.SIZE_NAME[sz.size]; render(); }
      else if (r.t === 'act') { P.cap = P.i; P.msg = ''; render(); }
      else if (r.t === 'reset') { var lay = cfg.layout; cfg = defaults(); cfg.layout = lay; save(); P.msg = 'All keys reset to defaults'; render(); }
      else close();
    }
    function panelKey(k, e) {
      var back = k === 27 || k === 8 || k === 10009;
      if (P.cap != null) {   // waiting for the new key
        if (back || (e && e.src && e.src !== 'key')) { P.cap = null; P.msg = back ? 'Unchanged' : 'Use a keyboard key'; render(); return; }
        var a = P.rows[P.cap].a, res = assign(cfg, a.id, k);
        if (!res.ok) { P.msg = res.reason; render(); return; }
        cfg = res.cfg; save(); P.cap = null;
        P.msg = a.name + ' = ' + keyName(k) + (res.cleared.length ? ' (removed from ' + res.cleared.map(function (id) { return byId(id).name; }).join(', ') + ')' : '');
        render(); return;
      }
      if (k === 38) move(-1); else if (k === 40) move(1);
      else if ((k === 37 || k === 39) && /^(layout|tshow|tsize)$/.test(P.rows[P.i].t)) activate();
      else if (k === 13) activate();
      else if (back) close();
    }
    function onPanelClick(ev) {
      var t = ev.target; if (!P || !t || !t.closest) return;
      var row = t.closest('.kp-row');
      if (row) { P.i = +row.getAttribute('data-i'); if (P.cap != null && P.cap !== P.i) P.cap = null; activate(); return; }
      if (!t.closest('.kp-card')) close();
    }

    var css = doc.createElement('style');
    css.textContent =
      '#keysPanel{position:absolute;inset:0;z-index:90;background:rgba(5,6,18,.78);display:flex;align-items:center;justify-content:center;font-family:inherit}' +
      '#keysPanel .kp-card{width:980px;max-height:960px;display:flex;flex-direction:column;background:#151632f2;border:3px solid #ffffff22;border-radius:28px;padding:30px 40px;box-sizing:border-box;color:#fff;box-shadow:0 30px 80px #000a}' +
      '#keysPanel .kp-title{font-size:44px;font-weight:800;margin-bottom:16px}' +
      '#keysPanel .kp-list{overflow-y:auto;flex:1;min-height:0;padding-right:8px}' +
      '#keysPanel .kp-head{font-size:24px;font-weight:700;color:#ffffff88;text-transform:uppercase;letter-spacing:.06em;margin:22px 0 8px}' +
      '#keysPanel .kp-row{display:flex;align-items:center;justify-content:space-between;font-size:30px;padding:10px 18px;border-radius:14px;border:3px solid transparent;cursor:pointer}' +
      '#keysPanel .kp-row.focused{border-color:var(--cyan,#3ff2ff);background:#3ff2ff1c}' +
      '#keysPanel .kp-key{min-width:120px;text-align:center;font-weight:800;padding:4px 16px;border-radius:10px;background:#ffffff14;border:2px solid #ffffff30}' +
      '#keysPanel .kp-row.cap .kp-key{color:#ffe36e;border-color:#ffe36e}' +
      '#keysPanel .kp-seg i{font-style:normal;font-size:26px;padding:6px 16px;margin-left:8px;border-radius:10px;background:#ffffff10;color:#ffffffaa}' +
      '#keysPanel .kp-seg i.on{background:var(--cyan,#3ff2ff);color:#071018;font-weight:800}' +
      '#keysPanel .kp-btn{justify-content:center;font-weight:700;margin-top:8px;background:#ffffff0c}' +
      '#keysPanel .kp-msg{min-height:40px;font-size:26px;color:#ffe36e;margin-top:14px}' +
      '#keysPanel .kp-hint{font-size:22px;color:#ffffff80}';
    (doc.head || doc.documentElement).appendChild(css);
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', addButton); else addButton();
    K.open = open; K.close = close;
  };
  return K;
});
