/* Lernrunde (Session): Warteschlange aus Vorstellungs- und Abfragekarten.
 *
 * Läuft außerhalb von React, damit die Runde erhalten bleibt, wenn man kurz zur Übersicht
 * wechselt und zurückkommt. Komponenten lesen sie über useSession().
 */
import { useSyncExternalStore } from "react"
import type { GradeResult } from "./model"
import {
  buildQueue,
  makeQuestion,
  type Question,
  type QueueItem,
} from "./quiz"
import { addView, getState, grade } from "./store"
import type { CatKey, LevelKey, QuestionType } from "./types"

export interface Current {
  item: QueueItem
  /** null bei Vorstellungskarten (intro) */
  q: Question | null
  t0: number
  answered: boolean
  value: string | null
  ok: boolean
  ms: number
  res: GradeResult | null
  /** nach falscher Antwort: kommt die Karte noch in dieser Runde wieder? */
  again: boolean
}

export interface Session {
  uid: number
  cats: CatKey[]
  queue: QueueItem[]
  idx: number
  answered: number
  correct: number
  requeued: Record<string, number>
  results: { id: string; ok: boolean; type: QuestionType }[]
  startLevel: Record<string, LevelKey>
  newIds: string[]
  started: number
  lastType: Record<string, QuestionType>
  current: Current | null
  done: boolean
}

let session: Session | null = null
let uid = 0
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())

export const getSession = () => session
export function useSession(): Session | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    getSession,
    () => null
  )
}

export const isRunning = (s: Session | null): s is Session =>
  !!s && !s.done

/** Aktuelle Karte der Warteschlange vorbereiten (Frage erzeugen, Anschauen verbuchen). */
function prepare(s: Session): Session {
  if (s.idx >= s.queue.length) return { ...s, done: true, current: null }
  const item = s.queue[s.idx]
  let q: Question | null = null
  const lastType = { ...s.lastType }
  if (item.kind === "quiz") {
    q = makeQuestion(getState(), item.id, lastType[item.id])
    lastType[item.id] = q.type
  }
  addView(item.id)
  return {
    ...s,
    lastType,
    current: {
      item,
      q,
      t0: performance.now(),
      answered: false,
      value: null,
      ok: false,
      ms: 0,
      res: null,
      again: false,
    },
  }
}

/** Neue Runde starten. Gibt false zurück, wenn es nichts zu lernen gibt. */
export function startSession(cats: CatKey[]): boolean {
  const { queue, startLevel, newIds } = buildQueue(getState(), cats)
  if (!queue.length) return false
  session = prepare({
    uid: ++uid,
    cats,
    queue,
    idx: 0,
    answered: 0,
    correct: 0,
    requeued: {},
    results: [],
    startLevel,
    newIds,
    started: Date.now(),
    lastType: {},
    current: null,
    done: false,
  })
  notify()
  return true
}

export function endSession() {
  if (!session) return
  session = null
  notify()
}

/** Antwort geben (value = Antwort-ID bzw. Zahl, null = „Weiß ich nicht“). */
export function answer(value: string | null) {
  const s = session
  const cur = s?.current
  if (!s || !cur || cur.answered || !cur.q) return
  const { q, item } = cur
  const ms = performance.now() - cur.t0
  const ok = value !== null && value === q.answer
  const pickedId = q.type !== "cloze" && value ? value : null
  const res = grade(q.s.id, ok, ms, q.type, ok ? null : pickedId)

  const requeued = { ...s.requeued }
  let queue = s.queue
  // Bei Fehler: in dieser Runde erneut abfragen (max. 2×)
  if (!ok) {
    const n = requeued[q.s.id] || 0
    if (n < 2) {
      requeued[q.s.id] = n + 1
      const pos = Math.min(queue.length, s.idx + 3 + Math.floor(Math.random() * 3))
      queue = [...queue]
      queue.splice(pos, 0, { id: q.s.id, kind: "quiz", retry: true })
    }
  }
  const again =
    !ok &&
    (requeued[q.s.id] || 0) <= 2 &&
    queue.slice(s.idx + 1).some((x) => x.id === q.s.id)

  session = {
    ...s,
    queue,
    requeued,
    answered: s.answered + 1,
    correct: s.correct + (ok ? 1 : 0),
    results: [...s.results, { id: q.s.id, ok, type: q.type }],
    current: { ...cur, item, answered: true, value, ok, ms, res, again },
  }
  notify()
}

/** Weiter zur nächsten Karte (oder zur Zusammenfassung). */
export function next() {
  if (!session) return
  session = prepare({ ...session, idx: session.idx + 1, current: null })
  notify()
}
