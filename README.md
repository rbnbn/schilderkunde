# Schilderkunde

Kleine Web-App zum Lernen der 300 Verkehrszeichen aus dem
[ADAC-Verkehrszeichenkatalog](https://www.adac.de/verkehr/recht/verkehrszeichen/), aufgebaut als
Karteikartensystem mit verteilter Wiederholung.

## Entwickeln und veröffentlichen

React + React Router (SPA-Modus), Tailwind CSS und [shadcn/ui](https://ui.shadcn.com)
(Preset `b6GMQNVxI`, Base UI). Benötigt Node ≥ 20 und pnpm.

```sh
pnpm install
pnpm dev            # http://localhost:5173/schilderkunde/
pnpm test           # Gedächtnismodell, Zusammenführen, Übernahme des alten Stands
pnpm typecheck
pnpm build          # → build/client (statisch, inkl. 404.html für direkte Links)
```

**GitHub Pages:** `.github/workflows/deploy.yml` baut bei jedem Push auf `main` und veröffentlicht
`build/client`. Einmalig unter *Settings → Pages → Source* **„GitHub Actions“** wählen.
Die App liegt unter `/schilderkunde/` (`basename` in `react-router.config.ts`).

Der Lernfortschritt liegt im `localStorage` des Browsers (Schlüssel `schilderkunde.v1`, Format
unverändert zur Vorgängerversion) und lässt sich unter **Lernen → Fortschritt sichern** als JSON
exportieren und importieren. Alte Adressen (`#/lernen/start`) werden weitergeleitet.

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
| `tools/build_data.py` | baut `app/data/signs.json`: gegliederte Erläuterungen, „Du“-Form, Merksätze, Lückentexte |
| `public/img/` | Zeichenbilder (PNG, vom ADAC-CDN) |

```sh
node tools/run.mjs tools/extract.js extract.json   # nur nötig, wenn der ADAC-Katalog sich ändert
python3 tools/convert_raw.py extract.json
python3 tools/build_data.py
```

Die Merksätze (`KURZ` in `tools/build_data.py`) sind eigene Kurzfassungen. Der Originaltext des
ADAC ist in der Detailansicht jedes Zeichens aufklappbar.
