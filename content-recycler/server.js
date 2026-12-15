// Kleiner Server zum Ausprobieren auf dem eigenen Rechner: node server.js
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { handleGenerate } = require('./lib/handler');

try { // optionale Datei .env mit Zeilen wie ANTHROPIC_API_KEY=...
  for (const line of fs.readFileSync(path.join(__dirname, '.env'), 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (m && !line.trim().startsWith('#') && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
} catch { /* keine .env, das ist in Ordnung */ }

const PUBLIC = path.join(__dirname, 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' };

function send(res, status, body, type = 'application/json; charset=utf-8') {
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api/config' && req.method === 'GET') return send(res, 200, { needsCode: Boolean(process.env.ACCESS_CODE) });
  if (url.pathname === '/api/generate' && req.method === 'POST') {
    let raw = ''; let tooBig = false;
    req.on('data', c => { raw += c; if (raw.length > 400000) { tooBig = true; req.destroy(); } });
    req.on('end', async () => {
      if (tooBig) return;
      let body = {};
      try { body = JSON.parse(raw || '{}'); } catch { return send(res, 400, { error: 'Ungültige Anfrage.' }); }
      const { status, json } = await handleGenerate(body, req.socket.remoteAddress);
      send(res, status, json);
    });
    return;
  }
  if (req.method !== 'GET') return send(res, 405, { error: 'Nicht erlaubt.' });
  const file = path.join(PUBLIC, url.pathname === '/' ? 'index.html' : path.normalize(url.pathname));
  if (!file.startsWith(PUBLIC + path.sep)) return send(res, 403, 'Nicht erlaubt', 'text/plain');
  fs.readFile(file, (err, data) => err ? send(res, 404, 'Nicht gefunden', 'text/plain') : send(res, 200, data, TYPES[path.extname(file)] || 'application/octet-stream'));
});

const port = Number(process.env.PORT || 3000);
server.listen(port, () => console.log('Content-Recycler läuft: http://localhost:' + port));
