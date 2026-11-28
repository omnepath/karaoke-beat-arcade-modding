// Touch controls (tv/touch.js) on an emulated phone in landscape: menu pad = controller buttons, Beat thumb clusters (simple + full),
// multi-touch chords, sliding between buttons, holds, stray taps ignored, Pause, Hide / Show controls (plain tapping comes back),
// keyboard hides the pad, Controls panel settings, portrait prompt. PRIVATE server; works with just the two demo songs.
// Optional: CHROMIUM_PATH=/path/to/chromium when Playwright's own browser isn't installed. SHOT=dir saves screenshots.
import { createRequire } from 'module'; import { spawn } from 'child_process';
const pw = createRequire(import.meta.url)('playwright');
const ROOT = process.env.ROOT || new URL('..', import.meta.url).pathname.replace(/\/$/, ''), H = +(process.env.PORT || 18780); const sleep = ms => new Promise(r => setTimeout(r, ms));
const server = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, env: { ...process.env, HTTP_PORT: H, HTTPS_PORT: H + 1, KARAOKE_CODE: 'qatouch', KARAOKE_HOST: '127.0.0.1', KTV_CLOUD: '0' }, stdio: 'ignore' });
const b = await pw.chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'], ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}) });
const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
const tv = await ctx.newPage(), cdp = await ctx.newCDPSession(tv);
let ok = true; const check = (n, c, d) => { console.log(c ? 'PASS' : 'FAIL', n, c ? '' : (d || '')); if (!c) ok = false; }; const errs = []; tv.on('pageerror', e => errs.push(e.message));
const shot = async n => { if (process.env.SHOT) await tv.screenshot({ path: `${process.env.SHOT}/${n}.png` }); };
await tv.addInitScript(() => {
  localStorage.setItem('karaoke.engine', 'webaudio'); localStorage.setItem('karaoke.busyStallMs', '3000'); localStorage.removeItem('karaoke.keys'); localStorage.removeItem('karaoke.touch');
  const A = window.AudioContext; window.AudioContext = class extends A { constructor(o) { super({ ...(o || {}), sampleRate: 44100 }); } };
});
await sleep(400);
await tv.goto(`http://127.0.0.1:${H}/tv/`); await tv.waitForFunction(() => window.KaraokeTVDebug && window.KaraokeTouch && KaraokeTVDebug.songs().length >= 2, null, { timeout: 60000 }); await sleep(800);
const ev = (f, a) => tv.evaluate(f, a);
await ev(() => { const I = window.KaraokeTVInput, p = I.press, r = I.release; window.__kp = []; I.press = l => { __kp.push('+' + l); return p(l); }; I.release = l => { __kp.push('-' + l); return r(l); }; });
const kp = () => ev(() => { const x = __kp.slice(); __kp.length = 0; return x; });
const mode = () => ev(() => KaraokeTouch.mode());
// screen point (visual viewport) of an element's centre, or of a fraction of the window
const pt = sel => ev(s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(), v = visualViewport; return { x: (r.left + r.width / 2 - v.offsetLeft) * v.scale, y: (r.top + r.height / 2 - v.offsetTop) * v.scale }; }, sel);
const at = (fx, fy) => ev(([a, c]) => ({ x: innerWidth * a * visualViewport.scale, y: innerHeight * c * visualViewport.scale }), [fx, fy]);
const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((p, i) => ({ x: p.x, y: p.y, id: p.id != null ? p.id : i })) });
const tap = async p => { await touch('touchStart', [p]); await sleep(40); await touch('touchEnd', []); await sleep(60); };
const btn = (k, id) => `#touchPad .tp-b[data-k="${k}"][data-id="${id}"]`;

