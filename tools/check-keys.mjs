// Keyboard controls (tv/keys.js): real key events on song select, in Beat mode (simple + full layouts, holds), and in the Controls panel
// (rebind, clash, reserved key, reset, controller-style navigation). PRIVATE server. Works with just the two demo songs.
// Optional: CHROMIUM_PATH=/path/to/chromium when Playwright's own browser isn't installed. SHOT=dir saves screenshots.
import { createRequire } from 'module'; import { spawn } from 'child_process';
const pw = createRequire(import.meta.url)('playwright');
const ROOT = process.env.ROOT || new URL('..', import.meta.url).pathname.replace(/\/$/, ''), H = +(process.env.PORT || 18770); const sleep = ms => new Promise(r => setTimeout(r, ms));
const server = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, env: { ...process.env, HTTP_PORT: H, HTTPS_PORT: H + 1, KARAOKE_CODE: 'qakeys', KARAOKE_HOST: '127.0.0.1', KTV_CLOUD: '0' }, stdio: 'ignore' });
const b = await pw.chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'], ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}) });
const tv = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
let ok = true; const check = (n, c, d) => { console.log(c ? 'PASS' : 'FAIL', n, c ? '' : (d || '')); if (!c) ok = false; }; const errs = []; tv.on('pageerror', e => errs.push(e.message));
const shot = async n => { if (process.env.SHOT) await tv.screenshot({ path: `${process.env.SHOT}/${n}.png` }); };
await tv.addInitScript(() => {
  localStorage.setItem('karaoke.engine', 'webaudio'); localStorage.setItem('karaoke.busyStallMs', '3000'); localStorage.removeItem('karaoke.keys');
  const A = window.AudioContext; window.AudioContext = class extends A { constructor(o) { super({ ...(o || {}), sampleRate: 44100 }); } };
});
await sleep(400);
await tv.goto(`http://127.0.0.1:${H}/tv/`); await tv.waitForFunction(() => window.KaraokeTVDebug && window.KaraokeKeys && KaraokeTVDebug.songs().length >= 2, null, { timeout: 60000 }); await sleep(800);
const ev = (f, a) => tv.evaluate(f, a);
// record lane presses/releases that keys.js sends through the bridge
await ev(() => { const I = window.KaraokeTVInput, p = I.press, r = I.release; window.__kp = []; I.press = l => { __kp.push('+' + l); return p(l); }; I.release = l => { __kp.push('-' + l); return r(l); }; });
const kp = () => ev(() => { const x = __kp.slice(); __kp.length = 0; return x; });

// ---- song select shortcuts ----
check('Controls button added to the bottom row', await ev(() => !!document.querySelector('#homeRow #keysBtn'))); await shot('keys-home');
await ev(() => KaraokeTVDebug.play('beat-normal')); await sleep(200);
let play = await ev(() => localStorage.getItem('karaoke.play'));
await tv.keyboard.press('x'); await sleep(200);
check('X cycles difficulty', (await ev(() => localStorage.getItem('karaoke.play'))) !== play, play);
await ev(() => KaraokeTVDebug.play('beat-normal')); await tv.keyboard.press('c'); await sleep(200);
check('C = next play style', !/^beat/.test(await ev(() => localStorage.getItem('karaoke.play'))));
await tv.keyboard.press('z'); await sleep(200);
check('Z = previous play style (back to Beat)', /^beat/.test(await ev(() => localStorage.getItem('karaoke.play'))));
await ev(() => document.getElementById('searchBtn').click()); await sleep(400);
await tv.keyboard.type('xz'); await sleep(200);
check('shortcuts stay off while typing in search', /^beat/.test(await ev(() => localStorage.getItem('karaoke.play'))) && (await ev(() => document.getElementById('searchInput').value)).includes('xz'));
await tv.keyboard.press('Escape'); await sleep(300); await tv.keyboard.press('Escape'); await sleep(300);

// ---- Beat, simple layout: arrows ----
const startBeat = async () => {
  await ev(() => { KaraokeTVDebug.play('beat-normal'); KaraokeTVDebug.select(0); }); await sleep(300); await ev(() => KaraokeTVDebug.start());
  await tv.waitForFunction(() => { const s = KaraokeTVDebug.state(); return s.screen === 'game' && s.t > 0.3 && KaraokeTVInput.playing(); }, null, { timeout: 15000 }); await sleep(900);   // past the app's start-of-song key guard
};
await startBeat(); await kp();
check('simple layout by default (4 lanes)', (await ev(() => KaraokeTVDebug.beat().input)) === 'remote');
await tv.keyboard.press('ArrowDown'); await tv.keyboard.press('ArrowRight'); await tv.keyboard.press('ArrowLeft'); await tv.keyboard.press('ArrowUp'); await sleep(100);
check('arrows hit kick, snare, hi-hat, crash', JSON.stringify(await kp()) === JSON.stringify(['+0', '-0', '+1', '-1', '+2', '-2', '+3', '-3']));
await tv.keyboard.press('k'); await sleep(50);
check('full-layout keys do nothing in the simple layout', (await kp()).length === 0);
await tv.keyboard.press('p'); await sleep(400);
check('P pauses', await ev(() => KaraokeTVDebug.paused()));
await sleep(300); await tv.keyboard.press('p'); await sleep(600);   // pause sets a 450 ms key guard (remote auto-repeat)
check('P resumes', !(await ev(() => KaraokeTVDebug.paused())));
await ev(() => KaraokeTVDebug.quit()); await sleep(600);

