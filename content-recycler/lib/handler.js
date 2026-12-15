// Gemeinsamer Ablauf für lokalen Server und Vercel.
'use strict';
const crypto = require('node:crypto');
const { fetchArticle, UserError, MIN_CHARS, MAX_CHARS } = require('./article');
const { generate, toCards } = require('./generate');

const hits = new Map();
function rateLimited(ip) {
  const now = Date.now(); const window = 60 * 60 * 1000; const max = Number(process.env.MAX_PER_HOUR || 30);
  const list = (hits.get(ip) || []).filter(t => now - t < window);
  list.push(now); hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return list.length > max;
}

function codeOk(given) {
  const wanted = process.env.ACCESS_CODE;
  if (!wanted) return true;
  const a = crypto.createHash('sha256').update(String(given || '')).digest();
  const b = crypto.createHash('sha256').update(wanted).digest();
  return crypto.timingSafeEqual(a, b);
}

async function handleGenerate(body, ip) {
  try {
    if (!codeOk(body && body.code)) return { status: 401, json: { error: 'Der Zugangscode stimmt nicht.', needsCode: true } };
    if (rateLimited(ip || 'x')) return { status: 429, json: { error: 'Es wurden sehr viele Anfragen gestellt. Bitte versuchen Sie es in einer Stunde noch einmal.' } };
    const url = String((body && body.url) || '').trim();
    let text = String((body && body.text) || '').trim();
    let title = '';
    if (!url && !text) return { status: 400, json: { error: 'Bitte geben Sie eine Web-Adresse ein oder fügen Sie einen Text ein.' } };
    if (text) {
      if (text.length < 100) return { status: 400, json: { error: 'Der Text ist sehr kurz. Bitte fügen Sie den ganzen Artikel ein, damit gute Texte entstehen.' } };
      text = text.slice(0, MAX_CHARS);
    } else {
      ({ text, title } = await fetchArticle(url));
    }
    const result = await generate(text);
    return { status: 200, json: { cards: toCards(result), source: { chars: text.length, title, hasNumbers: result.v.sourceHasNumbers }, warnings: result.problems.length } };
  } catch (e) {
    if (e instanceof UserError) return { status: e.status, json: { error: e.message } };
    console.error('Fehler:', e);
    return { status: 500, json: { error: 'Es ist ein unerwarteter Fehler aufgetreten. Bitte versuchen Sie es noch einmal.' } };
  }
}

module.exports = { handleGenerate, MIN_CHARS };
