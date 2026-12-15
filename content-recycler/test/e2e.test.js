'use strict';
// Ganzer Ablauf mit einem falschen Textdienst (kein echter Schlüssel nötig).
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');

const ARTICLE = 'Die Muster GmbH hat 2025 insgesamt 47 neue Mitarbeitende eingestellt. Der Umsatz stieg um 3,5 Prozent. Geschäftsführerin Anna Muster sagt, dass gute Zusammenarbeit im Team der wichtigste Grund sei. Die Firma sitzt in Mannheim und baut Maschinen für den Mittelstand.';
const answer = (linkedin) => JSON.stringify({ linkedin, newsletter: { betreff: 'Neue Gesichter', saetze: ['Die Muster GmbH wächst.', 'Es kamen 47 Menschen dazu.', 'Lesen Sie mehr.'] },
  instagram: { text: 'Willkommen im Team!', hashtags: ['#Mittelstand', '#Team', '#Mannheim'] }, slogans: ['Menschen zuerst.', 'Gemeinsam stark.', 'Muster macht Zukunft.'] });

test('zweiter Versuch korrigiert eine erfundene Zahl', async () => {
  let calls = 0;
  const mock = http.createServer((req, res) => {
    req.resume().on('end', () => {
      calls++;
      const text = calls === 1 ? answer('99 Betriebe vertrauen uns.') : answer('47 neue Mitarbeitende kamen 2025 zur Muster GmbH. Wie gelingt gute Zusammenarbeit?');
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ content: [{ type: 'text', text }] }));
    });
  });
  await new Promise(r => mock.listen(0, r));
  process.env.ANTHROPIC_API_KEY = 'test'; process.env.ANTHROPIC_BASE_URL = 'http://127.0.0.1:' + mock.address().port;
  const { handleGenerate } = require('../lib/handler');
  const { status, json } = await handleGenerate({ text: ARTICLE }, 'test');
  mock.close();
  assert.strictEqual(status, 200);
  assert.strictEqual(calls, 2);
  assert.strictEqual(json.warnings, 0);
  assert.strictEqual(json.cards.length, 4);
  assert.match(json.cards[0].text, /^47 /);
  assert.match(json.cards[2].text, /#Mittelstand #Team #Mannheim$/);
});

test('leere Eingabe und fehlender Schlüssel geben deutsche Meldungen', async () => {
  const { handleGenerate } = require('../lib/handler');
  assert.match((await handleGenerate({}, 'a')).json.error, /Web-Adresse/);
  delete process.env.ANTHROPIC_API_KEY;
  const r = await handleGenerate({ text: ARTICLE }, 'b');
  assert.strictEqual(r.status, 503);
  assert.match(r.json.error, /API-Schlüssel/);
});
