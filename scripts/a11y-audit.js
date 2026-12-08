#!/usr/bin/env node
/*
  Accessibility audit: what a screen-reader or keyboard user gets.
    1. axe-core on every public screen and state (menus, dialogs, free text, phone width)
    2. Headings and landmarks of each screen (how screen-reader users jump around)
    3. Tab order: every stop, with the role and name a screen reader announces
    4. Writing with the keyboard only, logging every live announcement
       (including while typing in a blank, one character at a time)

  Usage: node scripts/a11y-audit.js [url] [out.json]
    url defaults to a local server for dist/ (no backend: Try it and the sample
    class only). Pass the preview URL to include the welcome and sign-in screens.
  Needs Chrome (CHROME=/path/to/chrome). Creates no accounts and saves nothing.
*/
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');
const { axe } = require('../test/axe');

const CHROME = process.env.CHROME || 'google-chrome';
const DIST = path.join(__dirname, '..', 'dist');
const OUT = process.argv[3] || path.join(os.tmpdir(), 'stemblocks-a11y.json');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function serve() {
  return new Promise((res) => {
    const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript' };
    const srv = http.createServer((q, r) => {
      let f = path.join(DIST, decodeURIComponent(q.url.split('?')[0]));
      if (f.endsWith(path.sep)) f = path.join(f, 'index.html');
      fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': types[path.extname(f)] || 'text/plain' }); r.end(d); });
    }).listen(0, '127.0.0.1', () => res(srv));
  });
}

class Page {
  constructor(ws) { this.ws = new WebSocket(ws); this.id = 0; this.cb = new Map(); this.listeners = []; }
  open() {
    return new Promise((res, rej) => {
      this.ws.onopen = res; this.ws.onerror = rej;
      this.ws.onmessage = (m) => {
        const msg = JSON.parse(m.data);
        if (msg.id && this.cb.has(msg.id)) { this.cb.get(msg.id)(msg); this.cb.delete(msg.id); } else if (msg.method) this.listeners.forEach((l) => l(msg));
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
    if (r.exceptionDetails) throw new Error('eval: ' + (r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text) + '\n  in: ' + expr.slice(0, 160));
    return r.result.value;
  }
  // Navigate; a URL that differs only after "#" stays on the page (no load event).
  async load(url) {
    const done = new Promise((res) => { const l = (m) => { if (m.method === 'Page.loadEventFired' || m.method === 'Page.navigatedWithinDocument') { this.listeners = this.listeners.filter((x) => x !== l); res(); } }; this.listeners.push(l); });
    await this.send('Page.navigate', { url });
    await done;
    await sleep(600);
  }
  async reload() {
    const done = new Promise((res) => { const l = (m) => { if (m.method === 'Page.loadEventFired') { this.listeners = this.listeners.filter((x) => x !== l); res(); } }; this.listeners.push(l); });
    await this.send('Page.reload');
    await done;
    await sleep(600);
  }
  async hash(h) { await this.eval(`location.hash = ${JSON.stringify(h)}`); await sleep(500); }
  async key(name) {
    const K = { Tab: [9, ''], Enter: [13, '\r'], Escape: [27, ''], ArrowDown: [40, ''], ArrowUp: [38, ''], Space: [32, ' '] }[name];
    const key = name === 'Space' ? ' ' : name;
    await this.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code: name, windowsVirtualKeyCode: K[0], text: K[1] || undefined });
    await this.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code: name, windowsVirtualKeyCode: K[0] });
    await sleep(60);
  }
  async ctrl(letter, shift) {
    const code = 'Key' + letter.toUpperCase();
    const modifiers = 2 | (shift ? 8 : 0);
    await this.send('Input.dispatchKeyEvent', { type: 'keyDown', key: letter, code, windowsVirtualKeyCode: letter.toUpperCase().charCodeAt(0), modifiers });
    await this.send('Input.dispatchKeyEvent', { type: 'keyUp', key: letter, code, windowsVirtualKeyCode: letter.toUpperCase().charCodeAt(0), modifiers });
    await sleep(120);
  }
  // What a screen reader would say for the focused element: role and accessible name.
  async focused() {
    const r = await this.send('Runtime.evaluate', { expression: 'document.activeElement' });
    if (!r.result.objectId) return null;
    const d = await this.send('DOM.describeNode', { objectId: r.result.objectId });
    const ax = await this.send('Accessibility.getPartialAXTree', { backendNodeId: d.node.backendNodeId, fetchRelatives: false });
    const n = ax.nodes.find((x) => !x.ignored) || ax.nodes[0];
    const prop = (k) => { const p = (n.properties || []).find((x) => x.name === k); return p ? p.value.value : undefined; };
    const where = await this.eval(`const e = document.activeElement; const reg = e.closest('[aria-label], section, nav, aside, main, header, dialog'); return (e.id ? '#' + e.id : e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\\s+/)[0] : '')) + (reg && reg !== e ? ' in ' + (reg.id ? '#' + reg.id : reg.tagName.toLowerCase()) : '')`);
    return { role: n.role && n.role.value, name: (n.name && n.name.value) || '', description: (n.description && n.description.value) || '', value: n.value && n.value.value, expanded: prop('expanded'), where };
  }
}

