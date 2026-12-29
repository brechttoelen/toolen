// Eigenschappen van een wandelweg: voorkeur, richting, uren, stand, naam en ondergrond. Voor het scherm én de gsm, zonder zware bibliotheken.
import { klok, bezig } from './publiek/zoek';
import { zoekRoute, dichtsteWeg } from './route';
import { lengteVan, langs } from './lijn';

export const VOORKEUR = [['', 'Gewoon'], ['hoofd', 'Hoofdweg'], ['liever', 'Liever niet']];
export const ONDERGROND = [['', 'Niet aangeduid'], ['verhard', 'Verhard'], ['gras', 'Gras'], ['zand', 'Los zand'], ['modder', 'Modder'], ['platen', 'Rijplaten of vloer'], ['kasseien', 'Kasseien']];
export const LASTIG = ['zand', 'modder']; // hier waarschuwen we voor
const UUR = /^\d\d:\d\d$/; const DAG = /^\d{4}-\d\d-\d\d$/;
export const urenOk = (l) => (l || []).filter((u) => UUR.test(u.van || '') && (!u.dag || DAG.test(u.dag)) && (!u.tot || u.tot !== u.van)).map((u) => ({ ...(u.dag ? { dag: u.dag } : {}), van: u.van, ...(UUR.test(u.tot || '') ? { tot: u.tot } : {}) }));

const gisteren = (dag) => { const d = new Date(`${dag}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); };
const loopt = (l, k) => l.find((u) => { const e = { ...u, tot: u.tot || '24:00' }; return u.dag ? bezig(e, k) : bezig({ ...e, dag: k.dag }, k) || (e.tot < e.van && bezig({ ...e, dag: gisteren(k.dag) }, k)); });
// Stand van een weg op een moment: 0 open, 1 druk, 2 dicht. Wat iemand op de dag zelf instelt, gaat voor op de uren.
// tot: het uur waarop hij weer opengaat, als we dat weten.
export function standVan(w, standen, nu = new Date()) {
  const live = w?.id != null ? standen?.[w.id] : null;
  if (live && (!live.tot || new Date(live.tot) > nu)) return { s: { dicht: 2, druk: 1 }[live.s] || 0, tot: live.tot ? klok(new Date(live.tot)).uur : null, live: true };
  const l = w?.dicht; if (!l?.length) return { s: 0, tot: null }; const k = klok(nu); let u = loopt(l, k); if (!u) return { s: 0, tot: null };
  // Sluiten twee periodes op elkaar aan, dan telt het einde van de laatste.
  let tot = u.tot || null; for (let i = 0; tot && i < l.length; i++) { u = loopt(l, { dag: k.dag, uur: tot }); if (!u || u.tot === tot) break; tot = u.tot || null; }
  return { s: 2, tot };
}

// De route van nu, plus wat ze mijdt: de wegen op de gewone route die dicht of druk zijn.
export function slimmeRoute(net, van, doelen, { standen = null, nu = new Date(), tempo = 1.2, ...opt } = {}) {
  if (!net) return { route: null, mijdt: [], door: [] }; const st = (w, m = 0) => standVan(w, standen, m ? new Date(nu.getTime() + (m / tempo) * 1000) : nu).s;
  const iets = net.W.some((w) => w.dicht?.length || standen?.[w.id]); if (!iets) return { route: zoekRoute(net, van, doelen, opt), mijdt: [], door: [] };
  // Dicht telt als het nu dicht is, of als het dicht zal zijn tegen dat je er bent.
  const toestand = (w, m) => Math.max(st(w), st(w, m)); const route = zoekRoute(net, van, doelen, { ...opt, toestand }); const vrij = zoekRoute(net, van, doelen, opt);
  const af = (p) => Math.hypot(p[0] - van[0], p[1] - van[1]); const lijst = (r, min) => { const uit = []; r?.weg.forEach((i, j) => { const w = net.W[i]; if (w && !uit.includes(w) && toestand(w, af(r.punten[j])) >= min) uit.push(w); }); return uit; };
  const door = lijst(route, 1); return { route, mijdt: lijst(vrij, route ? 1 : 2).filter((w) => !door.includes(w)), door };
}

// Een vaste route loopt langs de aangeklikte punten over de wandelwegen. null zodra er ergens geen weg is.
export function vasteRoute(net, punten) {
  if (!net?.R.length || (punten || []).length < 2) return null; const q = punten.map((p) => { const w = dichtsteWeg(net, p); return w && w.d < 25 ? w.q : null; }); if (q.some((x) => !x)) return null; const uit = [q[0]]; const trap = []; const weg = [];
  for (let i = 1; i < q.length; i++) { const r = zoekRoute(net, q[i - 1], [{ p: q[i] }]); if (!r) return null; for (let j = 1; j < r.punten.length; j++) { if (Math.hypot(r.punten[j][0] - uit[uit.length - 1][0], r.punten[j][1] - uit[uit.length - 1][1]) < 0.05) continue; uit.push(r.punten[j]); trap.push(r.trap[j - 1]); weg.push(r.weg[j - 1]); } }
  return uit.length > 1 ? { punten: uit, trap, weg, meter: lengteVan(uit) } : null;
}
// Van waar je staat naar de vaste route, en dan mee tot het einde.
export function opVaste(net, vast, van, d, opt = {}) {
  const p = langs(vast.punten, d); const rest = [p.p, ...vast.punten.slice(p.i)]; const trap = vast.trap.slice(p.i - 1); const weg = vast.weg.slice(p.i - 1); const doel = { p: vast.punten[vast.punten.length - 1] };
  const aan = Math.hypot(p.p[0] - van[0], p.p[1] - van[1]) < 12 ? { punten: [van, p.p], trap: [0], weg: [-1], meter: 0, loopt: 0 } : zoekRoute(net, van, [{ p: p.p }], opt); if (!aan) return null;
  const punten = [...aan.punten, ...rest.slice(1)]; return { punten, trap: [...aan.trap, ...trap], weg: [...aan.weg, ...weg], meter: lengteVan(punten), doel, loopt: aan.loopt };
}
// Evenwijdige lijn, zodat routes over dezelfde weg naast elkaar liggen.
export function evenwijdig(P, o) { if (!o) return P; return P.map((p, i) => { const a = P[Math.max(0, i - 1)]; const b = P[Math.min(P.length - 1, i + 1)]; const dx = b[0] - a[0]; const dy = b[1] - a[1]; const L = Math.hypot(dx, dy) || 1; return [p[0] - (dy / L) * o, p[1] + (dx / L) * o]; }); }
// Plaatsen voor pijltjes of een teken langs een lijn: om de zoveel, met de hoek van de lijn.
export function tekens(P, om) { const T = lengteVan(P); const n = Math.max(1, Math.round(T / om)); return Array.from({ length: n }, (_, i) => { const d = ((i + 0.5) * T) / n; const a = langs(P, Math.max(0, d - 0.5)).p; const b = langs(P, Math.min(T, d + 0.5)).p; return { p: langs(P, d).p, h: Math.atan2(b[1] - a[1], b[0] - a[0]) }; }); }
