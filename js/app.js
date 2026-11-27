/* Schilderkunde – Verkehrszeichen lernen
 *
 * Lernprinzipien, die hier umgesetzt sind:
 *  - Aktives Abrufen (Retrieval Practice): Jede Wiederholung ist eine Frage, kein bloßes Anschauen.
 *  - Verteilte Wiederholung (Spacing): Jede Karte hat eine "Stabilität" S (in Tagen). Sie wird
 *    wieder fällig, wenn die geschätzte Erinnerungswahrscheinlichkeit auf 90 % fällt.
 *  - Automatische Bewertung: Richtig/falsch + Antwortzeit + "Weiß ich nicht" ersetzen die
 *    Selbsteinschätzung. Raten wird durch die "Weiß ich nicht"-Option entschärft.
 *  - Vermischen (Interleaving) und ähnliche Ablenker: Mit wachsender Sicherheit werden die
 *    falschen Antwortoptionen dem richtigen Zeichen immer ähnlicher – inkl. deiner eigenen
 *    Verwechslungen.
 *  - Sofortiges, erklärendes Feedback mit Gegenüberstellung bei Verwechslungen.
 *  - Kleine Portionen: wenige neue Zeichen pro Runde, die kurz nach dem Kennenlernen abgefragt
 *    und bei Fehlern in derselben Runde erneut gestellt werden.
 */
