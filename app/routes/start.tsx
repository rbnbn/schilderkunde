import { ArrowRightIcon } from "@phosphor-icons/react"
import { Link } from "react-router"
import { LevelDot, Meter, StackedBar } from "~/components/level"
import { Plate } from "~/components/plate"
import { SignItem } from "~/components/sign-body"
import { buttonVariants } from "~/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card"
import { fmtPct, mastery, retr, streak, todayKey } from "~/lib/model"
import { sessionPreview } from "~/lib/quiz"
import { BY_ID, CAT_ORDER, CATS, LEVELS, SIGNS } from "~/lib/signs"
import { avgMastery, dueCount, dueTomorrow, levelCounts } from "~/lib/stats"
import { useAppState } from "~/lib/store"

export function meta() {
  return [{ title: "Schilderkunde – Übersicht" }]
}

function Stat({
  value,
  label,
  suffix,
}: {
  value: string | number
  label: string
  suffix?: string
}) {
  return (
    <div>
      <div className="text-2xl font-bold tracking-tight tabular-nums md:text-3xl">
        {value}
        {suffix && (
          <span className="text-base font-medium text-muted-foreground">{suffix}</span>
        )}
      </div>
      <div className="text-xs/snug text-muted-foreground md:text-sm/snug">{label}</div>
    </div>
  )
}

