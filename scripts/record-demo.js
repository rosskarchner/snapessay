#!/usr/bin/env node
/*
  Records the demo video: drives headless Chrome through the live app's Try-it
  editor (or the URL given as the first argument), captures frames with captions and a visible
  cursor, and encodes them with ffmpeg.
  Usage: node scripts/record-demo.js [url] [out.mp4]
  Needs Node 22+, Chrome (CHROME=/path/to/chrome) and ffmpeg.
*/
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, execFileSync } = require('child_process');

const URL_ = process.argv[2] || 'https://wordblocks.karchner.com/#/try';
const OUT = path.resolve(process.argv[3] || 'docs/demo.mp4');
const CHROME = process.env.CHROME || 'google-chrome';
const FRAMES = fs.mkdtempSync(path.join(process.env.FRAMES_DIR || os.tmpdir(), 'demo-frames-'));
const W = 1280, H = 800;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class Page {
  constructor(ws) { this.ws = new WebSocket(ws); this.id = 0; this.cb = new Map(); this.listeners = []; }
  open() {
    return new Promise((res, rej) => {
      this.ws.onopen = res; this.ws.onerror = rej;
      this.ws.onmessage = (m) => {
        const msg = JSON.parse(m.data);
        if (msg.id && this.cb.has(msg.id)) { this.cb.get(msg.id)(msg); this.cb.delete(msg.id); }
        else if (msg.method) this.listeners.forEach((l) => l(msg));
      };
    });
  }
  send(method, params) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params: params || {} }));
    return new Promise((res, rej) => this.cb.set(id, (m) => (m.error ? rej(new Error(method + ': ' + m.error.message)) : res(m.result))));
  }
  async eval(expr) {
    const r = await this.send('Runtime.evaluate', { expression: `(async()=>{${expr}})()`, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.exceptionDetails) throw new Error('eval: ' + (r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text) + '\n' + expr);
    return r.result.value;
  }
  async load(url) {
    const done = new Promise((res) => { const l = (m) => { if (m.method === 'Page.loadEventFired') { this.listeners = this.listeners.filter((x) => x !== l); res(); } }; this.listeners.push(l); });
    await this.send('Page.navigate', { url });
    await done;
    await sleep(300);
  }
}

// ---- frame list -------------------------------------------------------------
const frames = [];
let p;
async function snap(seconds) {
  const r = await p.send('Page.captureScreenshot', { format: 'jpeg', quality: 92 });
  const f = path.join(FRAMES, String(frames.length).padStart(5, '0') + '.jpg');
  fs.writeFileSync(f, Buffer.from(r.data, 'base64'));
  frames.push({ f, d: seconds });
}
const total = () => frames.reduce((a, x) => a + x.d, 0);

// ---- overlays (set through the CSSOM, which the page's CSP allows) ----------
const OVERLAY_JS = `
window.__demo = window.__demo || (() => {
  const mk = (css) => { const d = document.createElement('div'); Object.assign(d.style, css); document.body.appendChild(d); return d; };
  const cap = mk({ position:'fixed', left:'50%', bottom:'28px', transform:'translateX(-50%)', maxWidth:'1000px', padding:'14px 26px',
    background:'rgba(17,24,39,.92)', color:'#fff', font:'600 24px/1.35 system-ui, sans-serif', borderRadius:'14px', zIndex:2147483646,
    textAlign:'center', boxShadow:'0 8px 30px rgba(0,0,0,.3)', pointerEvents:'none', display:'none' });
  const cur = mk({ position:'fixed', left:'640px', top:'400px', width:'22px', height:'22px', marginLeft:'-11px', marginTop:'-11px',
    borderRadius:'50%', background:'rgba(240,162,60,.55)', border:'3px solid #c2410c', zIndex:2147483647, pointerEvents:'none' });
  const card = mk({ position:'fixed', inset:'0', background:'linear-gradient(135deg,#0b3b8c,#0b7568)', color:'#fff', zIndex:2147483645,
    display:'none', flexDirection:'column', alignItems:'center', justifyContent:'center', textAlign:'center', font:'400 26px/1.5 system-ui, sans-serif', padding:'60px' });
  return {
    caption(t) { cap.style.display = t ? 'block' : 'none'; cap.textContent = t || ''; },
    cursor(x, y) { cur.style.left = x + 'px'; cur.style.top = y + 'px'; },
    cursorShow(on) { cur.style.display = on ? 'block' : 'none'; },
    card(lines) {
      card.replaceChildren();
      if (!lines) { card.style.display = 'none'; return; }
      lines.forEach(([txt, size, weight, gap]) => { const e = document.createElement('div'); e.textContent = txt;
        Object.assign(e.style, { fontSize: size + 'px', fontWeight: weight || 400, marginTop: (gap || 10) + 'px', maxWidth: '1050px' }); card.appendChild(e); });
      card.style.display = 'flex';
    }
  };
})();`;
const demo = (call) => p.eval(OVERLAY_JS + `window.__demo.${call};`);
const caption = (t) => demo(`caption(${JSON.stringify(t)})`);
const card = (lines) => demo(`card(${JSON.stringify(lines)})`);

