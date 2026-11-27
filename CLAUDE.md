# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

"Schilderkunde": German-language static web app for learning the 300 German traffic signs (ADAC catalog) with spaced-repetition flashcards. All UI text, comments and commit messages are in German. Hosted on GitHub Pages (`.nojekyll`).

## Running

React 19 + React Router 8 (SPA-Modus, `ssr: false`, `basename: /schilderkunde/`) + Tailwind 4 + shadcn/ui (Preset `b6GMQNVxI`: Stil base-mira, Base UI, Phosphor-Icons). Der Quellcode liegt in `app/`.

```sh
pnpm install
pnpm dev          # http://localhost:5173/schilderkunde/
pnpm test         # vitest: app/lib/*.test.ts
pnpm typecheck
pnpm build        # → build/client; kopiert index.html zusätzlich nach 404.html (SPA-Fallback für GitHub Pages)
```

Deployment: `.github/workflows/deploy.yml` (GitHub Pages Source = „GitHub Actions“). Routen: `/`, `/lernen/:arg?` (`start` oder Kategorie), `/katalog/:cat?`; alte Hash-Adressen (`#/lernen/start`) werden in `app/root.tsx` weitergeleitet. shadcn-Komponenten liegen in `app/components/ui/` (importieren `cn` aus dem npm-Paket `cn`, so erzeugt es das Preset); neue per `pnpm dlx shadcn@latest add <name>`. Basis-UI-Komponenten benutzen `render={…}` statt `asChild`.

## Data pipeline (only when the ADAC catalog changes)

`app/data/signs.json` is **generated** — never edit it by hand; change `tools/build_data.py` and regenerate.

```sh
node tools/run.mjs tools/extract.js extract.json   # scrapes ADAC via headless Chrome (hardcoded macOS Chrome path); extract.json is gitignored
python3 tools/convert_raw.py extract.json          # → tools/adac_raw.json, downloads missing public/img/*.png
python3 tools/build_data.py                        # tools/adac_raw.json → app/data/signs.json
```

For content tweaks (wording, Merksätze, cloze questions) usually only `python3 tools/build_data.py` is needed. The handwritten short summaries live in the `KURZ` dict in `tools/build_data.py`, keyed by sign id (e.g. `"209-20"`); the original ADAC text is preserved per sign in `original`, and `build_data.py` rewrites "Wer ein Fahrzeug führt …" into the "Du" form and builds structured `sections`/`blocks` and `cloze` questions.

## Architecture

**Learning model (`app/lib/model.ts`, pure functions)** — per-card state `{S, last, due, reps, right, wrong, lapses, views, hist}` where `S` is memory stability in days. Retrievability is `0.9^((now-last)/S)`; a card is due when `due <= now`. `gradeCard()` updates `S` from correctness, answer time and question type (the spacing effect: lower retrievability at review → bigger gain); wrong answers shrink `S` ×0.3 and re-queue in 10 min. Levels (`levelOf`) and `mastery` % are derived purely from `S`. `state.conf[id][pickedId]` counts confusions and feeds distractor selection (`app/lib/quiz.ts`: more similar distractors as mastery grows; own past confusions preferred). A session (`app/lib/learn.ts`, queue-based, lives outside React so a round survives navigation) introduces new signs, quizzes them a few cards later, and re-asks wrong answers within the same round.

**State & persistence (`app/lib/store.ts`)** — one immutable JSON object `{v, cards, conf, days, settings}` in `localStorage` key `schilderkunde.v1` (format unchanged since the vanilla-JS version — do not rename the key or reshape the data without a migration). Components subscribe via `useAppState()`; every change goes through `setState()` which persists and triggers sync. On first start the old raw value is copied once to `schilderkunde.v1.pre-react`; import/reset keep a single-slot copy in `schilderkunde.v1.undo`. Export/import of progress is offered in the UI (`components/backup-panel.tsx`). Changing the state shape requires keeping `mergeStates` (and the worker's validation) compatible.

**Sync (optional)** — `worker/index.js` is a tiny Cloudflare Worker storing a single `{rev, state}` document in KV, bearer-token protected (`SYNC_TOKEN` secret). Client (`syncNow` in `app/lib/sync.ts`) loops: GET → `mergeStates(local, remote)` → PUT with `If-Match: rev`; on 409 `stale` it re-merges and retries. Merge never loses data: per card the more recent `last` wins (ties → more `reps`), `views`/`first`/`seenAt` take max/min, `conf` and `days` take max, settings stay local. The worker rejects a PUT with fewer cards than stored (`409 shrink`) unless `?force=1` (used by "Alles zurücksetzen"), and keeps daily backups in KV. A device is set up via `https://<site>/#sync=<token>` (token goes into localStorage, then is stripped from the URL). `app/config.ts` holds `SYNC_URL` (empty = local only) and `PUBLIC_URL`. Worker deploy: see `worker/README.md` (`npx wrangler deploy` from `worker/`).

**Rendering** — React components + shadcn/ui. Layout/Navigation in `components/app-shell.tsx` (Kopfnavigation ab `md`, Tab-Leiste unten auf dem Handy, ausgeblendet während einer Lernrunde); `routes/` hat die drei Seiten; die Detailansicht eines Zeichens (`components/sign-dialog.tsx`, Sheet am Handy / Dialog am Rechner) ist über `useSignDialog().openSign(id)` von überall erreichbar. Sign-Detailtext wird in `components/rich.tsx` nachbearbeitet (Zahlen hervorheben, Zeichen-Verweise → Links, `resolveSign`). Layout für iPhone und Desktop: mobile-first, Touch-Ziele ≥ 44 px (`h-11`/`h-12`, ab `md` kompakter), `env(safe-area-inset-*)`, `dvh`.
