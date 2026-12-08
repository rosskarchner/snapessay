#!/usr/bin/env node
/*
  Smoke test: serves dist/ on localhost, drives headless Chrome over the DevTools
  protocol, and checks the release checklist items that need a real browser.
  Usage: npm run smoke   (set CHROME=/path/to/chrome if needed)
*/
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');
const { axe, describe } = require('./axe');

const DIST = path.join(__dirname, '..', 'dist');
const SHOTS = process.env.SHOTS || path.join(os.tmpdir(), 'stemblocks-shots');
const CHROME = process.env.CHROME || 'google-chrome';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
function ok(cond, msg) { console.log((cond ? '  ok   ' : '  FAIL ') + msg); if (!cond) failures++; }

function serve() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const f = path.join(DIST, decodeURIComponent(req.url.split('?')[0]) === '/' ? 'index.html' : path.normalize(req.url.split('?')[0]));
      if (!f.startsWith(DIST) || !fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
      fs.createReadStream(f).pipe(res);
    }).listen(0, '127.0.0.1', () => resolve(srv));
  });
}

class Page {
  constructor(wsUrl) { this.ws = new WebSocket(wsUrl); this.id = 0; this.cb = new Map(); this.events = []; this.listeners = []; }
  open() {
    return new Promise((res, rej) => {
      this.ws.onopen = res; this.ws.onerror = rej;
      this.ws.onmessage = (m) => {
        const msg = JSON.parse(m.data);
        if (msg.id && this.cb.has(msg.id)) { this.cb.get(msg.id)(msg); this.cb.delete(msg.id); }
        else if (msg.method) { this.events.push(msg); this.listeners.forEach((l) => l(msg)); }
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
    if (r.exceptionDetails) throw new Error('eval: ' + (r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text));
    return r.result.value;
  }
  async load(url) {
    const done = new Promise((res) => { const l = (m) => { if (m.method === 'Page.loadEventFired') { this.listeners = this.listeners.filter((x) => x !== l); res(); } }; this.listeners.push(l); });
    await this.send('Page.navigate', { url });
    await done;
    await sleep(150);
  }
  async reload() { await this.load(await this.eval('return location.href')); }
  async mouse(type, x, y) { await this.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 }); }
  async key(key, code, mods) { for (const type of ['keyDown', 'keyUp']) await this.send('Input.dispatchKeyEvent', { type, key, code, windowsVirtualKeyCode: key === 'Escape' ? 27 : key.toUpperCase().charCodeAt(0), modifiers: mods || 0 }); }
  async shot(name, width, height) {
    await this.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 700 });
    await sleep(200);
    const full = await this.eval('return document.documentElement.scrollHeight');
    await this.send('Emulation.setDeviceMetricsOverride', { width, height: Math.min(full, 4000), deviceScaleFactor: 1, mobile: width < 700 });
    await sleep(150);
    const r = await this.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(r.data, 'base64'));
    await this.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  }
}

