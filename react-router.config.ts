import type { Config } from "@react-router/dev/config"

// Reine Single-Page-App (kein Server) – so lässt sie sich auf GitHub Pages ausliefern.
// Die App liegt unter https://<nutzer>.github.io/schilderkunde/
export default {
  ssr: false,
  basename: "/schilderkunde/",
} satisfies Config
