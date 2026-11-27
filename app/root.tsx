import { useEffect } from "react"
import {
  isRouteErrorResponse,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  useNavigate,
} from "react-router"

import type { Route } from "./+types/root"
import { AppShell } from "~/components/app-shell"
import { SignDialogProvider } from "~/components/sign-dialog"
import { Toaster } from "~/components/ui/sonner"
import { TooltipProvider } from "~/components/ui/tooltip"
import { onSaveFailed } from "~/lib/store"
import { initSync } from "~/lib/sync"
import { THEME_INIT_SCRIPT } from "~/lib/theme"
import { toast } from "sonner"
import "./app.css"

const FAVICON =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Cpath d='M16 3 30 28H2z' fill='%23fff' stroke='%23c8102e' stroke-width='4' stroke-linejoin='round'/%3E%3C/svg%3E"

export const links: Route.LinksFunction = () => [
  { rel: "icon", href: FAVICON },
]

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de" suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, viewport-fit=cover"
        />
        <title>Schilderkunde</title>
        <meta
          name="description"
          content="Verkehrszeichen lernen mit Karteikarten und verteilter Wiederholung."
        />
        <meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)" />
        <meta name="theme-color" content="#0a0a0a" media="(prefers-color-scheme: dark)" />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  )
}

export default function App() {
  const navigate = useNavigate()

  useEffect(() => {
    // Sync-Einrichtungslink (#sync=…) übernehmen
    initSync()
    onSaveFailed(() =>
      toast("Fortschritt kann in diesem Browser nicht gespeichert werden.")
    )
    // Alte Adressen der Vorgängerversion (#/lernen/start, #/katalog/gefahr) weiterleiten
    const legacy = () => {
      const m = /^#\/(.*)$/.exec(location.hash)
      if (m) navigate(`/${m[1]}`, { replace: true })
    }
    legacy()
    window.addEventListener("hashchange", legacy)
    return () => window.removeEventListener("hashchange", legacy)
  }, [navigate])

  return (
    <TooltipProvider>
      <SignDialogProvider>
        <AppShell>
          <Outlet />
        </AppShell>
        <Toaster position="top-center" />
      </SignDialogProvider>
    </TooltipProvider>
  )
}

export function HydrateFallback() {
  return null
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  let message = "Hoppla!"
  let details = "Etwas ist schiefgelaufen."
  if (isRouteErrorResponse(error)) {
    message = error.status === 404 ? "Seite nicht gefunden" : "Fehler"
    details =
      error.status === 404
        ? "Diese Adresse gibt es nicht."
        : error.statusText || details
  } else if (import.meta.env.DEV && error instanceof Error) {
    details = error.message
  }
  return (
    <main className="mx-auto max-w-xl p-6 pt-16">
      <h1 className="text-2xl font-bold">{message}</h1>
      <p className="mt-2 text-muted-foreground">{details}</p>
      <a href={import.meta.env.BASE_URL} className="mt-4 inline-block font-medium text-primary underline">
        Zur Übersicht
      </a>
    </main>
  )
}
