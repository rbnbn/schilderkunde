import { useSyncExternalStore } from "react"

export type ThemePref = "system" | "light" | "dark"
const KEY = "schilderkunde.theme"

/** Muss mit dem Inline-Skript in root.tsx übereinstimmen (verhindert Aufblitzen beim Laden). */
export const THEME_INIT_SCRIPT = `(function(){try{var p=localStorage.getItem('${KEY}');var d=p==='dark'||((!p||p==='system')&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d)}catch(e){}})()`

const listeners = new Set<() => void>()
let pref: ThemePref | null = null

function readPref(): ThemePref {
  try {
    const v = localStorage.getItem(KEY)
    if (v === "light" || v === "dark" || v === "system") return v
  } catch {
    /* ignore */
  }
  return "system"
}
const systemDark = () =>
  typeof matchMedia !== "undefined" &&
  matchMedia("(prefers-color-scheme: dark)").matches

function apply() {
  const dark = pref === "dark" || (pref === "system" && systemDark())
  document.documentElement.classList.toggle("dark", dark)
  listeners.forEach((l) => l())
}

function subscribe(l: () => void) {
  if (!listeners.size && typeof window !== "undefined") {
    pref = readPref()
    matchMedia("(prefers-color-scheme: dark)").addEventListener("change", apply)
  }
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}
const getPref = (): ThemePref => (pref ??= typeof window === "undefined" ? "system" : readPref())

export function setThemePref(next: ThemePref) {
  pref = next
  try {
    localStorage.setItem(KEY, next)
  } catch {
    /* ignore */
  }
  apply()
}

export function useTheme() {
  const p = useSyncExternalStore(subscribe, getPref, () => "system" as ThemePref)
  const dark = p === "dark" || (p === "system" && systemDark())
  return {
    pref: p,
    resolved: (dark ? "dark" : "light") as "dark" | "light",
    toggle: () => setThemePref(dark ? "light" : "dark"),
  }
}