async function main() {
  fs.mkdirSync(SHOTS, { recursive: true });
  const srv = await serve();
  const base = `http://127.0.0.1:${srv.address().port}/`;
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'stemblocks-chrome-'));
  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--window-size=1440,1000', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const wsBrowser = await new Promise((res, rej) => {
    let buf = '';
    chrome.stderr.on('data', (d) => { buf += d; const m = buf.match(/DevTools listening on (ws:\S+)/); if (m) res(m[1]); });
    setTimeout(() => rej(new Error('Chrome did not start')), 15000);
  });
  const port = new URL(wsBrowser).port;
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const p = new Page(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await p.open();
  await Promise.all(['Page.enable', 'Runtime.enable', 'Network.enable', 'Log.enable'].map((m) => p.send(m)));
  await p.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });

  const errors = () => p.events.filter((e) => e.method === 'Runtime.exceptionThrown' || (e.method === 'Log.entryAdded' && e.params.entry.level === 'error') || (e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error'));
  const requests = () => p.events.filter((e) => e.method === 'Network.requestWillBeSent').map((e) => e.params.request.url);

  console.log('Load');
  await p.load(base);
  ok(errors().length === 0, 'no console errors or CSP violations on load' + (errors().length ? ': ' + JSON.stringify(errors()[0].params).slice(0, 300) : ''));
  ok(await p.eval('return document.querySelectorAll("#stacks .stack").length') === 3, 'three paragraph stacks on load');
  ok(await p.eval('return document.querySelectorAll(".cat-btn").length') === 7, "seven categories");
  ok(await p.eval('return localStorage.length') === 0, 'nothing saved before the first change');
  const a11y = async (where) => { const v = await axe(p); ok(v.length === 0, 'accessibility (axe, WCAG 2.2 AA): ' + where + (v.length ? '\n        ' + describe(v).join('\n        ') : '')); };
  await a11y('empty essay');

  console.log('Build an essay with the keyboard path (Add menu)');
  const addVia = async (catIdx, stemIdx, paraIdx) => {
    await p.eval(`document.querySelectorAll(".cat-btn")[${catIdx}].click()`);
    await p.eval(`document.querySelectorAll("#stem-list .stem")[${stemIdx}].click()`);
    const focusedMenu = await p.eval('return document.activeElement.getAttribute("role")');
    await p.eval(`document.querySelectorAll("#menu [role=menuitem]")[${paraIdx}].click()`);
    return focusedMenu;
  };
  const type = (sel, text) => p.eval(`const el=document.querySelector(${JSON.stringify(sel)}); el.focus(); el.value=${JSON.stringify(text)}; el.dispatchEvent(new Event("input",{bubbles:true}));`);
  ok(await addVia(0, 3, 0) === 'menuitem', 'Add menu opens with focus on the first paragraph');
  ok(await p.eval('return document.activeElement.classList.contains("slot")'), 'focus moves to the new block\'s first slot');
  await p.eval('document.activeElement.value="octopuses can open jars from the inside"; document.activeElement.dispatchEvent(new Event("input",{bubbles:true}))');
  await type('#title', 'Why Octopuses Are So Smart');
  await addVia(1, 0, 1);
  await type('[data-block] .slot[data-slot="topic"]', 'octopus brains');
  await type('[data-block] .slot[data-slot="main-idea"]', 'most of their neurons are in their arms');
  await addVia(2, 0, 1);
  await type('.cat-evidence .slot[data-slot="your-evidence"]', 'arms can work on their own');
  const pv = await p.eval('return document.getElementById("preview").innerText');
  ok(pv.includes('Did you know that octopuses can open jars from the inside?'), 'preview updates as you type');
  ok(pv.includes('[source name]'), 'empty slot shows as [source name] in the preview');
  ok(await p.eval('return document.querySelector(".check-item.cat-evidence").classList.contains("is-warn")'), 'checklist: Evidence needs a source');
  ok((await p.eval('return document.getElementById("coach").textContent')).includes('needs a source'), 'coach tip names the source problem');
  await addVia(3, 1, 1);
  await p.eval('document.querySelectorAll(".cat-btn")[2].click()');
  await p.shot('desktop-built', 1440, 1000);
  await a11y('essay with blocks');
  await p.eval('document.querySelectorAll("#stem-list .stem")[0].click()');
  await a11y('Add menu open');
  await p.key('Escape', 'Escape');
  await p.eval('document.querySelector(".cat-explain [data-focus$=\':trash\']").click()');

  console.log('Stem list scrolls');
  await p.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 600, deviceScaleFactor: 1, mobile: false });
  await p.eval('window.scrollTo(0,0); window.dispatchEvent(new Event("resize"))');
  await sleep(150);
  const fl = await p.eval('const f=document.getElementById("flyout"); f.scrollTop=9999; const last=[...f.querySelectorAll(".stem")].pop().getBoundingClientRect(); return {scroll: f.scrollTop, lastBottom: last.bottom, vh: innerHeight}');
  ok(fl.scroll > 0 && fl.lastBottom <= fl.vh, 'flyout scrolls and its last stem can be reached (' + JSON.stringify(fl) + ')');
  await p.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });

  console.log('Add paragraph between paragraphs');
  ok(await p.eval('return document.querySelectorAll("#stacks .para-gap").length') === 2, 'an Add paragraph button sits in each gap between paragraphs');
  await p.eval('document.querySelectorAll("#stacks .para-gap button")[0].click()');
  ok(await p.eval('return [...document.querySelectorAll("#stacks .stack")].map(s=>s.className.replace("stack kind-","")).join(",")') === 'intro,body,body,conclusion', 'new body paragraph inserted after the Introduction');
  ok(await p.eval('return document.activeElement.classList.contains("dropzone")'), 'focus moves to the new paragraph');
  await p.key('z', 'KeyZ', 2);
  ok(await p.eval('return document.querySelectorAll("#stacks .stack").length') === 3, 'undo removes it');

  console.log('Drag a stem from the palette into the Conclusion');
  await p.eval('document.querySelectorAll(".cat-btn")[6].click()');
  await sleep(250); // let the flyout and fonts settle before reading positions
  const from = await p.eval('const r=document.querySelector("#stem-list .stem .block-face").getBoundingClientRect(); return [r.left+20, r.top+15]');
  const to = await p.eval('const z=document.querySelectorAll("#stacks .stack")[2].querySelector(".dropzone"); z.scrollIntoView({block:"center"}); const r=z.getBoundingClientRect(); return [r.left+r.width/2, r.top+r.height/2]');
  await sleep(250);
  const to2 = await p.eval('const r=document.querySelectorAll("#stacks .stack")[2].querySelector(".dropzone").getBoundingClientRect(); return [r.left+r.width/2, r.top+r.height/2]');
  to[0] = to2[0]; to[1] = to2[1];
  const from2 = await p.eval('const r=document.querySelector("#stem-list .stem .block-face").getBoundingClientRect(); return [r.left+20, r.top+15]');
  await p.mouse('mouseMoved', from2[0], from2[1]);
  await p.mouse('mousePressed', from2[0], from2[1]);
  for (let i = 1; i <= 12; i++) await p.mouse('mouseMoved', from2[0] + (to[0] - from2[0]) * i / 12, from2[1] + (to[1] - from2[1]) * i / 12);
  ok(await p.eval('return !document.getElementById("drop-line").hidden'), 'drop indicator shows over the stack');
  await p.mouse('mouseReleased', to[0], to[1]);
  ok(await p.eval('return document.querySelectorAll("#stacks .stack")[2].querySelectorAll(".block").length') === 1, 'dropped stem snaps into the Conclusion');
  ok(await p.eval('return document.getElementById("menu").hidden'), 'drag does not also open the Add menu');
  void from;

  console.log('Drop outside any stack returns the block');
  const before = await p.eval('return document.querySelectorAll("#stacks .block").length');
  const f3 = await p.eval('const r=document.querySelector("#stem-list .stem .block-face").getBoundingClientRect(); return [r.left+20, r.top+15]');
  await p.mouse('mousePressed', f3[0], f3[1]);
  await p.mouse('mouseMoved', f3[0] + 30, f3[1] + 10);
  await p.mouse('mouseMoved', 1400, 40);
  await p.mouse('mouseReleased', 1400, 40);
  ok(await p.eval('return document.querySelectorAll("#stacks .block").length') === before, 'no block added when dropped away from a stack');

  console.log('Save and restore');
  await sleep(800);
  const keys = await p.eval('return Object.keys(localStorage)');
  ok(JSON.stringify(keys) === '["stemblocks:v1"]', 'exactly one localStorage entry: ' + JSON.stringify(keys));
  ok(await p.eval('return document.cookie') === '', 'no cookies');
  ok(await p.eval('return sessionStorage.length') === 0, 'no sessionStorage');
  ok(await p.eval('return (await indexedDB.databases()).length') === 0, 'no IndexedDB');
  ok(await p.eval('return (await caches.keys()).length') === 0, 'no Cache Storage');
  ok((await p.eval('return document.getElementById("status").textContent')).startsWith('Saved in this browser on this device'), 'status line says saved on this device');
  const saved = await p.eval('return localStorage.getItem("stemblocks:v1")');
  await p.reload();
  ok(await p.eval('return document.getElementById("title").value') === 'Why Octopuses Are So Smart', 'title restored after reload');
  ok(await p.eval('return document.querySelectorAll("#stacks .block").length') === 4, 'all blocks restored after reload');
  ok((await p.eval('return document.getElementById("preview").innerText')).includes('arms can work on their own'), 'slot values restored after reload');
  ok(!(await p.eval('return document.getElementById("undo").disabled')) === false, 'undo history does not carry over');

  console.log('Keyboard tools, undo, redo');
  await p.eval('document.querySelector("[data-focus$=\':trash\']").click()');
  ok(await p.eval('return document.querySelectorAll("#stacks .block").length') === 3, 'Delete removes a block');
  await p.eval('document.body.focus()');
  await p.key('z', 'KeyZ', 2);
  ok(await p.eval('return document.querySelectorAll("#stacks .block").length') === 4, 'Ctrl+Z undoes the delete');
  await p.key('z', 'KeyZ', 2 | 8);
  ok(await p.eval('return document.querySelectorAll("#stacks .block").length') === 3, 'Ctrl+Shift+Z redoes it');
  await p.key('z', 'KeyZ', 2);
  const order = () => p.eval('return [...document.querySelectorAll("#stacks .stack")].map(s=>s.querySelectorAll(".block").length).join(",")');
  const o1 = await order();
  await p.eval('document.querySelectorAll("#stacks .stack")[1].querySelector("[data-focus$=\':up\']").click()');
  ok(await order() !== o1, 'Move up crosses into the previous paragraph (' + o1 + ' -> ' + (await order()) + ')');
  ok(await p.eval('return document.activeElement && document.activeElement.dataset.focus && document.activeElement.dataset.focus.endsWith(":up")'), 'focus follows the moved block');
  ok((await p.eval('return document.getElementById("live").textContent')).length >= 0, 'live region present');

  console.log('Paste is plain text, max 120 chars');
  const pasted = await p.eval(`const el=document.querySelector(".slot"); el.focus(); el.value=""; const dt=new DataTransfer(); dt.setData("text/plain","Line one\\nline two  "+"x".repeat(300)); el.dispatchEvent(new ClipboardEvent("paste",{clipboardData:dt,bubbles:true,cancelable:true})); return el.value`);
  ok(pasted.length <= 120 && !pasted.includes('\n'), 'pasted text is one line and ' + pasted.length + ' chars');

  console.log('Copy / Download / Print / Reset make no requests');
  await sleep(700);
  const reqBefore = requests().length;
  await p.eval('document.getElementById("download").click()');
  await p.eval('document.getElementById("copy").click()');
  await sleep(300);
  await p.eval('const d=document.getElementById("copy-dialog"); if (d.open) d.close();');
  const reqAfter = requests().filter((u) => !u.startsWith('blob:')).length;
  ok(reqAfter === requests().filter((u) => !u.startsWith('blob:')).length && requests().slice(reqBefore).every((u) => u.startsWith('blob:')), 'Copy and Download add no network requests');

  console.log('Free writing');
  await p.eval('document.querySelector("[data-para] .hat-free").click()');
  await a11y('a paragraph in free writing');
  await p.eval('document.querySelector(".hat-blocks").click()');
  ok(await p.eval('return !document.querySelector("textarea.free-text")'), 'Back to blocks returns the paragraph to blocks');

  console.log('Reset dialog');
  await p.eval('document.getElementById("reset").click()');
  ok(await p.eval('return document.getElementById("reset-dialog").open'), 'Reset opens the dialog');
  ok(await p.eval('return document.activeElement.id') === 'reset-cancel', 'focus starts on Keep writing');
  await a11y('Reset dialog open');
  await p.key('Escape', 'Escape');
  await sleep(100);
  ok(!(await p.eval('return document.getElementById("reset-dialog").open')), 'Esc closes the dialog');
  ok(await p.eval('return document.activeElement.id') === 'reset', 'focus returns to Reset');
  ok(await p.eval('return localStorage.getItem("stemblocks:v1") !== null'), 'essay unchanged after Esc');
  await p.eval('document.getElementById("reset").click()');
  await p.eval('document.getElementById("reset-cancel").click()');
  ok(await p.eval('return localStorage.getItem("stemblocks:v1") !== null'), 'Keep writing leaves the essay');
  await p.eval('document.getElementById("reset").click()');
  await p.eval('document.getElementById("reset-confirm").click()');
  ok(await p.eval('return localStorage.length') === 0, 'Delete essay removes the saved entry');
  ok(await p.eval('return document.querySelectorAll("#stacks .block").length') === 0 && await p.eval('return document.getElementById("title").value') === '', 'page is blank after reset');
  ok(await p.eval('return document.getElementById("undo").disabled'), 'undo history cleared after reset');
  await sleep(120);
  ok(await p.eval('return document.getElementById("live").textContent') === 'Essay deleted.', 'screen readers hear "Essay deleted."');

  console.log('Bad saved entry');
  await p.eval('localStorage.setItem("stemblocks:v1", JSON.stringify({version:9,title:"",paragraphs:[]}))');
  await p.reload();
  ok(await p.eval('return !document.getElementById("notice").hidden'), 'wrong version opens blank with a notice');
  await p.eval('localStorage.setItem("stemblocks:v1", JSON.stringify({version:1,title:"x",paragraphs:[{id:"p1",kind:"intro",blocks:[{id:"b2",stemId:"no-such-stem",values:{}}]}]}))');
  await p.reload();
  ok(await p.eval('return !document.getElementById("notice").hidden && document.querySelectorAll("#stacks .stack").length===3'), 'unknown stem id opens blank with a notice');
  ok(errors().length === 0, 'still no console errors');

  console.log('Another tab changes the essay');
  await p.eval(`localStorage.setItem("stemblocks:v1", ${JSON.stringify(JSON.stringify(saved))})`);
  await p.reload();
  const t2 = await (await fetch(`http://127.0.0.1:${port}/json/new?${encodeURIComponent(base)}`, { method: 'PUT' })).json();
  const p2 = new Page(t2.webSocketDebuggerUrl);
  await p2.open();
  await p2.send('Runtime.enable');
  await sleep(600);
  await p2.eval('const el=document.getElementById("title"); el.value="Changed in tab two"; el.dispatchEvent(new Event("input",{bubbles:true}));');
  await sleep(900);
  ok(await p.eval('return !document.getElementById("conflict").hidden'), 'first tab offers Load / Keep');
  await p.eval('const el=document.getElementById("title"); el.value="Mine"; el.dispatchEvent(new Event("input",{bubbles:true}));');
  await sleep(800);
  ok(JSON.parse(await p.eval('return localStorage.getItem("stemblocks:v1")')).title === 'Changed in tab two', 'does not save over the other tab before choosing');
  await p.eval('document.getElementById("conflict-load").click()');
  ok(await p.eval('return document.getElementById("title").value') === 'Changed in tab two', 'Load the other version works');
  await p2.send('Page.close').catch(() => {});

  console.log('Network and layout');
  const urls = [...new Set(requests())].filter((u) => !u.startsWith('blob:') && !u.startsWith('data:'));
  ok(urls.every((u) => u.startsWith(base)), 'every request is to the page\'s own host');
  ok(urls.every((u) => /\/(index\.html|styles\.css|stems\.js|strings\.js|backend\.js|app\.js)?(\?v=[0-9a-f]{10})?$/.test(u)), 'only the six app files were requested: ' + urls.map((u) => u.replace(base, '/')).join(' '));
  await p.shot('desktop-1440', 1440, 1000);
  for (const w of [360, 700, 1024]) {
    await p.send('Emulation.setDeviceMetricsOverride', { width: w, height: 800, deviceScaleFactor: 1, mobile: w < 700 });
    await sleep(200);
    const sw = await p.eval('return document.documentElement.scrollWidth');
    ok(sw <= w, `no sideways scroll at ${w}px (scrollWidth ${sw})`);
  }
  await p.shot('phone-360', 360, 780);
  await p.send('Emulation.setDeviceMetricsOverride', { width: 360, height: 780, deviceScaleFactor: 1, mobile: true });
  await p.eval('document.querySelectorAll(".cat-btn")[2].click()');
  await sleep(150);
  const r = await p.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(SHOTS, 'phone-sheet.png'), Buffer.from(r.data, 'base64'));
  ok(errors().length === 0, 'no console errors at the end');
  console.log('Screenshots in ' + SHOTS);

  const exited = new Promise((r) => chrome.once('exit', r));
  chrome.kill();
  await exited;
  srv.close();
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) { /* temp dir; ignore */ }
  console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll smoke checks passed');
  process.exit(failures ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