let cx = 640, cy = 400;
async function moveTo(sel, idx = 0) {
  const pt = await p.eval(`const el=document.querySelectorAll(${JSON.stringify(sel)})[${idx}]; el.scrollIntoView({block:'nearest'}); const r=el.getBoundingClientRect(); return [r.left+Math.min(r.width/2,60), r.top+r.height/2]`);
  const steps = 7;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps, e = t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    await demo(`cursor(${cx + (pt[0] - cx) * e}, ${cy + (pt[1] - cy) * e})`);
    await snap(0.045);
  }
  cx = pt[0]; cy = pt[1];
}
async function click(sel, idx = 0, hold = 0.35) {
  await moveTo(sel, idx);
  await p.eval(`document.querySelectorAll(${JSON.stringify(sel)})[${idx}].click()`);
  await sleep(120);
  await snap(hold);
}
async function typeInto(expr, text) {
  // expr: JS expression for the input element
  await p.eval(`const el=${expr}; el.focus(); el.value='';`);
  for (let i = 1; i <= text.length; i += 2) {
    await p.eval(`const el=${expr}; el.value=${JSON.stringify(text.slice(0, i))}; el.dispatchEvent(new Event('input',{bubbles:true}));`);
    await snap(0.06);
  }
  await p.eval(`const el=${expr}; el.value=${JSON.stringify(text)}; el.dispatchEvent(new Event('input',{bubbles:true}));`);
  await sleep(60);
  await snap(0.3);
}
// Add a stem through the palette: category button, stem, then the paragraph in the Add menu.
async function addStem(cat, stem, para, values) {
  await click('.cat-btn', cat, 0.4);
  await click('#stem-list .stem', stem, 0.6);
  await click('#menu [role=menuitem]', para, 0.3);
  await p.eval(`window.__blk=document.activeElement.closest('.block');`);
  const n = await p.eval('return window.__blk.querySelectorAll(".slot").length');
  for (let i = 0; i < Math.min(n, values.length); i++) {
    if (values[i] == null) continue;
    await moveTo('.block .slot', await p.eval(`return [...document.querySelectorAll('.block .slot')].indexOf(window.__blk.querySelectorAll('.slot')[${i}])`));
    await typeInto(`window.__blk.querySelectorAll('.slot')[${i}]`, values[i]);
  }
}

// libx264 if this ffmpeg has it, else OpenH264 (Fedora's default ffmpeg).
function encoderArgs() {
  const enc = execFileSync('ffmpeg', ['-hide_banner', '-encoders'], { encoding: 'utf8' });
  return /\blibx264\b/.test(enc) ? ['-c:v', 'libx264', '-crf', '23', '-preset', 'slow'] : ['-c:v', 'libopenh264', '-b:v', '2500k'];
}

