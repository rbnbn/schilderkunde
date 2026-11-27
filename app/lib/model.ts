/* Gedächtnismodell und Zusammenführung – 1:1 aus der bisherigen App übernommen.
 *
 * Lernprinzipien:
 *  - Aktives Abrufen: Jede Wiederholung ist eine Frage.
 *  - Verteilte Wiederholung: Jede Karte hat eine „Stabilität“ S (in Tagen). Sie wird fällig,
 *    wenn die geschätzte Erinnerungswahrscheinlichkeit auf 90 % fällt.
 *  - Automatische Bewertung über Richtigkeit, Antwortzeit und Fragetyp.
 *
 * Alle Funktionen hier sind rein (verändern ihre Argumente nicht).
 */
import { CAT_ORDER, DAY, MIN } from "./signs"
import type {
  AppState,
  Card,
  CatKey,
  LevelKey,
  QuestionType,
  Settings,
} from "./types"

export const STORE_KEY = "schilderkunde.v1"
export const DEFAULT_SETTINGS: Settings = {
  newPerSession: 5,
  sessionSize: 15,
  cats: [...CAT_ORDER],
}

export function freshState(): AppState {
  return {
    v: 1,
    cards: {},
    conf: {},
    days: {},
    settings: { ...DEFAULT_SETTINGS, cats: [...CAT_ORDER] },
  }
}

/** Ergänzt fehlende Felder eines (älteren oder importierten) Stands, ohne vorhandene Daten anzutasten. */
export function normalizeState(raw: unknown): AppState {
  const s = (raw && typeof raw === "object" ? raw : {}) as Partial<AppState>
  const settings = { ...DEFAULT_SETTINGS, ...(s.settings || {}) }
  if (!Array.isArray(settings.cats) || !settings.cats.length)
    settings.cats = [...CAT_ORDER]
  return {
    ...(s as AppState),
    v: 1,
    cards: s.cards || {},
    conf: s.conf || {},
    days: s.days || {},
    settings,
  }
}

