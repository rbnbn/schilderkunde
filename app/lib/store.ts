/* Lernstand: ein JSON-Objekt in localStorage (Schlüssel schilderkunde.v1 – unverändert zur alten App,
 * damit der bestehende Fortschritt ohne Umweg weiter gelesen wird).
 *
 * Der Stand ist unveränderlich (bei jeder Änderung entsteht ein neues Objekt); Komponenten
 * abonnieren ihn über useAppState().
 */
import { useSyncExternalStore } from "react"
import {
  freshState,
  gradeCard,
  normalizeState,
  STORE_KEY,
  viewCard,
  type GradeResult,
} from "./model"
import type { AppState, QuestionType, Settings } from "./types"

const SAFETY_KEY = "schilderkunde.v1.pre-react" // einmalige Kopie des alten Stands vor dem ersten Start der neuen App
const UNDO_KEY = "schilderkunde.v1.undo" // letzte Kopie vor Import oder Zurücksetzen

let state: AppState | null = null
let version = 0
let saveFailed = false
const listeners = new Set<() => void>()
const saveListeners = new Set<() => void>()
let failListener: (() => void) | null = null

const hasWindow = typeof window !== "undefined"

function readRaw(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
function writeRaw(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value)
    return true
  } catch {
    return false
  }
}

function load(): AppState {
  const raw = hasWindow ? readRaw(STORE_KEY) : null
  if (raw) {
    // Sicherheitskopie des Stands, wie ihn die alte App hinterlassen hat – wird nie überschrieben.
    if (readRaw(SAFETY_KEY) === null) writeRaw(SAFETY_KEY, raw)
    try {
      return normalizeState(JSON.parse(raw))
    } catch {
      /* Beschädigter Eintrag: bleibt unverändert in localStorage liegen, bis neu gespeichert wird (Kopie oben). */
    }
  }
  return freshState()
}

export function getState(): AppState {
  if (!state) state = load()
  return state
}
export const getVersion = () => version

export function subscribe(l: () => void) {
  listeners.add(l)
  return () => listeners.delete(l)
}
/** Wird bei jeder Änderung des Stands aufgerufen, die zum Server soll (Sync). */
export function onSave(l: () => void) {
  saveListeners.add(l)
  return () => saveListeners.delete(l)
}
export function onSaveFailed(l: () => void) {
  failListener = l
}

function persist() {
  const ok = writeRaw(STORE_KEY, JSON.stringify(state))
  if (!ok && !saveFailed) failListener?.()
  saveFailed = !ok
}

/** Neuen Stand übernehmen. silent = nur lokal speichern, kein Sync auslösen (z. B. Ergebnis eines Syncs). */
export function setState(next: AppState, { silent = false } = {}) {
  state = next
  version++
  persist()
  listeners.forEach((l) => l())
  if (!silent) saveListeners.forEach((l) => l())
}

export function useAppState(): AppState {
  useSyncExternalStore(subscribe, getVersion, getVersion)
  return getState()
}

// ------------------------------------------------------------------
// Aktionen
// ------------------------------------------------------------------
export function addView(id: string) {
  setState(viewCard(getState(), id))
}

export function grade(
  id: string,
  ok: boolean,
  ms: number,
  type: QuestionType,
  pickedId: string | null
): GradeResult {
  const { state: next, result } = gradeCard(getState(), id, ok, ms, type, pickedId)
  setState(next)
  return result
}

export function updateSettings(patch: Partial<Settings>) {
  const s = getState()
  setState({ ...s, settings: { ...s.settings, ...patch } })
}

/** Legt eine Kopie des aktuellen Stands ab, bevor er bewusst ersetzt wird. */
export function snapshotForUndo() {
  writeRaw(UNDO_KEY, JSON.stringify(getState()))
}

/** Gesamten Stand ersetzen (Import, Zurücksetzen). */
export function replaceState(next: AppState) {
  snapshotForUndo()
  setState(next)
}

export function resetState() {
  replaceState(freshState())
}