async function main() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'demo-chrome-'));
  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run',
    '--no-default-browser-check', '--disable-extensions', '--hide-scrollbars', `--window-size=${W},${H}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const wsBrowser = await new Promise((res, rej) => {
    let buf = '';
    chrome.stderr.on('data', (d) => { buf += d; const m = buf.match(/DevTools listening on (ws:\S+)/); if (m) res(m[1]); });
    setTimeout(() => rej(new Error('Chrome did not start')), 15000);
  });
  const port = new URL(wsBrowser).port;
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  p = new Page(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await p.open();
  await Promise.all(['Page.enable', 'Runtime.enable', 'Network.enable'].map((m) => p.send(m)));
  await p.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });

  let requestsAfterLoad = [];
  let loaded = false;
  p.listeners.push((m) => {
    if (m.method === 'Network.requestWillBeSent' && loaded) {
      const u = m.params.request.url;
      if (!u.startsWith('data:') && !u.startsWith('blob:')) requestsAfterLoad.push(u);
    }
  });

  await p.load(URL_);
  await p.eval('localStorage.removeItem("stemblocks:v1")');
  await p.load(URL_);
  loaded = true;

  // 1. Title card
  await card([['Stem Blocks', 64, 800, 0], ['Sentence stems that snap together into an essay', 32, 500, 8],
    ['For students in grades 6–8 · try it with no account; teachers can add assignments', 24, 400, 36], [new URL(URL_).host, 22, 600, 28]]);
  await demo('cursorShow(false)');
  await snap(4.5);
  await card(null);
  await demo('cursorShow(true)');

  // 2. The blank page
  await caption('A blank page stops a lot of young writers. Stem Blocks starts them with sentence stems instead.');
  await snap(4);

  // 3. Title
  await caption('Give the essay a title…');
  await moveTo('#title');
  await typeInto('document.getElementById("title")', 'Why Octopuses Are So Smart');

  // 4. Introduction
  await caption('…pick a stem from the palette, and snap it into a paragraph.');
  await addStem(0, 3, 0, ['octopuses can open jars from the inside']);
  await caption('Fill in the blanks. The live preview on the right turns blocks into real sentences.');
  await addStem(0, 5, 0, ['why octopuses are one of the smartest animals on Earth']);
  await snap(1.5);

  // 5. Body
  await caption('Body paragraph: a main idea…');
  await addStem(1, 0, 1, ['octopus brains', 'most of their neurons are in their arms']);
  await caption('…then evidence. The checklist notices when evidence is missing a source.');
  await addStem(2, 0, 1, [null, 'each arm can taste and touch things on its own']);
  await p.eval('document.querySelector(".check-item.cat-evidence")?.scrollIntoView({block:"nearest"})');
  await snap(3);
  await caption('Add the source, and the checklist is satisfied.');
  await moveTo('.block .slot', await p.eval(`return [...document.querySelectorAll('.block .slot')].indexOf(window.__blk.querySelectorAll('.slot')[0])`));
  await typeInto(`window.__blk.querySelectorAll('.slot')[0]`, 'National Geographic Kids');
  await snap(1.5);
  await caption('Explain why the evidence matters…');
  await addStem(3, 0, 1, ['an octopus can solve problems with its arms while its brain does something else']);

  // 6. Conclusion
  await caption('…and wrap it up in the conclusion.');
  await addStem(6, 0, 2, ['octopuses are smart in ways that are very different from people', 'they think with their whole bodies']);
  await snap(1);

  // 7. Preview
  await caption('The preview fixes capitalization and punctuation, counts words, and checks off each part of the essay.');
  await p.eval('document.getElementById("preview").scrollIntoView({block:"start"})');
  await demo('cursorShow(false)');
  await snap(5);
  await demo('cursorShow(true)');

  // 8. Reload keeps the essay
  await caption('Close the tab and come back later…');
  await snap(2.5);
  await sleep(900); // let autosave run
  await p.load(URL_);
  await caption('…the essay is still there, saved in this browser only.');
  await snap(4);

  // 9. Privacy proof
  const keys = await p.eval('return Object.keys(localStorage)');
  const cookies = await p.eval('return document.cookie');
  const own = (u) => u.startsWith(new URL(URL_).origin) && /\/(index\.html|styles\.css|stems\.js|strings\.js|app\.js|backend\.js|views\.js)?$/.test(new URL(u).pathname);
  const reqs = requestsAfterLoad.filter((u) => !own(u) && !/\.backend\.amplify\.app\/(.*\/)?get-session/.test(u));
  const sessionChecks = requestsAfterLoad.filter((u) => /\.backend\.amplify\.app\/(.*\/)?get-session/.test(u)).length;
  await caption('');
  await demo('cursorShow(false)');
  await card([['In Try it, what leaves the device?', 48, 800, 0],
    [`Requests other than the app's own files${sessionChecks ? ' and its sign-in check' : ''}: ${reqs.length}`, 28, 500, 34],
    [`Saved data: ${keys.length} key in this browser (${keys.join(', ')})`, 28, 500, 10],
    [`Cookies: ${cookies ? cookies.split(';').length : 'none'} · Analytics: none`, 28, 500, 10],
    ['The Content-Security-Policy allows one destination, the app\'s own backend, and the build fails if other code adds a network call.', 22, 400, 34],
    ['Essays written with an account are stored in that backend, behind row level security.', 22, 400, 8]]);
  await snap(8);
  await card(null);
  await demo('cursorShow(true)');

  // 10. Reset
  await caption('On a shared Chromebook, Reset deletes the essay from this browser, after asking first.');
  await click('#reset', 0, 3.5);
  await click('#reset-cancel', 0, 1);

  // 11. Small screens
  await caption('It works on Chromebooks, tablets, and phones.');
  await p.send('Emulation.setDeviceMetricsOverride', { width: 400, height: H, deviceScaleFactor: 1, mobile: true });
  await sleep(300);
  await demo('cursorShow(false)');
  await snap(3);
  await p.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  await sleep(300);

  // 12. End card
  await caption('');
  await card([['Built on AWS Amplify Gen 3', 46, 800, 0],
    ['Static site + managed Postgres and sign-in, deployed with aws amplifygen3 deploy', 26, 500, 24],
    ['Every deploy runs the unit tests and a privacy build check that fails on any network call', 26, 500, 10],
    ['Custom domain + certificate set up automatically through Route 53', 26, 500, 10],
    ['Cost to run: free Basic plan + $0.50/month for the hosted zone', 26, 500, 10],
    [new URL(URL_).host + '  ·  github.com/rosskarchner/wordblocks', 26, 700, 40]]);
  await snap(7);

  chrome.kill();
  fs.rmSync(profile, { recursive: true, force: true });

  // Encode
  const list = frames.map((x) => `file '${x.f}'\nduration ${x.d.toFixed(3)}`).join('\n') + `\nfile '${frames[frames.length - 1].f}'\n`;
  fs.writeFileSync(path.join(FRAMES, 'list.txt'), list);
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(FRAMES, 'list.txt'),
    '-vf', `scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:color=white,fps=30,format=yuv420p`,
    ...encoderArgs(), '-movflags', '+faststart', OUT], { stdio: 'inherit' });
  fs.rmSync(FRAMES, { recursive: true, force: true });
  console.log(`Wrote ${OUT} (${total().toFixed(1)} s, ${frames.length} frames; requests after load other than app files: ${reqs.length})`);
}

main().catch((e) => { console.error(e); process.exit(1); });
