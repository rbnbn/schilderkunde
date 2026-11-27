export type CatKey =
  | "vorschrift"
  | "gefahr"
  | "richt"
  | "zusatz"
  | "einrichtung"
  | "sonstige"

export type LevelKey =
  | "neu"
  | "gesehen"
  | "lernen"
  | "festigen"
  | "sicher"
  | "gemeistert"

export type QuestionType = "name" | "bild" | "cloze"

export type Block =
  | { t: "p"; text: string }
  | { t: "lead"; text: string }
  | {
      t: "ol"
      items: { text?: string; sub: string[]; tail?: string }[]
    }

export interface Section {
  kind: "regel" | "info" | "hinweis"
  blocks: Block[]
}

export interface Cloze {
  q: string
  a: string
  unit: string
}

export interface Sign {
  id: string
  nr: string
  name: string
  cat: CatKey
  img: string
  kurz: string | null
  sections: Section[]
  original: string
  link: string | null
  video: string | null
  clozes: Cloze[]
}

export interface HistEntry {
  t: number
  ok: 0 | 1
  ty: QuestionType
  ms: number
}

/** Lernzustand einer Karte. S = Stabilität des Gedächtnisses in Tagen. */
export interface Card {
  views: number
  S: number
  last: number
  due: number
  reps: number
  right: number
  wrong: number
  lapses: number
  hist: HistEntry[]
  first?: number
  seenAt?: number
}

export interface Settings {
  newPerSession: number
  sessionSize: number
  cats: CatKey[]
}

/** Gespeicherter Lernstand. Das Format ist identisch zur alten App (Schlüssel schilderkunde.v1). */
export interface AppState {
  v: 1
  cards: Record<string, Card>
  conf: Record<string, Record<string, number>>
  days: Record<string, { n: number; ok: number }>
  settings: Settings
}
