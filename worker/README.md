# Sync-Worker

Kleiner Cloudflare-Worker, der den Lernstand als ein JSON-Dokument in KV speichert.
Zugriff nur mit Bearer-Token (Secret `SYNC_TOKEN`).

```sh
cd worker
npx wrangler login
npx wrangler kv namespace create schilderkunde-store   # ID in wrangler.toml eintragen
npx wrangler secret put SYNC_TOKEN                      # langes Zufallstoken
npx wrangler deploy
```

Danach die Worker-Adresse in `app/config.ts` eintragen. Ein Gerät wird mit dem Link
`https://<seite>/#sync=<token>` eingerichtet (der Teil nach `#` geht nie an einen Server).

Sicherungen: Vor jedem Überschreiben legt der Worker einmal pro Tag `backup:<Datum>` an
(90 Tage), vor „Alles zurücksetzen“ zusätzlich `backup:pre-reset:<ts>`.
Ansehen: `npx wrangler kv key list --binding STORE --remote`.
