import { describe, expect, it } from "vitest"
import {
  freshState,
  gradeCard,
  levelOf,
  mastery,
  mergeStates,
  normalizeState,
  viewCard,
} from "./model"
import { buildQueue } from "./quiz"
import type { AppState, Card } from "./types"

const DAY = 86400000
const card = (over: Partial<Card> = {}): Card => ({
  views: 1, S: 0, last: 0, due: 0, reps: 0, right: 0, wrong: 0, lapses: 0, hist: [], ...over,
})

/** Stand so, wie ihn die Vorgängerversion (Vanilla-JS) in localStorage hinterlassen hat. */
const LEGACY = {
  v: 1,
  cards: {
    "201": { views: 5, S: 3.2, last: 1700000000000, due: 1700000000000 + 3.2 * DAY, reps: 4, right: 3, wrong: 1, lapses: 1, hist: [{ t: 1700000000000, ok: 1, ty: "name", ms: 2500 }], first: 1699000000000, seenAt: 1700000100000 },
  },
  conf: { "201": { "205": 2 } },
  days: { "2023-11-14": { n: 8, ok: 6 } },
  settings: { newPerSession: 8, sessionSize: 20, cats: ["gefahr"] },
}

describe("Übernahme des alten Stands", () => {
  it("lässt alle gespeicherten Daten unverändert", () => {
    const s = normalizeState(JSON.parse(JSON.stringify(LEGACY)))
    expect(s.cards).toEqual(LEGACY.cards)
    expect(s.conf).toEqual(LEGACY.conf)
    expect(s.days).toEqual(LEGACY.days)
    expect(s.settings).toEqual(LEGACY.settings)
  })
  it("ergänzt fehlende Felder, ohne Vorhandenes zu verlieren", () => {
    const s = normalizeState({ cards: { x: card() }, settings: { cats: [] } })
    expect(Object.keys(s.cards)).toEqual(["x"])
    expect(s.settings.cats.length).toBe(6)
    expect(s.settings.sessionSize).toBe(15)
  })
})

describe("Gedächtnismodell", () => {
  it("erster Treffer: S ≈ 0,15 Tage, Stufe „Lernen“", () => {
    const now = 1_700_000_000_000
    const { state, result } = gradeCard(viewCard(freshState(), "201", now), "201", true, 5000, "name", null, now)
    expect(state.cards["201"].S).toBeCloseTo(0.15)
    expect(result.after).toBe("lernen")
    expect(state.days["2023-11-14"]).toEqual({ n: 1, ok: 1 })
  })
  it("falsche Antwort schrumpft S ×0,3, merkt Verwechslung, ist in 10 Minuten fällig", () => {
    const now = 1_700_000_000_000
    const s0: AppState = { ...freshState(), cards: { "201": card({ S: 10, last: now - DAY, reps: 2, right: 2 }) } }
    const { state } = gradeCard(s0, "201", false, 5000, "name", "205", now)
    expect(state.cards["201"].S).toBeCloseTo(3)
    expect(state.cards["201"].lapses).toBe(1)
    expect(state.cards["201"].due).toBe(now + 600000)
    expect(state.conf["201"]["205"]).toBe(1)
    expect(s0.cards["201"].S).toBe(10) // Eingabe bleibt unverändert
  })
  it("Stufen und Beherrschung hängen nur von S ab", () => {
    expect(levelOf(null)).toBe("neu")
    expect(levelOf(card({ views: 1 }))).toBe("lernen") // nur angeschaut
    expect(levelOf(card({ S: 0.5 }))).toBe("lernen")
    expect(levelOf(card({ S: 3 }))).toBe("festigen")
    expect(levelOf(card({ S: 10 }))).toBe("sicher")
    expect(levelOf(card({ S: 25 }))).toBe("gemeistert")
    expect(mastery(card({ S: 21 }))).toBe(100)
  })
})

describe("Zusammenführen (Sync) verliert nichts", () => {
  const a: AppState = { ...freshState(), cards: { A: card({ last: 200, reps: 2, views: 3, first: 100 }), B: card({ last: 50, views: 1 }) }, conf: { A: { X: 1 } }, days: { d1: { n: 2, ok: 1 } } }
  const b: AppState = { ...freshState(), cards: { A: card({ last: 100, reps: 5, views: 9, first: 50 }), C: card({ last: 10 }) }, conf: { A: { X: 3, Y: 1 } }, days: { d1: { n: 5, ok: 4 }, d2: { n: 1, ok: 1 } } }
  it("vereint Karten, Verwechslungen und Tage", () => {
    const m = mergeStates(a, b)
    expect(Object.keys(m.cards).sort()).toEqual(["A", "B", "C"])
    expect(m.cards.A.last).toBe(200) // jüngere Antwort gewinnt
    expect(m.cards.A.views).toBe(9) // views: Maximum
    expect(m.cards.A.first).toBe(50) // first: Minimum
    expect(m.conf.A).toEqual({ X: 3, Y: 1 })
    expect(m.days.d1.n).toBe(5)
    expect(m.days.d2).toBeDefined()
  })
  it("ist symmetrisch bei den Karten und idempotent", () => {
    expect(mergeStates(a, b).cards).toEqual(mergeStates(b, a).cards)
    const m = mergeStates(a, b)
    expect(mergeStates(m, m)).toEqual(m)
  })
})

describe("Lernrunde", () => {
  it("stellt neue Zeichen vor und fragt sie danach ab", () => {
    const { queue, newIds } = buildQueue(freshState(), ["vorschrift", "gefahr"])
    expect(newIds.length).toBe(5)
    newIds.forEach((id) => {
      const i = queue.findIndex((q) => q.id === id && q.kind === "intro")
      const j = queue.findIndex((q) => q.id === id && q.kind === "quiz")
      expect(i).toBeGreaterThanOrEqual(0)
      expect(j).toBeGreaterThan(i)
    })
  })
})
