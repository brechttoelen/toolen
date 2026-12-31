// Versies van een drukkaart. Een versie volgt een hoofdkaart en bewaart enkel wat anders is:
// instellingen = { volgt: <id van de hoofdkaart>, anders: <verschil> }. Wat je op de hoofdkaart wijzigt, komt zo vanzelf mee.
// Een verschil is { $o, $w } (object), { $l, $b, $w, $s } (lijst met id's: gewijzigd, bijgezet, weg, volgorde) of { $v } (een nieuwe waarde).
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v); const metId = (l) => l.every((x) => isObj(x) && x.id != null);
const GEVAAR = new Set(['__proto__', 'constructor', 'prototype']); const leeg = (o) => !Object.keys(o).length;
export function gelijk(a, b, marge = 0) {
  if (a === b) return true; if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) <= marge;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((x, i) => gelijk(x, b[i], marge));
  if (!isObj(a) || !isObj(b)) return false; const k = new Set([...Object.keys(a), ...Object.keys(b)]); return [...k].every((x) => gelijk(a[x], b[x], marge));
}
function verschil(b, n, marge = 0) {
  if (gelijk(b, n, marge)) return undefined; if (b === undefined && isObj(n) && !leeg(n)) b = {}; // zo blijft de rest van dat onderdeel volgen
  if (isObj(b) && isObj(n)) {
    const o = {}; for (const k of Object.keys(n)) if (n[k] !== undefined) { const v = verschil(b[k], n[k], marge); if (v !== undefined) o[k] = v; }
    const w = Object.keys(b).filter((k) => b[k] !== undefined && n[k] === undefined); return leeg(o) && !w.length ? undefined : { ...(leeg(o) ? {} : { $o: o }), ...(w.length ? { $w: w } : {}) };
  }
  if (Array.isArray(b) && Array.isArray(n) && (b.length || n.length) && metId(b) && metId(n)) {
    const B = new Map(b.map((x) => [x.id, x])); const N = new Map(n.map((x) => [x.id, x])); const uit = {};
    const l = {}; for (const [id, x] of N) if (B.has(id)) { const v = verschil(B.get(id), x, marge); if (v !== undefined) l[id] = v; } if (!leeg(l)) uit.$l = l;
    const bij = n.map((x, i) => (B.has(x.id) ? null : { id: x.id, na: n[i - 1]?.id ?? null, x })).filter(Boolean); if (bij.length) uit.$b = bij;
    const w = b.filter((x) => !N.has(x.id)).map((x) => x.id); if (w.length) uit.$w = w;
    const een = b.filter((x) => N.has(x.id)).map((x) => x.id); const twee = n.filter((x) => B.has(x.id)).map((x) => x.id); if (een.some((id, i) => id !== twee[i])) uit.$s = n.map((x) => x.id);
    return leeg(uit) ? undefined : uit;
  }
  return { $v: n };
}
function pas(b, d) {
  if (d === undefined || d === null) return b; if ('$v' in d) return d.$v;
  if (d.$o || (d.$w && !Array.isArray(b))) { const uit = isObj(b) ? { ...b } : {}; for (const k of d.$w || []) delete uit[k]; for (const [k, v] of Object.entries(d.$o || {})) if (!GEVAAR.has(k)) { const x = pas(uit[k], v); if (x !== undefined) uit[k] = x; } return uit; }
  if (d.$l || d.$b || d.$w || d.$s) {
    const basis = Array.isArray(b) ? b : []; const weg = new Set(d.$w || []); let uit = basis.filter((x) => !weg.has(x.id)).map((x) => pas(x, d.$l?.[x.id]));
    for (const { id, na, x } of d.$b || []) { if (uit.some((q) => q.id === id)) continue; const i = na == null ? -1 : uit.findIndex((q) => q.id === na); if (na != null && i < 0) uit.push(x); else uit.splice(i + 1, 0, x); }
    if (d.$s) { const m = new Map(uit.map((x) => [x.id, x])); const orde = d.$s.filter((id) => m.has(id)); const heb = new Set(orde); uit.forEach((x, i) => { if (heb.has(x.id)) return; const p = i ? orde.indexOf(uit[i - 1].id) : -1; orde.splice(p + 1, 0, x.id); heb.add(x.id); }); uit = orde.map((id) => m.get(id)); }
    return uit;
  }
  return b;
}
// Verschuivingen staan in mm op het blad. Bij een andere schaal horen ze mee te groeien of te krimpen.
const r2 = (v) => Math.round(v * 100) / 100;
export function schaalPlekken(inst, f) {
  if (!(f > 0) || Math.abs(f - 1) < 1e-6) return {}; const uit = {};
  if (inst.schuif) uit.schuif = Object.fromEntries(Object.entries(inst.schuif).map(([k, v]) => [k, k.startsWith('l:') ? v : [r2(v[0] * f), r2(v[1] * f)]]));
  if (inst.straten?.keuze) uit.straten = { ...inst.straten, keuze: Object.fromEntries(Object.entries(inst.straten.keuze).map(([k, v]) => [k, v.dx || v.dy ? { ...v, dx: r2((v.dx || 0) * f), dy: r2((v.dy || 0) * f) } : v])) };
  return uit;
}
const opSchaal = (hoofd, schaal) => { const h = Number(hoofd?.uitsnede?.schaal); return h > 0 && schaal > 0 ? { ...hoofd, ...schaalPlekken(hoofd, h / schaal) } : hoofd || {}; };
const MARGE = { schuif: 0.06, straten: 0.06 };
// $schaal: de schaal waarop eigen verschuivingen gezet zijn. Verandert de schaal van de hoofdkaart, dan schalen ze mee.
export function maakAnders(hoofd, inst) {
  const schaal = Number(inst?.uitsnede?.schaal); const b = opSchaal(hoofd, schaal); const o = {}; for (const k of Object.keys(inst || {})) if (inst[k] !== undefined) { const v = verschil(b[k], inst[k], MARGE[k] || 0); if (v !== undefined) o[k] = v; }
  const w = Object.keys(b).filter((k) => b[k] !== undefined && inst?.[k] === undefined); return { ...(leeg(o) ? {} : { $o: o }), ...(w.length ? { $w: w } : {}), ...((o.schuif || o.straten) && schaal > 0 ? { $schaal: schaal } : {}) };
}
export function metAnders(hoofd, anders) {
  const u = pas(hoofd?.uitsnede, anders?.$o?.uitsnede); const schaal = Number(u?.schaal); const van = Number(anders?.$schaal) || schaal; const n = pas(opSchaal(hoofd, van), anders && (anders.$o || anders.$w) ? anders : undefined);
  return van > 0 && schaal > 0 && van !== schaal ? { ...n, ...schaalPlekken(n, van / schaal) } : n;
}
// Een andere uitsnede voor een versie. Rekent vanaf de hoofdkaart, zodat afronden na veel in- en uitzoomen geen verschillen achterlaat.
export function metUitsnede(hoofd, inst, uitsnede) { const a = maakAnders(hoofd, { ...inst }); return metAnders(hoofd, { ...a, $o: { ...a.$o, uitsnede: { $v: uitsnede } } }); }
export const isVersie = (rij) => !!rij?.instellingen?.volgt;
// Alle kaarten zoals het scherm ze nodig heeft: volledige instellingen, hoofdkaarten eerst en hun versies eronder.
export function volledig(rijen) {
  const op = new Map(rijen.map((r) => [r.id, r])); const uit = [];
  const een = (r) => { const h = isVersie(r) ? op.get(r.instellingen.volgt) : null; if (!h || isVersie(h)) return isVersie(r) ? { ...r, instellingen: metAnders({}, r.instellingen.anders), wees: true } : r; return { ...r, instellingen: metAnders(h.instellingen, r.instellingen.anders), hoofd: h, updated_at: String(h.updated_at || '') > String(r.updated_at || '') ? h.updated_at : r.updated_at }; };
  for (const r of rijen) { if (isVersie(r) && op.has(r.instellingen.volgt)) continue; uit.push(een(r)); for (const v of rijen) if (isVersie(v) && v.instellingen.volgt === r.id) uit.push(een(v)); }
  return uit;
}
export const DELEN = { schermDraai: 'Gedraaide schermen', papier: 'Formaat', uitsnede: 'Uitsnede en schaal', taal: 'Taal', regels: 'Elementen uit het plan', los: 'Losse iconen en teksten', zones: 'Zones', tekening: 'Zelf getekend', groepen: 'Groepen', groepDruk: 'Groepen samen of afzonderlijk', schuif: 'Plaats van iconen en namen', wijs: 'Wijspunten', wijsMeer: 'Extra wijspunten', naamplek: 'Kant en breking van namen', iconen: 'Stijl van de iconen', parcours: 'Parcours', legende: 'Legende', titel: 'Titelvak', noord: 'Noordpijl', schaalbalk: 'Schaalbalk', bron: 'Bronvermelding', bomen: 'Bomen', straten: 'Straatnamen', toon: 'Ondergrond tonen', ondergrond: 'Ondergrond', herkenning: 'Ingekleurde gebouwen', palet: 'Stijl', kleuren: 'Kleuren', diepte: 'Diepte', golven: 'Golven', golvenKracht: 'Golven', doorsteek: 'Doorgangen', wandel: 'Wandelroutes', expo: 'Standhouders', druk: 'Kleur en snijtekens', formaten: 'Formaten om te exporteren' };
// Wat er anders is, om te tonen: per onderdeel, en bij lijsten per stuk.
export function lijstAnders(hoofd, anders, naamVan = (x) => x?.id) {
  return [...Object.keys(anders?.$o || {}), ...(anders?.$w || [])].map((k) => { const d = anders.$o?.[k]; const H = new Map((Array.isArray(hoofd?.[k]) ? hoofd[k] : []).map((x) => [x?.id, x])); const stukken = d && (d.$l || d.$b || (Array.isArray(hoofd?.[k]) && d.$w)) ? [...Object.keys(d.$l || {}).filter((id) => H.has(id)).map((id) => ({ id, wat: 'Aangepast', naam: naamVan(pas(H.get(id), d.$l[id]), k) })), ...(d.$b || []).map((q) => ({ id: q.id, wat: 'Enkel hier', naam: naamVan(q.x, k) })), ...(d.$w || []).filter((id) => H.has(id)).map((id) => ({ id, wat: 'Weggelaten', naam: naamVan(H.get(id), k) }))] : []; return { k, naam: DELEN[k] || k, stukken }; });
}
// Eén onderdeel, of één stuk daarvan, opnieuw laten volgen.
export function weerVolgen(anders, k, id = null) {
  const o = { ...(anders?.$o || {}) }; const w = (anders?.$w || []).filter((x) => x !== k);
  if (id == null) delete o[k]; else if (o[k]) { const d = { ...o[k] }; if (d.$l) { d.$l = { ...d.$l }; delete d.$l[id]; if (leeg(d.$l)) delete d.$l; } for (const q of ['$b', '$w']) if (d[q]) { d[q] = d[q].filter((x) => (q === '$b' ? x.id : x) !== id); if (!d[q].length) delete d[q]; } if (leeg(d)) delete o[k]; else o[k] = d; }
  return { ...(leeg(o) ? {} : { $o: o }), ...(w.length ? { $w: w } : {}), ...((o.schuif || o.straten) && anders?.$schaal ? { $schaal: anders.$schaal } : {}) };
}
