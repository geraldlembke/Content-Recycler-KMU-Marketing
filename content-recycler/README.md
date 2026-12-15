# Content-Recycler

Eine kleine Webseite für das Marketing-Team. Man fügt eine Web-Adresse oder einen Artikeltext ein, drückt „Texte erzeugen“ und bekommt vier Karten untereinander:

1. LinkedIn-Post, höchstens 900 Zeichen, beginnt mit einer Zahl aus dem Artikel
2. Newsletter-Teaser aus drei Sätzen plus Betreffzeile
3. Kurzer Instagram-Text mit genau drei Hashtags
4. Drei Slogans

Jede Karte hat einen Kopieren-Knopf und eine Liste mit Prüfungen (grüner Haken oder Ausrufezeichen).

## Regeln für die Texte

- Zahlen stammen nur aus dem Artikel. Der Auftrag an das Sprachmodell sagt das ausdrücklich. Zusätzlich vergleicht die Anwendung jede Zahl im Ergebnis mit dem Artikel. Bei Abweichung bekommt das Modell einen zweiten Versuch, und die Karte zeigt ein Ausrufezeichen, falls es wieder misslingt.
- Enthält der Artikel keine Zahl, beginnt der LinkedIn-Post ohne Zahl, und die Karte weist darauf hin.
- Geprüft wird außerdem: 900 Zeichen, genau drei Sätze im Teaser, genau drei verschiedene Hashtags, genau drei Slogans, und die Stilmuster „nicht X, sondern Y“ sowie „nicht nur X, sondern auch Y“.

## Online stellen (ca. 15 Minuten, ohne Programmierkenntnisse)

Sie brauchen zwei Dinge: einen Schlüssel für den Textdienst und ein Konto bei Vercel, das die Seite im Internet bereitstellt.

**Schritt 1: Schlüssel holen**
1. Auf <https://console.anthropic.com> anmelden und ein Guthaben aufladen (5 bis 10 Euro reichen für viele hundert Durchläufe).
2. Unter „API Keys“ einen neuen Schlüssel erzeugen und kopieren. Er beginnt mit `sk-ant-`. Geben Sie ihn nur in Vercel ein (Schritt 3), nie in eine E-Mail oder einen Chat.

**Schritt 2: Seite bei Vercel anlegen**
1. Auf <https://vercel.com> mit Ihrem GitHub-Konto anmelden.
2. „Add New … → Project“ wählen und das Repository `Content-Recycler-KMU-Marketing` importieren.
3. Bei „Root Directory“ den Ordner `content-recycler` auswählen. Alles andere bleibt, wie es ist.

**Schritt 3: Schlüssel eintragen**
1. Vor dem Knopf „Deploy“ den Bereich „Environment Variables“ öffnen.
2. Name `ANTHROPIC_API_KEY`, Wert: Ihr Schlüssel aus Schritt 1. „Add“ drücken.
3. Empfohlen: Name `ACCESS_CODE`, Wert: ein Passwort für Ihr Team. Dann kann nur benutzen, wer es kennt, und niemand verbraucht fremd Ihr Guthaben.
4. „Deploy“ drücken. Nach etwa einer Minute zeigt Vercel die Adresse Ihrer Seite.

Hinweis: Der kostenlose Vercel-Tarif „Hobby“ ist für private Nutzung gedacht. Für den Firmeneinsatz nehmen Sie den Tarif „Pro“.

## Auf dem eigenen Rechner ausprobieren

Voraussetzung: Node.js ab Version 20.

```
cp .env.example .env     # Schlüssel in .env eintragen
node server.js           # dann http://localhost:3000 öffnen
npm test                 # automatische Tests (ohne echten Schlüssel)
```

## Technik in Kürze

- `public/index.html`: die Seite, ohne Zusatzprogramme.
- `api/generate.js`: Einstieg bei Vercel. `server.js`: derselbe Ablauf lokal.
- `lib/article.js`: liest eine Web-Adresse aus (blockiert interne Adressen, Zeitlimit, Größenlimit).
- `lib/generate.js`: Auftrag an das Modell (Standard `claude-sonnet-5-5`, änderbar mit `ANTHROPIC_MODEL`) und zweiter Versuch.
- `lib/validate.js`: alle Prüfungen.
- Der Schlüssel liegt nur auf dem Server (Umgebungsvariable). Der Browser sieht ihn nie.
- Pro Netzwerkadresse sind 30 Durchläufe pro Stunde erlaubt (`MAX_PER_HOUR` ändert das).
