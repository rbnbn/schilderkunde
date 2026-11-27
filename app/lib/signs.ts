import data from "~/data/signs.json"
import type { CatKey, LevelKey, Sign } from "./types"

export const SIGNS = data as unknown as Sign[]
export const BY_ID: Record<string, Sign> = Object.fromEntries(
  SIGNS.map((s) => [s.id, s])
)

export const DAY = 86400000
export const MIN = 60000

export const CATS: Record<
  CatKey,
  { label: string; short: string; example: string; desc: string }
> = {
  vorschrift: {
    label: "Vorschriftzeichen",
    short: "Vorschrift",
    example: "274",
    desc: "Gebote und Verbote. Meist rund: rot umrandet = Verbot, blau = Gebot. Dazu gehören auch Markierungen wie Linien und Pfeile.",
  },
  gefahr: {
    label: "Gefahrzeichen",
    short: "Gefahr",
    example: "101",
    desc: "Rot umrandete Dreiecke mit der Spitze nach oben. Sie mahnen zu Vorsicht. Außerorts stehen sie meist 150–250 m vor der Gefahrstelle.",
  },
  richt: {
    label: "Richtzeichen",
    short: "Richt",
    example: "306",
    desc: "Geben Hinweise und regeln z. B. Vorfahrt, Parken, Ortschaften, Autobahnen und Wegweisung. Meist rechteckig.",
  },
  zusatz: {
    label: "Zusatzzeichen",
    short: "Zusatz",
    example: "1020-30",
    desc: "Weiße Schilder unter einem Hauptzeichen. Sie schränken es ein, erweitern es oder erklären es näher.",
  },
  einrichtung: {
    label: "Verkehrseinrichtungen",
    short: "Einrichtung",
    example: "605",
    desc: "Absperrungen, Baken, Leitkegel und Leitpfosten. Sie wirken wie Verkehrszeichen.",
  },
  sonstige: {
    label: "Sonstige Zeichen",
    short: "Sonstige",
    example: "720",
    desc: "Zum Beispiel der Grünpfeil an Ampeln.",
  },
}
export const CAT_ORDER: CatKey[] = [
  "vorschrift",
  "gefahr",
  "richt",
  "zusatz",
  "einrichtung",
  "sonstige",
]

export const LEVELS: { key: LevelKey; label: string; desc: string }[] = [
  { key: "neu", label: "Neu", desc: "Noch nie gesehen" },
  {
    key: "gesehen",
    label: "Gesehen",
    desc: "Angeschaut, aber noch nicht sicher abgerufen",
  },
  {
    key: "lernen",
    label: "Lernen",
    desc: "Frisch gelernt – hält noch keinen Tag",
  },
  { key: "festigen", label: "Festigen", desc: "Hält ein paar Tage" },
  { key: "sicher", label: "Sicher", desc: "Hält über eine Woche" },
  {
    key: "gemeistert",
    label: "Gemeistert",
    desc: "Hält drei Wochen und länger",
  },
]
export const LEVEL_IDX = Object.fromEntries(
  LEVELS.map((l, i) => [l.key, i])
) as Record<LevelKey, number>

/** Bild-URL unter Berücksichtigung des Basispfads (GitHub Pages: /schilderkunde/). */
export function imgUrl(s: Sign): string {
  return import.meta.env.BASE_URL + s.img
}

export function resolveSign(num: string): string | null {
  if (BY_ID[num]) return num
  const cand = SIGNS.find(
    (s) => s.id.startsWith(num + "-") || s.id.startsWith(num + ".")
  )
  return cand ? cand.id : null
}