// ---- menus ----
check('pad shown on a touch screen (auto)', (await mode()) === 'menu', await mode());
await shot('touch-menu');
const sel = () => ev(() => window.KaraokeTVSearch ? KaraokeTVSearch.state().selected : -1);
await ev(() => KaraokeTVDebug.select(0)); await sleep(200);
await tap(await pt(btn('dir', 13))); await sleep(200);
check('D-pad ▼ moves the song highlight', (await sel()) === 1, String(await sel()));
await tap(await pt(btn('dir', 12))); await sleep(200);
check('D-pad ▲ moves it back', (await sel()) === 0, String(await sel()));
await ev(() => KaraokeTVDebug.play('sing')); await sleep(100);
await tap(await pt(btn('btn', 7))); await sleep(200);
check('R2 changes play style (like the controller)', (await ev(() => localStorage.getItem('karaoke.play'))) !== 'sing');
check('menu taps never reached the song list as clicks (still on song select)', (await ev(() => KaraokeTVDebug.state().screen)) === 'home');

// ---- Beat, simple layout ----
await ev(() => { KaraokeTVDebug.play('beat-normal'); KaraokeTVDebug.select(0); }); await sleep(300);
await tap(await pt(btn('btn', 0))); // ✕ = OK = play
await tv.waitForFunction(() => { const s = KaraokeTVDebug.state(); return s.screen === 'game' && s.t > 0.3 && KaraokeTVInput.playing(); }, null, { timeout: 15000 }); await sleep(900); await kp();
check('✕ started the song; simple thumb pad (4 lanes)', (await mode()) === 'simple' && (await ev(() => document.querySelectorAll('#touchPad .tp-b').length)) === 4);
await shot('touch-simple');
const P = {}; for (const l of [0, 1, 2, 3]) P[l] = await pt(btn('lane', l));
await tap(P[0]);
check('tap kick = press + release', JSON.stringify(await kp()) === '["+0","-0"]');
await touch('touchStart', [{ ...P[0], id: 1 }]); await touch('touchStart', [{ ...P[0], id: 1 }, { ...P[1], id: 2 }]); await sleep(60);
check('two fingers: kick + snare held together', JSON.stringify(await kp()) === '["+0","+1"]');
await touch('touchEnd', [{ ...P[1], id: 2 }]); await sleep(60);   // CDP: touchEnd names the finger that lifts
const l1 = await kp(); check('lifting one finger releases only that lane', JSON.stringify(l1) === '["-1"]', JSON.stringify(l1));
await touch('touchEnd', []); await sleep(60);
const l2 = await kp(); check('lifting the other releases it', JSON.stringify(l2) === '["-0"]', JSON.stringify(l2));
await touch('touchStart', [{ ...P[2], id: 3 }]); await sleep(40); await touch('touchMove', [{ ...P[3], id: 3 }]); await sleep(40); await touch('touchEnd', []); await sleep(60);
check('slide hi-hat → crash', JSON.stringify(await kp()) === '["+2","-2","+3","-3"]');
await tap(await at(0.5, 0.45)); await sleep(300);
check('stray tap between the clusters does not pause', !(await ev(() => KaraokeTVDebug.paused())) && (await kp()).length === 0);
await tap(await pt('#touchPad .tp-pause')); await sleep(500);
check('Pause button pauses; menu pad for the pause menu', (await ev(() => KaraokeTVDebug.paused())) && (await mode()) === 'menu');
await sleep(300); await tap(await pt(btn('btn', 1))); await sleep(600);
check('○ resumes', !(await ev(() => KaraokeTVDebug.paused())) && (await mode()) === 'simple');

