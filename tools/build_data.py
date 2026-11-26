#!/usr/bin/env python3
"""Baut data/signs.js aus tools/adac_raw.json.

- zerlegt die ADAC-Erläuterungen in Abschnitte (Regel / Gut zu wissen / Hinweis),
  nummerierte Listen mit Unterpunkten a), b), ...
- formuliert "Wer ein Fahrzeug führt, muss ..." in die direkte Ansprache um
  ("Du musst ..."); der Originaltext bleibt erhalten
- ergänzt einen kurzen Merksatz ("kurz") je Zeichen
- erzeugt Lückentext-Fragen zu Zahlen/Maßen (m, km/h, t, l, Minuten)

Aufruf:  python3 tools/build_data.py
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = json.loads((ROOT / "tools" / "adac_raw.json").read_text(encoding="utf-8"))

CATS = {
    "Vorschriftzeichen": "vorschrift",
    "Gefahrenzeichen": "gefahr",
    "Richtzeichen": "richt",
    "Verkehrseinrichtungen": "einrichtung",
    "Sonstige Zeichen": "sonstige",
    "Zusatzzeichen (Auswahl)": "zusatz",
}

# ---------------------------------------------------------------------------
# Merksätze: kurz, in Alltagssprache, mit den prüfungsrelevanten Zahlen.
# ---------------------------------------------------------------------------
KURZ = {
    # Vorschriftzeichen
    "201": "Bahnübergang: Die Bahn hat immer Vorrang. Parken verboten: innerorts 5 m, außerorts 50 m vor und hinter dem Kreuz.",
    "205": "Du bist wartepflichtig: Vorfahrt gewähren, anhalten nur wenn nötig.",
    "206": "Stopp: Immer vollständig anhalten (an der Haltlinie), dann Vorfahrt gewähren.",
    "208": "Engstelle: Der Gegenverkehr darf zuerst – du wartest.",
    "209-20": "Hier darfst du nur nach rechts weiterfahren.",
    "209-30": "Hier darfst du nur geradeaus weiterfahren.",
    "211-20": "Du musst genau hier rechts abbiegen.",
    "214-20": "Erlaubt sind nur geradeaus oder rechts.",
    "215": "Kreisverkehr: rechts herum fahren, Mittelinsel nicht überfahren, auf der Fahrbahn nicht halten.",
    "220": "Einbahnstraße: nur in Pfeilrichtung befahren.",
    "222-20": "Am Hindernis rechts vorbeifahren.",
    "223.1": "Der Seitenstreifen ist freigegeben – wie einen rechten Fahrstreifen benutzen.",
    "223.2": "Die Freigabe des Seitenstreifens endet.",
    "223.3": "Seitenstreifen räumen: zurück auf die Fahrbahn wechseln.",
    "224": "Bushaltestelle: 15 m vor und hinter dem Schild nicht parken.",
    "229": "Taxenstand: Halten verboten – außer für wartende Taxen.",
    "237": "Radweg mit Benutzungspflicht. Andere Fahrzeuge haben dort nichts zu suchen.",
    "238": "Reitweg mit Benutzungspflicht für Reiter (auch wer Pferde führt).",
    "239": "Nur für Fußgänger. Ist Fahrverkehr per Zusatzzeichen erlaubt: Schrittgeschwindigkeit.",
    "240": "Gemeinsamer Geh- und Radweg: Radfahrer müssen ihn benutzen und auf Fußgänger Rücksicht nehmen.",
    "241": "Getrennter Rad- und Gehweg: Radfahrer müssen ihre Seite benutzen.",
    "242.1": "Fußgängerzone beginnt – Fahrzeuge nur, wenn ein Zusatzzeichen es erlaubt (dann Schrittgeschwindigkeit).",
    "242.2": "Ende der Fußgängerzone.",
    "244.1": "Fahrradstraße: Andere Fahrzeuge nur mit Zusatzzeichen, max. 30 km/h, Radfahrer dürfen nebeneinander fahren.",
    "244.2": "Ende der Fahrradstraße.",
    "244.3": "Fahrradzone: wie Fahrradstraße, nur als Zone – max. 30 km/h, andere Fahrzeuge nur mit Zusatzzeichen.",
    "244.4": "Ende der Fahrradzone.",
    "245": "Busspur: nur für Linienbusse (und Schulbusse). Taxis, Räder usw. nur mit Zusatzzeichen.",
    "250": "Durchfahrt für alle Fahrzeuge verboten. Fahrräder und Motorräder darfst du schieben.",
    "251": "Verbot für Autos und andere mehrspurige Kraftfahrzeuge.",
    "253": "Verbot für Kfz über 3,5 t (und Zugmaschinen). Pkw und Busse sind ausgenommen.",
    "254": "Verbot für Radfahrer und E-Scooter.",
    "255": "Verbot für Motorräder, Kleinkrafträder und Mofas.",
    "257-50": "Verbot für Mofas.",
    "257-51": "Verbot für Reiter.",
    "259": "Verbot für Fußgänger.",
    "260": "Verbot für alle Kraftfahrzeuge – also Motorräder, Mofas und Autos.",
    "261": "Verbot für Fahrzeuge, die gefährliche Güter geladen haben (orange Warntafel).",
    "262": "Verbot, wenn dein Fahrzeug tatsächlich schwerer ist als angegeben.",
    "263": "Verbot, wenn eine Achse tatsächlich mehr wiegt als angegeben.",
    "264": "Verbot, wenn dein Fahrzeug (inkl. Spiegel) breiter ist als angegeben.",
    "265": "Verbot, wenn dein Fahrzeug (inkl. Ladung) höher ist als angegeben.",
    "266": "Verbot, wenn dein Fahrzeug (bzw. Gespann) länger ist als angegeben.",
    "267": "Einfahrt verboten – von dieser Seite darfst du nicht hineinfahren.",
    "268": "Nur mit Schneeketten weiterfahren.",
    "269": "Verbot für Fahrzeuge mit mehr als 20 l wassergefährdender Ladung.",
    "270.1": "Umweltzone beginnt: Einfahrt nur mit passender Plakette (Zusatzzeichen).",
    "270.2": "Ende der Umweltzone.",
    "272": "Wenden verboten.",
    "273": "Lkw über 3,5 t müssen den angegebenen Mindestabstand einhalten.",
    "274": "Höchstgeschwindigkeit: schneller als angegeben ist verboten.",
    "274.1": "Tempo-30-Zone beginnt – gilt bis zum Zonenende, in der Regel rechts vor links.",
    "274.2": "Ende der Tempo-30-Zone.",
    "275": "Mindestgeschwindigkeit: langsamer darfst du nicht fahren (außer Wetter/Verkehr zwingen dich).",
    "276": "Überholverbot für Kfz: keine mehrspurigen Fahrzeuge überholen. Einspurige (z. B. Radfahrer) sind erlaubt.",
    "277": "Überholverbot nur für Kfz über 3,5 t (und Zugmaschinen). Pkw und Busse dürfen überholen.",
    "277.1": "Hier darfst du mit dem Auto auch Radfahrer und Motorräder nicht überholen.",
    "278": "Das angeordnete Tempolimit endet.",
    "279": "Die Mindestgeschwindigkeit endet.",
    "280": "Das Überholverbot für alle Kfz endet.",
    "281": "Das Überholverbot für Kfz über 3,5 t endet.",
    "281.1": "Das Verbot, einspurige Fahrzeuge zu überholen, endet.",
    "282": "Alle Tempolimits und Überholverbote auf dieser Strecke sind aufgehoben.",
    "283": "Absolutes Haltverbot: Halten auf der Fahrbahn verboten – auch nicht kurz.",
    "286": "Eingeschränktes Haltverbot: max. 3 Minuten halten, außer zum Ein-/Aussteigen oder Be-/Entladen.",
    "290.1": "Zone mit eingeschränktem Haltverbot: max. 3 Minuten halten (außer Ein-/Aussteigen, Laden).",
    "290.2": "Die Zone mit eingeschränktem Haltverbot endet.",
    "293": "Zebrastreifen: Darauf und 5 m davor nicht halten. Fußgänger haben Vorrang.",
    "294": "Haltlinie: Hier anhalten (bei Stoppschild, Rotlicht, Polizei oder Schranke).",
    "295": "Durchgezogene Linie: nicht überfahren – auch nicht teilweise.",
    "296": "Einseitige Fahrstreifenbegrenzung: Von der durchgezogenen Seite nicht überfahren, von der gestrichelten Seite (Fahrstreifen B) ist es erlaubt.",
    "297": "Pfeile: rechtzeitig einordnen und der Pfeilrichtung folgen. Auf der Pfeilstrecke nicht halten.",
    "297.1": "Achtung: Gleich kommt eine durchgezogene Linie oder der Fahrstreifen endet.",
    "298": "Sperrfläche: nicht befahren, nicht darauf halten oder parken.",
    "299": "Zickzacklinie: Halten bzw. Parken ist in diesem Bereich verboten.",
    # Gefahrzeichen
    "101": "Allgemeine Gefahrstelle – ein Zusatzzeichen nennt meist die Gefahr.",
    "102": "An der Kreuzung gilt rechts vor links.",
    "103": "Rechtskurve.",
    "105": "Doppelkurve, die zuerst nach rechts führt.",
    "108": "Starkes Gefälle – ggf. kleineren Gang wählen.",
    "110": "Starke Steigung.",
    "112": "Unebene Fahrbahn.",
    "114": "Schleuder- oder Rutschgefahr bei Nässe oder Schmutz.",
    "117": "Seitenwind.",
    "120": "Die Fahrbahn wird (beidseitig) enger.",
    "121": "Die Fahrbahn wird auf der rechten Seite enger.",
    "123": "Baustelle (Arbeitsstelle).",
    "124": "Stau – Stauende möglich.",
    "125": "Gegenverkehr (z. B. auf sonst einbahnig befahrenen Strecken).",
    "131": "Ampel voraus.",
    "133": "Fußgänger auf der Fahrbahn möglich.",
    "136": "Kinder – z. B. Schule oder Spielplatz in der Nähe.",
    "138": "Radfahrer kreuzen oder fahren ein.",
    "142": "Wildwechsel.",
    "151": "Bahnübergang (ohne Schranken oder mit Schranken).",
    "156": "Bahnübergang: dreistreifige Bake, etwa 240 m davor.",
    "157": "Dreistreifige Bake: noch etwa 240 m bis zum Bahnübergang.",
    "159": "Zweistreifige Bake: noch etwa 160 m bis zum Bahnübergang.",
    "162": "Einstreifige Bake: noch etwa 80 m bis zum Bahnübergang.",
    # Richtzeichen
    "301": "Du hast Vorfahrt – aber nur an der nächsten Kreuzung oder Einmündung.",
    "306": "Vorfahrtstraße: Vorfahrt bis auf Widerruf. Außerorts darfst du hier auf der Fahrbahn nicht parken.",
    "307": "Die Vorfahrtstraße endet – danach gilt wieder, was die nächsten Zeichen (oder rechts vor links) sagen.",
    "308": "Engstelle: Du hast Vorrang vor dem Gegenverkehr.",
    "310": "Ortsbeginn: Ab hier gelten die Innerorts-Regeln (z. B. 50 km/h).",
    "311-50": "Ortsende: Ab hier gelten die Außerorts-Regeln (z. B. 100 km/h für Pkw).",
    "314": "Parken erlaubt – Zusatzzeichen können es einschränken (Dauer, Parkscheibe, Bewohner …).",
    "314.1": "Parkraumbewirtschaftungszone: nur mit Parkschein oder Parkscheibe parken.",
    "314.2": "Ende der Parkraumbewirtschaftungszone.",
    "315": "Parken auf dem Gehweg erlaubt (wie abgebildet) – nur für Fahrzeuge bis 2,8 t.",
    "318": "Parkscheibe: Ankunftszeit auf die nächste halbe Stunde einstellen und gut sichtbar auslegen.",
    "325.1": "Verkehrsberuhigter Bereich (Spielstraße): Schrittgeschwindigkeit, Kinder dürfen überall spielen, parken nur auf markierten Flächen.",
    "325.2": "Ende des verkehrsberuhigten Bereichs – beim Ausfahren musst du allen anderen Vorrang lassen.",
    "327": "Tunnel: Abblendlicht einschalten, nicht wenden.",
    "328": "Nothalte- und Pannenbucht: Halten nur im Notfall oder bei einer Panne.",
    "330.1": "Autobahn: nur für Kfz, die schneller als 60 km/h fahren können. Richtgeschwindigkeit 130 km/h.",
    "330.2": "Ende der Autobahn.",
    "331.1": "Kraftfahrstraße: nur für Kfz, die schneller als 60 km/h fahren können. Halten und Wenden verboten.",
    "331.2": "Ende der Kraftfahrstraße.",
    "340": "Gestrichelte Leitlinie: Überfahren ist erlaubt, wenn niemand gefährdet wird.",
    "341": "Wartelinie: Empfehlung, hier zu warten, wenn du wartepflichtig bist.",
    "342": "Haifischzähne: Du bist wartepflichtig – die Spitzen zeigen auf dich.",
    "350": "Hinweis auf einen Zebrastreifen – Fußgänger haben Vorrang.",
    "357": "Sackgasse – für Autos geht es nicht weiter.",
    "357-50": "Sackgasse, die für Fußgänger und Radfahrer durchlässig ist.",
    "394": "Laterne brennt nicht die ganze Nacht: Parkende Fahrzeuge müssen ggf. beleuchtet sein.",
    "448.1": "Autohof nahe der Autobahnausfahrt.",
    "450": "Ankündigungsbaken: 300 m, 200 m und 100 m vor der Ausfahrt.",
    "590": "Blockumfahrung: Du wirst über vorgeschriebene Fahrtrichtungen um einen Block geführt.",
    # Verkehrseinrichtungen
    "600": "Absperrung: nicht befahren, am Hindernis vorbeifahren.",
    "605": "Leitbake: zeigt, auf welcher Seite du vorbeifahren musst – Fläche nicht befahren.",
    "610": "Leitkegel (Pylone): abgesperrte Fläche nicht befahren.",
    "615": "Fahrbare Absperrtafel: gesperrten Bereich umfahren.",
    "616": "Fahrbare Absperrtafel mit Blinkpfeil: in Pfeilrichtung vorbeifahren.",
    "620-40": "Leitpfosten rechts – stehen in der Regel alle 50 m.",
    "620-41": "Leitpfosten links – stehen in der Regel alle 50 m.",
    "625": "Richtungstafel: zeigt den Verlauf einer scharfen Kurve.",
    "628": "Leitschwelle mit Leitbake: Fläche nicht befahren.",
    "629": "Leitbord mit Leitbake: Fläche nicht befahren.",
    # Sonstige
    "720": "Grünpfeil: Bei Rot nach rechts abbiegen erlaubt – aber erst nach Anhalten an der Haltlinie und ohne andere zu behindern.",
    "721": "Grünpfeil nur für Radfahrer: Bei Rot dürfen Radfahrer nach dem Anhalten rechts abbiegen.",
    # Zusatzzeichen
    "1000-32": "Radfahrer kreuzen von links und rechts – besonders auf Radverkehr achten.",
    "1000-33": "In der Einbahnstraße kommen dir Radfahrer entgegen.",
    "1004-32": "In 100 m kommt ein Stoppschild.",
    "1010-70": "Parken für Carsharing-Fahrzeuge erlaubt.",
    "1020-30": "Anlieger frei: Nur wer ein Ziel an der Straße hat (Anwohner, Besucher, Lieferanten), darf hinein.",
    "1024-21": "Carsharing-Fahrzeuge dürfen hier parken.",
    "1026-61": "Elektrofahrzeuge sind ausgenommen bzw. zugelassen (z. B. Busspur, Parken).",
    "1031": "Freistellung von der Umweltzone für Fahrzeuge mit der abgebildeten Plakette.",
    "1052-35": "Das Verbot gilt nur für Fahrzeuge über der angegebenen Gesamtmasse (z. B. 7,5 t).",
    "1053-34": "Das Haltverbot gilt nur auf dem Seitenstreifen.",
    "1053-35": "Das Tempolimit gilt nur bei nasser Fahrbahn.",
    "1060-31": "Das Haltverbot gilt auch auf dem Seitenstreifen.",
    "1060-32": "Das Lkw-Überholverbot gilt auch für Busse und Pkw mit Anhänger.",
}

# Textbausteine aus den Originaltexten, die bei einzelnen Zeichen doppelt vorkommen
DROP_LINES = {
    "253": ["Die Zeichen 250 bis 261 (Verkehrsverbote) untersagen die Verkehrsteilnahme ganz oder teilweise mit dem angegebenen Inhalt. Verbot für Kraftfahrzeuge mit einer zulässigen Gesamtmasse über 3,5 t, einschließlich ihrer Anhänger, und für Zugmaschinen. Ausgenommen Personenkraftwagen und Kraftomnibusse"],
}

LABELS = [
    (re.compile(r"^Ge- oder Verbote?\s*[:.]?\s*$"), "regel"),
    (re.compile(r"^Erläuterung\s*[:.]?\s*$"), "info"),
]
NO_INFO = "Keine weiterführenden Informationen vorhanden."


def du_form(s: str) -> str:
    """Amtsdeutsch -> direkte Ansprache (nur sichere Muster)."""
    rules = [
        (r"\bWer ein Fahrzeug führt, muss\b", "Du musst"),
        (r"\bWer ein Fahrzeug führt, darf\b", "Du darfst"),
        (r"\bWer ein Fahrzeug führt, hat\b", "Du hast"),
        (r"\bWer ein mehrspuriges Kraftfahrzeug führt, darf\b", "Mit einem mehrspurigen Kraftfahrzeug darfst du"),
        (r"\bWer ein Kraftfahrzeug mit einer zulässigen Gesamtmasse über 3,5 t oder eine Zugmaschine führt, darf\b",
         "Mit einem Kraftfahrzeug über 3,5 t zulässiger Gesamtmasse oder einer Zugmaschine darfst du"),
        (r"\bWer reitet, darf\b", "Wenn du reitest, darfst du"),
        (r"\bWer zu Fuß geht, darf\b", "Zu Fuß darfst du"),
    ]
    out = s
    for pat, rep in rules:
        if re.search(pat, out):
            out = re.sub(pat, rep, out)
            # Folgeverben im selben Satz anpassen
            out = re.sub(r"\bund darf\b", "und darfst", out)
            out = re.sub(r"\bund muss\b", "und musst", out)
            # "Du darfst nicht die Fahrbahn ..." passt; "Mit ... darfst du" ebenso
    return out


def join_wrapped(lines):
    """Zeilen zusammenführen, die im Original nur umbrochen wurden."""
    res = []
    for raw in lines:
        if res and res[-1][1].endswith(" ") and not res[-1][1].strip().endswith((":", ".")) and raw.strip():
            prev_raw = res[-1][1]
            res[-1] = (prev_raw.strip() + " " + raw.strip(), raw)
        else:
            res.append((raw.strip(), raw))
    return [r[0] for r in res]


def parse_sections(sid, text):
    text = text.replace("\r", "")
    if text.strip() == NO_INFO or not text.strip():
        return []
    lines = join_wrapped(text.split("\n"))
    drops = DROP_LINES.get(sid, [])
    sections = []
    cur = None

    def new_section(kind):
        nonlocal cur
        cur = {"kind": kind, "blocks": []}
        sections.append(cur)

    def last_list():
        if cur["blocks"] and cur["blocks"][-1]["t"] == "ol":
            return cur["blocks"][-1]
        return None

    for line in lines:
        if not line:
            continue
        if line in drops:
            continue
        kind = None
        for rx, k in LABELS:
            if rx.match(line):
                kind = k
        if kind:
            new_section(kind)
            continue
        if cur is None:
            new_section("hinweis")

        m_num_only = re.match(r"^(\d+)\.\s*$", line)
        m_num_sub = re.match(r"^(\d+)\.\s+([a-h])\)\s*(.*)$", line)
        m_num = re.match(r"^(\d+)\.\s+(.*)$", line)
        m_sub = re.match(r"^([a-h])\)\s*(.*)$", line)

        if m_num_only or m_num_sub or m_num:
            lst = last_list()
            if not lst:
                lst = {"t": "ol", "items": []}
                cur["blocks"].append(lst)
            if m_num_only:
                lst["items"].append({"text": "", "sub": []})
            elif m_num_sub:
                lst["items"].append({"text": "", "sub": [du_form(m_num_sub.group(3))]})
            else:
                lst["items"].append({"text": du_form(m_num.group(2)), "sub": []})
            continue
        if m_sub:
            lst = last_list()
            if not lst:
                lst = {"t": "ol", "items": [{"text": "", "sub": []}]}
                cur["blocks"].append(lst)
            lst["items"][-1]["sub"].append(du_form(m_sub.group(2)))
            continue
        lst = last_list()
        if lst and line[0].islower():
            item = lst["items"][-1]
            item["tail"] = (item.get("tail", "") + " " + line).strip()
            continue
        if line.endswith(":"):
            cur["blocks"].append({"t": "lead", "text": du_form(line)})
        else:
            cur["blocks"].append({"t": "p", "text": du_form(line)})

    # leere Abschnitte entfernen
    return [s for s in sections if s["blocks"]]


# ---------------------------------------------------------------------------
# Lückentext-Fragen zu Zahlen
# ---------------------------------------------------------------------------
NUM_RX = re.compile(r"(?<![\d,])(?<!\d )(\d+(?:,\d+)?|drei)\s?(m|km/h|t|l|Minuten)(?![\w/-])")


def iter_texts(sections):
    """Liefert einzelne, möglichst kurze Aussagen (Unterpunkte mit ihrem Satzrahmen)."""
    for s in sections:
        for b in s["blocks"]:
            if b["t"] in ("p", "lead"):
                yield b["text"]
            elif b["t"] == "ol":
                for it in b["items"]:
                    if it["text"]:
                        yield it["text"] + (" … " + it["tail"] if it.get("tail") and not it["sub"] else "")
                    for sub in it["sub"]:
                        frame = " ".join(x for x in [it["text"], sub.rstrip(","), it.get("tail", "")] if x)
                        yield frame


SENT_RX = re.compile(r"(?<=[.!?])\s+(?=[A-ZÄÖÜ])")


def sentences(txt):
    # "z. B." und Abkürzungen nicht als Satzende behandeln
    protected = txt.replace("z. B.", "z.\u00a0B.")
    return [x.replace("z.\u00a0B.", "z. B.") for x in SENT_RX.split(protected)]


def make_clozes(sign):
    out = []
    seen = set()
    name = sign["name"]
    for txt in iter_texts(sign["sections"]):
        for sent in sentences(txt):
            if "wie „" in sent or "Beispiele" in sent:
                continue
            sent = sent.replace("drei Minuten", "3 Minuten")
            for m in NUM_RX.finditer(sent):
                val, unit = m.group(1), m.group(2)
                if f"{val} {unit}" in name:
                    continue
                q = sent[: m.start()] + "___" + sent[m.end():]
                key = (q, val)
                if key in seen:
                    continue
                seen.add(key)
                out.append({"q": q, "a": val, "unit": unit})
    return out


def main():
    signs = []
    for r in RAW:
        sid = r["id"]
        sections = parse_sections(sid, r["text"])
        link = None
        if r["links"]:
            link = "https://www.adac.de" + r["links"][0] if r["links"][0].startswith("/") else r["links"][0]
        s = {
            "id": sid,
            "nr": r["nr"],
            "name": r["name"],
            "cat": CATS[r["cat"]],
            "img": f"img/{sid}.png",
            "kurz": KURZ.get(sid),
            "sections": sections,
            "original": "" if r["text"].strip() == NO_INFO else r["text"].strip(),
            "link": link,
            "video": r["videos"][0] if r["videos"] else None,
        }
        s["clozes"] = make_clozes(s)
        signs.append(s)

    js = "// Automatisch erzeugt von tools/build_data.py – nicht von Hand bearbeiten.\n"
    js += "// Quelle: https://www.adac.de/verkehr/recht/verkehrszeichen/\n"
    js += "window.SIGNS = " + json.dumps(signs, ensure_ascii=False, indent=0) + ";\n"
    (ROOT / "data" / "signs.js").write_text(js, encoding="utf-8")

    n_cl = sum(len(s["clozes"]) for s in signs)
    print(f"{len(signs)} Zeichen, {sum(1 for s in signs if s['kurz'])} Merksätze, {n_cl} Lückentext-Fragen")


if __name__ == "__main__":
    main()
