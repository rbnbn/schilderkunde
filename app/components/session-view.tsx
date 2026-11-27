import { cn } from "cn"
import {
  ArrowRightIcon,
  CheckCircleIcon,
  XCircleIcon,
  XIcon,
  ArrowCircleRightIcon,
} from "@phosphor-icons/react"
import { useEffect, useRef } from "react"
import { Link } from "react-router"
import { toast } from "sonner"
import { LevelBadge } from "~/components/level"
import { Plate } from "~/components/plate"
import { Kurz, Sections, SignBody } from "~/components/sign-body"
import { isSignDialogOpen, useSignDialog } from "~/components/sign-dialog-context"
import { Button, buttonVariants } from "~/components/ui/button"
import { Card } from "~/components/ui/card"
import { Progress } from "~/components/ui/progress"
import {
  answer,
  getSession,
  next,
  startSession,
  type Current,
  type Session,
} from "~/lib/learn"
import { levelOf, relTime } from "~/lib/model"
import type { Question } from "~/lib/quiz"
import { BY_ID, CATS, LEVEL_IDX, MIN, SIGNS } from "~/lib/signs"
import { useAppState } from "~/lib/store"
import type { Card as CardState, Sign } from "~/lib/types"

const optValue = (o: Sign | string) => (typeof o === "string" ? o : o.id)

function Kbd({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <kbd
      className={cn(
        "hidden h-5 min-w-5 place-items-center rounded border border-b-2 bg-background px-1 text-[0.6875rem] font-semibold text-muted-foreground md:inline-grid",
        className
      )}
    >
      {children}
    </kbd>
  )
}

/** Tastatur: 1–4 antworten, 0 = „Weiß ich nicht“, Enter/Leertaste = weiter. */
function useSessionKeys() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isSignDialogOpen()) return
      const cur = getSession()?.current
      if (!cur) return
      const tag = ((e.target as HTMLElement)?.tagName || "").toLowerCase()
      if (tag === "input" || tag === "select" || tag === "textarea") return
      if (!cur.q || cur.answered) {
        if (e.key === "Enter" || e.key === " ") {
          // Auf fokussierten Buttons/Links übernimmt der Browser die Aktivierung selbst.
          if (tag === "button" || tag === "a" || tag === "summary") return
          e.preventDefault()
          next()
        }
        return
      }
      if (/^[1-4]$/.test(e.key)) {
        const o = cur.q.options[+e.key - 1]
        if (o !== undefined) {
          e.preventDefault()
          answer(optValue(o))
        }
      } else if (e.key === "0" || e.key === "?") {
        e.preventDefault()
        answer(null)
      }
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [])
}

function Top({ s }: { s: Session }) {
  const total = s.queue.length
  return (
    <div className="mb-4 flex items-center gap-3">
      <Link
        to="/"
        title="Runde unterbrechen"
        aria-label="Runde unterbrechen"
        className={buttonVariants({
          variant: "ghost",
          size: "icon-lg",
          className: "size-10 shrink-0 md:size-8",
        })}
      >
        <XIcon weight="bold" className="size-5 md:size-4" />
      </Link>
      <Progress
        value={(s.idx / total) * 100}
        aria-label="Fortschritt der Runde"
        className="flex-1 gap-0 [&_[data-slot=progress-track]]:h-2"
      />
      <span className="w-14 shrink-0 text-right text-sm text-muted-foreground tabular-nums">
        {s.idx} / {total}
      </span>
    </div>
  )
}

/** Untere Leiste mit „Weiter“ – am Handy am Bildschirmrand angeheftet, damit sie nie wegscrollt. */
function ActionBar({
  label,
  hint,
  autoFocus,
}: {
  label: string
  hint?: boolean
  autoFocus?: boolean
}) {
  const ref = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (autoFocus) ref.current?.focus({ preventScroll: true })
  }, [autoFocus])
  return (
    <div className="sticky bottom-0 z-20 -mx-4 mt-4 flex items-center justify-end gap-3 border-t bg-background/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur supports-backdrop-filter:bg-background/80 md:static md:mx-0 md:border-0 md:bg-transparent md:p-0 md:pb-0 md:backdrop-blur-none">
      {hint && (
        <span className="hidden items-center gap-1.5 text-xs text-muted-foreground md:flex">
          <Kbd>Enter</Kbd> weiter
        </span>
      )}
      <Button
        ref={ref}
        size="lg"
        onClick={next}
        className="h-12 flex-1 gap-2 rounded-full px-6 text-base font-semibold md:h-10 md:flex-none md:text-sm"
      >
        {label}
        <ArrowRightIcon weight="bold" />
      </Button>
    </div>
  )
}