export function todayKey(t = Date.now()): string {
  const d = new Date(t)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

/** Erinnerungswahrscheinlichkeit jetzt (0..1). Bei t = S ist sie 90 %. */
export function retr(c: Card | null | undefined, now = Date.now()): number {
  if (!c || !c.S) return 0
  const t = Math.max(0, now - c.last) / DAY
  return Math.pow(0.9, t / c.S)
}

export function levelOf(c: Card | null | undefined): LevelKey {
  if (!c || (!c.views && !c.reps)) return "neu"
  if (!c.S || c.S < 1) return "lernen" // auch nur angeschaute Zeichen: das Lernen hat begonnen
  if (c.S < 7) return "festigen"
  if (c.S < 21) return "sicher"
  return "gemeistert"
}

/** Beherrschung in % – wächst logarithmisch mit der Stabilität, 21 Tage = 100 %. */
export function mastery(c: Card | null | undefined): number {
  if (!c || !c.S) return 0
  return Math.max(
    1,
    Math.min(
      100,
      Math.round((100 * Math.log(1 + c.S * 4)) / Math.log(1 + 21 * 4))
    )
  )
}

/** Prozentwert ohne Nachkommastellen; kleine Werte (0–10 %) mit einer Nachkommastelle. */
export function fmtPct(v: number): string {
  return v > 0 && v < 10 ? v.toFixed(1).replace(".", ",") : String(Math.round(v))
}

export function isDue(c: Card | null | undefined, now = Date.now()): boolean {
  if (!c) return false
  if (!c.S) return c.reps > 0 || c.views > 0 // angeschaut, aber noch nicht gekonnt
  return c.due <= now
}

export function streak(state: AppState, now = Date.now()): number {
  let n = 0
  let t = now
  if (!state.days[todayKey(t)]) t -= DAY // heute noch nicht gelernt: Serie bis gestern zählen
  while (state.days[todayKey(t)]) {
    n++
    t -= DAY
  }
  return n
}

function newCard(now: number): Card {
  return {
    views: 0,
    S: 0,
    last: 0,
    due: 0,
    reps: 0,
    right: 0,
    wrong: 0,
    lapses: 0,
    hist: [],
    first: now,
  }
}

/** Zeichen wurde angeschaut. */
export function viewCard(state: AppState, id: string, now = Date.now()): AppState {
  const c = { ...(state.cards[id] || newCard(now)) }
  c.views++
  c.seenAt = now
  return { ...state, cards: { ...state.cards, [id]: c } }
}

export interface GradeResult {
  before: LevelKey
  after: LevelKey
  beforeM: number
  afterM: number
}

/** Antwort verbuchen. Bewertet automatisch über Richtigkeit, Zeit und Fragetyp. */
export function gradeCard(
  state: AppState,
  id: string,
  ok: boolean,
  ms: number,
  type: QuestionType,
  pickedId: string | null,
  now = Date.now()
): { state: AppState; result: GradeResult } {
  const old = state.cards[id] || newCard(now)
  const c: Card = { ...old, hist: [...old.hist] }
  const conf = { ...state.conf }
  const before = levelOf(c)
  const beforeM = mastery(c)
  c.reps++
  if (ok) {
    c.right++
    const speed = ms < 4000 ? 1.25 : ms > 12000 ? 0.65 : 1
    const typeBonus = type === "cloze" ? 1.15 : type === "bild" ? 1.05 : 1
    if (!c.S) {
      // Erster Treffer: kurzfristiges Gedächtnis, ~3–5 Stunden
      c.S = 0.15 * speed * typeBonus
    } else {
      const R = retr(c, now)
      // Je stärker schon vergessen wurde (kleines R), desto größer der Lerngewinn (Spacing-Effekt).
      const gain =
        Math.max(0.1, 1.05 - R) *
        10 *
        speed *
        typeBonus *
        Math.pow(c.S + 1, -0.15)
      c.S = Math.min(400, c.S * (1 + Math.min(gain, 6)))
    }
    c.due = now + c.S * DAY
  } else {
    c.wrong++
    if (c.S) c.lapses++
    c.S = c.S ? Math.max(0.01, c.S * 0.3) : 0
    c.due = now + 10 * MIN
    if (pickedId && pickedId !== id) {
      conf[id] = { ...(conf[id] || {}) }
      conf[id][pickedId] = (conf[id][pickedId] || 0) + 1
    }
  }
  c.last = now
  c.hist.push({ t: now, ok: ok ? 1 : 0, ty: type, ms: Math.round(ms) })
  if (c.hist.length > 30) c.hist = c.hist.slice(-30)
  const d = todayKey(now)
  const day = state.days[d] || { n: 0, ok: 0 }
  const days = { ...state.days, [d]: { n: day.n + 1, ok: day.ok + (ok ? 1 : 0) } }
  return {
    state: { ...state, cards: { ...state.cards, [id]: c }, conf, days },
    result: { before, after: levelOf(c), beforeM, afterM: mastery(c) },
  }
}

// ------------------------------------------------------------------
// Zusammenführen zweier Stände (Sync, Import) – verliert nie Daten
// ------------------------------------------------------------------
export function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(",")}]`
  if (v && typeof v === "object")
    return `{${Object.keys(v as object)
      .sort()
      .map(
        (k) =>
          `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`
      )
      .join(",")}}`
  return JSON.stringify(v)
}

/** Zwei Stände vereinen, ohne etwas zu verlieren. a = lokal (Einstellungen gelten lokal), b = Server. */
export function mergeStates(a: AppState, b: AppState): AppState {
  const out: AppState = {
    ...b,
    ...a,
    v: 1,
    cards: {},
    conf: {},
    days: {},
    settings: a.settings,
  }
  const ids = new Set([
    ...Object.keys(a.cards || {}),
    ...Object.keys(b.cards || {}),
  ])
  ids.forEach((id) => {
    const x = (a.cards || {})[id]
    const y = (b.cards || {})[id]
    if (!x || !y) {
      out.cards[id] = x || y
      return
    }
    // Beantwortungen zählen: wer die jüngere Antwort (last) kennt, gewinnt; bei Gleichstand der mit mehr Wiederholungen.
    const win =
      (x.last || 0) !== (y.last || 0)
        ? (x.last || 0) > (y.last || 0)
          ? x
          : y
        : (x.reps || 0) >= (y.reps || 0)
          ? x
          : y
    const merged: Card = {
      ...win,
      views: Math.max(x.views || 0, y.views || 0),
      seenAt: Math.max(x.seenAt || 0, y.seenAt || 0) || undefined,
      first: Math.min(x.first || Infinity, y.first || Infinity),
    }
    if (merged.first === Infinity) delete merged.first
    if (merged.seenAt === undefined) delete merged.seenAt
    out.cards[id] = merged
  })
  ;[a.conf || {}, b.conf || {}].forEach((src) =>
    Object.keys(src).forEach((id) => {
      out.conf[id] = out.conf[id] || {}
      Object.keys(src[id]).forEach((o) => {
        out.conf[id][o] = Math.max(out.conf[id][o] || 0, src[id][o])
      })
    })
  )
  ;[a.days || {}, b.days || {}].forEach((src) =>
    Object.keys(src).forEach((d) => {
      if (!out.days[d] || src[d].n > out.days[d].n) out.days[d] = src[d]
    })
  )
  return out
}

export function relTime(ts: number, now = Date.now()): string {
  const diff = ts - now
  const abs = Math.abs(diff)
  const fmt = (n: number, one: string, many: string) =>
    `${n} ${n === 1 ? one : many}`
  let s: string
  if (abs < 60 * MIN)
    s = fmt(Math.max(1, Math.round(abs / MIN)), "Minute", "Minuten")
  else if (abs < DAY) s = fmt(Math.round(abs / (60 * MIN)), "Stunde", "Stunden")
  else if (abs < 60 * DAY) s = fmt(Math.round(abs / DAY), "Tag", "Tagen")
  else s = fmt(Math.round(abs / (30 * DAY)), "Monat", "Monaten")
  return diff <= 0 ? (abs < MIN ? "jetzt" : `seit ${s}`) : `in ${s}`
}

export type { CatKey }
