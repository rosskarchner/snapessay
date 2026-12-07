#!/usr/bin/env node
/*
  Dev server: builds dist/ and serves it, rebuilding when src/ changes.
  `aws amplifygen3 local run` starts it with AMPLIFY_BACKEND_URL and
  AMPLIFY_BACKEND_PUBLISHABLE_KEY set, and makes the local backend trust its origin.
  Port: PORT, else 3000.
*/
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || 'localhost';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };

function build() {
  const r = spawnSync(process.execPath, [path.join(ROOT, 'build.js')], { stdio: 'inherit', env: process.env });
  return r.status === 0;
}

build();
let timer = null;
fs.watch(path.join(ROOT, 'src'), () => { clearTimeout(timer); timer = setTimeout(build, 150); });

http.createServer((req, res) => {
  const p = decodeURIComponent(req.url.split('?')[0]);
  const f = path.join(DIST, p === '/' ? 'index.html' : path.normalize(p));
  if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('Not found'); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(f).pipe(res);
}).listen(PORT, HOST, () => console.log(`Dev server ready on http://${HOST}:${PORT}/`));
