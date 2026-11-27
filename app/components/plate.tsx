import { cn } from "cn"
import { imgUrl } from "~/lib/signs"
import type { Sign } from "~/lib/types"

/** Verkehrszeichen auf weißem Grund (auch im Dunkelmodus gut lesbar). */
export function Plate({
  sign,
  className,
  anon = false,
  eager = false,
}: {
  sign: Sign
  className?: string
  /** Bild ohne verratenden Alternativtext (Antwortmöglichkeit in Quizfragen) */
  anon?: boolean
  eager?: boolean
}) {
  return (
    <div
      className={cn(
        "relative aspect-[4/3] min-w-0 overflow-hidden rounded-lg bg-white ring-1 ring-black/10",
        className
      )}
    >
      <img
        src={imgUrl(sign)}
        alt={
          anon ? "Antwortmöglichkeit" : `Verkehrszeichen ${sign.nr}: ${sign.name}`
        }
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        draggable={false}
        className="absolute inset-0 size-full object-contain"
      />
    </div>
  )
}
