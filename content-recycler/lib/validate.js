// Prüft die erzeugten Texte. Alles hier läuft im Programm, unabhängig vom Sprachmodell.
'use strict';

const LINKEDIN_MAX = 900;
const INSTAGRAM_MAX = 300;

// Zahlen im Text finden. Wir vergleichen nur die Ziffernfolge, so zählen "1.200", "1200" und "1 200" gleich.
function numbersIn(text) {
  const out = new Set();
  const re = /\d+(?:[.,   ]\d{3})*(?:[.,]\d+)?/g;
  for (const m of String(text).matchAll(re)) {
    out.add(m[0].replace(/\D/g, ''));
    // Auch die Teilstücke, falls ein Leerzeichen zwei getrennte Zahlen verbunden hat ("2024 45 Prozent").
    for (const part of m[0].split(/[\s  ]+/)) out.add(part.replace(/\D/g, ''));
  }
  out.delete('');
  return out;
}

function stripHashtags(text) { return String(text).replace(/#[\p{L}\p{N}_]+/gu, ' '); }

function inventedNumbers(output, sourceNumbers) {
  const found = [];
  for (const m of stripHashtags(output).matchAll(/\d+(?:[.,]\d+)*/g)) {
    const digits = m[0].replace(/\D/g, '');
    if (!sourceNumbers.has(digits)) found.push(m[0]);
  }
  return [...new Set(found)];
}

const ABBR = /\b(z\.\s?B|d\.\s?h|u\.\s?a|o\.\s?ä|v\.\s?a|ca|Nr|bzw|usw|etc|Mio|Mrd|Dr|Prof|inkl|ggf|evtl|vgl|St|Str|Tel)\./g;
function sentenceCount(text) {
  const t = String(text).replace(ABBR, m => m.replace(/\./g, '')).replace(/\d+\.(?=\s?\d)/g, m => m.replace('.', '')).trim();
  const parts = t.split(/(?<=[.!?…])["“”»)]?\s+(?=[A-ZÄÖÜ„"“»(\d])/);
  return parts.filter(p => p.trim()).length;
}

// Muster, die Gerald nicht mag.
const STYLE_PATTERNS = [
  [/\bnicht\s+nur\b[^.!?]{0,120}?\b(sondern|auch)\b/i, '„nicht nur …, sondern …“'],
  [/\bnicht\b[^.!?]{1,100}?,\s*sondern\b/i, '„nicht …, sondern …“'],
  [/\bkeine?[mnrs]?\b[^.!?]{1,80}?,\s*(das|es|dies)\s+ist\b/i, '„Das ist kein …, das ist …“'],
  [/\bweniger\b[^.!?]{1,80}?,\s*(als|sondern)\b/i, '„weniger …, als …“'],
  [/[—–]/, 'Gedankenstrich'],
];
function styleProblems(text) {
  const hits = [];
  for (const [re, label] of STYLE_PATTERNS) if (re.test(text)) hits.push(label);
  return hits;
}

function str(v) { return typeof v === 'string' ? v.trim() : ''; }
function cleanHashtag(h) { return '#' + str(h).replace(/^#+/, '').replace(/[^\p{L}\p{N}_]/gu, ''); }

// Bringt die Antwort des Sprachmodells in eine feste Form.
function normalize(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const nl = r.newsletter || {};
  const ig = r.instagram || {};
  return {
    linkedin: str(r.linkedin),
    newsletter: { betreff: str(nl.betreff), saetze: (Array.isArray(nl.saetze) ? nl.saetze : []).map(str).filter(Boolean) },
    instagram: { text: str(ig.text).replace(/#[\p{L}\p{N}_]+/gu, '').replace(/\s+/g, ' ').trim(),
      hashtags: (Array.isArray(ig.hashtags) ? ig.hashtags : []).map(cleanHashtag).filter(h => h.length > 1) },
    slogans: (Array.isArray(r.slogans) ? r.slogans : []).map(str).filter(Boolean),
  };
}

// Gibt für jede Karte eine Liste von Prüfungen zurück: { ok, text, hard }.
// "hard" heißt: Das Sprachmodell soll es noch einmal versuchen.
function validate(out, sourceText) {
  const src = numbersIn(sourceText);
  const sourceHasNumbers = src.size > 0;
  const cards = { linkedin: [], newsletter: [], instagram: [], slogans: [] };
  const add = (card, ok, text, hard = true) => cards[card].push({ ok, text, hard });
  const noInvent = (card, text) => {
    const bad = inventedNumbers(text, src);
    add(card, bad.length === 0, bad.length ? 'Enthält Zahlen, die nicht im Artikel stehen: ' + bad.join(', ') : 'Alle Zahlen stammen aus dem Artikel');
  };

  // LinkedIn
  const li = out.linkedin;
  add('linkedin', li.length > 0, 'Text vorhanden');
  add('linkedin', li.length <= LINKEDIN_MAX, li.length + ' von ' + LINKEDIN_MAX + ' Zeichen');
  if (sourceHasNumbers) add('linkedin', /^\d/.test(li), 'Beginnt mit einer Zahl aus dem Artikel');
  else add('linkedin', !/\d/.test(li), 'Der Artikel enthält keine Zahl. Der Post kommt deshalb ohne Zahl aus.');
  noInvent('linkedin', li);

  // Newsletter
  const nl = out.newsletter;
  add('newsletter', nl.betreff.length > 0 && nl.betreff.length <= 80, 'Betreffzeile mit ' + nl.betreff.length + ' Zeichen' + (nl.betreff.length > 80 ? ' (zu lang)' : ''));
  const oneEach = nl.saetze.every(s => sentenceCount(s) === 1);
  add('newsletter', nl.saetze.length === 3 && oneEach, nl.saetze.length === 3 && oneEach ? 'Genau drei Sätze' : 'Es sind nicht genau drei Sätze');
  noInvent('newsletter', nl.betreff + ' ' + nl.saetze.join(' '));

  // Instagram
  const ig = out.instagram;
  add('instagram', ig.text.length > 0 && ig.text.length <= INSTAGRAM_MAX, ig.text.length + ' von ' + INSTAGRAM_MAX + ' Zeichen im Text');
  const uniq = new Set(ig.hashtags.map(h => h.toLowerCase()));
  add('instagram', ig.hashtags.length === 3 && uniq.size === 3, ig.hashtags.length === 3 && uniq.size === 3 ? 'Genau drei Hashtags' : 'Es sind nicht genau drei verschiedene Hashtags');
  noInvent('instagram', ig.text);

  // Slogans
  const sl = out.slogans;
  add('slogans', sl.length === 3 && new Set(sl.map(s => s.toLowerCase())).size === 3, sl.length === 3 ? 'Genau drei Slogans' : 'Es sind nicht genau drei Slogans');
  add('slogans', sl.every(s => s.length <= 80), 'Jeder Slogan ist kurz (höchstens 80 Zeichen)');
  noInvent('slogans', sl.join(' '));

  // Stil (wird als Hinweis gezeigt, löst aber auch einen zweiten Versuch aus)
  const all = { linkedin: li, newsletter: nl.betreff + '. ' + nl.saetze.join(' '), instagram: ig.text, slogans: sl.join('\n') };
  for (const [card, text] of Object.entries(all)) {
    const hits = styleProblems(text);
    if (hits.length) add(card, false, 'Enthält ein Muster, das Sie nicht mögen: ' + hits.join(', '));
  }
  return { cards, sourceHasNumbers };
}

function problemList(cards) {
  const names = { linkedin: 'LinkedIn-Post', newsletter: 'Newsletter', instagram: 'Instagram', slogans: 'Slogans' };
  const out = [];
  for (const [card, checks] of Object.entries(cards)) for (const c of checks) if (!c.ok && c.hard) out.push(names[card] + ': ' + c.text);
  return out;
}

module.exports = { validate, normalize, problemList, numbersIn, inventedNumbers, sentenceCount, styleProblems, LINKEDIN_MAX, INSTAGRAM_MAX };