function Intro({ cur }: { cur: Current }) {
  const s = BY_ID[cur.item.id]
  return (
    <>
      <Card className="gap-4 p-4 md:p-6">
        <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground md:text-sm">
          <span className="rounded-full bg-primary px-2.5 py-0.5 font-bold text-primary-foreground">
            Neues Zeichen
          </span>
          <span>{CATS[s.cat].label}</span>
        </div>
        <SignBody sign={s} />
      </Card>
      <ActionBar label="Verstanden, weiter" hint autoFocus />
    </>
  )
}

function Option({
  state,
  onClick,
  disabled,
  index,
  className,
  children,
}: {
  state: "idle" | "correct" | "wrong" | "dim"
  onClick: () => void
  disabled: boolean
  index: number
  className?: string
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "relative flex w-full items-center gap-3 rounded-xl border-2 bg-card p-3 text-left text-base font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/40",
        state === "idle" && "border-border hover:border-primary hover:bg-muted active:scale-[0.99]",
        state === "correct" && "border-success bg-success/10",
        state === "wrong" && "border-destructive bg-destructive/10",
        state === "dim" && "border-border opacity-50",
        className
      )}
    >
      <Kbd className="absolute top-2 left-2 z-10">{index + 1}</Kbd>
      {children}
      {state === "correct" && (
        <CheckCircleIcon weight="fill" className="absolute top-2 right-2 z-10 size-6 text-success" />
      )}
      {state === "wrong" && (
        <XCircleIcon weight="fill" className="absolute top-2 right-2 z-10 size-6 text-destructive" />
      )}
    </button>
  )
}

