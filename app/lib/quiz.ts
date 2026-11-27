/* Fragen erzeugen und Lernrunden zusammenstellen – Logik aus der bisherigen App übernommen. */
import { isDue, levelOf, mastery, retr } from "./model"
import { BY_ID, CAT_ORDER, SIGNS } from "./signs"
import type {
  AppState,
  CatKey,
  Cloze,
  LevelKey,
  QuestionType,
  Sign,
} from "./types"

const shuffle = <T,>(a: T[]): T[] => {
  const r = [...a]
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[r[i], r[j]] = [r[j], r[i]]
  }
  return r
}
const pick = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)]

export const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-zäöüß0-9]+/g, " ")
    .trim()
const STOP = new Set(
  "der die das und oder für mit von auf des den dem ein eine einer eines auch im in an zu zur zum bei nach über aller art sonstige".split(
    " "
  )
)
const words = (s: string) =>
  new Set(
    norm(s)
      .split(" ")
      .filter((w) => w.length > 2 && !STOP.has(w))
  )
function jaccard(a: Set<string>, b: Set<string>) {
  if (!a.size || !b.size) return 0
  let i = 0
  a.forEach((x) => {
    if (b.has(x)) i++
  })
  return i / (a.size + b.size - i)
}
const WORDS: Record<string, Set<string>> = Object.fromEntries(
  SIGNS.map((s) => [s.id, words(s.name)])
)
const numPart = (nr: string) => {
  const m = String(nr).match(/^\d+/)
  return m ? +m[0] : null
}

export function similarity(a: Sign, b: Sign): number {
  let v = 0
  if (a.cat === b.cat) v += 2
  const na = numPart(a.nr)
  const nb = numPart(b.nr)
  if (na !== null && na === nb) v += 3
  else if (na !== null && nb !== null && Math.abs(na - nb) <= 6) v += 1.5
  v += 5 * jaccard(WORDS[a.id], WORDS[b.id])
  return v
}

export function similarSigns(state: AppState, s: Sign, n = 4) {
  const conf = state.conf[s.id] || {}
  const confused = Object.entries(conf)
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => id)
    .filter((id) => BY_ID[id])
  const rest = SIGNS.filter((x) => x.id !== s.id && !confused.includes(x.id))
    .map((x) => ({ x, v: similarity(s, x) }))
    .sort((a, b) => b.v - a.v)
    .map((o) => o.x.id)
  return {
    confused: confused.slice(0, n),
    similar: rest.slice(0, Math.max(0, n - Math.min(confused.length, n))),
  }
}

function pickDistractors(
  state: AppState,
  s: Sign,
  n: number,
  hardness: number
): Sign[] {
  const conf = state.conf[s.id] || {}
  const target = norm(s.name)
  const scored = SIGNS.filter((x) => x.id !== s.id && norm(x.name) !== target)
    .map((x) => {
      let v = similarity(s, x) * (0.25 + hardness * 1.5) + Math.random() * 4
      if (conf[x.id]) v += Math.min(6, conf[x.id] * 3) * hardness + 1
      return { x, v }
    })
    .sort((a, b) => b.v - a.v)
  const out: Sign[] = []
  const names = new Set([target])
  for (const o of scored) {
    const nm = norm(o.x.name)
    if (names.has(nm)) continue
    names.add(nm)
    out.push(o.x)
    if (out.length === n) break
  }
  return out
}

const NUM_POOL: Record<string, string[]> = {
  m: ["3", "5", "10", "15", "20", "30", "50", "80", "100", "150", "160", "200", "240", "300"],
  "km/h": ["10", "20", "25", "30", "40", "50", "60", "70", "80", "100", "130"],
  t: ["2,8", "3,5", "5", "7,5", "12"],
  l: ["5", "10", "20", "50", "100"],
  Minuten: ["1", "2", "3", "5", "10", "15"],
}
function numericOptions(cz: Cloze): string[] {
  const pool = NUM_POOL[cz.unit] || [cz.a]
  const val = (x: string) => parseFloat(x.replace(",", "."))
  const others = pool
    .filter((x) => x !== cz.a)
    .map((x) => ({
      x,
      d: Math.abs(Math.log(val(x) / val(cz.a))) + Math.random() * 0.8,
    }))
    .sort((a, b) => a.d - b.d)
    .slice(0, 3)
    .map((o) => o.x)
  return shuffle([cz.a, ...others])
}

// ------------------------------------------------------------------
// Fragen
// ------------------------------------------------------------------
export type Question =
  | { type: "name" | "bild"; s: Sign; options: Sign[]; answer: string }
  | { type: "cloze"; s: Sign; cz: Cloze; options: string[]; answer: string }

export function makeQuestion(
  state: AppState,
  id: string,
  lastType: QuestionType | undefined
): Question {
  const s = BY_ID[id]
  const c = state.cards[id]
  const S = c ? c.S : 0
  const hardness = Math.max(
    0,
    Math.min(1, Math.log(1 + S * 4) / Math.log(1 + 14 * 4))
  )
  let type: QuestionType
  if (S < 0.3) type = Math.random() < 0.7 ? "name" : "bild"
  else {
    const types: QuestionType[] = ["name", "bild"]
    if (s.clozes.length) types.push("cloze")
    const filtered = types.filter((t) => t !== lastType)
    type = pick(filtered.length ? filtered : types)
  }
  if (type === "cloze") {
    const cz = pick(s.clozes)
    return { type, s, cz, options: numericOptions(cz), answer: cz.a }
  }
  const options = shuffle([s, ...pickDistractors(state, s, 3, hardness)])
  return { type, s, options, answer: s.id }
}

