/* Synchronisation zwischen Geräten (optional, siehe worker/README.md)
 *
 * Der Stand liegt als ein JSON-Dokument bei einem kleinen Cloudflare-Worker. Jedes Gerät
 * führt den Serverstand mit dem eigenen zusammen (nie überschreiben) und lädt das Ergebnis
 * hoch. Der Server prüft die Version (rev) und legt vor jedem Überschreiben eine Tagessicherung an.
 */
import { useSyncExternalStore } from "react"
import { toast } from "sonner"
import { PUBLIC_URL, SYNC_URL as RAW_SYNC_URL } from "~/config"
import { mergeStates, stable } from "./model"
import { getState, onSave, setState } from "./store"
import type { AppState } from "./types"

const SYNC_URL = String(RAW_SYNC_URL || "").replace(/\/$/, "")
const SYNC_KEY = "schilderkunde.sync"

export type SyncKind = "off" | "busy" | "ok" | "err"
interface SyncStatus {
  kind: SyncKind
  text: string
}

let token = ""
let status: SyncStatus = { kind: "off", text: "Synchronisation nicht eingerichtet" }
const listeners = new Set<() => void>()
let busy = false
let again = false
let timer: ReturnType<typeof setTimeout> | undefined
let force = false // nach „Alles zurücksetzen“: Server bewusst überschreiben

function setStatus(kind: SyncKind, text: string) {
  status = { kind, text }
  listeners.forEach((l) => l())
}
export function useSyncStatus(): SyncStatus & { enabled: boolean } {
  const s = useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => status,
    () => status
  )
  return { ...s, enabled: !!SYNC_URL && s.kind !== "off" }
}

export const syncAvailable = () => !!SYNC_URL && !!token
export const getSyncToken = () => token

/** Nach „Alles zurücksetzen“ den Server beim nächsten Sync bewusst überschreiben. */
export function forceNextSync() {
  force = true
}

/** Einrichtungslink: https://…/#sync=<token> */
function adoptTokenFromUrl() {
  const m = /[#&/]sync=([A-Za-z0-9_-]{16,})/.exec(location.hash)
  if (!m) return
  token = m[1]
  if (SYNC_URL) setStatus("busy", "Synchronisiere …")
  try {
    localStorage.setItem(SYNC_KEY, token)
  } catch {
    /* ignore */
  }
  history.replaceState(history.state, "", location.pathname + location.search)
  setTimeout(() => toast("Synchronisation eingerichtet"), 300)
}

async function syncApi(
  method: "GET" | "PUT",
  rev?: number,
  body?: { state: AppState },
  forceWrite?: boolean
) {
  const res = await fetch(`${SYNC_URL}/state${forceWrite ? "?force=1" : ""}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(method === "PUT"
        ? { "Content-Type": "application/json", "If-Match": String(rev) }
        : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (res.status === 401) throw new Error("auth")
  if (res.status !== 409 && !res.ok) throw new Error(`http ${res.status}`)
  return { status: res.status, data: await res.json() }
}

export function scheduleSync(delay = 2500) {
  if (!SYNC_URL || !token) return
  clearTimeout(timer)
  timer = setTimeout(syncNow, delay)
}

export async function syncNow() {
  if (!SYNC_URL || !token) return
  if (busy) {
    again = true
    return
  }
  busy = true
  setStatus("busy", "Synchronisiere …")
  try {
    for (let attempt = 0; attempt < 4; attempt++) {
      const got = await syncApi("GET")
      const { rev, state: remote } = got.data as {
        rev: number
        state: AppState | null
      }
      let next = getState()
      if (remote && typeof remote.cards === "object" && !force)
        next = mergeStates(next, remote)
      if (stable(next) !== stable(getState())) setState(next, { silent: true })
      if (remote && !force && stable(getState()) === stable(remote)) break // schon identisch
      const put = await syncApi("PUT", rev, { state: getState() }, force)
      if (put.status === 409 && put.data.error === "stale") continue // anderes Gerät war schneller → neu zusammenführen
      if (put.status === 409) throw new Error(put.data.error || "conflict")
      force = false
      break
    }
    setStatus(
      "ok",
      `Synchronisiert um ${new Date().toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })} Uhr`
    )
  } catch (e) {
    setStatus(
      "err",
      (e as Error).message === "auth"
        ? "Sync-Schlüssel ungültig"
        : "Nicht synchronisiert (offline?) – lokal ist alles gespeichert"
    )
  } finally {
    busy = false
    if (again) {
      again = false
      scheduleSync(1000)
    }
  }
}

/** Link, mit dem ein anderes Gerät die Synchronisation einrichtet. */
export function syncLink(): string {
  const local =
    location.protocol === "file:" ||
    /^(localhost|127\.0\.0\.1)$/.test(location.hostname)
  const base = local ? PUBLIC_URL : `${location.origin}${location.pathname}`
  return `${base}#sync=${token}`
}

let started = false
/** Einmal beim Start der App (nur im Browser) aufrufen. */
export function initSync() {
  if (started) return
  started = true
  try {
    token = localStorage.getItem(SYNC_KEY) || ""
  } catch {
    /* ignore */
  }
  adoptTokenFromUrl()
  window.addEventListener("hashchange", () => {
    adoptTokenFromUrl()
    scheduleSync(300)
  })
  if (SYNC_URL && token) setStatus("busy", "Synchronisiere …")
  onSave(() => scheduleSync())
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") scheduleSync(300)
  })
  window.addEventListener("online", () => scheduleSync(300))
  scheduleSync(100)
}
