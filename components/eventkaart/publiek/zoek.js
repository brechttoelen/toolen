// Zoeken in plekken, soorten en programma. Kleine tikfouten mogen.
export const plat = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, ' ').trim();
const uitTaal = (t, taal) => (t == null ? '' : typeof t === 'string' ? t : t[taal] || t.nl || Object.values(t).find(Boolean) || '');
export { uitTaal };
function afstand(a, b, max) { if (Math.abs(a.length - b.length) > max) return max + 1; let v = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const n = [i]; for (let j = 1; j <= b.length; j++) n[j] = Math.min(v[j] + 1, n[j - 1] + 1, v[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); v = n; } return v[b.length]; }
// 0 = geen treffer; hoger is beter.
export function score(vraag, tekst) { const q = plat(vraag); const t = plat(tekst); if (!q || !t) return 0; if (t === q) return 100; if (t.startsWith(q)) return 80; const w = t.split(' '); if (w.some((x) => x.startsWith(q))) return 65; const d = q.split(' '); if (d.length > 1 && d.every((x) => w.some((y) => y.startsWith(x)))) return 55; if (q.length >= 3 && t.includes(q)) return 40; if (q.length >= 4) { const m = q.length >= 7 ? 2 : 1; if (w.some((x) => afstand(q, x.length > q.length + 1 ? x.slice(0, q.length) : x, m) <= m)) return 25; } return 0; }
export function zoekIn(D, vraag, taal) {
  const uit = []; const alleTalen = (t) => (typeof t === 'string' ? [t] : Object.values(t || {})); const best = (l) => l.reduce((m, [t, f]) => Math.max(m, score(vraag, t) * f), 0);
  if (D.expo) { const p = best([[uitTaal(D.expo.naam, taal), 1], ...alleTalen(D.expo.naam).map((t) => [t, 0.95]), ['expo', 1], ['stand', 0.9]]); if (p) uit.push({ soort: 'expo', id: '', p: p + 7 }); }
  for (const r of D.routes || []) { const p = best([[uitTaal(r.naam, taal), 1], ...alleTalen(r.naam).map((t) => [t, 0.95])]); if (p > 8) uit.push({ soort: 'route', id: r.id, p: p + 5 }); }
  for (const s of D.soorten) { if (s.zicht === 'niet') continue; const p = best([[uitTaal(s.naam, taal), 1], ...alleTalen(s.naam).map((t) => [t, 0.95]), ...(s.zoek || []).map((t) => [t, 0.9])]); if (p) uit.push({ soort: 'soort', id: s.id, p: p + 6 }); }
  for (const a of D.aanbod || []) { const p = best([[uitTaal(a.naam, taal), 1], ...alleTalen(a.naam).map((t) => [t, 0.95]), ...(a.zoek || []).map((t) => [t, 0.93])]); if (p > 8) uit.push({ soort: 'soort', id: a.id, p: p + 6 }); }
  for (const q of D.plekken) { const s = D.soorten.find((x) => x.id === q.s); if (!q.naam || !s || s.zicht === 'niet') continue; if (q.groep) continue; const p = best([[uitTaal(q.naam, taal), 1], ...alleTalen(q.naam).map((t) => [t, 0.95]), ...alleTalen(q.kort).map((t) => [t, 0.5]), ...alleTalen(q.tekst).map((t) => [t, 0.35]), ...alleTalen(q.actie).map((t) => [t, 0.4]), ...(q.zoek || []).map((t) => [t, 0.88])]); if (p > 8) uit.push({ soort: 'plek', id: q.id, p }); }
  (D.programma || []).forEach((e, i) => { const p = best([[uitTaal(e.wat, taal), 0.98], ...alleTalen(e.wat).map((t) => [t, 0.9])]); if (p) uit.push({ soort: 'prog', id: i, p }); });
  (D.paginas || []).forEach((e) => { const p = best([[uitTaal(e.titel, taal), 0.95], ...alleTalen(e.titel).map((t) => [t, 0.9]), ...alleTalen(e.tekst).map((t) => [t, 0.35])]); if (p > 8) uit.push({ soort: 'pagina', id: e.id, p }); });
  return uit.sort((a, b) => b.p - a.p).slice(0, 40);
}
// Staat hetzelfde ding er als icoon (EHBO) en ook als tent zonder icoon, dan telt enkel het icoon. Anders licht er bij een tik een tweede bol op.
export function zonderDubbel(D) { const S = new Map(D.soorten.map((s) => [s.id, s])); const heeft = new Set(D.plekken.filter((p) => !S.get(p.s)?.stil).map((p) => p.id)); const plekken = D.plekken.filter((p) => !S.get(p.s)?.stil || !heeft.has(p.id)); return plekken.length === D.plekken.length ? D : { ...D, plekken }; }
// Programma: wat loopt er nu, en wat komt daarna? Uren zijn plaatselijke uren van het event (Brussel).
export function klok(nu = new Date()) { const d = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Brussels', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(nu).map((p) => [p.type, p.value])); return { dag: `${d.year}-${d.month}-${d.day}`, uur: `${d.hour}:${d.minute}` }; }
const morgen = (dag) => { const d = new Date(`${dag}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); };
export function bezig(e, k) { if (!e.van) return false; const tot = e.tot || null; if (tot && tot < e.van) return (e.dag === k.dag && k.uur >= e.van) || (morgen(e.dag) === k.dag && k.uur < tot); return e.dag === k.dag && k.uur >= e.van && (tot ? k.uur < tot : k.uur < plus(e.van, 60)); }
const plus = (u, m) => { const [a, b] = u.split(':').map(Number); const t = Math.min(1439, a * 60 + b + m); return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };
export function nuEnStraks(P, k) { const l = (P || []).filter((e) => e.van); return { nu: l.filter((e) => bezig(e, k)), straks: l.filter((e) => e.dag > k.dag || (e.dag === k.dag && e.van > k.uur)).sort((a, b) => (a.dag + a.van < b.dag + b.van ? -1 : 1)).slice(0, 3) }; }
// Openingsuren: null als er geen zijn.
export function isOpen(uren, k) { if (!uren?.length) return null; return uren.some((u) => bezig({ ...u, tot: u.tot || '23:59' }, k)); }
// Een soort is een icoonsoort, of een deel ervan: alle plekken met frieten.
export const bijSoort = (p, id) => p.s === id || p.ook === id || !!p.aanbod?.includes(id);