// ------------------------------------------------------------------
// Lernrunde zusammenstellen
// ------------------------------------------------------------------
export interface QueueItem {
  id: string
  kind: "intro" | "quiz"
  fresh?: boolean
  retry?: boolean
  extra?: boolean
}

export function sessionPreview(state: AppState, cats: CatKey[]) {
  const now = Date.now()
  const pool = SIGNS.filter((s) => cats.includes(s.cat))
  const due = pool.filter((s) => isDue(state.cards[s.id], now)).length
  const unseen = pool.filter((s) => levelOf(state.cards[s.id]) === "neu").length
  return { due, unseen, pool: pool.length }
}

/** Reihenfolge für neue Zeichen: Kategorien abwechselnd (Interleaving), innerhalb nach Nummer. */
function curriculum(cats: CatKey[]): Sign[] {
  const lists = CAT_ORDER.filter((k) => cats.includes(k)).map((k) =>
    SIGNS.filter((s) => s.cat === k)
  )
  const out: Sign[] = []
  // Gewichtung: wichtige Kategorien häufiger
  const weight: Record<string, number> = {
    vorschrift: 3,
    gefahr: 2,
    richt: 2,
    zusatz: 1,
    einrichtung: 1,
    sonstige: 1,
  }
  const idx = lists.map(() => 0)
  let guard = 0
  while (
    out.length < lists.reduce((a, l) => a + l.length, 0) &&
    guard++ < 10000
  ) {
    lists.forEach((l, i) => {
      const w = weight[l[0]?.cat] || 1
      for (let k = 0; k < w && idx[i] < l.length; k++) out.push(l[idx[i]++])
    })
  }
  return out
}

export function buildQueue(state: AppState, cats: CatKey[]) {
  const now = Date.now()
  const st = state.settings
  const card = (s: Sign) => state.cards[s.id]
  const pool = SIGNS.filter((s) => cats.includes(s.cat))
  const seen = pool.filter((s) => levelOf(card(s)) !== "neu")
  const due = seen
    .filter((s) => isDue(card(s), now))
    .sort((a, b) => retr(card(a), now) - retr(card(b), now))
  const inFlight = pool.filter((s) =>
    ["gesehen", "lernen"].includes(levelOf(card(s)))
  ).length
  // Nicht zu viel Neues gleichzeitig: Wer viele frische Karten offen hat, festigt zuerst.
  const newBudget =
    inFlight > 40
      ? 0
      : inFlight > 25
        ? Math.ceil(st.newPerSession / 2)
        : st.newPerSession
  const reviewTarget = Math.max(
    st.sessionSize - newBudget * 2,
    Math.ceil(st.sessionSize / 2)
  )
  const reviews = due.slice(0, reviewTarget)
  const nNew = Math.min(
    newBudget,
    Math.max(0, Math.ceil((st.sessionSize - reviews.length) / 2))
  )
  const fresh = curriculum(cats)
    .filter((s) => levelOf(card(s)) === "neu")
    .slice(0, nNew)
  let extra: Sign[] = []
  if (
    reviews.length + fresh.length * 2 < Math.min(st.sessionSize, 8) ||
    (!reviews.length && !fresh.length)
  ) {
    extra = seen
      .filter((s) => !reviews.includes(s))
      .sort(
        (a, b) =>
          retr(card(a), now) - retr(card(b), now) ||
          mastery(card(a)) - mastery(card(b))
      )
      .slice(0, Math.max(0, st.sessionSize - reviews.length - fresh.length * 2))
  }

  // Wiederholungen leicht durchmischen, damit nicht nur eine Kategorie am Stück kommt.
  // Neue Zeichen: erst vorstellen, dann frühestens 3 Karten später abfragen
  // (kurzer Abstand → echtes Abrufen statt Ablesen aus dem Kurzzeitgedächtnis).
  const reviewQ: QueueItem[] = shuffle([...reviews, ...extra]).map((s) => ({
    id: s.id,
    kind: "quiz",
    extra: extra.includes(s),
  }))
  const newQ = [...fresh]
  const pending: { item: QueueItem; readyAt: number }[] = []
  const queue: QueueItem[] = []
  let sinceIntro = 99
  while (reviewQ.length || newQ.length || pending.length) {
    const pos = queue.length
    const ready = pending.findIndex((p) => p.readyAt <= pos)
    if (ready >= 0) {
      queue.push(pending.splice(ready, 1)[0].item)
      sinceIntro++
      continue
    }
    if (newQ.length && (sinceIntro >= 2 || !reviewQ.length)) {
      const s = newQ.shift()!
      queue.push({ id: s.id, kind: "intro" })
      pending.push({
        item: { id: s.id, kind: "quiz", fresh: true },
        readyAt: pos + 3 + Math.floor(Math.random() * 2),
      })
      sinceIntro = 0
      continue
    }
    if (reviewQ.length) {
      queue.push(reviewQ.shift()!)
      sinceIntro++
      continue
    }
    pending.sort((a, b) => a.readyAt - b.readyAt)
    queue.push(pending.shift()!.item)
  }
  const startLevel = Object.fromEntries(
    pool.map((s) => [s.id, levelOf(card(s))])
  ) as Record<string, LevelKey>
  return { queue, startLevel, newIds: fresh.map((s) => s.id) }
}