(() => {
  'use strict';

  // ------------------------------------------------------------------
  // Daten
  // ------------------------------------------------------------------
  const SIGNS = window.SIGNS || [];
  const BY_ID = Object.fromEntries(SIGNS.map((s) => [s.id, s]));
  const DAY = 86400000;
  const MIN = 60000;

  const CATS = {
    vorschrift: {
      label: 'Vorschriftzeichen', short: 'Vorschrift', example: '274',
      desc: 'Gebote und Verbote. Meist rund: rot umrandet = Verbot, blau = Gebot. Dazu gehören auch Markierungen wie Linien und Pfeile.',
    },
    gefahr: {
      label: 'Gefahrzeichen', short: 'Gefahr', example: '101',
      desc: 'Rot umrandete Dreiecke mit der Spitze nach oben. Sie mahnen zu Vorsicht. Außerorts stehen sie meist 150–250 m vor der Gefahrstelle.',
    },
    richt: {
      label: 'Richtzeichen', short: 'Richt', example: '306',
      desc: 'Geben Hinweise und regeln z. B. Vorfahrt, Parken, Ortschaften, Autobahnen und Wegweisung. Meist rechteckig.',
    },
    zusatz: {
      label: 'Zusatzzeichen', short: 'Zusatz', example: '1020-30',
      desc: 'Weiße Schilder unter einem Hauptzeichen. Sie schränken es ein, erweitern es oder erklären es näher.',
    },
    einrichtung: {
      label: 'Verkehrseinrichtungen', short: 'Einrichtung', example: '605',
      desc: 'Absperrungen, Baken, Leitkegel und Leitpfosten. Sie wirken wie Verkehrszeichen.',
    },
    sonstige: {
      label: 'Sonstige Zeichen', short: 'Sonstige', example: '720',
      desc: 'Zum Beispiel der Grünpfeil an Ampeln.',
    },
  };
  const CAT_ORDER = ['vorschrift', 'gefahr', 'richt', 'zusatz', 'einrichtung', 'sonstige'];

  const LEVELS = [
    { key: 'neu', label: 'Neu', desc: 'Noch nie gesehen' },
    { key: 'gesehen', label: 'Gesehen', desc: 'Angeschaut, aber noch nicht sicher abgerufen' },
    { key: 'lernen', label: 'Lernen', desc: 'Frisch gelernt – hält noch keinen Tag' },
    { key: 'festigen', label: 'Festigen', desc: 'Hält ein paar Tage' },
    { key: 'sicher', label: 'Sicher', desc: 'Hält über eine Woche' },
    { key: 'gemeistert', label: 'Gemeistert', desc: 'Hält drei Wochen und länger' },
  ];
  const LEVEL_IDX = Object.fromEntries(LEVELS.map((l, i) => [l.key, i]));

  // ------------------------------------------------------------------
  // Speicher
  // ------------------------------------------------------------------
  const STORE_KEY = 'schilderkunde.v1';
  const DEFAULT_SETTINGS = { newPerSession: 5, sessionSize: 15, cats: [...CAT_ORDER] };

  function freshState() {
    return { v: 1, cards: {}, conf: {}, days: {}, settings: { ...DEFAULT_SETTINGS, cats: [...CAT_ORDER] } };
  }
  function loadState() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        const s = JSON.parse(raw);
        s.cards = s.cards || {};
        s.conf = s.conf || {};
        s.days = s.days || {};
        s.settings = { ...DEFAULT_SETTINGS, ...(s.settings || {}) };
        if (!Array.isArray(s.settings.cats) || !s.settings.cats.length) s.settings.cats = [...CAT_ORDER];
        return s;
      }
    } catch (e) { /* ignore */ }
    return freshState();
  }
  let state = loadState();
  let saveFailed = false;
  function persistLocal() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(state));
    } catch (e) {
      if (!saveFailed) toast('Fortschritt kann in diesem Browser nicht gespeichert werden.');
      saveFailed = true;
    }
  }
  function save() {
    persistLocal();
    scheduleSync();
  }

  // ------------------------------------------------------------------
  // Synchronisation zwischen Geräten (optional, siehe worker/README.md)
  //
  // Der Stand liegt als ein JSON-Dokument bei einem kleinen Cloudflare-Worker. Jedes Gerät
  // führt den Serverstand mit dem eigenen zusammen (nie überschreiben) und lädt das Ergebnis
  // hoch. Der Server prüft die Version (rev) und legt vor jedem Überschreiben eine Tagessicherung an.
  // ------------------------------------------------------------------
  const SYNC_URL = String(window.SYNC_URL || '').replace(/\/$/, '');
  const SYNC_KEY = 'schilderkunde.sync';
  let syncToken = '';
  try { syncToken = localStorage.getItem(SYNC_KEY) || ''; } catch (e) { /* ignore */ }
  let syncBusy = false;
  let syncAgain = false;
  let syncTimer = null;
  let syncForce = false; // nach „Alles zurücksetzen“: Server bewusst überschreiben

  // Einrichtungslink: https://…/#sync=<token>
  (function adoptTokenFromUrl() {
    const m = /[#&/]sync=([A-Za-z0-9_-]{16,})/.exec(location.hash);
    if (!m) return;
    syncToken = m[1];
    try { localStorage.setItem(SYNC_KEY, syncToken); } catch (e) { /* ignore */ }
    history.replaceState(null, '', location.pathname + location.search);
    setTimeout(() => toast('Synchronisation eingerichtet'), 300);
  })();

  function stable(v) {
    if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
    if (v && typeof v === 'object') return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stable(v[k])}`).join(',')}}`;
    return JSON.stringify(v);
  }
  /** Zwei Stände vereinen, ohne etwas zu verlieren. a = lokal (Einstellungen gelten lokal), b = Server. */
  function mergeStates(a, b) {
    const out = { ...b, ...a, v: 1, cards: {}, conf: {}, days: {}, settings: a.settings };
    const ids = new Set([...Object.keys(a.cards || {}), ...Object.keys(b.cards || {})]);
    ids.forEach((id) => {
      const x = (a.cards || {})[id];
      const y = (b.cards || {})[id];
      if (!x || !y) { out.cards[id] = x || y; return; }
      // Beantwortungen zählen: wer die jüngere Antwort (last) kennt, gewinnt; bei Gleichstand der mit mehr Wiederholungen.
      const win = (x.last || 0) !== (y.last || 0) ? ((x.last || 0) > (y.last || 0) ? x : y) : ((x.reps || 0) >= (y.reps || 0) ? x : y);
      out.cards[id] = { ...win, views: Math.max(x.views || 0, y.views || 0), seenAt: Math.max(x.seenAt || 0, y.seenAt || 0) || undefined, first: Math.min(x.first || Infinity, y.first || Infinity) };
      if (out.cards[id].first === Infinity) delete out.cards[id].first;
      if (out.cards[id].seenAt === undefined) delete out.cards[id].seenAt;
    });
    [a.conf || {}, b.conf || {}].forEach((src) => Object.keys(src).forEach((id) => {
      out.conf[id] = out.conf[id] || {};
      Object.keys(src[id]).forEach((o) => { out.conf[id][o] = Math.max(out.conf[id][o] || 0, src[id][o]); });
    }));
    [a.days || {}, b.days || {}].forEach((src) => Object.keys(src).forEach((d) => {
      if (!out.days[d] || src[d].n > out.days[d].n) out.days[d] = src[d];
    }));
    return out;
  }

  function setBadge(kind, text) {
    const el = document.getElementById('sync-badge');
    if (!el) return;
    el.hidden = !syncToken || !SYNC_URL;
    el.dataset.state = kind;
    el.title = text;
    const st = document.getElementById('sync-status');
    if (st) st.textContent = text;
  }
  async function syncApi(method, rev, body, force) {
    const res = await fetch(`${SYNC_URL}/state${force ? '?force=1' : ''}`, {
      method,
      headers: { Authorization: `Bearer ${syncToken}`, ...(method === 'PUT' ? { 'Content-Type': 'application/json', 'If-Match': String(rev) } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 401) throw new Error('auth');
    if (res.status !== 409 && !res.ok) throw new Error(`http ${res.status}`);
    return { status: res.status, data: await res.json() };
  }
  function scheduleSync(delay = 2500) {
    if (!SYNC_URL || !syncToken) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(syncNow, delay);
  }
  async function syncNow() {
    if (!SYNC_URL || !syncToken) return;
    if (syncBusy) { syncAgain = true; return; }
    syncBusy = true;
    setBadge('busy', 'Synchronisiere …');
    try {
      let changedLocal = false;
      for (let attempt = 0; attempt < 4; attempt++) {
        const got = await syncApi('GET');
        const { rev, state: remote } = got.data;
        let next = state;
        if (remote && typeof remote.cards === 'object' && !syncForce) next = mergeStates(state, remote);
        if (stable(next) !== stable(state)) { state = next; persistLocal(); changedLocal = true; }
        if (remote && !syncForce && stable(state) === stable(remote)) break; // schon identisch
        const put = await syncApi('PUT', rev, { state }, syncForce);
        if (put.status === 409 && put.data.error === 'stale') continue; // anderes Gerät war schneller → neu zusammenführen
        if (put.status === 409) throw new Error(put.data.error || 'conflict');
        syncForce = false;
        break;
      }
      setBadge('ok', `Synchronisiert um ${new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr`);
      if (changedLocal && $('#modal').hidden && (route === 'start' || route === 'katalog')) navigate();
    } catch (e) {
      setBadge('err', e.message === 'auth' ? 'Sync-Schlüssel ungültig' : 'Nicht synchronisiert (offline?) – lokal ist alles gespeichert');
    } finally {
      syncBusy = false;
      if (syncAgain) { syncAgain = false; scheduleSync(1000); }
    }
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') scheduleSync(300); });
  window.addEventListener('online', () => scheduleSync(300));

  function getCard(id) { return state.cards[id] || null; }
  function ensureCard(id) {
    if (!state.cards[id]) {
      state.cards[id] = { views: 0, S: 0, last: 0, due: 0, reps: 0, right: 0, wrong: 0, lapses: 0, hist: [], first: Date.now() };
    }
    return state.cards[id];
  }
  function addView(id) {
    const c = ensureCard(id);
    c.views++;
    c.seenAt = Date.now();
    save();
  }

  // ------------------------------------------------------------------
  // Gedächtnismodell
  // ------------------------------------------------------------------
  /** Erinnerungswahrscheinlichkeit jetzt (0..1). Bei t = S ist sie 90 %. */
  function retr(c, now = Date.now()) {
    if (!c || !c.S) return 0;
    const t = Math.max(0, now - c.last) / DAY;
    return Math.pow(0.9, t / c.S);
  }
  function levelOf(c) {
    if (!c || (!c.views && !c.reps)) return 'neu';
    if (!c.S) return 'gesehen';
    if (c.S < 1) return 'lernen';
    if (c.S < 7) return 'festigen';
    if (c.S < 21) return 'sicher';
    return 'gemeistert';
  }
  /** Beherrschung in % – wächst logarithmisch mit der Stabilität, 21 Tage = 100 %. */
  function mastery(c) {
    if (!c || !c.S) return 0;
    return Math.max(1, Math.min(100, Math.round((100 * Math.log(1 + c.S * 4)) / Math.log(1 + 21 * 4))));
  }
  /** Ø Beherrschung in % über alle Zeichen der Liste (nicht geübte zählen als 0). */
  function avgMastery(list) {
    return list.reduce((a, s) => a + mastery(getCard(s.id)), 0) / list.length;
  }
  /** Prozentwert ohne Nachkommastellen; kleine Werte (0–10 %) mit einer Nachkommastelle, damit sie nicht als 0 erscheinen. */
  function fmtPct(v) {
    return v > 0 && v < 10 ? v.toFixed(1).replace('.', ',') : String(Math.round(v));
  }
  function isDue(c, now = Date.now()) {
    if (!c) return false;
    if (!c.S) return c.reps > 0 || c.views > 0; // gesehen, aber noch nicht gekonnt
    return c.due <= now;
  }

  /** Antwort verbuchen. Bewertet automatisch über Richtigkeit, Zeit und Fragetyp. */
  function grade(id, ok, ms, type, pickedId) {
    const c = ensureCard(id);
    const now = Date.now();
    const before = levelOf(c);
    const beforeM = mastery(c);
    c.reps++;
    if (ok) {
      c.right++;
      const speed = ms < 4000 ? 1.25 : ms > 12000 ? 0.65 : 1;
      const typeBonus = type === 'cloze' ? 1.15 : type === 'bild' ? 1.05 : 1;
      if (!c.S) {
        // Erster Treffer: kurzfristiges Gedächtnis, ~3–5 Stunden
        c.S = 0.15 * speed * typeBonus;
      } else {
        const R = retr(c, now);
        // Je stärker schon vergessen wurde (kleines R), desto größer der Lerngewinn (Spacing-Effekt).
        const gain = Math.max(0.1, 1.05 - R) * 10 * speed * typeBonus * Math.pow(c.S + 1, -0.15);
        c.S = Math.min(400, c.S * (1 + Math.min(gain, 6)));
      }
      c.due = now + c.S * DAY;
    } else {
      c.wrong++;
      if (c.S) c.lapses++;
      c.S = c.S ? Math.max(0.01, c.S * 0.3) : 0;
      c.due = now + 10 * MIN;
      if (pickedId && pickedId !== id) {
        state.conf[id] = state.conf[id] || {};
        state.conf[id][pickedId] = (state.conf[id][pickedId] || 0) + 1;
      }
    }
    c.last = now;
    c.hist.push({ t: now, ok: ok ? 1 : 0, ty: type, ms: Math.round(ms) });
    if (c.hist.length > 30) c.hist = c.hist.slice(-30);
    const d = todayKey();
    state.days[d] = state.days[d] || { n: 0, ok: 0 };
    state.days[d].n++;
    if (ok) state.days[d].ok++;
    save();
    return { before, after: levelOf(c), beforeM, afterM: mastery(c) };
  }

  function todayKey(t = Date.now()) {
    const d = new Date(t);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  function streak() {
    let n = 0;
    let t = Date.now();
    if (!state.days[todayKey(t)]) t -= DAY; // heute noch nicht gelernt: Serie bis gestern zählen
    while (state.days[todayKey(t)]) { n++; t -= DAY; }
    return n;
  }

  // ------------------------------------------------------------------
  // Hilfsfunktionen
  // ------------------------------------------------------------------
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const shuffle = (a) => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const norm = (s) => s.toLowerCase().replace(/[^a-zäöüß0-9]+/g, ' ').trim();
  const STOP = new Set(['der', 'die', 'das', 'und', 'oder', 'für', 'mit', 'von', 'auf', 'des', 'den', 'dem', 'ein', 'eine', 'einer', 'eines', 'auch', 'im', 'in', 'an', 'zu', 'zur', 'zum', 'bei', 'nach', 'über', 'aller', 'art', 'sonstige']);
  const words = (s) => new Set(norm(s).split(' ').filter((w) => w.length > 2 && !STOP.has(w)));
  function jaccard(a, b) {
    if (!a.size || !b.size) return 0;
    let i = 0;
    a.forEach((x) => { if (b.has(x)) i++; });
    return i / (a.size + b.size - i);
  }
  const WORDS = Object.fromEntries(SIGNS.map((s) => [s.id, words(s.name)]));
  const numPart = (nr) => { const m = String(nr).match(/^\d+/); return m ? +m[0] : null; };

  function relTime(ts) {
    const diff = ts - Date.now();
    const abs = Math.abs(diff);
    const fmt = (n, one, many) => `${n} ${n === 1 ? one : many}`;
    let s;
    if (abs < 60 * MIN) s = fmt(Math.max(1, Math.round(abs / MIN)), 'Minute', 'Minuten');
    else if (abs < DAY) s = fmt(Math.round(abs / (60 * MIN)), 'Stunde', 'Stunden');
    else if (abs < 60 * DAY) s = fmt(Math.round(abs / DAY), 'Tag', 'Tagen');
    else s = fmt(Math.round(abs / (30 * DAY)), 'Monat', 'Monaten');
    return diff <= 0 ? (abs < MIN ? 'jetzt' : `seit ${s}`) : `in ${s}`;
  }

  let toastTimer;
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
  }

  // ------------------------------------------------------------------
  // Text aufbereiten: Zahlen hervorheben, Querverweise verlinken
  // ------------------------------------------------------------------
  function resolveSign(num) {
    if (BY_ID[num]) return num;
    const cand = SIGNS.find((s) => s.id.startsWith(num + '-') || s.id.startsWith(num + '.'));
    return cand ? cand.id : null;
  }
  const XREF_RX = /(Zeichen|Bild)(\s+)(\d{3,4}(?:[.-]\d+)?(?:(?:,\s*|\s+(?:und|oder|bis)\s+)\d{3,4}(?:[.-]\d+)?)*)/g;
  const FACT_RX = /(\d+(?:,\d+)?\s?(?:m|km\/h|t|l|Minuten|%)|drei Minuten|Schrittgeschwindigkeit)(?![\w/-])/g;

  function rich(text, selfId) {
    let h = esc(text);
    h = h.replace(XREF_RX, (all, kw, sp, list) => {
      const linked = list.replace(/\d{3,4}(?:[.-]\d+)?/g, (n) => {
        const id = resolveSign(n);
        if (!id || id === selfId) return n;
        return `<button type="button" class="xref" data-sign="${esc(id)}" title="${esc(BY_ID[id].name)}">${n}</button>`;
      });
      return kw + sp + linked;
    });
    // Fakten nur außerhalb von Tags hervorheben
    h = h.split(/(<[^>]+>)/).map((part) => (part.startsWith('<') ? part : part.replace(FACT_RX, '<span class="fact">$1</span>'))).join('');
    return h;
  }

  const SEC_META = {
    regel: { title: 'Regel', icon: '§' },
    info: { title: 'Gut zu wissen', icon: 'ℹ︎' },
    hinweis: { title: 'Hinweis', icon: '→' },
  };

  function renderSections(s) {
    if (!s.sections.length) {
      return '';
    }
    return s.sections.map((sec) => {
      const meta = SEC_META[sec.kind];
      const blocks = sec.blocks.map((b) => {
        if (b.t === 'p') return `<p>${rich(b.text, s.id)}</p>`;
        if (b.t === 'lead') return `<p class="lead">${rich(b.text, s.id)}</p>`;
        if (b.t === 'ol') {
          const single = b.items.length === 1;
          const items = b.items.map((it) => {
            const sub = it.sub.length
              ? `<ul class="sub">${it.sub.map((x, i) => `<li data-l="${String.fromCharCode(97 + i)}">${rich(x, s.id)}</li>`).join('')}</ul>`
              : '';
            const tail = it.tail ? `<span class="tail">${rich(it.tail, s.id)}</span>` : '';
            return `<li>${it.text ? rich(it.text, s.id) : ''}${sub}${tail}</li>`;
          }).join('');
          return single ? `<div>${items.replace(/^<li>|<\/li>$/g, '')}</div>` : `<ol>${items}</ol>`;
        }
        return '';
      }).join('');
      return `<div class="sec ${sec.kind}"><h4><span aria-hidden="true">${meta.icon}</span>${meta.title}</h4>${blocks}</div>`;
    }).join('');
  }

  function kurzBox(s, style = '') {
    return s.kurz ? `<div class="kurz"${style ? ` style="${style}"` : ''}><span class="kurz-ico" aria-hidden="true">💡</span><span>${rich(s.kurz, s.id)}</span></div>` : '';
  }

  function plate(s, extraCls = '') {
    return `<div class="plate ${extraCls}"><img src="${esc(s.img)}" alt="Verkehrszeichen ${esc(s.nr)}: ${esc(s.name)}" loading="lazy"></div>`;
  }
  function plateAnon(s) {
    return `<div class="plate"><img src="${esc(s.img)}" alt="Antwortmöglichkeit" loading="lazy"></div>`;
  }
  function lvBadge(c) {
    const lv = levelOf(c);
    const L = LEVELS[LEVEL_IDX[lv]];
    return `<span class="lv-badge" title="${esc(L.desc)}"><i class="lv-dot" style="background:var(--lv-${lv})"></i>${L.label}</span>`;
  }

  function signBody(s, { stats = false, similar = false } = {}) {
    const c = getCard(s.id);
    let h = `
      <div class="detail-head">
        ${plate(s)}
        <div>
          <div class="eyebrow"><span>Zeichen ${esc(s.nr)}</span><span>·</span><span>${CATS[s.cat].label}</span>${stats ? lvBadge(c) : ''}</div>
          <h2 id="modal-title">${esc(s.name)}</h2>
          ${kurzBox(s)}
        </div>
      </div>
      ${renderSections(s)}`;
    if (s.original || s.link || s.video) {
      h += '<div class="ext-links">';
      if (s.link) h += `<a href="${esc(s.link)}" target="_blank" rel="noopener">Mehr dazu beim ADAC ↗</a>`;
      if (s.video) h += `<span class="muted">🎬 ADAC-Video: „${esc(s.video)}“</span>`;
      h += '</div>';
    }
    if (s.original && s.sections.length) {
      h += `<details class="orig"><summary>Originaltext (ADAC)</summary><pre>${esc(s.original)}</pre></details>`;
    }
    if (stats) h += statsBox(s);
    if (similar) h += similarBox(s);
    return h;
  }

  function statsBox(s) {
    const c = getCard(s.id);
    if (!c) return '<div class="stats-box"><div><div class="k">Status</div><div class="v">Noch nicht gelernt</div></div></div>';
    const hist = c.hist.slice(-12).map((h) => `<i class="${h.ok ? '' : 'x'}" title="${h.ok ? 'richtig' : 'falsch'} · ${new Date(h.t).toLocaleDateString('de-DE')}"></i>`).join('');
    const R = retr(c);
    return `
      <div class="stats-box">
        <div><div class="k">Beherrschung</div><div class="v">${mastery(c)} %</div></div>
        <div><div class="k">Angeschaut</div><div class="v">${c.views}×</div></div>
        <div><div class="k">Abgefragt</div><div class="v">${c.right} ✓ · ${c.wrong} ✗</div></div>
        <div><div class="k">Erinnerung jetzt</div><div class="v">${c.S ? Math.round(R * 100) + ' %' : '–'}</div></div>
        <div><div class="k">Nächste Wiederholung</div><div class="v small">${c.S ? (c.due <= Date.now() ? 'fällig' : relTime(c.due)) : 'in der nächsten Runde'}</div></div>
        <div><div class="k">Verlauf</div><div class="hist">${hist || '<span class="tiny muted">–</span>'}</div></div>
      </div>`;
  }

  function similarSigns(s, n = 4) {
    const conf = state.conf[s.id] || {};
    const confused = Object.entries(conf).sort((a, b) => b[1] - a[1]).map(([id]) => id).filter((id) => BY_ID[id]);
    const rest = SIGNS.filter((x) => x.id !== s.id && !confused.includes(x.id))
      .map((x) => ({ x, v: similarity(s, x) }))
      .sort((a, b) => b.v - a.v)
      .map((o) => o.x.id);
    return { confused: confused.slice(0, n), similar: rest.slice(0, Math.max(0, n - Math.min(confused.length, n))) };
  }

  function similarBox(s) {
    const { confused, similar } = similarSigns(s);
    const item = (id) => { const x = BY_ID[id]; return `<button class="weak-item" data-sign="${esc(id)}">${plate(x)}<span class="wi-name">${esc(x.name)}</span></button>`; };
    let h = '';
    if (confused.length) {
      h += `<div class="similar"><div class="section-title" style="margin:20px 0 0">Du verwechselst es mit</div><div class="weak-list">${confused.map(item).join('')}</div></div>`;
    }
    if (similar.length) {
      h += `<div class="similar"><div class="section-title" style="margin:20px 0 0">Ähnliche Zeichen</div><div class="weak-list">${similar.map(item).join('')}</div></div>`;
    }
    return h;
  }

  // ------------------------------------------------------------------
  // Modal
  // ------------------------------------------------------------------
  let lastFocus = null;
  function openDetail(id, { countView = true } = {}) {
    const s = BY_ID[id];
    if (!s) return;
    if (countView) addView(id);
    const modal = $('#modal');
    if (modal.hidden) lastFocus = document.activeElement;
    $('#modal-body').innerHTML = signBody(s, { stats: true, similar: true });
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
    $('.modal-panel').scrollTop = 0;
    $('.modal-close').focus();
  }
  function closeModal() {
    const modal = $('#modal');
    if (modal.hidden) return;
    modal.hidden = true;
    document.body.style.overflow = '';
    if (route === 'katalog') renderCatalogGrid();
    if (route === 'start') renderStart();
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  $('#modal').addEventListener('click', (e) => {
    if (e.target.closest('[data-close]')) return closeModal();
    const t = e.target.closest('[data-sign]');
    if (t) openDetail(t.dataset.sign);
  });

  // ------------------------------------------------------------------
  // Routing
  // ------------------------------------------------------------------
  let route = 'start';
  function navigate() {
    const h = location.hash.replace(/^#\/?/, '');
    const [r, arg] = h.split('/');
    route = ['lernen', 'katalog'].includes(r) ? r : 'start';
    $$('.nav a').forEach((a) => a.classList.toggle('active', a.dataset.route === route));
    if ($('#modal').hidden === false) closeModal();
    if (route === 'start') renderStart();
    else if (route === 'katalog') renderCatalog(arg);
    else if (route === 'lernen') renderLearn(arg);
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', navigate);

  // ------------------------------------------------------------------
  // Übersicht
  // ------------------------------------------------------------------
  function levelCounts(list) {
    const counts = Object.fromEntries(LEVELS.map((l) => [l.key, 0]));
    list.forEach((s) => counts[levelOf(getCard(s.id))]++);
    return counts;
  }
  function stackedBar(counts, total) {
    return `<div class="stacked" role="img" aria-label="${LEVELS.map((l) => `${l.label}: ${counts[l.key]}`).join(', ')}">${
      [...LEVELS].reverse().map((l) => counts[l.key] ? `<span style="width:${(counts[l.key] / total) * 100}%;background:var(--lv-${l.key})" title="${l.label}: ${counts[l.key]}"></span>` : '').join('')
    }</div>`;
  }

  function sessionPreview(cats = state.settings.cats) {
    const now = Date.now();
    const pool = SIGNS.filter((s) => cats.includes(s.cat));
    const due = pool.filter((s) => isDue(getCard(s.id), now)).length;
    const unseen = pool.filter((s) => levelOf(getCard(s.id)) === 'neu').length;
    return { due, unseen, pool: pool.length };
  }

  function renderStart() {
    const view = $('#view');
    const counts = levelCounts(SIGNS);
    const learned = SIGNS.length - counts.neu;
    const prev = sessionPreview();
    const today = state.days[todayKey()] || { n: 0, ok: 0 };
    const str = streak();
    const avg = avgMastery(SIGNS);
    const avgM = `${fmtPct(avg)} %`;
    const tomorrow = SIGNS.filter((s) => { const c = getCard(s.id); return c && c.S && c.due > Date.now() && c.due <= Date.now() + DAY; }).length;

    let headline, sub;
    if (!learned) {
      headline = 'Los geht’s mit den ersten Zeichen';
      sub = `Jede Runde stellt dir ${state.settings.newPerSession} neue Zeichen vor und fragt sie gleich danach ab. Die App merkt sich, wie sicher du bist, und plant die Wiederholungen.`;
    } else if (prev.due) {
      headline = `${prev.due} ${prev.due === 1 ? 'Zeichen ist' : 'Zeichen sind'} zur Wiederholung fällig`;
      sub = 'Jetzt wiederholen ist am wirksamsten – kurz bevor du es vergessen würdest.';
    } else if (prev.unseen) {
      headline = 'Alles wiederholt – Zeit für neue Zeichen';
      sub = `Noch ${prev.unseen} ${prev.unseen === 1 ? 'Zeichen' : 'Zeichen'} in deiner Auswahl warten auf dich.`;
    } else {
      headline = 'Alles erledigt 🎉';
      sub = 'Nichts ist fällig. Du kannst trotzdem üben – dann kommen die Zeichen mit der schwächsten Erinnerung dran.';
    }

    const weak = SIGNS.map((s) => ({ s, c: getCard(s.id) }))
      .filter((o) => o.c && o.c.reps)
      .sort((a, b) => (b.c.wrong - b.c.right * 0.5) - (a.c.wrong - a.c.right * 0.5) || retr(a.c) - retr(b.c))
      .filter((o) => o.c.wrong > 0)
      .slice(0, 8);

    view.innerHTML = `
      <section class="hero">
        <div class="card hero-main">
          <h1>${headline}</h1>
          <p class="muted">${sub}</p>
          <div class="row">
            <a class="btn primary big" href="#/lernen/start">${learned ? 'Lernrunde starten' : 'Erste Runde starten'} →</a>
            <span class="muted small">${prev.due} fällig · ${Math.min(prev.unseen, state.settings.newPerSession)} neu · ${state.settings.cats.length === CAT_ORDER.length ? 'alle Kategorien' : state.settings.cats.map((c) => CATS[c].short).join(', ')}</span>
          </div>
          <div class="hero-stats">
            <div class="stat"><div class="num">${learned}<span class="muted" style="font-size:16px"> / ${SIGNS.length}</span></div><div class="lbl">Zeichen kennengelernt</div></div>
            <div class="stat"><div class="num">${avgM}</div><div class="lbl">Ø Beherrschung</div></div>
            <div class="stat"><div class="num">${today.n}</div><div class="lbl">Antworten heute${today.n ? ` · ${Math.round((today.ok / today.n) * 100)} % richtig` : ''}</div></div>
            <div class="stat"><div class="num">${str}</div><div class="lbl">${str === 1 ? 'Lerntag' : 'Lerntage'} in Folge</div></div>
          </div>
        </div>
        <div class="card hero-side">
          <h3>Dein Stand</h3>
          ${stackedBar(counts, SIGNS.length)}
          <div class="legend">${LEVELS.map((l) => `<div title="${esc(l.desc)}"><i class="lv-dot" style="background:var(--lv-${l.key})"></i>${l.label}<b>${counts[l.key]}</b></div>`).join('')}</div>
          <p class="tiny muted">Die Stufe ergibt sich automatisch aus deinen Antworten: Wie oft richtig, wie schnell und mit wie viel Abstand. ${tomorrow ? `In den nächsten 24 Stunden werden ${tomorrow} weitere Zeichen fällig.` : ''}</p>
        </div>
      </section>

      <h2 class="section-title">Kategorien</h2>
      <div class="cat-grid">
        ${CAT_ORDER.map((k) => {
          const list = SIGNS.filter((s) => s.cat === k);
          const cc = levelCounts(list);
          const m = avgMastery(list);
          const due = list.filter((s) => isDue(getCard(s.id))).length;
          const ex = BY_ID[CATS[k].example];
          return `
            <article class="card cat-card">
              <header>${plate(ex, 'thumb')}<div><h3>${CATS[k].label}</h3><span class="tiny muted">${list.length} Zeichen · ${list.length - cc.neu} gesehen</span></div></header>
              <div class="bar" role="progressbar" aria-label="Beherrschung" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(m)}"><span style="width:${m}%;background:var(--accent)"></span></div>
              <div class="row"><span>Ø ${fmtPct(m)} % beherrscht${due ? ` · ${due} fällig` : ''}</span>
                <span><a href="#/katalog/${k}">ansehen</a> · <a href="#/lernen/${k}">nur diese lernen</a></span></div>
            </article>`;
        }).join('')}
      </div>

      ${weak.length ? `
        <h2 class="section-title">Deine Stolpersteine</h2>
        <div class="weak-list">${weak.map((o) => `<button class="weak-item" data-sign="${esc(o.s.id)}">${plate(o.s)}<span class="wi-name">${esc(o.s.name)}<br><span class="tiny muted">${o.c.wrong}× falsch · ${mastery(o.c)} %</span></span></button>`).join('')}</div>` : ''}

      <h2 class="section-title">So lernst du hier</h2>
      <details class="card method" ${learned ? '' : 'open'}>
        <summary>Warum diese App so funktioniert, wie sie funktioniert</summary>
        <div class="method-grid">
          <div><h4>🧠 Abrufen statt Anschauen</h4>Du lernst am meisten, wenn du dich aktiv erinnern musst. Deshalb ist jede Wiederholung eine Frage, kein bloßes Durchblättern.</div>
          <div><h4>📅 Wiederholen mit Abstand</h4>Jedes Zeichen kommt genau dann wieder, wenn du es sonst bald vergessen würdest. Sitzt es, werden die Abstände länger: Stunden, Tage, Wochen.</div>
          <div><h4>🎯 Automatische Bewertung</h4>Du musst nichts selbst einstufen. Richtig/falsch und deine Antwortzeit bestimmen die Stufe. Mit „Weiß ich nicht“ vermeidest du Glückstreffer.</div>
          <div><h4>🔀 Ähnliches unterscheiden</h4>Je besser du ein Zeichen kannst, desto ähnlicher werden die falschen Antworten – bis hin zu genau den Zeichen, die du selbst schon verwechselt hast.</div>
          <div><h4>🔁 Mehrere Blickwinkel</h4>Bild → Bedeutung, Bedeutung → Bild und Fragen zu Zahlen und Regeln (z. B. „Wie viele Meter …?“) verankern das Wissen fester.</div>
          <div><h4>🍱 Kleine Portionen</h4>Wenige neue Zeichen pro Runde, die kurz nach dem Kennenlernen abgefragt werden. Fehler kommen in derselben Runde noch einmal.</div>
        </div>
      </details>`;
    view.querySelectorAll('[data-sign]').forEach((b) => b.addEventListener('click', () => openDetail(b.dataset.sign)));
  }

  // ------------------------------------------------------------------
  // Katalog
  // ------------------------------------------------------------------
  const catalogUI = { q: '', cat: 'all', lv: 'all', sort: 'nr' };

  function renderCatalog(arg) {
    if (arg && CATS[arg]) catalogUI.cat = arg;
    const view = $('#view');
    view.innerHTML = `
      <div class="toolbar">
        <input class="search" type="search" placeholder="Suchen nach Name oder Nummer, z. B. „Halt“ oder „274“" value="${esc(catalogUI.q)}" aria-label="Zeichen suchen">
        <div class="chips" id="cat-chips">
          <button class="chip" data-cat="all" aria-pressed="${catalogUI.cat === 'all'}">Alle</button>
          ${CAT_ORDER.map((k) => `<button class="chip" data-cat="${k}" aria-pressed="${catalogUI.cat === k}">${CATS[k].short}</button>`).join('')}
        </div>
        <div class="row">
          <div class="chips" id="lv-chips">
            <button class="chip" data-lv="all" aria-pressed="${catalogUI.lv === 'all'}">Jede Stufe</button>
            ${LEVELS.map((l) => `<button class="chip" data-lv="${l.key}" aria-pressed="${catalogUI.lv === l.key}"><i class="dot" style="background:var(--lv-${l.key})"></i>${l.label}</button>`).join('')}
            <button class="chip" data-lv="due" aria-pressed="${catalogUI.lv === 'due'}">Fällig</button>
          </div>
          <span class="spacer"></span>
          <select class="select" id="sort" aria-label="Sortierung">
            <option value="nr">Nach Nummer</option>
            <option value="weak">Schwächste zuerst</option>
            <option value="strong">Stärkste zuerst</option>
            <option value="views">Meist angeschaut</option>
          </select>
        </div>
      </div>
      <div id="catalog"></div>`;
    $('#sort').value = catalogUI.sort;
    const search = $('.search');
    search.addEventListener('input', () => { catalogUI.q = search.value; renderCatalogGrid(); });
    $('#cat-chips').addEventListener('click', (e) => {
      const b = e.target.closest('[data-cat]'); if (!b) return;
      catalogUI.cat = b.dataset.cat;
      $$('#cat-chips .chip').forEach((x) => x.setAttribute('aria-pressed', x === b));
      renderCatalogGrid();
    });
    $('#lv-chips').addEventListener('click', (e) => {
      const b = e.target.closest('[data-lv]'); if (!b) return;
      catalogUI.lv = b.dataset.lv;
      $$('#lv-chips .chip').forEach((x) => x.setAttribute('aria-pressed', x === b));
      renderCatalogGrid();
    });
    $('#sort').addEventListener('change', (e) => { catalogUI.sort = e.target.value; renderCatalogGrid(); });
    $('#catalog').addEventListener('click', (e) => {
      const t = e.target.closest('[data-sign]');
      if (t) openDetail(t.dataset.sign);
    });
    renderCatalogGrid();
  }

  function tile(s) {
    const c = getCard(s.id);
    const lv = levelOf(c);
    const m = mastery(c);
    const due = c && c.S && isDue(c);
    return `
      <button class="tile" data-sign="${esc(s.id)}" aria-label="${esc(s.nr)} ${esc(s.name)} – ${LEVELS[LEVEL_IDX[lv]].label}, ${m} Prozent, ${c ? c.views : 0} mal angeschaut">
        ${due ? '<span class="due">fällig</span>' : ''}
        ${plate(s)}
        <span class="nr">${esc(s.nr)}</span>
        <span class="name">${esc(s.name)}</span>
        <span class="meta" title="${LEVELS[LEVEL_IDX[lv]].label} · ${m} % beherrscht">
          <i class="lv-dot" style="background:var(--lv-${lv})"></i>
          <span class="bar"><span style="width:${m}%;background:var(--lv-${lv})"></span></span>
          <span title="angeschaut">👁 ${c ? c.views : 0}</span>
        </span>
      </button>`;
  }

  function renderCatalogGrid() {
    const host = $('#catalog');
    if (!host) return;
    const q = norm(catalogUI.q);
    let list = SIGNS.filter((s) => {
      if (catalogUI.cat !== 'all' && s.cat !== catalogUI.cat) return false;
      const c = getCard(s.id);
      if (catalogUI.lv === 'due') { if (!(c && isDue(c))) return false; } else if (catalogUI.lv !== 'all' && levelOf(c) !== catalogUI.lv) return false;
      if (q && !norm(s.name + ' ' + s.nr + ' ' + (s.kurz || '')).includes(q)) return false;
      return true;
    });
    const sorters = {
      nr: null,
      weak: (a, b) => mastery(getCard(a.id)) - mastery(getCard(b.id)),
      strong: (a, b) => mastery(getCard(b.id)) - mastery(getCard(a.id)),
      views: (a, b) => ((getCard(b.id) || {}).views || 0) - ((getCard(a.id) || {}).views || 0),
    };
    if (!list.length) { host.innerHTML = '<div class="empty">Keine Zeichen gefunden.</div>'; return; }
    if (sorters[catalogUI.sort]) {
      list = [...list].sort(sorters[catalogUI.sort]);
      host.innerHTML = `<div class="grid">${list.map(tile).join('')}</div>`;
      return;
    }
    host.innerHTML = CAT_ORDER.map((k) => {
      const part = list.filter((s) => s.cat === k);
      if (!part.length) return '';
      return `<div class="cat-head"><h2>${CATS[k].label} <span class="muted" style="font-weight:600">(${part.length})</span></h2><p>${esc(CATS[k].desc)}</p></div><div class="grid">${part.map(tile).join('')}</div>`;
    }).join('');
  }

  // ------------------------------------------------------------------
  // Lernrunde
  // ------------------------------------------------------------------
  let session = null;

  /** Reihenfolge für neue Zeichen: Kategorien abwechselnd (Interleaving), innerhalb nach Nummer. */
  function curriculum(cats) {
    const lists = CAT_ORDER.filter((k) => cats.includes(k)).map((k) => SIGNS.filter((s) => s.cat === k));
    const out = [];
    // Gewichtung: wichtige Kategorien häufiger
    const weight = { vorschrift: 3, gefahr: 2, richt: 2, zusatz: 1, einrichtung: 1, sonstige: 1 };
    const idx = lists.map(() => 0);
    let guard = 0;
    while (out.length < lists.reduce((a, l) => a + l.length, 0) && guard++ < 10000) {
      lists.forEach((l, i) => {
        const w = weight[l[0]?.cat] || 1;
        for (let k = 0; k < w && idx[i] < l.length; k++) out.push(l[idx[i]++]);
      });
    }
    return out;
  }

  function buildSession(cats) {
    const now = Date.now();
    const st = state.settings;
    const pool = SIGNS.filter((s) => cats.includes(s.cat));
    const seen = pool.filter((s) => levelOf(getCard(s.id)) !== 'neu');
    const due = seen.filter((s) => isDue(getCard(s.id), now))
      .sort((a, b) => retr(getCard(a.id), now) - retr(getCard(b.id), now));
    const inFlight = pool.filter((s) => ['gesehen', 'lernen'].includes(levelOf(getCard(s.id)))).length;
    // Nicht zu viel Neues gleichzeitig: Wer viele frische Karten offen hat, festigt zuerst.
    const newBudget = inFlight > 40 ? 0 : inFlight > 25 ? Math.ceil(st.newPerSession / 2) : st.newPerSession;
    const reviewTarget = Math.max(st.sessionSize - newBudget * 2, Math.ceil(st.sessionSize / 2));
    const reviews = due.slice(0, reviewTarget);
    const nNew = Math.min(newBudget, Math.max(0, Math.ceil((st.sessionSize - reviews.length) / 2)));
    const fresh = curriculum(cats).filter((s) => levelOf(getCard(s.id)) === 'neu').slice(0, nNew);
    let extra = [];
    if (reviews.length + fresh.length * 2 < Math.min(st.sessionSize, 8) || (!reviews.length && !fresh.length)) {
      extra = seen.filter((s) => !reviews.includes(s))
        .sort((a, b) => retr(getCard(a.id), now) - retr(getCard(b.id), now) || mastery(getCard(a.id)) - mastery(getCard(b.id)))
        .slice(0, Math.max(0, st.sessionSize - reviews.length - fresh.length * 2));
    }

    // Wiederholungen leicht durchmischen, damit nicht nur eine Kategorie am Stück kommt.
    // Neue Zeichen: erst vorstellen, dann frühestens 3 Karten später abfragen
    // (kurzer Abstand → echtes Abrufen statt Ablesen aus dem Kurzzeitgedächtnis).
    const reviewQ = shuffle([...reviews, ...extra]).map((s) => ({ id: s.id, kind: 'quiz', extra: extra.includes(s) }));
    const newQ = [...fresh];
    const pending = [];
    const queue = [];
    let sinceIntro = 99;
    while (reviewQ.length || newQ.length || pending.length) {
      const pos = queue.length;
      const ready = pending.findIndex((p) => p.readyAt <= pos);
      if (ready >= 0) { queue.push(pending.splice(ready, 1)[0].item); sinceIntro++; continue; }
      if (newQ.length && (sinceIntro >= 2 || !reviewQ.length)) {
        const s = newQ.shift();
        queue.push({ id: s.id, kind: 'intro' });
        pending.push({ item: { id: s.id, kind: 'quiz', fresh: true }, readyAt: pos + 3 + Math.floor(Math.random() * 2) });
        sinceIntro = 0;
        continue;
      }
      if (reviewQ.length) { queue.push(reviewQ.shift()); sinceIntro++; continue; }
      pending.sort((a, b) => a.readyAt - b.readyAt);
      queue.push(pending.shift().item);
    }
    return {
      cats, queue, idx: 0, answered: 0, correct: 0, requeued: {}, results: [],
      startLevel: Object.fromEntries(pool.map((s) => [s.id, levelOf(getCard(s.id))])),
      newIds: fresh.map((s) => s.id), started: now, lastType: {},
    };
  }

  function renderLearn(arg) {
    const cats = arg && CATS[arg] ? [arg] : state.settings.cats;
    const view = $('#view');
    const running = session && session.idx < session.queue.length;
    if (running && (!arg || arg === 'start' || (session.cats.length === 1 && session.cats[0] === arg))) {
      return renderStep();
    }
    // Direktstart: #/lernen/start (aktuelle Auswahl) oder #/lernen/<kategorie>
    if (arg === 'start' || CATS[arg]) {
      session = buildSession(cats);
      if (session.queue.length) return renderStep();
      session = null;
    }
    const prev = sessionPreview(cats);
    view.innerHTML = `
      <div class="session">
        <div class="card pad stack">
          <h1 style="font-size:26px">Lernrunde ${cats.length === 1 ? `· ${CATS[cats[0]].label}` : ''}</h1>
          <p class="muted">${prev.due} fällig · ${prev.unseen} noch neu · ${prev.pool} Zeichen in der Auswahl</p>
          <div class="settings-grid" style="margin-top:16px">
            <div class="field"><span class="lbl">Kategorien</span>
              <div class="chips" id="set-cats">${CAT_ORDER.map((k) => `<button class="chip" data-cat="${k}" aria-pressed="${cats.includes(k)}">${CATS[k].short}</button>`).join('')}</div>
            </div>
            <div class="field"><span class="lbl">Neue Zeichen pro Runde</span>
              <div class="seg" id="set-new">${[0, 3, 5, 8, 12].map((n) => `<button data-v="${n}" aria-pressed="${state.settings.newPerSession === n}">${n}</button>`).join('')}</div>
            </div>
            <div class="field"><span class="lbl">Rundenlänge (Fragen)</span>
              <div class="seg" id="set-size">${[10, 15, 20, 30].map((n) => `<button data-v="${n}" aria-pressed="${state.settings.sessionSize === n}">${n}</button>`).join('')}</div>
            </div>
          </div>
          <div class="row" style="margin-top:20px">
            <button class="btn primary big" id="start-btn">Runde starten →</button>
            <span class="hint-keys">Tipp: Antworten mit <kbd>1</kbd>–<kbd>4</kbd>, „Weiß ich nicht“ mit <kbd>0</kbd>, weiter mit <kbd>Enter</kbd></span>
          </div>
        </div>
        <details class="card method" style="margin-top:16px">
          <summary>Fortschritt sichern oder zurücksetzen</summary>
          <div style="padding:0 20px 20px" class="row">
            <button class="btn" id="export-btn">Fortschritt exportieren</button>
            <label class="btn">Importieren<input type="file" accept="application/json" id="import-file" hidden></label>
            <span class="spacer"></span>
            <button class="btn danger" id="reset-btn">Alles zurücksetzen</button>
          </div>
          ${SYNC_URL && syncToken ? '<div style="padding:0 20px 20px" class="small muted">☁︎ <span id="sync-status">Noch nicht synchronisiert</span> · <a href="#/lernen" id="sync-now">jetzt synchronisieren</a></div>' : ''}
        </details>
      </div>`;

    let selCats = [...cats];
    $('#set-cats').addEventListener('click', (e) => {
      const b = e.target.closest('[data-cat]'); if (!b) return;
      const k = b.dataset.cat;
      if (selCats.includes(k)) { if (selCats.length > 1) selCats = selCats.filter((x) => x !== k); } else selCats.push(k);
      $$('#set-cats .chip').forEach((x) => x.setAttribute('aria-pressed', selCats.includes(x.dataset.cat)));
      if (!arg) { state.settings.cats = [...selCats]; save(); }
      const p = sessionPreview(selCats);
      $('.session .muted').textContent = `${p.due} fällig · ${p.unseen} noch neu · ${p.pool} Zeichen in der Auswahl`;
    });
    const seg = (sel, key) => $(sel).addEventListener('click', (e) => {
      const b = e.target.closest('[data-v]'); if (!b) return;
      state.settings[key] = +b.dataset.v; save();
      $$(sel + ' button').forEach((x) => x.setAttribute('aria-pressed', x === b));
    });
    seg('#set-new', 'newPerSession');
    seg('#set-size', 'sessionSize');
    $('#start-btn').addEventListener('click', () => {
      session = buildSession(selCats);
      if (!session.queue.length) { toast('Nichts zu lernen in dieser Auswahl.'); session = null; return; }
      renderStep();
    });
    $('#export-btn').addEventListener('click', exportProgress);
    if ($('#sync-now')) $('#sync-now').addEventListener('click', (e) => { e.preventDefault(); syncNow(); });
    $('#import-file').addEventListener('change', importProgress);
    $('#reset-btn').addEventListener('click', () => {
      if (confirm('Wirklich den gesamten Lernfortschritt löschen? Das gilt auch für die synchronisierten Geräte.')) {
        state = freshState(); syncForce = true; save(); session = null; toast('Fortschritt zurückgesetzt'); renderLearn(arg);
      }
    });
    $('#start-btn').focus();
  }

  function exportProgress() {
    const blob = new Blob([JSON.stringify(state, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `schilderkunde-fortschritt-${todayKey()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function importProgress(e) {
    const f = e.target.files[0];
    if (!f) return;
    f.text().then((t) => {
      const s = JSON.parse(t);
      if (!s || typeof s.cards !== 'object') throw new Error('format');
      state = { ...freshState(), ...s, settings: { ...DEFAULT_SETTINGS, ...(s.settings || {}) } };
      save(); toast('Fortschritt importiert'); navigate();
    }).catch(() => toast('Datei konnte nicht gelesen werden.'));
  }

  // ---- Fragen erzeugen ---------------------------------------------------
  function similarity(a, b) {
    let v = 0;
    if (a.cat === b.cat) v += 2;
    const na = numPart(a.nr), nb = numPart(b.nr);
    if (na !== null && na === nb) v += 3;
    else if (na !== null && nb !== null && Math.abs(na - nb) <= 6) v += 1.5;
    v += 5 * jaccard(WORDS[a.id], WORDS[b.id]);
    return v;
  }

  function pickDistractors(s, n, hardness) {
    const conf = state.conf[s.id] || {};
    const target = norm(s.name);
    const scored = SIGNS.filter((x) => x.id !== s.id && norm(x.name) !== target).map((x) => {
      let v = similarity(s, x) * (0.25 + hardness * 1.5) + Math.random() * 4;
      if (conf[x.id]) v += Math.min(6, conf[x.id] * 3) * hardness + 1;
      return { x, v };
    }).sort((a, b) => b.v - a.v);
    const out = [];
    const names = new Set([target]);
    for (const o of scored) {
      const nm = norm(o.x.name);
      if (names.has(nm)) continue;
      names.add(nm);
      out.push(o.x);
      if (out.length === n) break;
    }
    return out;
  }

  const NUM_POOL = {
    m: ['3', '5', '10', '15', '20', '30', '50', '80', '100', '150', '160', '200', '240', '300'],
    'km/h': ['10', '20', '25', '30', '40', '50', '60', '70', '80', '100', '130'],
    t: ['2,8', '3,5', '5', '7,5', '12'],
    l: ['5', '10', '20', '50', '100'],
    Minuten: ['1', '2', '3', '5', '10', '15'],
  };
  function numericOptions(cz) {
    const pool = NUM_POOL[cz.unit] || [cz.a];
    const val = (x) => parseFloat(x.replace(',', '.'));
    const others = pool.filter((x) => x !== cz.a)
      .map((x) => ({ x, d: Math.abs(Math.log(val(x) / val(cz.a))) + Math.random() * 0.8 }))
      .sort((a, b) => a.d - b.d).slice(0, 3).map((o) => o.x);
    return shuffle([cz.a, ...others]);
  }

  function makeQuestion(item) {
    const s = BY_ID[item.id];
    const c = getCard(s.id);
    const S = c ? c.S : 0;
    const hardness = Math.max(0, Math.min(1, Math.log(1 + S * 4) / Math.log(1 + 14 * 4)));
    let type;
    if (S < 0.3) type = Math.random() < 0.7 ? 'name' : 'bild';
    else {
      const types = ['name', 'bild'];
      if (s.clozes.length) types.push('cloze');
      const last = session.lastType[s.id];
      const filtered = types.filter((t) => t !== last);
      type = pick(filtered.length ? filtered : types);
    }
    session.lastType[s.id] = type;
    if (type === 'cloze') {
      const cz = pick(s.clozes);
      return { type, s, cz, options: numericOptions(cz), answer: cz.a };
    }
    const opts = shuffle([s, ...pickDistractors(s, 3, hardness)]);
    return { type, s, options: opts, answer: s.id, hardness };
  }

  // ---- Rendering der Runde ---------------------------------------------
  let current = null; // { q, t0, answered }

  function progressBar() {
    const total = session.queue.length;
    const done = session.idx;
    return `
      <div class="session-top">
        <a class="icon-btn" href="#/" title="Runde unterbrechen" aria-label="Runde unterbrechen" style="display:grid;place-items:center;text-decoration:none">✕</a>
        <div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${done}"><span style="width:${(done / total) * 100}%"></span></div>
        <span class="count">${done} / ${total}</span>
      </div>`;
  }

  function renderStep() {
    const view = $('#view');
    if (!session) return renderLearn();
    if (session.idx >= session.queue.length) return renderSummary();
    const item = session.queue[session.idx];
    if (item.kind === 'intro') return renderIntro(item);
    return renderQuiz(item);
  }

  function renderIntro(item) {
    const s = BY_ID[item.id];
    addView(s.id);
    $('#view').innerHTML = `
      <div class="session">
        ${progressBar()}
        <div class="card qcard">
          <div class="q-kicker"><span class="tag new">Neues Zeichen</span><span>${CATS[s.cat].label}</span></div>
          <div style="margin-top:14px">${signBody(s)}</div>
          <div class="q-actions"><span class="hint-keys"><kbd>Enter</kbd> weiter</span><button class="btn primary" id="next-btn">Verstanden, weiter →</button></div>
        </div>
      </div>`;
    wireXrefs();
    $('#next-btn').addEventListener('click', next);
    $('#next-btn').focus();
    current = { intro: true };
  }

  function renderQuiz(item) {
    const q = makeQuestion(item);
    const s = q.s;
    addView(s.id);
    const c = getCard(s.id);
    const tags = [];
    if (item.fresh) tags.push('<span class="tag new">gerade gelernt</span>');
    else if (item.retry) tags.push('<span class="tag">noch einmal</span>');
    else if (item.extra) tags.push('<span class="tag">Zusatzübung</span>');
    else tags.push(`<span class="tag">${LEVELS[LEVEL_IDX[levelOf(c)]].label}</span>`);

    let prompt = '', stim = '', optsHtml = '';
    if (q.type === 'name') {
      prompt = 'Was bedeutet dieses Zeichen?';
      stim = `<div class="q-sign plate"><img src="${esc(s.img)}" alt="Gesuchtes Verkehrszeichen"></div>`;
      optsHtml = `<div class="opts text">${q.options.map((o, i) => `<button class="opt" data-v="${esc(o.id)}"><kbd>${i + 1}</kbd><span>${esc(o.name)}</span></button>`).join('')}</div>`;
    } else if (q.type === 'bild') {
      prompt = 'Welches Zeichen ist das?';
      stim = `<div class="q-name-big">${esc(s.name)}</div>`;
      optsHtml = `<div class="opts imgs">${q.options.map((o, i) => `<button class="opt" data-v="${esc(o.id)}" aria-label="Antwort ${i + 1}"><kbd>${i + 1}</kbd>${plateAnon(o)}<span class="reveal" hidden></span></button>`).join('')}</div>`;
    } else {
      prompt = 'Ergänze die Regel';
      const parts = q.cz.q.split('___');
      stim = `
        <div class="cloze-head">${plate(s)}<div><span class="tiny muted">Zeichen ${esc(s.nr)}</span><br><b>${esc(s.name)}</b></div></div>
        <div class="q-cloze">${esc(parts[0])}<span class="blank" id="blank">?</span> ${esc(q.cz.unit)}${esc(parts[1] || '')}</div>`;
      optsHtml = `<div class="opts nums">${q.options.map((o, i) => `<button class="opt" data-v="${esc(o)}"><kbd>${i + 1}</kbd>${esc(o)} ${esc(q.cz.unit)}</button>`).join('')}</div>`;
    }

    $('#view').innerHTML = `
      <div class="session">
        ${progressBar()}
        <div class="card qcard">
          <div class="q-kicker">${tags.join('')}<span>${CATS[s.cat].label}</span></div>
          <div class="q-prompt">${prompt}</div>
          ${stim}
          ${optsHtml}
          <div class="q-actions">
            <button class="btn ghost" id="idk-btn">Weiß ich nicht <kbd>0</kbd></button>
            <span class="hint-keys"><kbd>1</kbd>–<kbd>4</kbd> antworten</span>
          </div>
          <div id="fb"></div>
        </div>
      </div>`;
    current = { q, item, t0: performance.now(), answered: false };
    $$('.opt').forEach((b) => b.addEventListener('click', () => answer(b.dataset.v)));
    $('#idk-btn').addEventListener('click', () => answer(null));
  }

  function answer(value) {
    if (!current || current.answered || current.intro) return;
    current.answered = true;
    const { q, item } = current;
    const ms = performance.now() - current.t0;
    const ok = value !== null && value === q.answer;
    const pickedId = q.type !== 'cloze' && value ? value : null;
    const res = grade(q.s.id, ok, ms, q.type, ok ? null : pickedId);
    session.answered++;
    if (ok) session.correct++;
    session.results.push({ id: q.s.id, ok, type: q.type });

    // Antworten markieren
    $$('.opt').forEach((b) => {
      b.disabled = true;
      if (b.dataset.v === q.answer) b.classList.add('correct');
      else if (b.dataset.v === value) b.classList.add('wrong');
      else b.classList.add('dim');
      if (q.type === 'bild') {
        const r = b.querySelector('.reveal');
        const x = BY_ID[b.dataset.v];
        if (r && x) { r.hidden = false; r.textContent = x.name; }
      }
    });
    $('#idk-btn').disabled = true;
    if (q.type === 'cloze') {
      const bl = $('#blank');
      bl.textContent = q.answer;
    }

    // Bei Fehler: in dieser Runde erneut abfragen (max. 2×)
    if (!ok) {
      const n = session.requeued[q.s.id] || 0;
      if (n < 2) {
        session.requeued[q.s.id] = n + 1;
        const pos = Math.min(session.queue.length, session.idx + 3 + Math.floor(Math.random() * 3));
        session.queue.splice(pos, 0, { id: q.s.id, kind: 'quiz', retry: true });
      }
    }

    const s = q.s;
    const picked = pickedId ? BY_ID[pickedId] : null;
    let body = '';
    const lvChange = res.before !== res.after
      ? `<div class="level-change">${lvBadgeKey(res.before)} → ${lvBadgeKey(res.after)}</div>`
      : `<div class="level-change tiny muted">Beherrschung: ${res.afterM} % · ${getCard(s.id).views}× angeschaut</div>`;

    if (ok) {
      const fast = ms < 4000;
      body = `
        <div class="fb-title">✓ Richtig${fast ? ' – und schnell' : ''}</div>
        <div class="fb-body">
          ${q.type !== 'name' ? `<div class="row" style="flex-wrap:nowrap;gap:12px;align-items:center">${plate(s, '')}<b>${esc(s.name)}</b></div>` : ''}
          ${kurzBox(s, 'margin-top:10px')}
          ${lvChange}
          ${s.sections.length ? `<details class="fb-detail"><summary>Ganze Erklärung</summary>${renderSections(s)}</details>` : ''}
        </div>`;
    } else {
      const contrast = picked
        ? `<div class="contrast">
            <div><span class="lbl ok">Richtig</span>${plate(s)}<span class="nm">${esc(s.nr)} · ${esc(s.name)}</span>${s.kurz ? `<span class="kz">${esc(s.kurz)}</span>` : ''}</div>
            <div><span class="lbl bad">Deine Wahl</span>${plate(picked)}<span class="nm">${esc(picked.nr)} · ${esc(picked.name)}</span>${picked.kurz ? `<span class="kz">${esc(picked.kurz)}</span>` : ''}</div>
          </div>`
        : `<div class="row" style="gap:12px;margin-top:6px;flex-wrap:nowrap">${plate(s)}<div><b>${esc(s.nr)} · ${esc(s.name)}</b></div></div>`;
      body = `
        <div class="fb-title">${value === null ? '→ Kein Problem, so lernst du es' : '✗ Leider falsch'}</div>
        <div class="fb-body">
          ${contrast}
          ${!picked ? kurzBox(s, 'margin-top:10px') : ''}
          ${s.sections.length
            ? (JSON.stringify(s.sections).length > 1400
              ? `<details class="fb-detail"><summary>Ganze Erklärung</summary>${renderSections(s)}</details>`
              : `<div class="fb-detail">${renderSections(s)}</div>`)
            : ''}
          <div class="level-change tiny muted">${(session.requeued[s.id] || 0) <= 2 && session.queue.slice(session.idx + 1).some((x) => x.id === s.id) ? 'Kommt in dieser Runde gleich noch einmal.' : 'Kommt bald wieder.'}</div>
        </div>`;
    }
    const fb = $('#fb');
    fb.innerHTML = `<div class="feedback ${ok ? 'ok' : 'bad'}">${body}
      <div class="q-actions"><span class="hint-keys"><kbd>Enter</kbd> weiter</span><button class="btn primary" id="next-btn">Weiter →</button></div></div>`;
    wireXrefs();
    $('#next-btn').addEventListener('click', next);
    $('#next-btn').focus({ preventScroll: true });
    fb.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function lvBadgeKey(lv) {
    const L = LEVELS[LEVEL_IDX[lv]];
    return `<span class="lv-badge"><i class="lv-dot" style="background:var(--lv-${lv})"></i>${L.label}</span>`;
  }

  function wireXrefs() {
    $$('#view .xref, #view [data-sign]').forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); openDetail(b.dataset.sign); }));
  }

  function next() {
    if (!session) return;
    session.idx++;
    current = null;
    renderStep();
    window.scrollTo({ top: 0 });
  }

  function renderSummary() {
    const s = session;
    const ups = [];
    const downs = [];
    const ids = [...new Set(s.queue.map((q) => q.id))];
    ids.forEach((id) => {
      const before = s.startLevel[id] ?? 'neu';
      const after = levelOf(getCard(id));
      if (LEVEL_IDX[after] > LEVEL_IDX[before]) ups.push({ id, before, after });
      else if (LEVEL_IDX[after] < LEVEL_IDX[before]) downs.push({ id, before, after });
    });
    const wrongIds = [...new Set(s.results.filter((r) => !r.ok).map((r) => r.id))];
    const pct = s.answered ? Math.round((s.correct / s.answered) * 100) : 0;
    const mins = Math.max(1, Math.round((Date.now() - s.started) / MIN));
    const nextDue = SIGNS.map((x) => getCard(x.id)).filter((c) => c && c.S && c.due > Date.now()).map((c) => c.due).sort((a, b) => a - b)[0];
    const row = (o) => { const x = BY_ID[o.id]; return `<div class="up">${plate(x)}<span class="nm">${esc(x.name)}</span>${lvBadgeKey(o.before)}→${lvBadgeKey(o.after)}</div>`; };

    $('#view').innerHTML = `
      <div class="session">
        <div class="card summary">
          <h1>${pct >= 85 ? 'Stark! 💪' : pct >= 60 ? 'Gute Runde!' : 'Dranbleiben lohnt sich!'}</h1>
          <p class="muted">${mins} ${mins === 1 ? 'Minute' : 'Minuten'} · ${s.newIds.length} neue Zeichen kennengelernt</p>
          <div class="big-stats">
            <div class="stat"><div class="num">${s.answered}</div><div class="lbl">Fragen</div></div>
            <div class="stat"><div class="num">${pct} %</div><div class="lbl">richtig</div></div>
            <div class="stat"><div class="num">${ups.length}</div><div class="lbl">Stufen aufgestiegen</div></div>
          </div>
          ${ups.length ? `<div class="ups"><div class="section-title" style="margin:0">Aufgestiegen</div>${ups.slice(0, 8).map(row).join('')}</div>` : ''}
          ${wrongIds.length ? `<div class="ups"><div class="section-title" style="margin:12px 0 0">Noch wackelig – kommen bald wieder</div>${wrongIds.slice(0, 8).map((id) => { const x = BY_ID[id]; return `<button class="up" data-sign="${esc(id)}">${plate(x)}<span class="nm">${esc(x.name)}</span>${lvBadge(getCard(id))}</button>`; }).join('')}</div>` : ''}
          <p class="small muted" style="margin-top:20px">${nextDue ? `Nächste Wiederholung fällig ${relTime(nextDue)}. Am besten lernst du in kurzen Runden über den Tag verteilt.` : ''}</p>
          <div class="row" style="justify-content:center;margin-top:16px">
            <button class="btn primary big" id="again-btn">Noch eine Runde</button>
            <a class="btn" href="#/">Zur Übersicht</a>
          </div>
        </div>
      </div>`;
    wireXrefs();
    const cats = s.cats;
    $('#again-btn').addEventListener('click', () => {
      session = buildSession(cats);
      if (!session.queue.length) { session = null; toast('Gerade nichts zu lernen.'); return; }
      renderStep();
    });
    $('#again-btn').focus();
    session = { ...s, idx: s.queue.length }; // abgeschlossen
  }

  // ------------------------------------------------------------------
  // Tastatur
  // ------------------------------------------------------------------
  document.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (!$('#modal').hidden) {
      if (e.key === 'Escape') closeModal();
      return;
    }
    if (route !== 'lernen' || !current) return;
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'select' || tag === 'textarea') return;
    if (current.intro || current.answered) {
      if (e.key === 'Enter' || e.key === ' ') {
        // Auf fokussierten Buttons/Links übernimmt der Browser die Aktivierung selbst.
        if (tag === 'button' || tag === 'a' || tag === 'summary') return;
        e.preventDefault();
        next();
      }
      return;
    }
    if (/^[1-4]$/.test(e.key)) {
      const b = $$('.opt')[+e.key - 1];
      if (b) { e.preventDefault(); answer(b.dataset.v); }
    } else if (e.key === '0' || e.key === '?') {
      e.preventDefault();
      answer(null);
    }
  });

  // ------------------------------------------------------------------
  // Start
  // ------------------------------------------------------------------
  if (!SIGNS.length) {
    $('#view').innerHTML = '<div class="empty">Die Zeichendaten (data/signs.js) konnten nicht geladen werden.</div>';
    return;
  }
  navigate();
  setBadge('busy', 'Synchronisiere …');
  scheduleSync(100);
})();