function QuestionCard({ cur, s }: { cur: Current; s: Session }) {
  const q = cur.q as Question
  const sign = q.s
  const { item } = cur
  const state = useAppState()
  const fbRef = useRef<HTMLDivElement>(null)
  const answered = cur.answered

  useEffect(() => {
    if (answered) fbRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" })
  }, [answered])

  const tag = item.fresh
    ? { text: "gerade gelernt", accent: true }
    : item.retry
      ? { text: "noch einmal", accent: false }
      : item.extra
        ? { text: "Zusatzübung", accent: false }
        : {
            text: ["Neu", "Gesehen", "Lernen", "Festigen", "Sicher", "Gemeistert"][
              LEVEL_IDX[levelOf(state.cards[sign.id])]
            ],
            accent: false,
          }

  const optState = (v: string) =>
    !answered
      ? "idle"
      : v === q.answer
        ? "correct"
        : v === cur.value
          ? "wrong"
          : "dim"

  const prompt =
    q.type === "name"
      ? "Was bedeutet dieses Zeichen?"
      : q.type === "bild"
        ? "Welches Zeichen ist das?"
        : "Ergänze die Regel"

  return (
    <>
      <Card className="gap-4 p-4 md:p-6">
        <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground md:text-sm">
          <span
            className={cn(
              "rounded-full px-2.5 py-0.5 font-bold",
              tag.accent ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"
            )}
          >
            {tag.text}
          </span>
          <span>{CATS[sign.cat].label}</span>
        </div>
        <div className="text-lg/tight font-bold tracking-tight md:text-xl/tight">{prompt}</div>

        {q.type === "name" && (
          <>
            <Plate
              sign={sign}
              eager
              className="mx-auto w-full max-w-xs md:max-w-sm"
            />
            <div className="flex flex-col gap-2.5">
              {q.options.map((o, i) => (
                <Option
                  key={o.id}
                  index={i}
                  state={optState(o.id)}
                  disabled={answered}
                  onClick={() => answer(o.id)}
                  className="min-h-14 md:pl-9"
                >
                  <span className="min-w-0 pr-7 text-balance">{o.name}</span>
                </Option>
              ))}
            </div>
          </>
        )}

        {q.type === "bild" && (
          <>
            <div className="rounded-xl bg-muted px-4 py-5 text-center text-xl/snug font-bold text-balance md:text-2xl/snug">
              {sign.name}
            </div>
            <div className="grid grid-cols-2 gap-2.5 md:gap-3">
              {q.options.map((o, i) => (
                <Option
                  key={o.id}
                  index={i}
                  state={optState(o.id)}
                  disabled={answered}
                  onClick={() => answer(o.id)}
                  className="flex-col items-stretch gap-2 p-2"
                >
                  <span aria-label={`Antwort ${i + 1}`} className="block">
                    <Plate sign={o} anon eager className="rounded-md" />
                  </span>
                  {answered && (
                    <span className="px-1 pb-1 text-xs/snug font-medium text-muted-foreground md:text-sm/snug">
                      {o.name}
                    </span>
                  )}
                </Option>
              ))}
            </div>
          </>
        )}

        {q.type === "cloze" && (
          <>
            <div className="flex items-center gap-3 rounded-xl bg-muted p-2.5">
              <Plate sign={sign} className="w-20 shrink-0" />
              <div className="min-w-0">
                <span className="text-xs text-muted-foreground">Zeichen {sign.nr}</span>
                <div className="text-sm/snug font-bold md:text-base/snug">{sign.name}</div>
              </div>
            </div>
            <p className="text-lg/relaxed md:text-xl/relaxed">
              {q.cz.q.split("___")[0]}
              <span
                className={cn(
                  "mx-0.5 inline-block min-w-8 rounded-md border-b-2 px-1.5 text-center font-bold",
                  answered ? "border-success bg-success/15" : "border-primary bg-primary/20"
                )}
              >
                {answered ? q.answer : "?"}
              </span>{" "}
              {q.cz.unit}
              {q.cz.q.split("___")[1] || ""}
            </p>
            <div className="grid grid-cols-2 gap-2.5 md:gap-3">
              {q.options.map((o, i) => (
                <Option
                  key={o}
                  index={i}
                  state={optState(o)}
                  disabled={answered}
                  onClick={() => answer(o)}
                  className="min-h-16 justify-center text-xl font-bold"
                >
                  {o} {q.cz.unit}
                </Option>
              ))}
            </div>
          </>
        )}

        {!answered && (
          <div className="flex items-center justify-between gap-3 pt-1">
            <Button
              variant="outline"
              onClick={() => answer(null)}
              className="h-11 flex-1 gap-2 rounded-full text-sm md:h-9 md:flex-none"
            >
              Weiß ich nicht <Kbd>0</Kbd>
            </Button>
            <span className="hidden items-center gap-1.5 text-xs text-muted-foreground md:flex">
              <Kbd>1</Kbd>–<Kbd>4</Kbd> antworten
            </span>
          </div>
        )}

        {answered && <Feedback cur={cur} s={s} fbRef={fbRef} />}
      </Card>
      {answered && <ActionBar label="Weiter" hint autoFocus />}
    </>
  )
}

