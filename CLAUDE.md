# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

"Schilderkunde": German-language static web app for learning the 300 German traffic signs (ADAC catalog) with spaced-repetition flashcards. All UI text, comments and commit messages are in German. Hosted on GitHub Pages (`.nojekyll`).

## Running

There is no build step, bundler, package.json, linter or test suite. Open `index.html` in a browser (or any static file server). Scripts are plain `<script>` tags loaded in order: `js/config.js` → `data/signs.js` → `js/app.js`. All app code lives in one IIFE in `js/app.js` (hash-based routing: `#/`, `#/lernen`, `#/katalog`).

## Data pipeline (only when the ADAC catalog changes)

`data/signs.js` is **generated** (`window.SIGNS = [...]`) — never edit it by hand; change `tools/build_data.py` and regenerate.

```sh
node tools/run.mjs tools/extract.js extract.json   # scrapes ADAC via headless Chrome (hardcoded macOS Chrome path); extract.json is gitignored
python3 tools/convert_raw.py extract.json          # → tools/adac_raw.json, downloads missing img/*.png
python3 tools/build_data.py                        # tools/adac_raw.json → data/signs.js
```

For content tweaks (wording, Merksätze, cloze questions) usually only `python3 tools/build_data.py` is needed. The handwritten short summaries live in the `KURZ` dict in `tools/build_data.py`, keyed by sign id (e.g. `"209-20"`); the original ADAC text is preserved per sign in `original`, and `build_data.py` rewrites "Wer ein Fahrzeug führt …" into the "Du" form and builds structured `sections`/`blocks` and `cloze` questions.

## Architecture

**Learning model (`js/app.js`)** — per-card state `{S, last, due, reps, right, wrong, lapses, views, hist}` where `S` is memory stability in days. Retrievability is `0.9^((now-last)/S)`; a card is due when `due <= now`. `grade()` updates `S` from correctness, answer time and question type (the spacing effect: lower retrievability at review → bigger gain); wrong answers shrink `S` ×0.3 and re-queue in 10 min. Levels (`levelOf`) and `mastery` % are derived purely from `S`. `state.conf[id][pickedId]` counts confusions and feeds distractor selection (more similar distractors as mastery grows; own past confusions preferred). A session (`session`, queue-based) introduces new signs, quizzes them a few cards later, and re-asks wrong answers within the same round.

**State & persistence** — one JSON object `{v, cards, conf, days, settings}` in `localStorage` key `schilderkunde.v1`; `save()` = `persistLocal()` + `scheduleSync()`. Export/import of progress is also offered in the UI. Changing the state shape requires keeping `mergeStates` (and the worker's validation) compatible.

**Sync (optional)** — `worker/index.js` is a tiny Cloudflare Worker storing a single `{rev, state}` document in KV, bearer-token protected (`SYNC_TOKEN` secret). Client (`syncNow` in `app.js`) loops: GET → `mergeStates(local, remote)` → PUT with `If-Match: rev`; on 409 `stale` it re-merges and retries. Merge never loses data: per card the more recent `last` wins (ties → more `reps`), `views`/`first`/`seenAt` take max/min, `conf` and `days` take max, settings stay local. The worker rejects a PUT with fewer cards than stored (`409 shrink`) unless `?force=1` (used by "Alles zurücksetzen"), and keeps daily backups in KV. A device is set up via `https://<site>/#sync=<token>` (token goes into localStorage, then is stripped from the URL). `js/config.js` holds `window.SYNC_URL` (empty = local only). Worker deploy: see `worker/README.md` (`npx wrangler deploy` from `worker/`).

**Rendering** — no framework: views are built as HTML strings (with `esc()` for escaping) assigned to `#view` / `#modal-body`, with event listeners re-attached after each render. Sign detail text is post-processed to highlight numbers and turn sign-number references into links (`resolveSign`).
