import { EyeIcon, MagnifyingGlassIcon } from "@phosphor-icons/react"
import { useEffect, useMemo, useState } from "react"
import { useParams } from "react-router"
import { Chip } from "~/components/chip"
import { LevelDot, Meter, LV_BG } from "~/components/level"
import { Plate } from "~/components/plate"
import { useSignDialog } from "~/components/sign-dialog-context"
import { Input } from "~/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select"
import { isDue, levelOf, mastery } from "~/lib/model"
import { norm } from "~/lib/quiz"
import { CAT_ORDER, CATS, LEVELS, LEVEL_IDX, SIGNS } from "~/lib/signs"
import { useAppState } from "~/lib/store"
import type { AppState, CatKey, Sign } from "~/lib/types"

export function meta() {
  return [{ title: "Alle Zeichen – Schilderkunde" }]
}

type Sort = "nr" | "weak" | "strong" | "views"
const SORTS: Record<Sort, string> = {
  nr: "Nach Nummer",
  weak: "Schwächste zuerst",
  strong: "Stärkste zuerst",
  views: "Meist angeschaut",
}

// Filter bleiben beim Wechsel zwischen den Seiten erhalten (wie in der bisherigen App)
const ui = { q: "", cat: "all" as CatKey | "all", lv: "all" as string, sort: "nr" as Sort }

function Tile({ sign, state }: { sign: Sign; state: AppState }) {
  const { openSign } = useSignDialog()
  const c = state.cards[sign.id]
  const lv = levelOf(c)
  const m = mastery(c)
  const due = !!(c && c.S && isDue(c))
  return (
    <button
      type="button"
      onClick={() => openSign(sign.id)}
      aria-label={`${sign.nr} ${sign.name} – ${LEVELS[LEVEL_IDX[lv]].label}, ${m} Prozent, ${c ? c.views : 0} mal angeschaut`}
      className="relative flex flex-col gap-1.5 rounded-xl bg-card p-2.5 text-left ring-1 ring-foreground/10 transition-all hover:ring-foreground/30 active:scale-[0.98]"
    >
      {due && (
        <span className="absolute top-3.5 right-3.5 z-10 rounded-full bg-primary px-2 py-0.5 text-[0.6875rem] font-bold text-primary-foreground">
          fällig
        </span>
      )}
      <Plate sign={sign} />
      <span className="text-xs font-bold text-muted-foreground tabular-nums">
        {sign.nr}
      </span>
      <span className="line-clamp-2 min-h-[2.5em] text-sm/tight font-semibold">
        {sign.name}
      </span>
      <span
        className="flex items-center gap-2 text-xs text-muted-foreground"
        title={`${LEVELS[LEVEL_IDX[lv]].label} · ${m} % beherrscht`}
      >
        <LevelDot level={lv} />
        <Meter value={m} barClassName={LV_BG[lv]} className="flex-1" />
        <span title="angeschaut" className="inline-flex items-center gap-0.5">
          <EyeIcon className="size-3.5" />
          {c ? c.views : 0}
        </span>
      </span>
    </button>
  )
}

