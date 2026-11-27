import { isDue, levelOf, mastery } from "./model"
import { DAY, LEVELS } from "./signs"
import type { AppState, LevelKey, Sign } from "./types"

export function levelCounts(state: AppState, list: Sign[]) {
  const counts = Object.fromEntries(LEVELS.map((l) => [l.key, 0])) as Record<
    LevelKey,
    number
  >
  list.forEach((s) => counts[levelOf(state.cards[s.id])]++)
  return counts
}

/** Ø Beherrschung in % über alle Zeichen der Liste (nicht geübte zählen als 0). */
export function avgMastery(state: AppState, list: Sign[]) {
  if (!list.length) return 0
  return list.reduce((a, s) => a + mastery(state.cards[s.id]), 0) / list.length
}

export function dueCount(state: AppState, list: Sign[], now = Date.now()) {
  return list.filter((s) => isDue(state.cards[s.id], now)).length
}

export function dueTomorrow(state: AppState, list: Sign[], now = Date.now()) {
  return list.filter((s) => {
    const c = state.cards[s.id]
    return c && c.S && c.due > now && c.due <= now + DAY
  }).length
}
