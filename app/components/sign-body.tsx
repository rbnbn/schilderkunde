import { cn } from "cn"
import {
  ArrowSquareOutIcon,
  FilmSlateIcon,
  InfoIcon,
  LightbulbIcon,
  ArrowRightIcon,
  ScalesIcon,
} from "@phosphor-icons/react"
import type { ReactNode } from "react"
import { LevelBadge } from "~/components/level"
import { Plate } from "~/components/plate"
import { Rich } from "~/components/rich"
import { useSignDialog } from "~/components/sign-dialog-context"
import { levelOf, mastery, relTime, retr } from "~/lib/model"
import { similarSigns } from "~/lib/quiz"
import { BY_ID, CATS } from "~/lib/signs"
import { useAppState } from "~/lib/store"
import type { Section, Sign } from "~/lib/types"

const SEC_META: Record<
  Section["kind"],
  { title: string; icon: ReactNode; box: string; head: string }
> = {
  regel: {
    title: "Regel",
    icon: <ScalesIcon weight="bold" />,
    box: "border-red-500/70 bg-red-500/[0.04]",
    head: "text-red-700 dark:text-red-400",
  },
  info: {
    title: "Gut zu wissen",
    icon: <InfoIcon weight="bold" />,
    box: "border-sky-500/70 bg-sky-500/[0.04]",
    head: "text-sky-700 dark:text-sky-400",
  },
  hinweis: {
    title: "Hinweis",
    icon: <ArrowRightIcon weight="bold" />,
    box: "border-border bg-muted/40",
    head: "text-muted-foreground",
  },
}

export function Sections({ sign }: { sign: Sign }) {
  if (!sign.sections.length) return null
  return (
    <>
      {sign.sections.map((sec, si) => {
        const meta = SEC_META[sec.kind]
        return (
          <div
            key={si}
            className={cn(
              "mt-4 rounded-r-lg border-l-4 py-2.5 pr-3 pl-4 text-sm/relaxed md:text-base/relaxed",
              meta.box
            )}
          >
            <h4
              className={cn(
                "mb-2 flex items-center gap-2 text-xs font-bold tracking-wider uppercase",
                meta.head
              )}
            >
              {meta.icon}
              {meta.title}
            </h4>
            <div className="space-y-2">
              {sec.blocks.map((b, bi) => {
                if (b.t === "p")
                  return (
                    <p key={bi}>
                      <Rich text={b.text} selfId={sign.id} />
                    </p>
                  )
                if (b.t === "lead")
                  return (
                    <p key={bi} className="font-bold">
                      <Rich text={b.text} selfId={sign.id} />
                    </p>
                  )
                const items = b.items.map((it, ii) => (
                  <>
                    {it.text ? <Rich text={it.text} selfId={sign.id} /> : null}
                    {it.sub.length > 0 && (
                      <ul className="mt-1.5 space-y-1">
                        {it.sub.map((x, i) => (
                          <li key={i} className="relative pl-6">
                            <span className="absolute left-0 font-bold text-muted-foreground">
                              {String.fromCharCode(97 + i)})
                            </span>
                            <Rich text={x} selfId={sign.id} />
                          </li>
                        ))}
                      </ul>
                    )}
                    {it.tail ? (
                      <span className="mt-1 block">
                        <Rich text={it.tail} selfId={sign.id} />
                      </span>
                    ) : null}
                  </>
                ))
                if (items.length === 1) return <div key={bi}>{items[0]}</div>
                return (
                  <ol key={bi} className="space-y-2">
                    {items.map((content, ii) => (
                      <li key={ii} className="relative pl-8">
                        <span className="absolute top-0.5 left-0 grid size-5.5 place-items-center rounded-full bg-foreground/10 text-xs font-bold tabular-nums">
                          {ii + 1}
                        </span>
                        {content}
                      </li>
                    ))}
                  </ol>
                )
              })}
            </div>
          </div>
        )
      })}
    </>
  )
}

export function Kurz({ sign, className }: { sign: Sign; className?: string }) {
  if (!sign.kurz) return null
  return (
    <div
      className={cn(
        "flex gap-2.5 rounded-lg bg-primary/15 px-3 py-2.5 text-sm/relaxed text-foreground",
        className
      )}
    >
      <LightbulbIcon weight="fill" className="mt-0.5 size-4.5 shrink-0 text-amber-600 dark:text-primary" aria-hidden />
      <span>
        <Rich text={sign.kurz} selfId={sign.id} />
      </span>
    </div>
  )
}

