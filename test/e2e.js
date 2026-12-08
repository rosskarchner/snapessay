#!/usr/bin/env node
/*
  End-to-end test with accounts: drives headless Chrome through the teacher and
  student flows against a running app with a backend (local stack or preview).
  Usage: E2E_URL=http://localhost:3003/ E2E_PASSWORD=... node test/e2e.js
  Creates two users (printed as "test user:"); delete them afterwards.
  Screenshots go to $SHOTS (default: the OS temp dir).
*/
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { axe, describe } = require('./axe');
const a11y = async (page, where) => { const v = await axe(page); ok(v.length === 0, 'accessibility (axe, WCAG 2.2 AA): ' + where + (v.length ? '\n        ' + describe(v).join('\n        ') : '')); };

const BASE = process.env.E2E_URL || 'http://localhost:3003/';
const PASSWORD = process.env.E2E_PASSWORD;
const CHROME = process.env.CHROME || 'google-chrome';
const SHOTS = process.env.SHOTS || path.join(os.tmpdir(), 'stemblocks-e2e');
if (!PASSWORD) throw new Error('Set E2E_PASSWORD to a throwaway test password');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
function ok(cond, msg) { console.log((cond ? '  ok   ' : '  FAIL ') + msg); if (!cond) failures++; }

class Page {
  constructor(ws) { this.ws = new WebSocket(ws); this.id = 0; this.cb = new Map(); this.events = []; this.listeners = []; }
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
    if (r.exceptionDetails) throw new Error('eval: ' + (r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text) + '\n  in: ' + expr.slice(0, 200));
    return r.result.value;
  }
  // Navigate; a URL that differs only after "#" stays on the page (no load event).
  async go(url) {
    const done = new Promise((res) => {
      const l = (m) => {
        if (m.method === 'Page.loadEventFired' || m.method === 'Page.navigatedWithinDocument') { this.listeners = this.listeners.filter((x) => x !== l); res(); }
      };
      this.listeners.push(l);
    });
    await this.send('Page.navigate', { url });
    await done;
  }
  async reload() {
    const done = new Promise((res) => { const l = (m) => { if (m.method === 'Page.loadEventFired') { this.listeners = this.listeners.filter((x) => x !== l); res(); } }; this.listeners.push(l); });
    await this.send('Page.reload', {});
    await done;
  }
  // Wait until a JS expression is truthy.
  async until(expr, ms = 8000) {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      try { const v = await this.eval('return (' + expr + ')'); if (v) return v; } catch (e) { /* page navigating */ }
      await sleep(100);
    }
    let seen = '';
    try { seen = await this.eval('return location.hash + " | " + document.body.className + " | " + document.body.innerText.slice(0, 600)'); } catch (e) { /* ignore */ }
    try { await this.shot('timeout'); } catch (e) { /* ignore */ }
    throw new Error('timed out waiting for: ' + expr + '\n  page: ' + seen.replace(/\s+/g, ' '));
  }
  async shot(name) {
    const r = await this.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(r.data, 'base64'));
  }
  type(sel, text) {
    return this.eval(`const el=document.querySelector(${JSON.stringify(sel)}); el.focus(); el.value=${JSON.stringify(text)}; el.dispatchEvent(new Event("input",{bubbles:true}));`);
  }
}

// Each user gets an isolated browser context: separate cookies and storage.
async function newPage(browser, port) {
  const { browserContextId } = await browser.send('Target.createBrowserContext', { disposeOnDetach: true });
  const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank', browserContextId });
  const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const p = new Page(list.find((x) => x.id === targetId).webSocketDebuggerUrl);
  await p.open();
  await Promise.all(['Page.enable', 'Runtime.enable', 'Log.enable'].map((m) => p.send(m)));
  p.dialogs = [];
  p.listeners.push((m) => {
    if (m.method === 'Page.javascriptDialogOpening') {
      p.dialogs.push(m.params.type + ': ' + m.params.message);
      p.send('Page.handleJavaScriptDialog', { accept: true }).catch(() => {});
    }
  });
  await p.send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });
  return p;
}

