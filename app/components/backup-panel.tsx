import {
  CaretDownIcon,
  CloudIcon,
  DownloadSimpleIcon,
  ShareNetworkIcon,
  UploadSimpleIcon,
} from "@phosphor-icons/react"
import { cn } from "cn"
import { useRef, useState } from "react"
import { toast } from "sonner"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
  AlertDialogAction,
} from "~/components/ui/alert-dialog"
import { Button } from "~/components/ui/button"
import { Card } from "~/components/ui/card"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "~/components/ui/collapsible"
import { endSession } from "~/lib/learn"
import { normalizeState, todayKey } from "~/lib/model"
import { getState, replaceState, resetState } from "~/lib/store"
import {
  forceNextSync,
  syncAvailable,
  syncLink,
  syncNow,
  useSyncStatus,
} from "~/lib/sync"

function exportProgress() {
  const blob = new Blob([JSON.stringify(getState(), null, 1)], {
    type: "application/json",
  })
  const a = document.createElement("a")
  a.href = URL.createObjectURL(blob)
  a.download = `schilderkunde-fortschritt-${todayKey()}.json`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

async function importProgress(file: File) {
  try {
    const parsed = JSON.parse(await file.text())
    if (!parsed || typeof parsed.cards !== "object" || Array.isArray(parsed.cards))
      throw new Error("format")
    replaceState(normalizeState(parsed))
    toast("Fortschritt importiert")
  } catch {
    toast("Datei konnte nicht gelesen werden.")
  }
}

async function shareSyncLink() {
  const url = syncLink()
  // System-Teilen nur auf Touch-Geräten; auf dem Desktop (v. a. Chrome/macOS) kann es den Tab abstürzen lassen
  if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
    try {
      await navigator.share({ title: "Schilderkunde – Sync-Link", url })
      return
    } catch (e) {
      if ((e as Error)?.name === "AbortError") return
    }
  }
  try {
    await navigator.clipboard.writeText(url)
    toast("Link kopiert – auf dem anderen Gerät öffnen")
  } catch {
    window.prompt("Link auf dem anderen Gerät öffnen:", url)
  }
}

export function BackupPanel() {
  const [open, setOpen] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const sync = useSyncStatus()
  const btn = "h-10 gap-2 text-sm md:h-8 md:text-xs/relaxed"

  return (
    <Card className="p-0 text-sm">
      <Collapsible open={open} onOpenChange={setOpen}>
        <CollapsibleTrigger className="flex min-h-12 w-full items-center justify-between gap-2 rounded-lg px-4 text-left text-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/40">
          Fortschritt sichern oder zurücksetzen
          <CaretDownIcon
            className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")}
          />
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div className="space-y-4 border-t p-4">
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" className={btn} onClick={exportProgress}>
                <DownloadSimpleIcon /> Exportieren
              </Button>
              <Button variant="outline" className={btn} onClick={() => fileRef.current?.click()}>
                <UploadSimpleIcon /> Importieren
              </Button>
              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) importProgress(f)
                  e.target.value = ""
                }}
              />
              <AlertDialog>
                <AlertDialogTrigger
                  render={<Button variant="destructive" className={cn(btn, "sm:ml-auto")} />}
                >
                  Alles zurücksetzen
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Gesamten Lernfortschritt löschen?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Das gilt auch für die synchronisierten Geräte. Der Server legt vorher eine
                      Sicherung an.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Abbrechen</AlertDialogCancel>
                    <AlertDialogAction
                      variant="destructive"
                      onClick={() => {
                        forceNextSync()
                        resetState()
                        endSession()
                        toast("Fortschritt zurückgesetzt")
                      }}
                    >
                      Löschen
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>

            {syncAvailable() && (
              <div className="space-y-2 border-t pt-4">
                <div className="flex flex-wrap items-center gap-x-2 text-muted-foreground">
                  <CloudIcon className="size-4" />
                  <span>{sync.text}</span>
                  <span aria-hidden>·</span>
                  <button
                    type="button"
                    onClick={() => syncNow()}
                    className="font-medium text-foreground underline underline-offset-4"
                  >
                    jetzt synchronisieren
                  </button>
                </div>
                <Button variant="outline" className={btn} onClick={shareSyncLink}>
                  <ShareNetworkIcon /> Link für anderes Gerät teilen
                </Button>
                <p className="text-xs/relaxed text-muted-foreground">
                  Öffnen auf dem zweiten Gerät richtet die Synchronisation dort ein. Der Link
                  enthält deinen Schlüssel – nur an dich selbst senden.
                </p>
              </div>
            )}
          </div>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  )
}
