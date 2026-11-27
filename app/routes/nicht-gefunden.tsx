import { Link } from "react-router"
import { buttonVariants } from "~/components/ui/button"

export function meta() {
  return [{ title: "Nicht gefunden – Schilderkunde" }]
}

export default function NichtGefunden() {
  return (
    <div className="py-16 text-center">
      <h1 className="text-2xl font-bold">Seite nicht gefunden</h1>
      <p className="mt-2 text-muted-foreground">Diese Adresse gibt es nicht.</p>
      <Link to="/" className={buttonVariants({ className: "mt-5 h-10 px-5 text-sm" })}>
        Zur Übersicht
      </Link>
    </div>
  )
}
