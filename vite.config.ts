import { reactRouter } from "@react-router/dev/vite"
import tailwindcss from "@tailwindcss/vite"
import { defineConfig } from "vite"

// Basispfad für GitHub Pages (https://<nutzer>.github.io/schilderkunde/) – muss zu basename in react-router.config.ts passen
export default defineConfig({
  base: "/schilderkunde/",
  resolve: { tsconfigPaths: true },
  plugins: [tailwindcss(), reactRouter()],
})