function StatsBox({ sign }: { sign: Sign }) {
  const state = useAppState()
  const c = state.cards[sign.id]
  if (!c)
    return (
      <div className="mt-5 rounded-lg bg-muted p-4 text-sm">
        <div className="text-xs text-muted-foreground">Status</div>
        <div className="font-bold">Noch nicht gelernt</div>
      </div>
    )
  const R = retr(c)
  const hist = c.hist.slice(-12)
  const Item = ({ k, children }: { k: string; children: ReactNode }) => (
    <div>
      <div className="text-xs text-muted-foreground">{k}</div>
      <div className="font-bold">{children}</div>
    </div>
  )
  return (
    <div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 rounded-lg bg-muted p-4 text-sm sm:grid-cols-3">
      <Item k="Beherrschung">{mastery(c)} %</Item>
      <Item k="Angeschaut">{c.views}×</Item>
      <Item k="Abgefragt">
        {c.right} ✓ · {c.wrong} ✗
      </Item>
      <Item k="Erinnerung jetzt">{c.S ? `${Math.round(R * 100)} %` : "–"}</Item>
      <Item k="Nächste Wiederholung">
        {c.S
          ? c.due <= Date.now()
            ? "fällig"
            : relTime(c.due)
          : "in der nächsten Runde"}
      </Item>
      <div>
        <div className="text-xs text-muted-foreground">Verlauf</div>
        <div className="mt-1 flex gap-0.5">
          {hist.length ? (
            hist.map((h, i) => (
              <i
                key={i}
                title={`${h.ok ? "richtig" : "falsch"} · ${new Date(h.t).toLocaleDateString("de-DE")}`}
                className={cn(
                  "h-4 w-1.5 rounded-sm",
                  h.ok ? "bg-success" : "bg-destructive"
                )}
              />
            ))
          ) : (
            <span className="text-xs text-muted-foreground">–</span>
          )}
        </div>
      </div>
    </div>
  )
}

export function SignItem({ id, note }: { id: string; note?: string }) {
  const { openSign } = useSignDialog()
  const x = BY_ID[id]
  return (
    <button
      type="button"
      onClick={() => openSign(id)}
      className="flex items-center gap-3 rounded-lg bg-card p-2 text-left ring-1 ring-foreground/10 transition-colors hover:bg-muted active:scale-[0.99]"
    >
      <Plate sign={x} className="w-14 shrink-0" />
      <span className="min-w-0 text-sm/snug font-medium">
        {x.name}
        {note && (
          <span className="block text-xs font-normal text-muted-foreground">{note}</span>
        )}
      </span>
    </button>
  )
}

function SimilarBox({ sign }: { sign: Sign }) {
  const state = useAppState()
  const { confused, similar } = similarSigns(state, sign)
  const list = (title: string, ids: string[]) =>
    ids.length ? (
      <div className="mt-6">
        <h3 className="mb-2 text-xs font-bold tracking-wider text-muted-foreground uppercase">
          {title}
        </h3>
        <div className="grid gap-2 sm:grid-cols-2">
          {ids.map((id) => (
            <SignItem key={id} id={id} />
          ))}
        </div>
      </div>
    ) : null
  return (
    <>
      {list("Du verwechselst es mit", confused)}
      {list("Ähnliche Zeichen", similar)}
    </>
  )
}

export function SignBody({
  sign,
  stats = false,
  similar = false,
  titleId,
}: {
  sign: Sign
  stats?: boolean
  similar?: boolean
  titleId?: string
}) {
  const state = useAppState()
  const c = state.cards[sign.id]
  return (
    <div className="text-sm md:text-base">
      <div className="grid items-center gap-4 sm:grid-cols-[13rem_minmax(0,1fr)] sm:gap-6">
        <Plate
          sign={sign}
          eager
          className="mx-auto w-full max-w-60 sm:max-w-none"
        />
        <div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-bold text-muted-foreground md:text-sm">
            <span>Zeichen {sign.nr}</span>
            <span aria-hidden>·</span>
            <span>{CATS[sign.cat].label}</span>
            {stats && <LevelBadge level={levelOf(c)} />}
          </div>
          <h2
            id={titleId}
            className="my-1 mb-3 text-xl/tight font-bold tracking-tight md:text-2xl"
          >
            {sign.name}
          </h2>
          <Kurz sign={sign} />
        </div>
      </div>
      <Sections sign={sign} />
      {(sign.link || sign.video) && (
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          {sign.link && (
            <a
              href={sign.link}
              target="_blank"
              rel="noopener"
              className="inline-flex items-center gap-1 font-medium text-foreground underline underline-offset-4"
            >
              Mehr dazu beim ADAC <ArrowSquareOutIcon />
            </a>
          )}
          {sign.video && (
            <span className="inline-flex items-center gap-1 text-muted-foreground">
              <FilmSlateIcon /> ADAC-Video: „{sign.video}“
            </span>
          )}
        </div>
      )}
      {sign.original && sign.sections.length > 0 && (
        <details className="group mt-4 rounded-lg border p-3 text-sm">
          <summary className="cursor-pointer font-medium text-muted-foreground select-none">
            Originaltext (ADAC)
          </summary>
          <pre className="mt-2 font-sans text-sm/relaxed whitespace-pre-wrap text-muted-foreground">
            {sign.original}
          </pre>
        </details>
      )}
      {stats && <StatsBox sign={sign} />}
      {similar && <SimilarBox sign={sign} />}
    </div>
  )
}


