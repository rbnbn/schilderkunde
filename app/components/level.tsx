import { cn } from "cn"
import { levelOf } from "~/lib/model"
import { LEVELS, LEVEL_IDX } from "~/lib/signs"
import type { Card, LevelKey } from "~/lib/types"

export const LV_BG: Record<LevelKey, string> = {
  neu: "bg-lv-neu",
  gesehen: "bg-lv-gesehen",
  lernen: "bg-lv-lernen",
  festigen: "bg-lv-festigen",
  sicher: "bg-lv-sicher",
  gemeistert: "bg-lv-gemeistert",
}

export function LevelDot({
  level,
  className,
}: {
  level: LevelKey
  className?: string
}) {
  return (
    <i
      aria-hidden
      className={cn("inline-block size-2.5 shrink-0 rounded-full", LV_BG[level], className)}
    />
  )
}

export function LevelBadge({
  level,
  card,
  className,
}: {
  level?: LevelKey
  card?: Card | null
  className?: string
}) {
  const lv = level ?? levelOf(card)
  const L = LEVELS[LEVEL_IDX[lv]]
  return (
    <span
      title={L.desc}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap text-foreground",
        className
      )}
    >
      <LevelDot level={lv} />
      {L.label}
    </span>
  )
}

/** Dünner Balken (z. B. Beherrschung in %). */
export function Meter({
  value,
  className,
  barClassName,
  label,
}: {
  value: number
  className?: string
  barClassName?: string
  label?: string
}) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value)}
      className={cn("h-1.5 w-full overflow-hidden rounded-full bg-muted", className)}
    >
      <span
        className={cn("block h-full rounded-full bg-primary", barClassName)}
        style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
      />
    </div>
  )
}

/** Gestapelter Balken über alle Stufen. */
export function StackedBar({
  counts,
  total,
}: {
  counts: Record<LevelKey, number>
  total: number
}) {
  return (
    <div
      role="img"
      aria-label={LEVELS.map((l) => `${l.label}: ${counts[l.key]}`).join(", ")}
      className="flex h-3 w-full overflow-hidden rounded-full bg-muted"
    >
      {[...LEVELS].reverse().map((l) =>
        counts[l.key] ? (
          <span
            key={l.key}
            title={`${l.label}: ${counts[l.key]}`}
            className={LV_BG[l.key]}
            style={{ width: `${(counts[l.key] / total) * 100}%` }}
          />
        ) : null
      )}
    </div>
  )
}
