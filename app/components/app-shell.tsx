import { cn } from "cn"
import {
  CloudCheckIcon,
  CloudSlashIcon,
  CloudArrowUpIcon,
  GraduationCapIcon,
  HouseIcon,
  MoonIcon,
  SignpostIcon,
  SunIcon,
} from "@phosphor-icons/react"
import { Link, NavLink, useLocation } from "react-router"
import { Button } from "~/components/ui/button"
import { isRunning, useSession } from "~/lib/learn"
import { useSyncStatus } from "~/lib/sync"
import { useTheme } from "~/lib/theme"
import { toast } from "sonner"

const NAV = [
  { to: "/", label: "Übersicht", icon: HouseIcon, end: true },
  { to: "/lernen", label: "Lernen", icon: GraduationCapIcon, end: false },
  { to: "/katalog", label: "Alle Zeichen", icon: SignpostIcon, end: false },
]

function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={className}>
      <path
        d="M16 4 29.5 27.5h-27z"
        fill="#fff"
        stroke="#c8102e"
        strokeWidth="3.5"
        strokeLinejoin="round"
      />
      <path d="M16 12v7" stroke="#1d1d1f" strokeWidth="3" strokeLinecap="round" />
      <circle cx="16" cy="23" r="1.8" fill="#1d1d1f" />
    </svg>
  )
}

function SyncIndicator() {
  const sync = useSyncStatus()
  if (!sync.enabled) return null
  const Icon =
    sync.kind === "err"
      ? CloudSlashIcon
      : sync.kind === "busy"
        ? CloudArrowUpIcon
        : CloudCheckIcon
  return (
    <Button
      variant="ghost"
      size="icon-lg"
      className={cn(
        "size-10 md:size-8",
        sync.kind === "err" && "text-destructive",
        sync.kind === "busy" && "animate-pulse"
      )}
      title={sync.text}
      aria-label={sync.text}
      onClick={() => toast(sync.text)}
    >
      <Icon className="size-5 md:size-4" />
    </Button>
  )
}

function ThemeToggle() {
  const { resolved, toggle } = useTheme()
  return (
    <Button
      variant="ghost"
      size="icon-lg"
      className="size-10 md:size-8"
      onClick={toggle}
      title={resolved === "dark" ? "Helles Design" : "Dunkles Design"}
      aria-label={resolved === "dark" ? "Zum hellen Design wechseln" : "Zum dunklen Design wechseln"}
    >
      {resolved === "dark" ? (
        <SunIcon className="size-5 md:size-4" />
      ) : (
        <MoonIcon className="size-5 md:size-4" />
      )}
    </Button>
  )
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const session = useSession()
  const { pathname } = useLocation()
  // Während einer Lernrunde: ruhige Ansicht ohne Navigation
  const focus = pathname.startsWith("/lernen") && isRunning(session)

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-b bg-background/85 pt-[env(safe-area-inset-top)] backdrop-blur supports-backdrop-filter:bg-background/70">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-4 md:gap-6 md:px-6">
          <Link
            to="/"
            className="flex items-center gap-2.5 text-base font-bold tracking-tight"
          >
            <Logo className="size-7" />
            <span>Schilderkunde</span>
          </Link>
          <nav aria-label="Hauptnavigation" className="hidden items-center gap-1 md:flex">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.end}
                className={({ isActive }) =>
                  cn(
                    "rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors",
                    isActive
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  )
                }
              >
                {n.label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-0.5">
            <SyncIndicator />
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main
        id="view"
        tabIndex={-1}
        className={cn(
          "mx-auto w-full max-w-6xl flex-1 px-4 pt-5 outline-none md:px-6 md:pt-8 md:pb-12",
          focus ? "pb-4" : "pb-[calc(5.5rem+env(safe-area-inset-bottom))]"
        )}
      >
        {children}
      </main>

      {!focus && (
        <nav
          aria-label="Hauptnavigation"
          className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur supports-backdrop-filter:bg-background/80 md:hidden"
        >
          <div className="mx-auto grid max-w-md grid-cols-3">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.end}
                className={({ isActive }) =>
                  cn(
                    "flex flex-col items-center gap-0.5 pt-2 pb-1.5 text-[0.6875rem] font-semibold transition-colors",
                    isActive ? "text-foreground" : "text-muted-foreground"
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <span
                      className={cn(
                        "grid h-8 w-14 place-items-center rounded-full transition-colors",
                        isActive && "bg-primary text-primary-foreground"
                      )}
                    >
                      <n.icon className="size-5" weight={isActive ? "fill" : "regular"} />
                    </span>
                    {n.label}
                  </>
                )}
              </NavLink>
            ))}
          </div>
        </nav>
      )}
    </div>
  )
}