// Live-region log: every change to an aria-live, status, alert or log region.
const LIVE_LOGGER = `
  if (!window.__live) {
    window.__live = [];
    const seen = new WeakSet();
    const t0 = performance.now();
    const watch = () => document.querySelectorAll('[aria-live], [role=status], [role=alert], [role=log]').forEach((el) => {
      if (seen.has(el)) return;
      seen.add(el);
      new MutationObserver(() => {
        const text = el.textContent.replace(/\\s+/g, ' ').trim();
        if (text) window.__live.push({ t: Math.round(performance.now() - t0), region: el.id || el.className || el.tagName, text });
      }).observe(el, { childList: true, subtree: true, characterData: true });
    });
    watch();
    new MutationObserver(watch).observe(document.body, { childList: true, subtree: true });
  }`;

async function outline(p) {
  return p.eval(`
    const vis = (e) => !!(e.offsetParent || e.getClientRects().length) && !e.closest('[hidden], [inert]');
    const headings = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6,[role=heading]')].filter(vis).map((h) => h.tagName + ' ' + h.textContent.replace(/\\s+/g, ' ').trim());
    const lm = [...document.querySelectorAll('header, nav, main, aside, footer, form[aria-label], section[aria-label], section[aria-labelledby], [role=banner], [role=navigation], [role=main], [role=complementary], [role=region], [role=search], [role=dialog]')]
      .filter(vis).map((e) => (e.getAttribute('role') || e.tagName.toLowerCase()) + ': ' + (e.getAttribute('aria-label') || (e.getAttribute('aria-labelledby') && (document.getElementById(e.getAttribute('aria-labelledby')) || {}).textContent) || e.id || '').toString().replace(/\\s+/g, ' ').trim());
    return { headings, landmarks: lm };`);
}

async function tabWalk(p, max) {
  await p.eval('document.activeElement && document.activeElement.blur(); window.scrollTo(0, 0); document.body.focus()');
  const stops = [];
  const seen = new Set();
  for (let i = 0; i < max; i++) {
    await p.key('Tab');
    const f = await p.focused();
    if (!f) break;
    const k = f.where + '|' + f.name;
    if (seen.has(k) && stops.length > 3 && k === [...seen][0]) break; // wrapped around
    seen.add(k);
    stops.push(f);
  }
  return stops;
}

