import { Fragment, type ReactNode } from "react"
import { BY_ID, resolveSign } from "~/lib/signs"
import { useSignDialog } from "./sign-dialog-context"

// Querverweise („Zeichen 274“, „Bild 123 und 124“) und Zahlenangaben („50 km/h“) im Text hervorheben.
const XREF_RX =
  /(Zeichen|Bild)(\s+)(\d{3,4}(?:[.-]\d+)?(?:(?:,\s*|\s+(?:und|oder|bis)\s+)\d{3,4}(?:[.-]\d+)?)*)/g
const NUM_RX = /\d{3,4}(?:[.-]\d+)?/g
const FACT_RX =
  /(\d+(?:,\d+)?\s?(?:m|km\/h|t|l|Minuten|%)|drei Minuten|Schrittgeschwindigkeit)(?![\w/-])/g

function facts(text: string, key: string): ReactNode[] {
  const out: ReactNode[] = []
  let last = 0
  for (const m of text.matchAll(FACT_RX)) {
    if (m.index > last) out.push(text.slice(last, m.index))
    out.push(
      <span
        key={`${key}-${m.index}`}
        className="rounded bg-primary/25 px-1 font-bold whitespace-nowrap text-foreground"
      >
        {m[0]}
      </span>
    )
    last = m.index + m[0].length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

export function XRef({ id, children }: { id: string; children: ReactNode }) {
  const { openSign } = useSignDialog()
  return (
    <button
      type="button"
      title={BY_ID[id]?.name}
      onClick={() => openSign(id)}
      className="cursor-pointer font-bold text-sky-700 underline decoration-dashed underline-offset-4 hover:decoration-solid dark:text-sky-400"
    >
      {children}
    </button>
  )
}

/** Text mit hervorgehobenen Zahlen und anklickbaren Verweisen auf andere Zeichen. */
export function Rich({ text, selfId }: { text: string; selfId?: string }) {
  const out: ReactNode[] = []
  let last = 0
  for (const m of text.matchAll(XREF_RX)) {
    if (m.index > last) out.push(...facts(text.slice(last, m.index), `t${last}`))
    const [, kw, sp, list] = m
    out.push(...facts(kw + sp, `k${m.index}`))
    let pos = 0
    for (const n of list.matchAll(NUM_RX)) {
      if (n.index > pos) out.push(list.slice(pos, n.index))
      const id = resolveSign(n[0])
      if (!id || id === selfId) out.push(n[0])
      else
        out.push(
          <XRef key={`x${m.index}-${n.index}`} id={id}>
            {n[0]}
          </XRef>
        )
      pos = n.index + n[0].length
    }
    if (pos < list.length) out.push(list.slice(pos))
    last = m.index + m[0].length
  }
  if (last < text.length) out.push(...facts(text.slice(last), `t${last}`))
  return (
    <>
      {out.map((n, i) => (
        <Fragment key={i}>{n}</Fragment>
      ))}
    </>
  )
}
