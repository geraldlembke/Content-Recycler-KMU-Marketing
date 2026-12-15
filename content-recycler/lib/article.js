// Holt den Text eines Artikels von einer Web-Adresse und räumt ihn auf.
'use strict';
const dns = require('node:dns').promises;
const net = require('node:net');

const MAX_BYTES = 2 * 1024 * 1024;
const MAX_CHARS = 12000;
const MIN_CHARS = 300;

class UserError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}

function isPrivateIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  const v = ip.toLowerCase();
  if (v.startsWith('::ffff:')) return isPrivateIp(v.slice(7));
  return v === '::1' || v === '::' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe8') ||
    v.startsWith('fe9') || v.startsWith('fea') || v.startsWith('feb');
}

async function checkHost(hostname) {
  const host = hostname.replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.internal')) {
    throw new UserError('Diese Web-Adresse kann nicht gelesen werden. Bitte fügen Sie den Artikeltext direkt ein.');
  }
  const addrs = net.isIP(host) ? [{ address: host }] : await dns.lookup(host, { all: true });
  if (!addrs.length || addrs.some(a => isPrivateIp(a.address))) {
    throw new UserError('Diese Web-Adresse kann nicht gelesen werden. Bitte fügen Sie den Artikeltext direkt ein.');
  }
}

function normalizeUrl(input) {
  let s = String(input || '').trim();
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  let u;
  try { u = new URL(s); } catch { throw new UserError('Die Web-Adresse sieht nicht richtig aus. Bitte prüfen Sie sie oder fügen Sie den Text direkt ein.'); }
  if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.') && !net.isIP(u.hostname)) {
    throw new UserError('Die Web-Adresse sieht nicht richtig aus. Bitte prüfen Sie sie oder fügen Sie den Text direkt ein.');
  }
  return u;
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', auml: 'ä', ouml: 'ö', uuml: 'ü',
  Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', szlig: 'ß', euro: '€', ndash: '–', mdash: '—', hellip: '…', laquo: '«', raquo: '»',
  bdquo: '„', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', shy: '' };

function decodeEntities(s) {
  return s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      try { return String.fromCodePoint(code); } catch { return ' '; }
    }
    return Object.prototype.hasOwnProperty.call(ENTITIES, e) ? ENTITIES[e] : m;
  });
}

function htmlToText(html) {
  let h = html.replace(/<!--[\s\S]*?-->/g, ' ');
  h = h.replace(/<(script|style|noscript|svg|template|iframe|form|nav|header|footer|aside|figure|button|select)\b[\s\S]*?<\/\1>/gi, ' ');
  // Bevorzuge den eigentlichen Artikel, falls er markiert ist.
  const pick = h.match(/<article\b[\s\S]*?<\/article>/i) || h.match(/<main\b[\s\S]*?<\/main>/i);
  if (pick && textOf(pick[0]).length >= MIN_CHARS) h = pick[0];
  return textOf(h);
}

function textOf(h) {
  h = h.replace(/<\/(p|div|h[1-6]|li|tr|section|blockquote|br)\s*>/gi, '\n').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' ');
  h = decodeEntities(h);
  return h.split('\n').map(l => l.replace(/[ \t ]+/g, ' ').trim()).filter(l => l.length > 0).join('\n');
}

function pageTitle(html) {
  const m = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return m ? decodeEntities(m[1]).replace(/\s+/g, ' ').trim() : '';
}

async function fetchOnce(url) {
  await checkHost(url.hostname);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  try {
    return await fetch(url, {
      redirect: 'manual', signal: ctrl.signal,
      headers: { 'user-agent': 'Mozilla/5.0 (compatible; ContentRecycler/1.0)', accept: 'text/html,application/xhtml+xml', 'accept-language': 'de,en;q=0.7' },
    });
  } finally { clearTimeout(timer); }
}

async function readBody(res) {
  const reader = res.body.getReader();
  const chunks = []; let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > MAX_BYTES) { reader.cancel().catch(() => {}); break; }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

function decodeBody(buf, contentType) {
  let charset = (/charset=["']?([\w-]+)/i.exec(contentType || '') || [])[1];
  if (!charset) charset = (/<meta[^>]+charset=["']?([\w-]+)/i.exec(buf.subarray(0, 4096).toString('latin1')) || [])[1];
  try { return new TextDecoder(charset || 'utf-8').decode(buf); } catch { return buf.toString('utf8'); }
}

async function fetchArticle(input) {
  let url = normalizeUrl(input);
  let res;
  try {
    for (let i = 0; i < 4; i++) {
      res = await fetchOnce(url);
      if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
        url = new URL(res.headers.get('location'), url);
        if (!/^https?:$/.test(url.protocol)) throw new UserError('Die Seite leitet auf eine nicht lesbare Adresse weiter. Bitte fügen Sie den Text direkt ein.');
        continue;
      }
      break;
    }
  } catch (e) {
    if (e instanceof UserError) throw e;
    if (e.name === 'AbortError') throw new UserError('Die Seite antwortet zu langsam. Bitte versuchen Sie es später noch einmal oder fügen Sie den Text direkt ein.');
    throw new UserError('Die Seite konnte nicht erreicht werden. Bitte prüfen Sie die Web-Adresse oder fügen Sie den Text direkt ein.');
  }
  if (res.status >= 300 && res.status < 400) throw new UserError('Die Seite leitet zu oft weiter. Bitte fügen Sie den Text direkt ein.');
  if (res.status === 401 || res.status === 403) throw new UserError('Die Seite lässt kein automatisches Lesen zu. Bitte kopieren Sie den Artikeltext in das große Feld.');
  if (res.status === 404 || res.status === 410) throw new UserError('Unter dieser Web-Adresse gibt es keine Seite. Bitte prüfen Sie die Adresse.');
  if (!res.ok) throw new UserError('Die Seite meldet einen Fehler (' + res.status + '). Bitte fügen Sie den Text direkt ein.');
  const type = res.headers.get('content-type') || '';
  if (!/html|text\/plain|xml/i.test(type)) throw new UserError('Unter dieser Adresse liegt keine normale Webseite (zum Beispiel ein PDF). Bitte fügen Sie den Text direkt ein.');
  const html = decodeBody(await readBody(res), type);
  const text = /text\/plain/i.test(type) ? html : htmlToText(html);
  if (text.length < MIN_CHARS) {
    throw new UserError('Auf der Seite wurde kaum Text gefunden. Vielleicht wird sie erst im Browser aufgebaut oder ist nur für Mitglieder sichtbar. Bitte fügen Sie den Artikeltext direkt ein.');
  }
  return { text: text.slice(0, MAX_CHARS), title: pageTitle(html) };
}

module.exports = { fetchArticle, htmlToText, isPrivateIp, normalizeUrl, UserError, MAX_CHARS, MIN_CHARS };