async function main() {
  let srv = null;
  let base = process.argv[2];
  if (!base) { srv = await serve(); base = `http://127.0.0.1:${srv.address().port}/`; }
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'stemblocks-a11y-'));
  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile, '--window-size=1280,900', '--no-first-run', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const wsUrl = await new Promise((res, rej) => {
    chrome.stderr.on('data', (d) => { const m = /ws:\/\/\S+/.exec(String(d)); if (m) res(m[0]); });
    setTimeout(() => rej(new Error('Chrome did not start')), 20000);
  });
  const targets = await (await fetch(`http://127.0.0.1:${new URL(wsUrl).port}/json`)).json();
  const p = new Page(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await p.open();
  for (const d of ['Page', 'Runtime', 'DOM', 'Accessibility']) await p.send(d + '.enable');
  await p.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });

  const report = { base, when: new Date().toISOString(), screens: [], tabOrder: {}, keyboard: {} };
  const shot = async (name, prep) => {
    if (prep) await prep();
    await sleep(250);
    const violations = await axe(p);
    report.screens.push({ name, violations, outline: await outline(p) });
    console.log(`  ${violations.length ? violations.length + ' issue(s)' : 'clean'}  ${name}`);
  };
  const addVia = async (catIdx, stemIdx, paraIdx) => {
    await p.eval(`document.querySelectorAll(".cat-btn")[${catIdx}].click()`);
    await p.eval(`document.querySelectorAll("#stem-list .stem")[${stemIdx}].click()`);
    await p.eval(`document.querySelectorAll("#menu [role=menuitem]")[${paraIdx}].click()`);
  };
  const fill = (text) => p.eval(`const e = document.activeElement; e.value = ${JSON.stringify(text)}; e.dispatchEvent(new Event("input", { bubbles: true }))`);

  console.log('axe-core on each screen (' + base + ')');
  await p.load(base);
  await p.eval('localStorage.clear()');
  const hasBackend = await p.eval('return !!(window.SB && SB.cloud && SB.cloud.available)');
  if (hasBackend) {
    await p.load(base + '#/');
    await shot('Welcome');
    await p.hash('#/signin'); await shot('Sign in');
    await p.hash('#/signup'); await shot('Sign up');
    await p.eval('const f = document.querySelector("form"); f && f.requestSubmit && f.requestSubmit()');
    await shot('Sign up, submitted empty (errors showing)');
  }
  await p.load(base + '#/try');
  await p.reload();
  await shot('Try it: empty essay');
  await addVia(0, 3, 0); await fill('octopuses can open jars from the inside');
  await addVia(1, 0, 1);
  await addVia(2, 0, 1); await fill('');
  await addVia(6, 0, 2); await fill('octopuses are smarter than they look');
  await shot('Try it: essay with blocks and an empty blank');
  await shot('Try it: Add menu open', () => p.eval('document.querySelectorAll(".cat-btn")[1].click(); document.querySelectorAll("#stem-list .stem")[1].click()'));
  await p.key('Escape');
  await shot('Try it: Reset dialog open', () => p.eval('document.getElementById("reset").click()'));
  await p.eval('document.getElementById("reset-cancel").click()');
  await shot('Try it: a paragraph in free writing', () => p.eval('document.querySelector("[data-para] .hat-free").click()'));
  await p.send('Emulation.setDeviceMetricsOverride', { width: 400, height: 800, deviceScaleFactor: 1, mobile: true });
  await shot('Try it: phone width (400px)');
  await p.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  await p.hash('#/demo'); await shot('Sample class: roster');
  await p.hash('#/demo/student-1'); await shot('Sample class: teacher reads an essay');
  await shot('Sample class: Send back dialog open', () => p.eval('document.getElementById("return-essay").click()'));
  await p.eval('document.getElementById("return-cancel").click()');
  await p.hash('#/demo/student-2/student'); await shot('Sample class: student view of a returned essay');
  await shot('Sample class: Submit dialog open', () => p.eval('document.getElementById("submit").click()'));
  await p.eval('document.getElementById("submit-cancel").click()');

  console.log('Tab order');
  await p.load(base + '#/try');
  await p.eval('localStorage.clear()');
  await p.reload();
  report.tabOrder.tryEmpty = await tabWalk(p, 120);
  report.outlineTry = await outline(p);
  await p.hash('#/demo');
  report.tabOrder.demoRoster = await tabWalk(p, 60);
  console.log(`  Try it (empty): ${report.tabOrder.tryEmpty.length} stops; sample class: ${report.tabOrder.demoRoster.length} stops`);

  console.log('Writing with the keyboard only, logging announcements');
  await p.load(base + '#/try');
  await p.eval('localStorage.clear()');
  await p.reload();
  await p.eval(LIVE_LOGGER);
  const steps = [];
  const step = async (label, fn) => {
    const before = await p.eval('return window.__live.length');
    await fn();
    await sleep(700);
    const said = await p.eval(`return window.__live.slice(${before}).map(x => x.text)`);
    const f = await p.focused();
    steps.push({ label, focus: f, announced: said });
  };
  await step('Tab to the first category button', async () => { for (let i = 0; i < 30; i++) { await p.key('Tab'); if (await p.eval('return document.activeElement.classList.contains("cat-btn")')) break; } });
  await step('Tab to the first stem in the list', async () => { for (let i = 0; i < 20; i++) { await p.key('Tab'); if (await p.eval('return !!document.activeElement.closest("#stem-list")')) break; } });
  await step('Enter on the stem (opens the Add menu)', () => p.key('Enter'));
  await step('Enter on the first menu item (adds the block)', () => p.key('Enter'));
  const typed = 'Octopuses can open jars';
  const beforeTyping = await p.eval('return window.__live.length');
  const t0 = Date.now();
  for (const ch of typed) { await p.send('Input.insertText', { text: ch }); await sleep(110); }
  await sleep(1200);
  const duringTyping = await p.eval(`return window.__live.slice(${beforeTyping})`);
  steps.push({ label: `Type "${typed}" in the blank, one character every 110 ms (${Date.now() - t0} ms)`, focus: await p.focused(), announced: duringTyping.map((x) => `${x.region}: ${x.text}`) });
  await step('Tab to the next control', () => p.key('Tab'));
  await step('Ctrl+Z (undo)', () => p.ctrl('z'));
  await step('Ctrl+Shift+Z (redo)', () => p.ctrl('z', true));
  await step('Focus the paragraph\'s "Write freely" button and press Enter', async () => { await p.eval('document.querySelector("[data-para] .hat-free").focus()'); await p.key('Enter'); });
  const beforeFree = await p.eval('return window.__live.length');
  for (const ch of ' They are clever.') { await p.send('Input.insertText', { text: ch }); await sleep(110); }
  await sleep(1200);
  steps.push({ label: 'Type " They are clever." in the free-writing box', focus: await p.focused(), announced: (await p.eval(`return window.__live.slice(${beforeFree})`)).map((x) => `${x.region}: ${x.text}`) });
  await step('Focus "Back to blocks" and press Enter', async () => { await p.eval('document.querySelector(".hat-blocks").focus()'); await p.key('Enter'); });
  report.keyboard.steps = steps;
  report.keyboard.allAnnouncements = await p.eval('return window.__live');

  fs.writeFileSync(OUT, JSON.stringify(report, null, 2));
  const total = report.screens.reduce((n, s) => n + s.violations.length, 0);
  console.log(`\n${report.screens.length} screens checked, ${total} axe issue(s). Full report: ${OUT}`);
  chrome.kill();
  if (srv) srv.close();
}

main().catch((e) => { console.error(e); process.exit(1); });