export default function Katalog() {
  const params = useParams()
  const state = useAppState()
  // Kategorie aus der Adresse (/katalog/gefahr) übernehmen
  const urlCat = params.cat && params.cat in CATS ? (params.cat as CatKey) : null
  const [q, setQ] = useState(ui.q)
  const [cat, setCat] = useState<CatKey | "all">(urlCat ?? ui.cat)
  const [lv, setLv] = useState(ui.lv)
  const [sort, setSort] = useState<Sort>(ui.sort)
  useEffect(() => {
    if (urlCat) {
      ui.cat = urlCat
      setCat(urlCat)
    }
  }, [urlCat])
  const change = {
    q: (v: string) => { ui.q = v; setQ(v) },
    cat: (v: CatKey | "all") => { ui.cat = v; setCat(v) },
    lv: (v: string) => { ui.lv = v; setLv(v) },
    sort: (v: Sort) => { ui.sort = v; setSort(v) },
  }

  const list = useMemo(() => {
    const nq = norm(q)
    let out = SIGNS.filter((s) => {
      if (cat !== "all" && s.cat !== cat) return false
      const c = state.cards[s.id]
      if (lv === "due") {
        if (!(c && isDue(c))) return false
      } else if (lv !== "all" && levelOf(c) !== lv) return false
      if (nq && !norm(`${s.name} ${s.nr} ${s.kurz || ""}`).includes(nq)) return false
      return true
    })
    const m = (s: Sign) => mastery(state.cards[s.id])
    if (sort === "weak") out = [...out].sort((a, b) => m(a) - m(b))
    else if (sort === "strong") out = [...out].sort((a, b) => m(b) - m(a))
    else if (sort === "views")
      out = [...out].sort(
        (a, b) => (state.cards[b.id]?.views || 0) - (state.cards[a.id]?.views || 0)
      )
    return out
  }, [q, cat, lv, sort, state])

  const grid = "grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6"
  // Chips-Zeilen am Handy waagerecht wischbar, am Rechner umbrechend
  const chips = "-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:flex-wrap md:overflow-visible md:px-0 md:pb-0 [&::-webkit-scrollbar]:hidden"

  return (
    <div className="space-y-4">
      <div className="space-y-3 md:flex md:flex-wrap md:items-center md:gap-3 md:space-y-0">
        <div className="relative md:w-80">
          <MagnifyingGlassIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={q}
            onChange={(e) => change.q(e.target.value)}
            placeholder="Name oder Nummer, z. B. „Halt“ oder „274“"
            aria-label="Zeichen suchen"
            className="h-11 pl-9 md:h-9"
          />
        </div>
        <Select value={sort} onValueChange={(v) => v && change.sort(v as Sort)}>
          <SelectTrigger aria-label="Sortierung" className="h-11 w-full md:ml-auto md:h-9 md:w-48">
            <SelectValue>{(v: Sort) => SORTS[v]}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(SORTS) as Sort[]).map((k) => (
              <SelectItem key={k} value={k}>
                {SORTS[k]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2">
        <div className={chips} role="group" aria-label="Kategorie">
          <Chip pressed={cat === "all"} onClick={() => change.cat("all")}>
            Alle
          </Chip>
          {CAT_ORDER.map((k) => (
            <Chip key={k} pressed={cat === k} onClick={() => change.cat(k)}>
              {CATS[k].short}
            </Chip>
          ))}
        </div>
        <div className={chips} role="group" aria-label="Lernstufe">
          <Chip pressed={lv === "all"} onClick={() => change.lv("all")}>
            Jede Stufe
          </Chip>
          {LEVELS.map((l) => (
            <Chip key={l.key} pressed={lv === l.key} onClick={() => change.lv(l.key)}>
              <LevelDot level={l.key} className="size-2" />
              {l.label}
            </Chip>
          ))}
          <Chip pressed={lv === "due"} onClick={() => change.lv("due")}>
            Fällig
          </Chip>
        </div>
      </div>

      {!list.length ? (
        <div className="rounded-xl border border-dashed p-10 text-center text-muted-foreground">
          Keine Zeichen gefunden.
        </div>
      ) : sort !== "nr" ? (
        <div className={grid}>
          {list.map((s) => (
            <Tile key={s.id} sign={s} state={state} />
          ))}
        </div>
      ) : (
        CAT_ORDER.map((k) => {
          const part = list.filter((s) => s.cat === k)
          if (!part.length) return null
          return (
            <section key={k} className="space-y-3 pt-2">
              <div>
                <h2 className="text-lg font-bold tracking-tight">
                  {CATS[k].label}{" "}
                  <span className="font-semibold text-muted-foreground">
                    ({part.length})
                  </span>
                </h2>
                <p className="mt-0.5 max-w-3xl text-sm text-muted-foreground">
                  {CATS[k].desc}
                </p>
              </div>
              <div className={grid}>
                {part.map((s) => (
                  <Tile key={s.id} sign={s} state={state} />
                ))}
              </div>
            </section>
          )
        })
      )}
    </div>
  )
}