const errors = (p) => p.events.filter((e) => e.method === 'Runtime.exceptionThrown' ||
  (e.method === 'Log.entryAdded' && e.params.entry.level === 'error' && !/favicon/.test(e.params.entry.url || '')) ||
  (e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error'));

async function signUp(p, { name, email, role }) {
  await p.until('document.querySelector("form.form input[name=email]")');
  await p.type('input[name=name]', name);
  if (role) await p.eval(`document.querySelector('input[name=role][value=${role}]').click()`);
  await p.type('input[name=email]', email);
  await p.type('input[name=password]', PASSWORD);
  await p.eval('document.querySelector("form.form button[type=submit]").click()');
}

async function main() {
  fs.mkdirSync(SHOTS, { recursive: true });
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'stemblocks-e2e-chrome-'));
  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profileDir}`, '--no-first-run',
    '--no-default-browser-check', '--disable-extensions', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const wsBrowser = await new Promise((res, rej) => {
    let buf = '';
    chrome.stderr.on('data', (d) => { buf += d; const m = buf.match(/DevTools listening on (ws:\S+)/); if (m) res(m[1]); });
    setTimeout(() => rej(new Error('Chrome did not start')), 15000);
  });
  const port = new URL(wsBrowser).port;
  const browser = new Page(wsBrowser);
  await browser.open();
  const stamp = Date.now();
  const teacherEmail = `e2e-teacher-${stamp}@example.com`;
  const studentEmail = `e2e-student-${stamp}@example.com`;
  console.log('test user:', teacherEmail);
  console.log('test user:', studentEmail);

  try {
    // ---------------- Teacher
    console.log('Teacher');
    const t = await newPage(browser, port);
    await t.go(BASE);
    await t.until('document.body.classList.contains("view-screen") && document.querySelector("a[href=\'#/signup\']")');
    ok(true, 'welcome screen shows sign-up, sign-in and Try it');
    await t.shot('01-welcome');
    await t.eval('location.hash = "#/signup"');
    await signUp(t, { name: 'Ms. Rivera', email: teacherEmail, role: 'teacher' });
    await t.until('document.querySelector("a[href=\'#/assignments/new\']")');
    ok(await t.eval('return document.getElementById("account-name").textContent') === 'Ms. Rivera', 'teacher is signed in and sees the new-assignment button');
    await a11y(t, 'teacher home');
    await t.eval('location.hash = "#/assignments/new"');
    await t.until('document.querySelector("form.form textarea")');
    ok(await t.eval('return document.querySelectorAll("form.form input[type=number]")[0].value') === '250', 'new assignment form suggests 250 words');
    await a11y(t, 'new assignment form');
    await t.eval(`const i = document.querySelector("form.form input[type=text]"); i.value = "Animal Superpowers"; i.dispatchEvent(new Event("input"))`);
    await t.eval(`document.querySelector("form.form textarea").value = "Explain one animal ability and how it helps the animal survive. Use at least one source."`);
    await t.eval(`const n = document.querySelectorAll("form.form input[type=number]"); n[0].value = "40"; n[1].value = "400"; n[2].value = "3"; n[3].value = "5";`);
    await t.shot('02-new-assignment');
    await t.eval('document.querySelector("form.form button[type=submit]").click()');
    await t.until('document.querySelector(".big-code")');
    const code = await t.eval('return document.querySelector(".big-code").textContent');
    ok(/^[A-Z2-9]{6}$/.test(code), 'assignment created with join code ' + code);
    const link = await t.eval('return document.querySelector(".share-link input").value');
    ok(link.endsWith('#/join/' + code), 'share link points at the join route');
    await a11y(t, 'assignment page with join code');
    await t.shot('03-assignment-empty');

    // ---------------- Student (separate browser context for a separate session)
    console.log('Student');
    const s = await newPage(browser, port);
    await s.go(BASE + '#/join/' + code);
    await s.until('document.querySelector("form.form input[name=email]")');
    ok(await s.eval('return document.querySelector("input[name=role][value=student]").checked'), 'join link opens sign-up with Student preselected');
    await a11y(s, 'sign-up from a join link');
    await signUp(s, { name: 'Jordan', email: studentEmail });
    await s.until('document.querySelector(".flash") && document.querySelector(".flash").textContent.includes("You joined")');
    ok((await s.eval('return document.querySelector(".flash").textContent')).includes('Animal Superpowers'), 'student joined the assignment from the link');
    await a11y(s, 'student home');
    await s.shot('04-student-home');
    await s.eval('[...document.querySelectorAll(".rows .btn")].find(b => b.textContent === "Start writing").click()');
    await s.until('document.body.classList.contains("view-editor") && !document.getElementById("assignment-card").hidden');
    ok(await s.eval('return document.getElementById("assignment-title").textContent') === 'Animal Superpowers', 'editor shows the assignment card');
    await a11y(s, 'student editor with assignment card');
    ok(!(await s.eval('return document.getElementById("submit").hidden')), 'Submit button is shown');
    ok(await s.eval('return document.getElementById("reset").hidden'), 'Reset (browser-only) is hidden for account essays');

    // Build an essay through the Add menu.
    const addVia = async (cat, stem, para) => {
      await s.eval(`document.querySelectorAll(".cat-btn")[${cat}].click()`);
      await s.eval(`document.querySelectorAll("#stem-list .stem")[${stem}].click()`);
      await s.eval(`document.querySelectorAll("#menu [role=menuitem]")[${para}].click()`);
    };
    const fillActive = (v) => s.eval(`const el=document.activeElement; el.value=${JSON.stringify(v)}; el.dispatchEvent(new Event("input",{bubbles:true}))`);
    await s.type('#title', 'How Geckos Climb Walls');
    await addVia(0, 1, 0); await fillActive('how geckos walk up glass');
    await addVia(1, 0, 1); await fillActive('gecko feet');
    await s.eval('const sl=document.activeElement.closest(".block").querySelectorAll(".slot"); sl[1].focus(); sl[1].value="they are covered in millions of tiny hairs"; sl[1].dispatchEvent(new Event("input",{bubbles:true}))');
    await addVia(2, 0, 1); await fillActive('our science textbook');
    await s.eval('const sl=document.activeElement.closest(".block").querySelectorAll(".slot"); sl[1].focus(); sl[1].value="the hairs stick using weak forces between molecules"; sl[1].dispatchEvent(new Event("input",{bubbles:true}))');
    await addVia(6, 0, 2); await fillActive('geckos are amazing climbers because of their feet');
    await sleep(900);
    await s.until('document.getElementById("status").textContent.includes("Last saved")', 6000);
    ok(true, 'essay autosaves to the account ("Saved to your account · Last saved …")');
    const reqs = await s.eval('return [...document.querySelectorAll("#requirements li")].map(l => l.className + "|" + l.textContent)');
    ok(reqs.length === 2 && reqs[1].includes('is-done') && reqs[1].includes('3 paragraphs'), 'paragraph goal met: ' + reqs[1]);

    // Free writing on the conclusion.
    await s.eval('document.querySelector("[data-para=p3] .hat-free").click()');
    await s.until('document.querySelector("[data-para=p3] textarea.free-text")');
    const freeText = await s.eval('return document.querySelector("[data-para=p3] textarea").value');
    ok(freeText === 'In conclusion, geckos are amazing climbers because of their feet.', 'Write freely turns the conclusion blocks into text: ' + freeText);
    ok(await s.eval('return document.activeElement.classList.contains("free-text")'), 'focus moves into the text');
    await s.eval(`const ta=document.querySelector("[data-para=p3] textarea"); ta.value = ta.value + " Engineers even copy gecko feet\\nto make sticky gloves for climbing robots."; ta.dispatchEvent(new Event("input",{bubbles:true}))`);
    ok(!(await s.eval('return document.querySelector("[data-para=p3] textarea").value')).includes('\n'), 'line breaks in free text become spaces');
    ok((await s.eval('return document.getElementById("preview").innerText')).includes('sticky gloves for climbing robots'), 'preview shows the free text');
    ok(await s.eval('return document.querySelector(".check-item.cat-conclusion").classList.contains("is-done")'), 'checklist keeps Conclusion credit after free writing');
    await sleep(900);
    await s.until('document.getElementById("status").textContent.includes("Last saved")', 6000);
    await s.shot('05-student-editor');

    // Reload: still signed in, essay restored from the server.
    const essayHash = await s.eval('return location.hash');
    await s.reload();
    await s.until('document.body.classList.contains("view-editor") && document.querySelector("[data-para=p3] textarea")');
    ok((await s.eval('return document.querySelector("[data-para=p3] textarea").value')).includes('climbing robots'), 'after reload the essay comes back from the server, free text included');
    ok(await s.eval('return !document.querySelector("[data-para=p1] .hat-remove") && !document.querySelector("[data-para=p3] .hat-remove") && !!document.querySelector("[data-para=p2] .hat-remove")'),
      'only the body paragraph can be removed; the introduction and conclusion cannot');

    // Back to blocks brings back the conclusion's original block (kept on the server), not a parse of the text.
    await s.eval('document.querySelector("[data-para=p3] .hat-blocks").click()');
    await s.until('!document.querySelector("[data-para=p3] textarea") && document.querySelector("[data-para=p3] .block .slot")');
    const restored = await s.eval('return [...document.querySelectorAll("[data-para=p3] .block .slot")].map(i => i.value)');
    ok(restored.length === 1 && restored[0] === 'geckos are amazing climbers because of their feet', 'Back to blocks restores the original block: ' + JSON.stringify(restored));
    ok(!(await s.eval('return document.getElementById("preview").innerText')).includes('climbing robots'), 'the edited text is gone from the preview');
    await s.eval('document.getElementById("undo").click()');
    await s.until('document.querySelector("[data-para=p3] textarea")');
    ok((await s.eval('return document.querySelector("[data-para=p3] textarea").value')).includes('climbing robots'), 'Undo brings the free text back');
    await sleep(900);
    await s.until('document.getElementById("status").textContent.includes("Last saved")', 6000);

    // Submit.
    await s.eval('document.getElementById("submit").click()');
    await s.until('document.getElementById("submit-dialog").open');
    const issues = await s.eval('return [...document.querySelectorAll("#submit-issues li")].map(l => l.textContent)');
    ok(issues.length === 0, 'submit dialog lists no unmet goals' + (issues.length ? ': ' + issues.join('; ') : ''));
    await a11y(s, 'submit dialog');
    await s.shot('06-submit-dialog');
    await s.eval('document.getElementById("submit-confirm").click()');
    await s.until('document.getElementById("submit").hidden && document.body.classList.contains("is-readonly")');
    ok(true, 'submitted: the editor is read-only and Submit is gone');
    ok((await s.eval('return document.getElementById("status").textContent')).includes('Submitted'), 'status line says Submitted');

    // ---------------- Teacher reviews
    console.log('Teacher review');
    await t.go(BASE + '#/');
    await t.until('document.querySelector(".rows a[href^=\'#/assignment/\']")');
    await t.eval('document.querySelector(".rows a[href^=\'#/assignment/\']").click()');
    await t.until('document.querySelector(".roster tbody tr")');
    const row = await t.eval('return document.querySelector(".roster tbody tr").innerText');
    ok(row.includes('Jordan') && row.includes('Submitted') && row.includes('Meets goals'), 'roster: ' + row.replace(/\s+/g, ' '));
    await a11y(t, 'roster with a submitted essay');
    await t.shot('07-roster');
    await t.eval('document.querySelector(".roster tbody a.btn").click()');
    await t.until('document.body.classList.contains("view-editor") && !document.getElementById("return-essay").hidden');
    ok(await t.eval('return document.body.classList.contains("is-readonly")'), "teacher reads the student's essay read-only");
    await a11y(t, "teacher reading a student's essay");
    ok((await t.eval('return document.getElementById("status").textContent')).includes("Jordan"), 'status line names the student');
    await t.eval('document.getElementById("return-essay").click()');
    await t.until('document.getElementById("return-dialog").open');
    await t.eval('document.getElementById("return-note").value = "Great start! Add one more piece of evidence about the robots."');
    await t.eval('document.getElementById("return-confirm").click()');
    await t.until('document.getElementById("return-essay").hidden');
    ok(true, 'teacher sent it back with a note');
    await t.shot('08-teacher-view');

    // ---------------- Student sees the note and can edit again
    console.log('Student revises');
    await s.go(BASE + '#/');
    await s.until('document.querySelector(".rows .teacher-note")');
    ok((await s.eval('return document.querySelector(".rows").innerText')).includes('Sent back'), 'student home shows "Sent back" and the note');
    await a11y(s, 'student home with a returned essay');
    await s.go(BASE + essayHash);
    await s.until('document.body.classList.contains("view-editor") && !document.getElementById("teacher-note").hidden');
    ok(!(await s.eval('return document.body.classList.contains("is-readonly")')), 'returned essay is editable again');
    ok(!(await s.eval('return document.getElementById("submit").hidden')), 'Submit is back');
    await s.shot('09-returned');

    // ---------------- Try it still works with no account
    console.log('Try it');
    await s.eval('document.getElementById("sign-out").click()');
    await s.until('document.querySelector("a[href=\'#/try\']")');
    await s.eval('location.hash = "#/try"');
    await s.until('document.body.classList.contains("view-editor")');
    ok((await s.eval('return document.getElementById("status").textContent')).includes('this browser'), 'Try it saves in this browser only');
    ok(!(await s.eval('return document.getElementById("reset").hidden')), 'Reset is back in Try it');

    console.log('Sample class (signed out)');
    await s.eval('location.hash = "#/"');
    await s.until('document.querySelector(".demo-cta a")');
    await s.eval('document.querySelector(".demo-cta a").click()');
    await s.until('document.querySelectorAll(".roster tbody tr").length === 6');
    const demoRows = await s.eval('return [...document.querySelectorAll(".roster tbody tr")].map(r => r.querySelector("th").textContent + ":" + r.querySelector(".badge").textContent + ":" + ((r.querySelector(".goal")||{}).textContent||"-"))');
    ok(demoRows.join('|') === 'Maya:Submitted:Meets goals|Jordan:Sent back:Misses a goal|Sam:Draft:Misses a goal|Priya:Submitted:Meets goals|Diego:Draft:Misses a goal|Alex:Not started:-', 'welcome page opens the sample class roster: ' + demoRows.join('|'));
    await s.eval('document.querySelector(".roster tbody tr a").click()');
    await s.until('document.body.classList.contains("view-editor") && !document.getElementById("return-essay").hidden');
    ok(await s.eval('return document.body.classList.contains("is-readonly")'), 'teacher reads a sample essay read-only, with Send back');
    await s.eval('document.getElementById("return-essay").click()');
    await s.until('document.getElementById("return-dialog").open');
    await s.eval('document.getElementById("return-note").value = "Add one more source."; document.getElementById("return-confirm").click()');
    await s.eval('document.getElementById("nav-back").click()');
    await s.until('document.querySelectorAll(".roster tbody tr").length === 6');
    ok((await s.eval('return document.querySelector(".roster tbody tr .badge").textContent')) === 'Sent back', 'sending back a sample essay updates the roster');
    await s.eval('document.querySelector(".demo-student a").click()');
    await s.until('document.body.classList.contains("view-editor") && document.querySelector("#teacher-note")');
    ok(!(await s.eval('return document.body.classList.contains("is-readonly")')) && (await s.eval('return document.getElementById("status").textContent')).includes('not saved'), "Jordan's sample essay opens editable as the student, marked not saved");
    const before = await s.eval('return localStorage.length');
    await s.eval('document.querySelectorAll(".hat-free")[1].click()');
    await s.until('document.querySelector("textarea.free-text")');
    await s.eval('document.querySelector(".hat-blocks").click()');
    await s.until('!document.querySelector("textarea.free-text")');
    await s.eval('document.getElementById("nav-back").click()');
    await s.until('document.querySelectorAll(".roster tbody tr").length === 6');
    ok((await s.eval('return localStorage.length')) === before, 'the sample class writes nothing to browser storage');

    ok(s.dialogs.length === 0 && t.dialogs.length === 0, 'no unexpected browser dialogs' + (s.dialogs.concat(t.dialogs).length ? ': ' + s.dialogs.concat(t.dialogs).join('; ') : ''));
    for (const [name, p] of [['teacher', t], ['student', s]]) {
      const errs = errors(p);
      ok(errs.length === 0, `no console errors or CSP violations (${name})` + (errs.length ? ': ' + JSON.stringify(errs[0].params).slice(0, 400) : ''));
    }
  } finally {
    chrome.kill();
    try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch (e) { /* ignore */ }
  }
  console.log('Screenshots in ' + SHOTS);
  console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll end-to-end checks passed');
  process.exitCode = failures ? 1 : 0;
}

main().catch((e) => { console.error(e); process.exit(1); });
