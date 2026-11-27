import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { XIcon } from "@phosphor-icons/react"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { SignBody } from "~/components/sign-body"
import {
  setSignDialogOpen,
  SignDialogContext,
} from "~/components/sign-dialog-context"
import { Button } from "~/components/ui/button"
import { BY_ID } from "~/lib/signs"
import { addView } from "~/lib/store"

/**
 * Detailansicht eines Zeichens. Auf dem Handy ein Sheet von unten (fast bildschirmhoch),
 * am Rechner ein zentriertes Fenster.
 */
export function SignDialogProvider({ children }: { children: React.ReactNode }) {
  const [id, setId] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const scroller = useRef<HTMLDivElement>(null)

  const openSign = useCallback(
    (next: string, opts?: { countView?: boolean }) => {
      if (!BY_ID[next]) return
      if (opts?.countView !== false) addView(next)
      setId(next)
      setOpen(true)
    },
    []
  )
  const api = useMemo(() => ({ openSign }), [openSign])

  useEffect(() => {
    setSignDialogOpen(open)
    return () => setSignDialogOpen(false)
  }, [open])

  // Beim Wechsel zu einem anderen Zeichen (Verweis, Ähnliche Zeichen) wieder nach oben scrollen.
  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 })
  }, [id])

  const sign = id ? BY_ID[id] : null
  return (
    <SignDialogContext.Provider value={api}>
      {children}
      <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Backdrop className="fixed inset-0 isolate z-50 bg-black/60 duration-150 supports-backdrop-filter:backdrop-blur-xs data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0" />
          <DialogPrimitive.Popup
            aria-describedby={undefined}
            aria-labelledby="sign-dialog-title"
            className="fixed z-50 flex flex-col bg-popover text-popover-foreground shadow-xl ring-1 ring-foreground/10 outline-none duration-150 max-sm:inset-x-0 max-sm:bottom-0 max-sm:max-h-[92dvh] max-sm:rounded-t-2xl max-sm:data-open:slide-in-from-bottom max-sm:data-closed:slide-out-to-bottom sm:top-1/2 sm:left-1/2 sm:max-h-[90dvh] sm:w-[min(44rem,calc(100vw-2rem))] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0 sm:data-open:zoom-in-95 sm:data-closed:zoom-out-95"
          >
            {/* Griff als Hinweis, dass das Sheet nach unten wegtippbar ist */}
            <div className="flex justify-center pt-2 sm:hidden" aria-hidden>
              <span className="h-1 w-10 rounded-full bg-foreground/20" />
            </div>
            <DialogPrimitive.Close
              render={
                <Button
                  variant="ghost"
                  size="icon-lg"
                  className="absolute top-2 right-2 z-10 size-10 rounded-full bg-popover/80 backdrop-blur md:size-8"
                />
              }
            >
              <XIcon weight="bold" className="size-5 md:size-4" />
              <span className="sr-only">Schließen</span>
            </DialogPrimitive.Close>
            <div
              ref={scroller}
              className="overflow-y-auto overscroll-contain p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:p-6"
            >
              {sign && (
                <SignBody sign={sign} stats similar titleId="sign-dialog-title" />
              )}
            </div>
          </DialogPrimitive.Popup>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </SignDialogContext.Provider>
  )
}