// ---- Controls panel ----
await ev(() => document.getElementById('keysBtn').click()); await sleep(200);
check('Controls panel opens', await ev(() => KaraokeKeys.isOpen() && !!document.querySelector('#keysPanel .kp-row.focused')));
await shot('keys-panel');
await tv.keyboard.press('Enter'); await sleep(100);   // first row = layout toggle
check('Enter on the layout row switches to full', await ev(() => KaraokeKeys.full()));
const focusRow = name => ev(n => { const rows = [...document.querySelectorAll('#keysPanel .kp-row')]; const r = rows.find(x => x.firstChild.textContent === n && x.closest('.kp-list')); return r ? (r.click(), true) : false; }, name);
await focusRow('Kick'); await sleep(100);   // first "Kick" row = full layout; a click starts capturing the new key
check('clicking a row waits for a key', await ev(() => !!document.querySelector('#keysPanel .kp-row.cap')));
await tv.keyboard.press('Enter'); await sleep(100);
check('Enter is refused as a binding (reserved)', /used for OK/.test(await ev(() => document.querySelector('#keysPanel .kp-msg').textContent)));
await tv.keyboard.press('Escape'); await sleep(100);
check('Esc cancels a pending rebind and keeps the key', (await ev(() => KaraokeKeys.config().map.f0)) === 75 && (await ev(() => KaraokeKeys.isOpen())));
await focusRow('Kick'); await sleep(100);
await tv.keyboard.press('l'); await sleep(100);
let c = await ev(() => KaraokeKeys.config());
check('rebind kick to L; snare loses L', c.map.f0 === 76 && c.map.f1 === null, JSON.stringify(c.map));
check('message names the cleared action', /removed from Snare/.test(await ev(() => document.querySelector('#keysPanel .kp-msg').textContent)));
check('saved to localStorage', JSON.parse(await ev(() => localStorage.getItem('karaoke.keys'))).map.f0 === 76);
await focusRow('Snare'); await sleep(100); await tv.keyboard.press('f'); await sleep(100);
check('rebind snare to F', (await ev(() => KaraokeKeys.config().map.f1)) === 70);
await shot('keys-panel-edited');
// controller-style navigation reaches the panel through app.js onKey (KaraokeKeys.key)
const before = await ev(() => document.querySelector('#keysPanel .kp-row.focused').textContent);
await ev(() => KaraokeTVDebug.key(40)); await sleep(100);
check('remote/controller ▼ moves the panel focus', (await ev(() => document.querySelector('#keysPanel .kp-row.focused').textContent)) !== before);
await ev(() => KaraokeTVDebug.key(10009)); await sleep(100);
check('Back closes the panel', !(await ev(() => KaraokeKeys.isOpen())));
check('still on song select after closing the panel', (await ev(() => KaraokeTVDebug.state().screen)) === 'home');

// ---- Beat, full layout with the edited keys, and a hold ----
await startBeat(); await kp();
check('full layout chosen from Controls (10 lanes, no controller)', (await ev(() => KaraokeTVDebug.beat().input)) === 'pad');
await tv.keyboard.press('l'); await tv.keyboard.press('f'); await tv.keyboard.press('w'); await tv.keyboard.press('o'); await sleep(50);
check('L = kick, F = snare, W = bass ↑, O = accent', JSON.stringify(await kp()) === JSON.stringify(['+0', '-0', '+1', '-1', '+4', '-4', '+9', '-9']));
await tv.keyboard.down('q'); await sleep(250);
check('holding Q presses the pad lane once (no repeats)', JSON.stringify(await kp()) === JSON.stringify(['+8']));
await tv.keyboard.up('q'); await sleep(50);
check('releasing Q releases the pad lane', JSON.stringify(await kp()) === JSON.stringify(['-8']));
await tv.keyboard.press('ArrowDown'); await sleep(50);
check('unbound arrows do nothing during play', (await kp()).length === 0 && !(await ev(() => KaraokeTVDebug.paused())));
check('player shown as Keyboard (no controller)', /Keyboard/.test(await ev(() => document.getElementById('hudPhone').textContent)), await ev(() => document.getElementById('hudPhone').textContent));
await shot('keys-full-highway');
await tv.keyboard.press('Escape'); await sleep(400);
check('Esc still pauses (fixed key)', await ev(() => KaraokeTVDebug.paused()));
await ev(() => KaraokeTVDebug.quit()); await sleep(600);

// ---- reset ----
await ev(() => KaraokeKeys.open()); await sleep(100);
await ev(() => [...document.querySelectorAll('#keysPanel .kp-btn')].find(x => /Reset/.test(x.textContent)).click()); await sleep(100);
c = await ev(() => KaraokeKeys.config());
check('Reset restores default keys and keeps the layout', c.map.f0 === 75 && c.map.f1 === 76 && c.layout === 'full');
await tv.mouse.click(40, 40); await sleep(100);
check('click outside the card closes the panel', !(await ev(() => KaraokeKeys.isOpen())));

check('no page errors', !errs.length, errs.join('|'));
console.log(ok ? 'ALL PASS' : 'FAILED'); server.kill(); await b.close(); process.exit(ok ? 0 : 1);
