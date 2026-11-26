# Schilderkunde

Kleine Web-App zum Lernen der 300 Verkehrszeichen aus dem
[ADAC-Verkehrszeichenkatalog](https://www.adac.de/verkehr/recht/verkehrszeichen/), aufgebaut als
Karteikartensystem mit verteilter Wiederholung.

## Starten

`index.html` im Browser öffnen. Es braucht keinen Server und keinen Build-Schritt.
Der Lernfortschritt liegt im `localStorage` des Browsers. Unter **Lernen → Fortschritt sichern**
lässt er sich als JSON exportieren und wieder importieren.

## Wie gelernt wird

- **Abrufen statt Anschauen:** Jede Wiederholung ist eine Frage: Bild → Bedeutung,
  Bedeutung → Bild oder ein Lückentext zu Zahlen und Regeln („Du darfst bis zu ___ m …“).
- **Automatische Bewertung:** Richtig/falsch, Antwortzeit und „Weiß ich nicht“ bestimmen,
  wie stabil ein Zeichen im Gedächtnis ist. Eine Selbsteinschätzung ist nicht nötig.
- **Verteilte Wiederholung:** Jede Karte hat eine Stabilität *S* in Tagen. Sie wird fällig,
  sobald die geschätzte Erinnerung auf 90 % fällt. Erfolgreiche Wiederholungen mit großem
  Abstand steigern *S* stärker als Pauken am selben Tag.
- **Stufen:** Neu → Gesehen → Lernen (< 1 Tag) → Festigen (< 7 Tage) → Sicher (< 21 Tage) → Gemeistert.
- **Ähnliche Ablenker:** Je sicherer du bist, desto ähnlicher werden die falschen Antworten.
  Zeichen, die du schon einmal verwechselt hast, kommen bevorzugt als Ablenker.
- **Kleine Portionen:** Neue Zeichen werden erst vorgestellt und ein paar Karten später abgefragt.
  Was du falsch beantwortest, kommt in derselben Runde noch einmal.

## Daten neu erzeugen

| Datei | Inhalt |
| --- | --- |
| `tools/run.mjs`, `tools/extract.js` | lesen den ADAC-Katalog per Headless-Chrome aus (Chrome unter macOS) |
| `tools/convert_raw.py` | macht daraus `tools/adac_raw.json` und lädt fehlende Bilder |
| `tools/adac_raw.json` | Rohdaten: Nummer, Name, Kategorie, Bild-URL, Erläuterung |
| `tools/build_data.py` | baut `data/signs.js`: gegliederte Erläuterungen, „Du“-Form, Merksätze, Lückentexte |
| `img/` | Zeichenbilder (PNG, vom ADAC-CDN) |

```sh
node tools/run.mjs tools/extract.js extract.json   # nur nötig, wenn der ADAC-Katalog sich ändert
python3 tools/convert_raw.py extract.json
python3 tools/build_data.py
```

Die Merksätze (`KURZ` in `tools/build_data.py`) sind eigene Kurzfassungen. Der Originaltext des
ADAC ist in der Detailansicht jedes Zeichens aufklappbar.
