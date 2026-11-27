import { useEffect, useState } from "react"
import { useNavigate, useParams } from "react-router"
import { toast } from "sonner"
import { BackupPanel } from "~/components/backup-panel"
import { Chip } from "~/components/chip"
import { SessionStep, Summary } from "~/components/session-view"
import { Button } from "~/components/ui/button"
import { Card } from "~/components/ui/card"
import {
  endSession,
  getSession,
  isRunning,
  startSession,
  useSession,
} from "~/lib/learn"
import { sessionPreview } from "~/lib/quiz"
import { CAT_ORDER, CATS } from "~/lib/signs"
import { getState, updateSettings, useAppState } from "~/lib/store"
import type { CatKey } from "~/lib/types"

export function meta() {
  return [{ title: "Lernen – Schilderkunde" }]
}

const isCat = (a?: string): a is CatKey => !!a && a in CATS

export default function Lernen() {
  const { arg } = useParams()
  const session = useSession()
  const [failedFor, setFailedFor] = useState<string | null>(null)

  const running = isRunning(session)
  const matches =
    running &&
    (!arg ||
      arg === "start" ||
      (session.cats.length === 1 && session.cats[0] === arg))
  const wantsStart = arg === "start" || isCat(arg)

  // Direktstart: /lernen/start (aktuelle Auswahl) oder /lernen/<kategorie>
  useEffect(() => {
    if (!(arg === "start" || isCat(arg))) return
    const cur = getSession()
    if (
      isRunning(cur) &&
      (arg === "start" || (cur.cats.length === 1 && cur.cats[0] === arg))
    )
      return // läuft schon (Wiederaufnahme)
    const cats = isCat(arg) ? [arg] : getState().settings.cats
    if (!startSession(cats)) setFailedFor(arg)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arg])

  // Zusammenfassung wird nur direkt nach der Runde gezeigt; beim Verlassen der Seite verschwindet sie.
  useEffect(
    () => () => {
      if (getSession()?.done) endSession()
    },
    []
  )

  if (session?.done) return <Summary session={session} />
  if (matches) return <SessionStep session={session} />
  if (wantsStart && failedFor !== arg) return null
  return <Setup arg={arg} />
}


function Setup({ arg }: { arg?: string }) {
  const navigate = useNavigate()
  const state = useAppState()
  const { settings } = state
  const fixed: CatKey[] | null = isCat(arg) ? [arg] : null
  const [selCats, setSelCats] = useState<CatKey[]>(fixed ?? settings.cats)
  const prev = sessionPreview(state, selCats)

  const toggleCat = (k: CatKey) => {
    let next: CatKey[]
    if (selCats.includes(k)) {
      if (selCats.length === 1) return
      next = selCats.filter((x) => x !== k)
    } else {
      next = [...selCats, k]
    }
    setSelCats(next)
    if (!arg) updateSettings({ cats: next })
  }

  const start = () => {
    if (!startSession(selCats)) {
      toast("Nichts zu lernen in dieser Auswahl.")
      return
    }
    // Nach dem Start Adresse auf /lernen belassen; die Runde läuft über den Sitzungszustand
    if (arg) navigate("/lernen", { replace: true })
  }

  const group = "flex flex-wrap gap-2"
  const label = "mb-2 block text-sm font-semibold"

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Card className="gap-5 p-5 text-sm md:p-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Lernrunde{fixed ? ` · ${CATS[fixed[0]].label}` : ""}
          </h1>
          <p className="mt-1 text-muted-foreground">
            {prev.due} fällig · {prev.unseen} noch neu · {prev.pool} Zeichen in der Auswahl
          </p>
        </div>

        <div>
          <span className={label}>Kategorien</span>
          <div className={group} role="group" aria-label="Kategorien">
            {CAT_ORDER.map((k) => (
              <Chip key={k} pressed={selCats.includes(k)} onClick={() => toggleCat(k)}>
                {CATS[k].short}
              </Chip>
            ))}
          </div>
        </div>
        <div>
          <span className={label}>Neue Zeichen pro Runde</span>
          <div className={group} role="group" aria-label="Neue Zeichen pro Runde">
            {[0, 3, 5, 8, 12].map((n) => (
              <Chip
                key={n}
                pressed={settings.newPerSession === n}
                onClick={() => updateSettings({ newPerSession: n })}
                className="min-w-12"
              >
                {n}
              </Chip>
            ))}
          </div>
        </div>
        <div>
          <span className={label}>Rundenlänge (Fragen)</span>
          <div className={group} role="group" aria-label="Rundenlänge">
            {[10, 15, 20, 30].map((n) => (
              <Chip
                key={n}
                pressed={settings.sessionSize === n}
                onClick={() => updateSettings({ sessionSize: n })}
                className="min-w-12"
              >
                {n}
              </Chip>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 pt-1">
          <Button
            size="lg"
            autoFocus
            onClick={start}
            className="h-12 w-full rounded-full px-6 text-base font-semibold sm:w-auto md:h-11"
          >
            Runde starten →
          </Button>
          <span className="hidden text-xs text-muted-foreground md:inline">
            Tipp: Antworten mit <kbd className="rounded border px-1">1</kbd>–
            <kbd className="rounded border px-1">4</kbd>, „Weiß ich nicht“ mit{" "}
            <kbd className="rounded border px-1">0</kbd>, weiter mit{" "}
            <kbd className="rounded border px-1">Enter</kbd>
          </span>
        </div>
      </Card>

      <BackupPanel />
    </div>
  )
}
