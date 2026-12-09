#!/usr/bin/env node
/*
  Build: checks the source, then writes the static site to dist/.
  The build FAILS if any hand-written file other than src/backend.js makes a
  network call, or if any file other than src/storage.js uses browser storage
  (or storage.js uses another key).

  src/backend.js is bundled with the Amplify Gen 3 client SDK (esbuild). The
  backend URL and publishable key come from AMPLIFY_BACKEND_URL and
  AMPLIFY_BACKEND_PUBLISHABLE_KEY, which Amplify sets for every build and
  `aws amplifygen3 local run` sets for the dev server. The page's
  Content-Security-Policy then allows connections to that one origin only.
  Without them the app builds in "Try it" mode: no sign-in, connect-src 'none'.
*/
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const SRC = path.join(ROOT, 'src');
const DIST = path.join(ROOT, 'dist');
const MODULES = ['storage.js', 'store.js', 'compose.js', 'app.js', 'demo-class.js', 'views.js']; // concatenated into dist/app.js
const BACKEND_MODULE = 'backend.js'; // bundled with the SDK into dist/backend.js; the only network code
const COPY = ['index.html', 'styles.css', 'stems.js', 'strings.js'];
const STATIC = ['og.png', 'llms.txt', 'robots.txt']; // copied as is; the page never loads them
const STORAGE_MODULE = 'storage.js';
const KEY = 'stemblocks:v1';
const MAX_BYTES = 450 * 1024;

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

// Absolute URLs index.html may contain because the browser never fetches them:
// links the reader clicks, the canonical URL, and Open Graph tags for link previews.
const HTML_INERT_URLS = [
  /<a\s[^>]*href="https:\/\/[^"]*"/g,
  /<link rel="canonical" href="https:\/\/[^"]*">/g,
  /<meta property="og:[a-z:]+" content="https:\/\/[^"]*">/g
];

function check(files) {
  const errors = [];
  for (const [name, raw] of Object.entries(files)) {
    const ext = path.extname(name);
    let code = stripComments(raw, ext);
    if (ext === '.html') for (const re of HTML_INERT_URLS) code = code.replace(re, '');
    for (const [re, label, only] of NETWORK) {
      if (only && !only.includes(ext)) continue;
      if (ext === '.html' && label === 'assigning a URL property') continue;
      if (name === BACKEND_MODULE && label === 'dynamic/module import') continue; // it imports the SDK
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
  for (const f of [...MODULES, BACKEND_MODULE, ...COPY]) files[f] = fs.readFileSync(path.join(SRC, f), 'utf8');
  return files;
}

// The backend origin from AMPLIFY_BACKEND_URL, or '' when there is none.
function backendConfig(env) {
  const raw = (env.AMPLIFY_BACKEND_URL || '').trim().replace(/\/+$/, '');
  if (!raw) return { url: '', key: '', origin: '' };
  const u = new URL(raw);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname);
  if (u.protocol !== 'https:' && !(local && u.protocol === 'http:')) throw new Error('AMPLIFY_BACKEND_URL must be https: ' + raw);
  return { url: raw, key: (env.AMPLIFY_BACKEND_PUBLISHABLE_KEY || '').trim(), origin: u.origin };
}

function withConnectSrc(html, origin) {
  const csp = "connect-src 'none'";
  if (!html.includes(csp)) throw new Error('index.html CSP must contain "' + csp + '"');
  return origin ? html.replace(csp, 'connect-src ' + origin) : html;
}

// Adds ?v=<content hash> to each asset URL in index.html. Asset names never
// change, and Amplify lets browsers reuse a stale copy while they revalidate;
// without this a visitor can get new scripts with old styles after a deploy.
const ASSETS = ['styles.css', 'strings.js', 'stems.js', 'backend.js', 'app.js'];
function withVersions(html, out) {
  const crypto = require('crypto');
  for (const f of ASSETS) {
    const ref = new RegExp('(src|href)="' + f.replace('.', '\\.') + '"');
    if (!ref.test(html)) throw new Error('index.html must reference ' + f);
    const v = crypto.createHash('sha256').update(out[f]).digest('hex').slice(0, 10);
    html = html.replace(ref, '$1="' + f + '?v=' + v + '"');
  }
  return html;
}

function bundleBackend(cfg) {
  const esbuild = require('esbuild');
  const r = esbuild.buildSync({
    entryPoints: [path.join(SRC, BACKEND_MODULE)],
    bundle: true, minify: true, format: 'iife', target: ['es2020'], platform: 'browser',
    legalComments: 'none', write: false,
    define: { __BACKEND_URL__: JSON.stringify(cfg.url), __BACKEND_KEY__: JSON.stringify(cfg.key) }
  });
  return '/* SnapEssay backend client: src/backend.js + @aws-amplifygen3/backend-client-js (Apache-2.0). */\n' + r.outputFiles[0].text;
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
  const cfg = backendConfig(process.env);
  const bundle = '/* SnapEssay: built from src/' + MODULES.join(', src/') + '. Edit the sources, then run `npm run build`. */\n' +
    MODULES.map((m) => `/* ---- ${m} ---- */\n${files[m]}`).join('\n');
  const out = { 'app.js': bundle, 'backend.js': bundleBackend(cfg) };
  for (const f of COPY) if (f !== 'index.html') out[f] = files[f];
  out['index.html'] = withVersions(withConnectSrc(files['index.html'], cfg.origin), out);
  for (const f of STATIC) out[f] = fs.readFileSync(path.join(SRC, f));
  for (const f of Object.keys(out)) fs.writeFileSync(path.join(DIST, f), out[f]);
  const sizes = fs.readdirSync(DIST).filter((f) => !STATIC.includes(f)).map((f) => [f, fs.statSync(path.join(DIST, f)).size]); // what the page loads
  const total = sizes.reduce((a, [, s]) => a + s, 0);
  sizes.forEach(([f, s]) => console.log(`  ${f.padEnd(12)} ${(s / 1024).toFixed(1).padStart(6)} KB`));
  console.log(`  ${'total'.padEnd(12)} ${(total / 1024).toFixed(1).padStart(6)} KB (limit ${MAX_BYTES / 1024} KB)`);
  if (total > MAX_BYTES) { console.error('Build FAILED: over the size limit.'); process.exit(1); }
  console.log('Build check passed: network only in src/' + BACKEND_MODULE + '; storage only in src/storage.js under "' + KEY + '".');
  console.log(cfg.origin ? 'Backend: ' + cfg.origin + ' (sign-in on; CSP connect-src allows only this origin)' : 'Backend: none (Try-it mode only; CSP connect-src \'none\')');
}

module.exports = { HTML_INERT_URLS, check, stripComments, backendConfig, withConnectSrc, withVersions };
if (require.main === module) build();
