// Sync-Worker für Schilderkunde: speichert den Lernstand als ein JSON-Dokument in Cloudflare KV.
// Zugriff nur mit Bearer-Token (Secret SYNC_TOKEN). Kein Mehrbenutzerbetrieb.
//
// GET  /state          -> { rev, state }            (state = null, solange noch nichts gespeichert ist)
// PUT  /state          -> Header If-Match: <rev>, Body { state }
//                         409 { error: "stale" }  Version veraltet (anderes Gerät war schneller)
//                         409 { error: "shrink" } neuer Stand hätte weniger Karten (Schutz vor Datenverlust)
//                         ?force=1 überspringt nur die Schrumpf-Prüfung (für „Alles zurücksetzen“)
//
// Vor jedem Überschreiben wird der alte Stand einmal pro Tag als backup:<Datum> gesichert (90 Tage).

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, If-Match',
  'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS',
};
const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    const url = new URL(req.url);
    if (url.pathname !== '/state') return json({ error: 'not found' }, 404);

    const auth = (req.headers.get('Authorization') || '').replace(/^Bearer /, '');
    if (!env.SYNC_TOKEN || !safeEqual(auth, env.SYNC_TOKEN)) return json({ error: 'unauthorized' }, 401);

    const stored = await env.STORE.get('state', 'json'); // { rev, state } | null
    if (req.method === 'GET') return json(stored || { rev: 0, state: null });

    if (req.method === 'PUT') {
      const text = await req.text();
      if (text.length > 4_000_000) return json({ error: 'too large' }, 413);
      let body;
      try { body = JSON.parse(text); } catch { return json({ error: 'bad json' }, 400); }
      const st = body && body.state;
      if (!st || typeof st.cards !== 'object' || Array.isArray(st.cards)) return json({ error: 'bad state' }, 400);

      const curRev = stored ? stored.rev : 0;
      if (Number(req.headers.get('If-Match')) !== curRev) return json({ error: 'stale', rev: curRev }, 409);

      if (stored && url.searchParams.get('force') !== '1') {
        if (Object.keys(st.cards).length < Object.keys(stored.state.cards).length) return json({ error: 'shrink' }, 409);
      }
      if (stored) {
        const key = `backup:${new Date().toISOString().slice(0, 10)}`;
        if (!(await env.STORE.get(key))) await env.STORE.put(key, JSON.stringify(stored), { expirationTtl: 90 * 86400 });
        // Zusätzlich vor einem bewussten Zurücksetzen immer sichern.
        if (url.searchParams.get('force') === '1') await env.STORE.put(`backup:pre-reset:${Date.now()}`, JSON.stringify(stored), { expirationTtl: 365 * 86400 });
      }
      const next = { rev: curRev + 1, state: st };
      await env.STORE.put('state', JSON.stringify(next));
      return json({ rev: next.rev });
    }
    return json({ error: 'method not allowed' }, 405);
  },
};
