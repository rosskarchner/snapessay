#!/usr/bin/env node
/*
  Build: checks the source, then writes the static site to dist/.
  The build FAILS if any shipped file makes a network call, or if any file other
  than src/storage.js uses browser storage (or storage.js uses another key).
*/
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const SRC = path.join(ROOT, 'src');
const DIST = path.join(ROOT, 'dist');
const MODULES = ['storage.js', 'store.js', 'compose.js', 'app.js']; // concatenated into dist/app.js
const COPY = ['index.html', 'styles.css', 'stems.js', 'strings.js'];
const STORAGE_MODULE = 'storage.js';
const KEY = 'stemblocks:v1';
const MAX_BYTES = 150 * 1024;

const NETWORK = [
  [/\bfetch\s*\(/, 'fetch()'],
  [/XMLHttpRequest/, 'XMLHttpRequest'],
  [/WebSocket/, 'WebSocket'],
  [/sendBeacon/, 'sendBeacon'],
  [/EventSource/, 'EventSource'],
  [/RTCPeerConnection/, 'WebRTC'],
  [/importScripts|\bimport\s*\(|^\s*import\s/m, 'dynamic/module import'],
  [/\bnew\s+(Shared)?Worker\b/, 'Worker'],
  [/serviceWorker/, 'service worker'],
  [/\.(src|href|action)\s*=(?!=)/, 'assigning a URL property'],
  [/\b(https?:|wss?:|ftp:)?\/\/(?!www\.w3\.org\/2000\/svg\b)[a-z0-9-]+\.[a-z]/i, 'external URL'],
  [/@import\b/, 'CSS @import'],
  [/url\(\s*['"]?(?!data:|#)/, 'CSS url() to a file or host', ['.css', '.html']],
  [/<(script|link|img|iframe|object|embed|source|video|audio)\b[^>]*\b(src|href)\s*=\s*["']?(https?:)?\/\//i, 'external tag source']
];
const STORAGE = [
  [/localStorage/, 'localStorage'],
  [/sessionStorage/, 'sessionStorage'],
  [/indexedDB/i, 'IndexedDB'],
  [/\bcaches\b/, 'Cache Storage'],
  [/document\.cookie/, 'cookies'],
  [/openDatabase/, 'WebSQL'],
  [/navigator\.storage/, 'StorageManager'],
  [/\b(getItem|setItem|removeItem)\s*\(/, 'Storage API call']
];

// Strip comments so prose in comments doesn't trip the checks.
function stripComments(code, ext) {
  if (ext === '.html') return code.replace(/<!--[\s\S]*?-->/g, '');
  let out = code.replace(/\/\*[\s\S]*?\*\//g, '');
  if (ext === '.js') out = out.replace(/(^|[\s;{}(),])\/\/.*$/gm, '$1');
  return out;
}

function check(files) {
  const errors = [];
  for (const [name, raw] of Object.entries(files)) {
    const ext = path.extname(name);
    const code = stripComments(raw, ext);
    for (const [re, label, only] of NETWORK) {
      if (only && !only.includes(ext)) continue;
      if (ext === '.html' && label === 'assigning a URL property') continue;
      const m = code.match(re);
      if (m) errors.push(`${name}: network use not allowed (${label}): "${m[0].trim()}"`);
    }
    if (ext !== '.js' || name === STORAGE_MODULE) continue;
    for (const [re, label] of STORAGE) {
      const m = code.match(re);
      if (m) errors.push(`${name}: storage use outside ${STORAGE_MODULE} (${label}): "${m[0].trim()}"`);
    }
  }
  const st = files[STORAGE_MODULE];
  if (st != null) {
    const code = stripComments(st, '.js');
    for (const [re, label] of STORAGE.slice(1, 7)) {
      if (re.test(code)) errors.push(`${STORAGE_MODULE}: may only use localStorage (found ${label})`);
    }
    const keys = code.match(/['"]stemblocks:[^'"]*['"]/g) || [];
    if (keys.length !== 1 || keys[0].slice(1, -1) !== KEY) errors.push(`${STORAGE_MODULE}: must define exactly one key, "${KEY}"`);
    const calls = code.match(/\.(getItem|setItem|removeItem)\s*\(([^,)]*)/g) || [];
    calls.forEach((c) => { if (!/\(\s*KEY\s*$/.test(c)) errors.push(`${STORAGE_MODULE}: storage call not using KEY: "${c}"`); });
    if (/\.(clear|key)\s*\(/.test(code.replace(/function clear\(|\bclear:\s*clear/g, ''))) errors.push(`${STORAGE_MODULE}: localStorage.clear()/key() not allowed`);
    if (/localStorage\s*\[/.test(code)) errors.push(`${STORAGE_MODULE}: bracket access to localStorage not allowed`);
  }
  return errors;
}

function readSources() {
  const files = {};
  for (const f of [...MODULES, ...COPY]) files[f] = fs.readFileSync(path.join(SRC, f), 'utf8');
  return files;
}

function build() {
  const files = readSources();
  const errors = check(files);
  if (errors.length) {
    console.error('Build check FAILED:\n  ' + errors.join('\n  '));
    process.exit(1);
  }
  fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(DIST);
  const bundle = '/* Stem Blocks: built from src/' + MODULES.join(', src/') + '. Edit the sources, then run `npm run build`. */\n' +
    MODULES.map((m) => `/* ---- ${m} ---- */\n${files[m]}`).join('\n');
  fs.writeFileSync(path.join(DIST, 'app.js'), bundle);
  for (const f of COPY) fs.writeFileSync(path.join(DIST, f), files[f]);
  const sizes = fs.readdirSync(DIST).map((f) => [f, fs.statSync(path.join(DIST, f)).size]);
  const total = sizes.reduce((a, [, s]) => a + s, 0);
  sizes.forEach(([f, s]) => console.log(`  ${f.padEnd(12)} ${(s / 1024).toFixed(1).padStart(6)} KB`));
  console.log(`  ${'total'.padEnd(12)} ${(total / 1024).toFixed(1).padStart(6)} KB (limit ${MAX_BYTES / 1024} KB)`);
  if (total > MAX_BYTES) { console.error('Build FAILED: over the size limit.'); process.exit(1); }
  console.log('Build check passed: no network calls; storage only in src/storage.js under "' + KEY + '".');
}

module.exports = { check, stripComments };
if (require.main === module) build();