// ---- Hide / Show controls ----
await tap(await pt('#touchPad .tp-fold')); await sleep(300);
check('Hide controls collapses the pad', (await mode()) === 'collapsed' && (await ev(() => document.querySelectorAll('#touchPad .tp-b').length)) === 0);
check('restore button stays in the corner', /Show controls/.test(await ev(() => document.querySelector('#touchPad .tp-fold').textContent)));
await shot('touch-collapsed');
await tap(await at(0.5, 0.45)); await sleep(500);
check('collapsed: tapping the screen pauses again (plain tapping back)', await ev(() => KaraokeTVDebug.paused()));
await sleep(300); await ev(() => KaraokeTVDebug.key(10009)); await sleep(500);
await tap(await pt('#touchPad .tp-fold')); await sleep(300);
check('Show controls restores the pad', (await mode()) === 'simple');
check('collapsed state is remembered', !(await ev(() => JSON.parse(localStorage.getItem('karaoke.touch')).collapsed)));
await ev(() => KaraokeTVDebug.quit()); await sleep(600);

// ---- Beat, full layout ----
await ev(() => KaraokeKeys.set(Object.assign(KaraokeKeys.config(), { layout: 'full' }))); await ev(() => KaraokeTVDebug.start());
await tv.waitForFunction(() => { const s = KaraokeTVDebug.state(); return s.screen === 'game' && s.t > 0.3 && KaraokeTVInput.playing(); }, null, { timeout: 15000 }); await sleep(900); await kp();
check('full layout: two thumb clusters, 10 lanes', (await mode()) === 'full' && (await ev(() => document.querySelectorAll('#touchPad .tp-b').length)) === 10);
check('highway keeps controller symbols, HUD says Touch', (await ev(() => KaraokeKeys.label(0, 'pad'))) === null && /Touch/.test(await ev(() => document.getElementById('hudPhone').textContent)));
await shot('touch-full');
await touch('touchStart', [{ ...(await pt(btn('lane', 8))), id: 5 }]); await sleep(250);
check('holding L1 pad lane presses once', JSON.stringify(await kp()) === '["+8"]');
await touch('touchStart', [{ ...(await pt(btn('lane', 8))), id: 5 }, { ...(await pt(btn('lane', 4))), id: 6 }]); await sleep(50);
await touch('touchEnd', [{ ...(await pt(btn('lane', 8))), id: 5 }]); await sleep(50); await touch('touchEnd', []); await sleep(50);
const hb = await kp(); check('hold pad + bass ↑, lift pad then bass', hb.join() === '+4,-8,-4', hb.join());
await ev(() => KaraokeTVDebug.quit()); await sleep(600);

// ---- keyboard takes over, touch brings it back ----
await tv.keyboard.press('ArrowDown'); await sleep(300);
check('a key press hides the pad (Auto)', (await mode()) === 'off');
await tap(await at(0.3, 0.1)); await sleep(300);
check('the next touch shows it again', (await mode()) !== 'off');

// ---- Controls panel ----
await ev(() => KaraokeKeys.open()); await sleep(200);
check('pad hides while the Controls panel is open', (await mode()) === 'off');
const rowsTxt = await ev(() => [...document.querySelectorAll('#keysPanel .kp-row')].map(r => r.textContent).join('|'));
check('panel has On-screen gamepad + Button size rows', /On-screen gamepad/.test(rowsTxt) && /Button size/.test(rowsTxt));
await ev(() => [...document.querySelectorAll('#keysPanel .kp-row')].find(r => /Button size/.test(r.textContent)).click()); await sleep(100);
check('Button size cycles (Medium → Large)', (await ev(() => KaraokeTouch.config().size)) === 'l');
await ev(() => KaraokeKeys.close()); await sleep(300);

// ---- portrait ----
await tv.setViewportSize({ width: 390, height: 844 }); await sleep(600);
check('portrait shows the turn-sideways prompt and hides the clusters', await ev(() => getComputedStyle(document.querySelector('#touchPad .tp-rotate')).display !== 'none' && getComputedStyle(document.querySelector('#touchPad .tp-left')).display === 'none'));
await shot('touch-portrait');

check('no page errors', !errs.length, errs.join('|'));
console.log(ok ? 'ALL PASS' : 'FAILED'); server.kill(); await b.close(); process.exit(ok ? 0 : 1);