export default function Start() {
  const state = useAppState()
  const { settings } = state
  const counts = levelCounts(state, SIGNS)
  const learned = SIGNS.length - counts.neu
  const prev = sessionPreview(state, settings.cats)
  const today = state.days[todayKey()] || { n: 0, ok: 0 }
  const str = streak(state)
  const avg = avgMastery(state, SIGNS)
  const tomorrow = dueTomorrow(state, SIGNS)

  let headline: string
  let sub: string
  if (!learned) {
    headline = "Los geht’s mit den ersten Zeichen"
    sub = `Jede Runde stellt dir ${settings.newPerSession} neue Zeichen vor und fragt sie gleich danach ab. Die App merkt sich, wie sicher du bist, und plant die Wiederholungen.`
  } else if (prev.due) {
    headline = `${prev.due} ${prev.due === 1 ? "Zeichen ist" : "Zeichen sind"} zur Wiederholung fällig`
    sub = "Jetzt wiederholen ist am wirksamsten – kurz bevor du es vergessen würdest."
  } else if (prev.unseen) {
    headline = "Alles wiederholt – Zeit für neue Zeichen"
    sub = `Noch ${prev.unseen} Zeichen in deiner Auswahl warten auf dich.`
  } else {
    headline = "Alles erledigt 🎉"
    sub =
      "Nichts ist fällig. Du kannst trotzdem üben – dann kommen die Zeichen mit der schwächsten Erinnerung dran."
  }

  const weak = SIGNS.map((s) => ({ s, c: state.cards[s.id] }))
    .filter((o) => o.c && o.c.reps)
    .sort(
      (a, b) =>
        b.c.wrong - b.c.right * 0.5 - (a.c.wrong - a.c.right * 0.5) ||
        retr(a.c) - retr(b.c)
    )
    .filter((o) => o.c.wrong > 0)
    .slice(0, 8)

  return (
    <div className="space-y-8">
      <section className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Card className="gap-5 p-1 text-sm md:p-2">
          <CardHeader className="gap-2">
            <h1 className="text-balance text-2xl/tight font-bold tracking-tight md:text-3xl/tight">
              {headline}
            </h1>
            <p className="text-sm/relaxed text-muted-foreground md:text-base/relaxed">
              {sub}
            </p>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <Link
                to="/lernen/start"
                className={buttonVariants({
                  size: "lg",
                  className:
                    "h-12 w-full gap-2 rounded-full px-6 text-base font-semibold sm:w-auto md:h-11",
                })}
              >
                {learned ? "Lernrunde starten" : "Erste Runde starten"}
                <ArrowRightIcon weight="bold" />
              </Link>
              <span className="text-sm text-muted-foreground">
                {prev.due} fällig · {Math.min(prev.unseen, settings.newPerSession)} neu ·{" "}
                {settings.cats.length === CAT_ORDER.length
                  ? "alle Kategorien"
                  : settings.cats.map((c) => CATS[c].short).join(", ")}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-5 border-t pt-5 sm:grid-cols-4">
              <Stat
                value={learned}
                suffix={` / ${SIGNS.length}`}
                label="Zeichen kennengelernt"
              />
              <Stat value={`${fmtPct(avg)} %`} label="Ø Beherrschung" />
              <Stat
                value={today.n}
                label={`Antworten heute${today.n ? ` · ${Math.round((today.ok / today.n) * 100)} % richtig` : ""}`}
              />
              <Stat
                value={str}
                label={str === 1 ? "Lerntag in Folge" : "Lerntage in Folge"}
              />
            </div>
          </CardContent>
        </Card>

        <Card className="p-1 text-sm md:p-2">
          <CardHeader>
            <CardTitle className="text-base">Dein Stand</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <StackedBar counts={counts} total={SIGNS.length} />
            <div className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3 lg:grid-cols-2">
              {LEVELS.map((l) => (
                <div key={l.key} title={l.desc} className="flex items-center gap-2">
                  <LevelDot level={l.key} />
                  {l.label}
                  <b className="ml-auto tabular-nums">{counts[l.key]}</b>
                </div>
              ))}
            </div>
            <p className="text-xs/relaxed text-muted-foreground">
              Die Stufe ergibt sich automatisch aus deinen Antworten: Wie oft richtig, wie
              schnell und mit wie viel Abstand.{" "}
              {tomorrow
                ? `In den nächsten 24 Stunden werden ${tomorrow} weitere Zeichen fällig.`
                : ""}
            </p>
          </CardContent>
        </Card>
      </section>

      <section>
        <h2 className="mb-3 text-xs font-bold tracking-wider text-muted-foreground uppercase">
          Kategorien
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {CAT_ORDER.map((k) => {
            const list = SIGNS.filter((s) => s.cat === k)
            const cc = levelCounts(state, list)
            const m = avgMastery(state, list)
            const due = dueCount(state, list)
            const ex = BY_ID[CATS[k].example]
            return (
              <Card key={k} className="gap-3 text-sm">
                <CardHeader>
                  <div className="flex items-center gap-3">
                    <Plate sign={ex} className="w-16 shrink-0" />
                    <div className="min-w-0">
                      <CardTitle className="text-base">{CATS[k].label}</CardTitle>
                      <span className="text-xs text-muted-foreground">
                        {list.length} Zeichen · {list.length - cc.neu} gesehen
                      </span>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <Meter value={m} label="Beherrschung" />
                  <div className="text-xs text-muted-foreground">
                    Ø {fmtPct(m)} % beherrscht{due ? ` · ${due} fällig` : ""}
                  </div>
                  <div className="flex gap-2">
                    <Link
                      to={`/katalog/${k}`}
                      className={buttonVariants({
                        variant: "outline",
                        className: "h-9 flex-1 text-sm md:h-8 md:text-xs/relaxed",
                      })}
                    >
                      Ansehen
                    </Link>
                    <Link
                      to={`/lernen/${k}`}
                      className={buttonVariants({
                        variant: "secondary",
                        className: "h-9 flex-1 text-sm md:h-8 md:text-xs/relaxed",
                      })}
                    >
                      Nur diese lernen
                    </Link>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      </section>

      {weak.length > 0 && (
        <section>
          <h2 className="mb-3 text-xs font-bold tracking-wider text-muted-foreground uppercase">
            Deine Stolpersteine
          </h2>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {weak.map((o) => (
              <SignItem
                key={o.s.id}
                id={o.s.id}
                note={`${o.c.wrong}× falsch · ${mastery(o.c)} %`}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