function Feedback({
  cur,
  s,
  fbRef,
}: {
  cur: Current
  s: Session
  fbRef: React.RefObject<HTMLDivElement | null>
}) {
  const q = cur.q as Question
  const sign = q.s
  const res = cur.res!
  const ok = cur.ok
  const state = useAppState()
  const card = state.cards[sign.id]
  const picked = q.type !== "cloze" && cur.value ? BY_ID[cur.value] : null
  const lvChange =
    res.before !== res.after ? (
      <div className="flex items-center gap-2">
        <LevelBadge level={res.before} />
        <ArrowRightIcon className="size-3.5 text-muted-foreground" />
        <LevelBadge level={res.after} />
      </div>
    ) : (
      <div className="text-xs text-muted-foreground">
        Beherrschung: {res.afterM} % · {card?.views}× angeschaut
      </div>
    )
  const long = JSON.stringify(sign.sections).length > 1400

  return (
    <div
      ref={fbRef}
      className={cn(
        "scroll-mb-28 rounded-xl border-2 p-3.5 md:p-4",
        ok ? "border-success/60 bg-success/5" : "border-destructive/60 bg-destructive/5"
      )}
    >
      <div
        className={cn(
          "flex items-center gap-2 text-lg font-bold",
          ok ? "text-success" : "text-destructive"
        )}
      >
        {ok ? (
          <CheckCircleIcon weight="fill" className="size-6" />
        ) : cur.value === null ? (
          <ArrowCircleRightIcon weight="fill" className="size-6" />
        ) : (
          <XCircleIcon weight="fill" className="size-6" />
        )}
        {ok
          ? cur.ms < 4000
            ? "Richtig – und schnell"
            : "Richtig"
          : cur.value === null
            ? "Kein Problem, so lernst du es"
            : "Leider falsch"}
      </div>
      <div className="mt-3 space-y-3 text-sm md:text-base">
        {ok ? (
          <>
            {q.type !== "name" && (
              <div className="flex items-center gap-3">
                <Plate sign={sign} className="w-20 shrink-0" />
                <b>{sign.name}</b>
              </div>
            )}
            <Kurz sign={sign} />
            {lvChange}
            {sign.sections.length > 0 && (
              <details className="rounded-lg border bg-card/60 p-3">
                <summary className="cursor-pointer font-medium text-muted-foreground select-none">
                  Ganze Erklärung
                </summary>
                <Sections sign={sign} />
              </details>
            )}
          </>
        ) : (
          <>
            {picked ? (
              <div className="grid grid-cols-2 gap-2.5">
                <ContrastItem sign={sign} label="Richtig" good />
                <ContrastItem sign={picked} label="Deine Wahl" />
              </div>
            ) : (
              <div className="flex items-center gap-3">
                <Plate sign={sign} className="w-24 shrink-0" />
                <b>
                  {sign.nr} · {sign.name}
                </b>
              </div>
            )}
            {!picked && <Kurz sign={sign} />}
            {sign.sections.length > 0 &&
              (long ? (
                <details className="rounded-lg border bg-card/60 p-3">
                  <summary className="cursor-pointer font-medium text-muted-foreground select-none">
                    Ganze Erklärung
                  </summary>
                  <Sections sign={sign} />
                </details>
              ) : (
                <div className="-mt-2">
                  <Sections sign={sign} />
                </div>
              ))}
            <div className="text-xs text-muted-foreground">
              {cur.again ? "Kommt in dieser Runde gleich noch einmal." : "Kommt bald wieder."}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function ContrastItem({ sign, label, good }: { sign: Sign; label: string; good?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5 rounded-lg bg-card p-2 ring-1 ring-foreground/10">
      <span
        className={cn(
          "text-xs font-bold tracking-wider uppercase",
          good ? "text-success" : "text-destructive"
        )}
      >
        {label}
      </span>
      <Plate sign={sign} />
      <span className="text-sm/snug font-bold">
        {sign.nr} · {sign.name}
      </span>
      {sign.kurz && (
        <span className="text-xs/snug text-muted-foreground">{sign.kurz}</span>
      )}
    </div>
  )
}

/** Laufende Lernrunde: Vorstellung eines neuen Zeichens oder Frage mit Rückmeldung. */
export function SessionStep({ session }: { session: Session }) {
  useSessionKeys()
  const cur = session.current
  if (!cur) return null
  return (
    <div className="mx-auto max-w-2xl">
      <Top s={session} />
      {/* key: bei jeder neuen Karte frisch aufbauen (Scrollposition, Fokus) */}
      <div key={`${session.uid}-${session.idx}`}>
        {cur.q ? <QuestionCard cur={cur} s={session} /> : <Intro cur={cur} />}
      </div>
    </div>
  )
}

export function Summary({ session: s }: { session: Session }) {
  const state = useAppState()
  const ups: { id: string; before: string; after: string }[] = []
  const ids = [...new Set(s.queue.map((q) => q.id))]
  ids.forEach((id) => {
    const before = s.startLevel[id] ?? "neu"
    const after = levelOf(state.cards[id])
    if (LEVEL_IDX[after] > LEVEL_IDX[before as keyof typeof LEVEL_IDX])
      ups.push({ id, before, after })
  })
  const wrongIds = [...new Set(s.results.filter((r) => !r.ok).map((r) => r.id))]
  const pct = s.answered ? Math.round((s.correct / s.answered) * 100) : 0
  const mins = Math.max(1, Math.round((Date.now() - s.started) / MIN))
  const nextDue = SIGNS.map((x) => state.cards[x.id])
    .filter((c) => c && c.S && c.due > Date.now())
    .map((c) => c.due)
    .sort((a, b) => a - b)[0]

  const again = () => {
    if (!startSession(s.cats)) toast("Gerade nichts zu lernen.")
  }

  return (
    <div className="mx-auto max-w-2xl">
      <Card className="gap-5 p-5 text-center md:p-8">
        <div>
          <h1 className="text-2xl font-bold tracking-tight md:text-3xl">
            {pct >= 85 ? "Stark! 💪" : pct >= 60 ? "Gute Runde!" : "Dranbleiben lohnt sich!"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground md:text-base">
            {mins} {mins === 1 ? "Minute" : "Minuten"} · {s.newIds.length} neue Zeichen
            kennengelernt
          </p>
        </div>
        <div className="grid grid-cols-3 gap-3">
          {[
            [s.answered, "Fragen"],
            [`${pct} %`, "richtig"],
            [ups.length, "Stufen aufgestiegen"],
          ].map(([v, l]) => (
            <div key={l} className="rounded-xl bg-muted p-3">
              <div className="text-2xl font-bold tabular-nums md:text-3xl">{v}</div>
              <div className="text-xs text-muted-foreground md:text-sm">{l}</div>
            </div>
          ))}
        </div>
        {ups.length > 0 && (
          <div className="space-y-2 text-left">
            <h2 className="text-xs font-bold tracking-wider text-muted-foreground uppercase">
              Aufgestiegen
            </h2>
            {ups.slice(0, 8).map((o) => {
              const x = BY_ID[o.id]
              return (
                <div key={o.id} className="flex items-center gap-3 rounded-lg bg-muted/60 p-2">
                  <Plate sign={x} className="w-14 shrink-0" />
                  <span className="min-w-0 flex-1 text-sm/snug font-medium">{x.name}</span>
                  <span className="flex shrink-0 items-center gap-1">
                    <LevelBadge level={o.before as never} className="max-sm:hidden" />
                    <ArrowRightIcon className="size-3.5 text-muted-foreground max-sm:hidden" />
                    <LevelBadge level={o.after as never} />
                  </span>
                </div>
              )
            })}
          </div>
        )}
        {wrongIds.length > 0 && <Wobbly ids={wrongIds.slice(0, 8)} />}
        {nextDue && (
          <p className="text-sm text-muted-foreground">
            Nächste Wiederholung fällig {relTime(nextDue)}. Am besten lernst du in kurzen
            Runden über den Tag verteilt.
          </p>
        )}
        <div className="flex flex-col gap-2.5 sm:flex-row sm:justify-center">
          <Button
            onClick={again}
            autoFocus
            size="lg"
            className="h-12 rounded-full px-6 text-base font-semibold md:h-10 md:text-sm"
          >
            Noch eine Runde
          </Button>
          <Link
            to="/"
            className={buttonVariants({
              variant: "outline",
              size: "lg",
              className: "h-12 rounded-full px-6 text-base md:h-10 md:text-sm",
            })}
          >
            Zur Übersicht
          </Link>
        </div>
      </Card>
    </div>
  )
}

function Wobbly({ ids }: { ids: string[] }) {
  const state = useAppState()
  return (
    <div className="space-y-2 text-left">
      <h2 className="text-xs font-bold tracking-wider text-muted-foreground uppercase">
        Noch wackelig – kommen bald wieder
      </h2>
      {ids.map((id) => (
        <WobblyRow key={id} id={id} card={state.cards[id]} />
      ))}
    </div>
  )
}

function WobblyRow({ id, card }: { id: string; card: CardState }) {
  const { openSign } = useSignDialog()
  const x = BY_ID[id]
  return (
    <button
      type="button"
      onClick={() => openSign(id)}
      className="flex w-full items-center gap-3 rounded-lg bg-muted/60 p-2 text-left transition-colors hover:bg-muted"
    >
      <Plate sign={x} className="w-14 shrink-0" />
      <span className="min-w-0 flex-1 text-sm/snug font-medium">{x.name}</span>
      <LevelBadge card={card} />
    </button>
  )
}
