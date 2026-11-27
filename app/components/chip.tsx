import { cn } from "cn"
import type { ComponentProps } from "react"
import { Button } from "~/components/ui/button"

/** Auswahl-Chip (an/aus). Groß genug für den Daumen am Handy. */
export function Chip({
  pressed,
  className,
  ...props
}: ComponentProps<typeof Button> & { pressed: boolean }) {
  return (
    <Button
      type="button"
      variant={pressed ? "default" : "outline"}
      aria-pressed={pressed}
      className={cn(
        "h-9 shrink-0 rounded-full px-3.5 text-sm font-medium md:h-8 md:text-xs/relaxed",
        className
      )}
      {...props}
    />
  )
}
