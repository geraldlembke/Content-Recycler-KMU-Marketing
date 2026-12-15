'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { validate, normalize, problemList, sentenceCount, styleProblems } = require('../lib/validate');
const { htmlToText, isPrivateIp, normalizeUrl } = require('../lib/article');

const SRC = 'Im Jahr 2025 stellte die Muster GmbH 47 neue Mitarbeitende ein. Der Umsatz stieg auf 1.200 Tonnen, das sind 3,5 Prozent mehr.';
const good = () => normalize({
  linkedin: '47 neue Mitarbeitende hat die Muster GmbH 2025 eingestellt. Was bedeutet das für Ihr Team?',
  newsletter: { betreff: 'Neue Gesichter bei Muster', saetze: ['Die Muster GmbH wächst.', 'Sie stellte 47 Menschen ein.', 'Lesen Sie, wie das gelingt.'] },
  instagram: { text: 'Willkommen im Team!', hashtags: ['#Mittelstand', 'Team', '#Wachstum'] },
  slogans: ['Menschen zuerst.', 'Gemeinsam wachsen.', 'Mit Muster nach vorn.'],
});

test('gültige Ausgabe besteht alle Prüfungen', () => {
  const { cards } = validate(good(), SRC);
  assert.deepStrictEqual(problemList(cards), []);
});
test('erfundene Zahl wird erkannt', () => {
  const o = good(); o.linkedin = '47 Betriebe, davon 99 neu.';
  assert.ok(problemList(validate(o, SRC).cards).some(p => p.includes('99')));
});
test('Zahlenformate aus dem Artikel gelten', () => {
  const o = good(); o.slogans[0] = '1200 Tonnen und 3,5 Prozent.';
  assert.deepStrictEqual(problemList(validate(o, SRC).cards), []);
});
test('LinkedIn muss mit Zahl beginnen und höchstens 900 Zeichen haben', () => {
  const o = good(); o.linkedin = 'Wir stellten 47 ein.';
  assert.ok(problemList(validate(o, SRC).cards).some(p => p.includes('Beginnt mit einer Zahl')));
  o.linkedin = '47 ' + 'a'.repeat(900);
  assert.ok(problemList(validate(o, SRC).cards).some(p => p.includes('von 900')));
});
test('ohne Zahl im Artikel: kein Zahlenzwang, Hinweis, Zahlen verboten', () => {
  const src = 'Die Muster GmbH stellt neue Leute ein und wächst weiter.';
  const o = good(); o.linkedin = 'Die Muster GmbH wächst.'; o.newsletter.saetze[1] = 'Sie stellt ein.'; 
  const v = validate(o, src);
  assert.strictEqual(v.sourceHasNumbers, false);
  assert.deepStrictEqual(problemList(v.cards), []);
  o.linkedin = '5 Leute kamen.';
  assert.ok(problemList(validate(o, src).cards).length > 0);
});
test('Hashtags: genau drei, verschieden', () => {
  const o = good(); o.instagram.hashtags = ['#a', '#A', '#b'];
  assert.ok(problemList(validate(o, SRC).cards).some(p => p.includes('Hashtags')));
});
test('Newsletter: genau drei Sätze', () => {
  const o = good(); o.newsletter.saetze = ['Eins. Zwei.', 'Drei.', 'Vier.'];
  assert.ok(problemList(validate(o, SRC).cards).some(p => p.includes('drei Sätze')));
  assert.strictEqual(sentenceCount('Das kostet z. B. 3,5 Mio. Euro im Jahr.'), 1);
});
test('Stilmuster werden gefunden', () => {
  assert.ok(styleProblems('Das ist nicht schnell, sondern langsam.').length);
  assert.ok(styleProblems('Nicht nur Preise, sondern auch Qualität zählen.').length);
  assert.ok(styleProblems('Das ist kein Engpass, das ist ein Strukturbruch.').length);
  assert.strictEqual(styleProblems('Wir hören zu und handeln.').length, 0);
});
test('HTML wird zu Text, Navigation und Skripte fallen weg', () => {
  const body = '<p>' + 'Das ist ein langer Absatz über Mitarbeitende &amp; Kunden. '.repeat(8) + '</p>';
  const t = htmlToText('<html><nav>Menü</nav><script>var x=1</script><article>' + body + '</article><footer>Impressum</footer></html>');
  assert.ok(t.includes('Mitarbeitende & Kunden'));
  assert.ok(!t.includes('Menü') && !t.includes('var x') && !t.includes('Impressum'));
});
test('Interne Adressen werden blockiert', () => {
  for (const ip of ['127.0.0.1', '10.0.0.5', '192.168.1.1', '169.254.169.254', '::1', 'fd00::1']) assert.ok(isPrivateIp(ip), ip);
  assert.ok(!isPrivateIp('8.8.8.8'));
  assert.throws(() => normalizeUrl('http://'), /Web-Adresse/);
});
