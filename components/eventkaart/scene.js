// Tekenmodel van een eventkaart: één lijst van lagen met vormen in millimeter, los van scherm of bestand. Dezelfde lijst
// gaat naar het scherm, naar de SVG voor Illustrator, naar de PDF voor de drukker en naar de bezoekerskaart.
// Vorm: { d (pad met M L C Z), vul, lijn, dikte, streep, kap, dekking, even } of { klip: d, vormen: [...] }.
import { padRecht, padVloeiend, unie, verschil, doorsnede, buffer, opp, inVlak, knipLijn, vlakAf, ontspan, herbemonster, langs, lengteVan, dichtsteOp, kaderVan, rijg } from './meetkunde';
import { icoonVormen, cirkelPad, vakPad, licht } from './icoon';
import { tekstPad } from './lettertype';
import { kleurenVan, paletVan, tekstIn } from './instellingen';
import { heeftTentvorm, tentVormen } from './tentvorm';
import { lijnVormen, vlakVormen } from './lijnstijl';
import { itemsVanRegel, middenVan, itemNaam, punten } from './uitplan';

const g2 = (n) => String(Math.round(n * 100) / 100);
export function meng(hex, met, f) { const a = parseInt(hex.slice(1), 16); const b = parseInt(met.slice(1), 16); const k = (s) => Math.round(((a >> s) & 255) * (1 - f) + ((b >> s) & 255) * f); return `#${[16, 8, 0].map((s) => k(s).toString(16).padStart(2, '0')).join('')}`; }
const donkerder = (hex, f) => meng(hex, '#1b2430', f);
const ringPad = (r, naar, glad) => (glad ? padVloeiend : padRecht)(r.map(naar), true);
const vlakPad = (ringen, naar, glad = false) => ringen.map((r) => ringPad(r, naar, glad)).join('');

// Een blok met muren: de omtrek schuift omhoog, de muren vullen het verschil. hoogte in mm op papier.
function blok(ringen, hoogte, dak) {
  const uit = []; if (hoogte < 0.05) return [{ d: ringen.map((r) => padRecht(r, true)).join(''), vul: dak, even: true }]; const schaduw = ringen.map((r) => r.map(([x, y]) => [x + hoogte * 0.45, y + hoogte * 0.35])); uit.push({ d: schaduw.map((r) => padRecht(r, true)).join(''), vul: '#000000', dekking: 0.13, even: true });
  const L = []; const D = [];
  for (const r of ringen) for (let i = 0; i < r.length; i++) { const a = r[i]; const b = r[(i + 1) % r.length]; if (Math.abs(b[0] - a[0]) * hoogte < 0.0005) continue; let q = [a, b, [b[0], b[1] - hoogte], [a[0], a[1] - hoogte]]; if (opp(q) < 0) q = q.reverse(); (Math.abs(b[0] - a[0]) * 0.9 + (b[1] - a[1]) * (b[0] > a[0] ? 1 : -1) > 0 ? L : D).push(q); }
  const S = 40; const groot = (l) => l.map((q) => q.map(([x, y]) => [x * S, y * S])); const klein = (l) => l.map((q) => q.map(([x, y]) => [x / S, y / S])); const lu = L.length ? buffer(unie(groot(L)), 0.6) : []; const du = D.length ? verschil(buffer(unie(groot(D)), 0.6), lu) : [];
  if (lu.length) uit.push({ d: klein(lu).map((r) => padRecht(r, true)).join(''), vul: donkerder(dak, 0.12) }); if (du.length) uit.push({ d: klein(du).map((r) => padRecht(r, true)).join(''), vul: donkerder(dak, 0.22) });
  uit.push({ d: ringen.map((r) => padRecht(r.map(([x, y]) => [x, y - hoogte]), true)).join(''), vul: dak, lijn: dak, dikte: 0.08, even: true }); return uit;
}
const BOOM = [[[0, -8.4], [1.7, -7.6, 2.5, -5, 2.4, -3.6], [2.3, -2.1, 1.2, -1.5, 0, -1.5], [-1.2, -1.5, -2.3, -2.1, -2.4, -3.6], [-2.5, -5, -1.7, -7.6, 0, -8.4]], [[0, -8.4], [1.7, -7.6, 2.5, -5, 2.4, -3.6], [2.3, -2.1, 1.2, -1.5, 0, -1.5], [0.5, -3.4, 0.7, -5.9, 0, -8.4]]];
const boomPad = (p, x, y, s) => p.map((q, i) => (i ? 'C' : 'M') + q.map((v, k) => g2((k % 2 ? y : x) + v * s)).join(' ')).join('') + 'Z';
// Golvend waterpatroon: platte lenzen die per rij verspringen.
function golven(k, dekking) { const uit = []; const [a, b, c, d] = k; let rij = 0; const zaad = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); }; let D = ''; for (let y = b; y < d; y += 5.2, rij += 1) for (let x = a - 40 * zaad(rij + 3); x < c; ) { const l = 26 + 44 * zaad(rij * 7 + x); const h = 0.7 + 1.1 * zaad(x + rij * 13); const s = (zaad(x * 3 + rij) - 0.5) * 5; D += `M${g2(x)} ${g2(y)}C${g2(x + l * 0.3)} ${g2(y - h * 1.8 + s)} ${g2(x + l * 0.65)} ${g2(y + h - s)} ${g2(x + l)} ${g2(y + s * 0.2)}C${g2(x + l * 0.68)} ${g2(y + h * 2.4 - s)} ${g2(x + l * 0.3)} ${g2(y - h * 0.2 + s)} ${g2(x)} ${g2(y)}Z`; x += l * (0.72 + 0.4 * zaad(x + 5)); } uit.push({ d: D, vul: '#ffffff', dekking }); return uit; }

// Het parcours vloeiend in meter: gladgestreken, en lijnen die dicht naast elkaar lopen iets uit elkaar.
export function parcoursLijnen(items, inst, m) {
  const P = inst.parcours; const ids = new Set(P.items || []); let L = items.filter((it) => ids.has(it.id) && it.geometrie).flatMap((it) => { const g = it.geometrie; return (g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : g.type === 'Polygon' ? [g.coordinates[0]] : []).map((l) => l.map(m)); });
  if (L.length > 1) L = rijg(L, 3);
  return L.filter((l) => l.length > 1).map((l) => {
    const kop = Math.hypot(l[0][0] - l[l.length - 1][0], l[0][1] - l[l.length - 1][1]); const dicht = P.sluit === 'ja' || (P.sluit === 'auto' && kop < 12 && lengteVan(l) > 100); let q = dicht && kop < 0.01 ? l.slice(0, -1) : l; const echt = lengteVan(dicht ? [...q, q[0]] : q);
    if (P.omkeren) q = q.slice().reverse(); if (Number(P.glad) > 0) q = vlakAf(q, Number(P.glad), dicht, 1); if (Number(P.uiteen) > 0) q = ontspan(q, { min: Number(P.uiteen), dicht }); else q = herbemonster(dicht ? [...q, q[0]] : q, 3, dicht); return { l: q, dicht, lengte: echt };
  });
}

// Alles samen. ctx: { proj, og, bomen (gemeten, in meter), items, elementen (Map), iconen (Map), taal, voor: 'druk' | 'gsm' }
export function maakScene(inst, ctx) {
  const { proj, og: ogVol, items = [], elementen = new Map(), iconen = new Map(), voor = 'druk' } = ctx; const taal = ctx.taal || inst.taal || 'nl'; const K = kleurenVan(inst); const pal = paletVan(inst); const toon = inst.toon; const naar = proj.vanM; const m = proj.lokaal.m; const { b: B, h: H, afloop: A } = proj; const diepte = inst.diepte == null ? pal.diepte : Number(inst.diepte) || 0; const lagen = []; const kader = kaderVan([proj.kaderM]);
  const laag = (id, naam, vormen) => { if (vormen.length) lagen.push({ id, naam, vormen }); }; const vol = vakPad(-A, -A, B + 2 * A, H + 2 * A);
  const accent = pal.accent; const G = Number(inst.ondergrond?.glad ?? 1) > 0;
  // Op de gsm telt elke kilobyte: alles buiten de kaart valt weg.
  let og = ogVol; if (og && voor === 'gsm') { const vak = [[[kader[0] - 12, kader[1] - 12], [kader[2] + 12, kader[1] - 12], [kader[2] + 12, kader[3] + 12], [kader[0] - 12, kader[3] + 12]]]; og = { ...og }; for (const n of ['zee', 'nat', 'zand', 'groen', 'piste', 'water', 'wegen', 'bedding']) og[n] = doorsnede(og[n], vak); }
  // Ondergrond
  const ond = [{ d: vol, vul: K.land }]; const zeePad = og?.zee?.length ? vlakPad(og.zee, naar, G) : '';
  if (og) {
    if (toon.strand && og.zand.length) ond.push({ d: vlakPad(og.zand, naar, G), vul: K.strand });
    if (toon.strand && og.nat.length) ond.push({ d: vlakPad(og.nat, naar, G), vul: K.nat });
    if (toon.zee && zeePad) { const br = Number(inst.ondergrond?.natBreedte ?? 16); if (br > 0) ond.push({ d: vlakPad(buffer(og.zee, br), naar, false), vul: K.kust }); ond.push({ d: zeePad, vul: K.zee }); if (inst.golven) ond.push({ klip: zeePad, vormen: golven([-A, -A, B + A, H + A], Number(inst.golvenKracht) || 0.16) }); }
  }
  laag('ondergrond', 'Ondergrond', ond);
  if (og) {
    const gr = []; if (toon.groen && og.groen.length) gr.push({ d: vlakPad(og.groen, naar, G), vul: K.groen }); if (toon.piste && og.piste.length) gr.push({ d: vlakPad(og.piste, naar, G), vul: K.piste }); if (toon.water && og.water.length) gr.push({ d: vlakPad(og.water, naar, G), vul: K.water }); laag('groen', 'Groen en water', gr);
    if (toon.wegen && og.wegen.length) laag('wegen', 'Wegen', [{ d: vlakPad(og.wegen, naar, G), vul: K.weg, lijn: K.wegrand, dikte: 0.22 }]);
    if (toon.spoor && (og.spoor.length || og.trein?.length)) { const s = []; if (og.bedding.length) s.push({ d: vlakPad(og.bedding, naar), vul: meng(K.land, K.spoor, 0.16) }); for (const [L, kl, w] of [[og.spoor, K.spoor, 1.5], [og.trein || [], donkerder(K.spoor, 0.7), 1.9]]) if (L.length) { const d = L.map((l) => padRecht(l.map(naar), false)).join(''); s.push({ d, lijn: kl, dikte: w }, { d, lijn: K.weg, dikte: w * 0.57, streep: [w * 1.47, w * 1.47] }); } laag('spoor', 'Tram en spoor', s); }
  }
  // Gebouwen, van achter naar voor
  const parc = inst.parcours.aan ? parcoursLijnen(items, inst, m) : []; const herken = (inst.herkenning || []).map((x) => ({ ...x, p: m(x.ll) })); const hoogteMm = (h, f = 1) => Math.min(9, h * proj.k * 0.31 * diepte * f);
  if (og && toon.gebouwen) {
    const V = []; const M = []; for (const g of og.gebouwen) { const k = kaderVan(g.r); if (k[2] < kader[0] || k[0] > kader[2] || k[3] < kader[1] || k[1] > kader[3]) continue; const h = herken.find((x) => inVlak(x.p, g.r)); const r = g.r.map((q) => q.map(naar)); const o = kaderVan(r)[3]; (h ? M : V).push({ o, v: blok(r, h ? (diepte ? Math.max(0.6, hoogteMm(h.hoogte || g.h)) : 0) : (diepte ? Math.max(0.35, Math.min(3.2, hoogteMm(g.h, 0.75))) : 0), h ? h.kleur || K.herkenning : K.gebouw) }); }
    const plat = (l) => l.sort((x, y) => x.o - y.o).flatMap((x) => x.v); laag('gebouwen', 'Gebouwen', plat(V)); ctx._herken = plat(M);
  }
  // Regels: tenten en vlakken onder het parcours, iconen erboven
  const lijnMm = parc.map((q) => { const P = q.l.map(naar); return q.dicht ? [...P, P[0]] : P; }); const dikte = Number(inst.parcours.dikte) || 2.1; const maat = Number(inst.iconen.maat) || 8; const tenten = []; const vlakken = []; const plekken = []; const legende = []; const zoneVlak = []; const zoneNaam = []; const getekend = new Set();
  const naast = (p) => lijnMm.reduce((t, l) => { const q = dichtsteOp(l, p); return q && (!t || q.d < t.d) ? { ...q, l } : t; }, null);
  // Een structuur met hoogte. Tenten krijgen de vorm uit de tentbouwer, de rest een blok.
  const bouw = (it, ringen, kleur, { hoogte = 3, echt = true, doek = false, maal = 1.6, minst = 0.5 } = {}) => {
    const el = elementen.get?.(it.element_id); const tv = diepte && echt && heeftTentvorm(it, el) ? tentVormen(it, el, { naar: (c) => naar(m(c)), k: proj.k, op: proj.k * 0.31 * diepte * maal, kleur: doek ? null : kleur }) : null; if (tv) { tenten.push(tv); return; }
    let R = ringen.map((q) => q.slice(0, -1).map(m).map(naar)); R = R.map((q, i) => ((opp(q) > 0) === (i === 0) ? q : q.slice().reverse())); tenten.push({ o: kaderVan(R)[3], v: blok(R, diepte ? Math.max(minst, hoogteMm(hoogte)) : 0, kleur) }); if (!diepte) tenten.push({ o: 1e6, v: [{ d: R.map((q) => padRecht(q, true)).join(''), lijn: donkerder(kleur, 0.35), dikte: 0.2 }] });
  };
  for (const regel of inst.regels) {
    if (!regel.aan) continue; let L = itemsVanRegel(regel, items); if (!L.length) continue; const naam = tekstIn(regel.naam, taal);
    if (regel.vorm === 'vlak' || regel.vorm === 'lijn' || regel.vorm === 'blok') {
      const draden = []; const kringen = []; // Wat buiten het blad valt, tekenen we niet en komt ook niet in de legende.
      L = L.filter((it) => { const raak = (P) => { const k = kaderVan([P]); return k[2] > -A && k[3] > -A && k[0] < B + A && k[1] < H + A; }; const g = it.geometrie; if (!/Line/.test(g.type)) return raak(punten(g).map((c) => naar(m(c)))); return (g.type === 'LineString' ? [g.coordinates] : g.coordinates).some((l) => { const P = l.map((c) => naar(m(c))); return P.some((_, i) => i && raak([P[i - 1], P[i]])); }); }); if (!L.length) continue;
      for (const it of L) { const g = it.geometrie; const ringen = g.type === 'Polygon' ? g.coordinates : g.type === 'MultiPolygon' ? g.coordinates.flat() : null; const lijnen = g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : ringen;
        if (regel.vorm === 'blok' && ringen) bouw(it, ringen, regel.vlakKleur, { hoogte: Number(regel.hoogte) || 5, echt: regel.tentvorm !== false, doek: !!regel.doekkleur, maal: Number(regel.tenthoogte) || 1.6 });
        else if (ringen && regel.vorm === 'vlak') vlakken.push(...vlakVormen(ringen.map((q) => q.slice(0, -1).map(m).map(naar)), { stijl: regel.vlakStijl, vul: regel.vlakKleur, arceer: regel.arceerKleur, dekking: Number(regel.dekking), lijn: regel.lijnKleur, lijnStijl: stijlVan(regel), dikte: Number(regel.lijnDikte) }));
        else if (lijnen) (ringen ? kringen : draden).push(...lijnen.map((q) => (ringen ? q.slice(0, -1) : q).map(m))); getekend.add(it.id); }
      // Hekken die op elkaar aansluiten, worden één lijn: zo loopt het patroon mooi door.
      if (draden.length) vlakken.push(...lijnVormen(rijg(draden, 0.8).map((l) => l.map(naar)), { stijl: stijlVan(regel), kleur: regel.lijnKleur, dikte: Number(regel.lijnDikte), donker: K.tekst })); if (kringen.length) vlakken.push(...lijnVormen(kringen.map((l) => l.map(naar)), { stijl: stijlVan(regel), kleur: regel.lijnKleur, dikte: Number(regel.lijnDikte), donker: K.tekst, dicht: true }));
    }
    if (regel.vorm === 'icoon' || (regel.metIcoon && regel.vorm !== 'lijn') || (regel.metIcoon && regel.vorm === 'lijn')) {
      // Dicht bij elkaar: één icoon in de plaats van een kluwen.
      let P = L.map((it) => ({ it, ids: [it.id], p: middenVan(it) })).filter((x) => x.p).map((x) => ({ ...x, m: m(x.p) })).sort((a, b) => (a.it.id < b.it.id ? -1 : 1));
      if (Number(regel.samen) > 0) { const uit = []; for (const x of P) { const y = uit.find((q) => Math.hypot(q.m[0] - x.m[0], q.m[1] - x.m[1]) < Number(regel.samen)); if (y) y.ids.push(x.it.id); else uit.push(x); } P = uit; }
      for (const x of P) { const a = naar(x.m); if (a[0] < -A || a[1] < -A || a[0] > B + A || a[1] > H + A) continue; const s = `${regel.id}:${x.it.id}`; plekken.push({ sleutel: s, regel, item: x.it, ids: x.ids, ax: a[0], ay: a[1], x: a[0], y: a[1], icoon: regel.icoon, kleur: regel.kleur, teken: regel.teken, label: regel.labels ? tekstIn(regel.namen?.[x.it.id], taal) || itemNaam(x.it, elementen.get(x.it.element_id)) : '', labelKleur: regel.labelKleur, naast: regel.plaatsing === 'naast', vast: false }); }
    }
    const metPlek = regel.vorm === 'icoon' || regel.metIcoon; if (regel.legende && naam && (!metPlek || plekken.some((p) => p.regel === regel)) && !legende.some((q) => q.naam === naam && q.icoon === (regel.vorm === 'icoon' || regel.metIcoon ? regel.icoon : null))) legende.push({ id: regel.id, naam, icoon: regel.vorm === 'icoon' || regel.metIcoon ? regel.icoon : null, kleur: regel.vorm === 'icoon' || regel.metIcoon ? regel.kleur : regel.vorm === 'lijn' || (regel.vorm === 'vlak' && regel.vlakStijl === 'rand') ? regel.lijnKleur : regel.vlakKleur, teken: regel.teken, vorm: regel.vorm === 'vlak' && regel.vlakStijl === 'rand' ? 'lijn' : regel.vorm, rand: regel.vorm === 'blok' ? donkerder(regel.vlakKleur, 0.35) : regel.lijnKleur, streep: regel.streep, dekking: Number(regel.dekking), stijl: stijlVan(regel), vlakStijl: regel.vlakStijl, arceer: regel.arceerKleur });
  }
  // Zones, met de structuren uit het plan die erin staan
  for (const z of inst.zones || []) {
    if (z.aan === false || z.ring.length < 3 || (voor === 'gsm' && z.digitaal === false)) continue; const ringM = z.ring.map(m); const r = ringM.map(naar); const k = kaderVan([r]); if (k[2] < -A || k[3] < -A || k[0] > B + A || k[1] > H + A) continue; const nm = tekstIn(z.naam, taal);
    zoneVlak.push(...vlakVormen([r], { stijl: z.vlakStijl, vul: z.vul, arceer: z.arceerKleur, dekking: Number(z.dekking), lijn: z.lijn, lijnStijl: z.lijnStijl, dikte: Number(z.dikte) }));
    if (z.structuren) { const groot = Math.abs(opp(ringM)) * 0.6; const weg = new Set(z.zonder || []); for (const it of items) { const g = it.geometrie; if (!g || g.type !== 'Polygon' || it.verborgen || it.velden?.binnen || getekend.has(it.id) || weg.has(it.id)) continue; const q = g.coordinates[0].slice(0, -1).map(m); const o = Math.abs(opp(q)); if (q.length < 3 || o < (Number(z.structuurMin) || 0) || o > groot) continue; const c = [q.reduce((t, p) => t + p[0], 0) / q.length, q.reduce((t, p) => t + p[1], 0) / q.length]; if (!inVlak(c, [ringM])) continue; getekend.add(it.id); bouw(it, [g.coordinates[0]], z.structuurKleur, { hoogte: Number(z.structuurHoogte) || 3, echt: z.tentvorm !== false, minst: 0.3 }); const el = String(it.naam || '').trim(); if (z.structuurNamen && el) zoneNaam.push({ sleutel: `s:${it.id}`, t: el, p: naar(c), gr: 2, zone: z }); } }
    if (z.label && nm) zoneNaam.push({ sleutel: `z:${z.id}`, t: nm, p: [(k[0] + k[2]) / 2, (k[1] + k[3]) / 2], gr: Number(z.labelGrootte) || 3.4, vet: 700, zone: z });
    if (z.legende && nm && !legende.some((q) => q.naam === nm)) legende.push({ id: `zone:${z.id}`, naam: nm, icoon: null, vorm: z.vlakStijl === 'rand' ? 'lijn' : 'vlak', kleur: z.vlakStijl === 'rand' ? z.lijn : z.vul, rand: z.lijn, dekking: Number(z.dekking), stijl: z.lijnStijl, vlakStijl: z.vlakStijl, arceer: z.arceerKleur });
  }
  const Wn = inst.wandel; const paden = ctx.wegen || []; const wandel = []; if (Wn?.aan && paden.length && voor !== 'gsm') { wandel.push(...lijnVormen(paden.map((w) => w.ll.map(proj.mm)), { stijl: Wn.stijl, kleur: Wn.kleur, dikte: Number(Wn.dikte) })); if (Wn.legende) legende.push({ id: 'wandel', naam: { nl: 'Wandelroute', fr: 'Chemin piéton', en: 'Walking route', de: 'Fußweg' }[taal] || 'Wandelroute', icoon: null, vorm: 'lijn', kleur: Wn.kleur, stijl: Wn.stijl }); }
  if (og && toon.haltes) for (const h of og.haltes) { const a = naar(h.p); if (a[0] < 4 || a[1] < 4 || a[0] > B - 4 || a[1] > H - 4) continue; plekken.push({ sleutel: `halte:${h.naam}`, ax: a[0], ay: a[1], x: a[0], y: a[1], icoon: iconen.has('flcs-72') ? 'flcs-72' : 'basis-tram', kleur: accent, teken: '#ffffff', label: '', naast: false, halte: true, naam: h.naam }); }
  for (const x of inst.los) if (x.soort === 'icoon' && x.aan !== false) { const a = proj.mm(x.ll); plekken.push({ sleutel: `los:${x.id}`, los: x, ax: a[0], ay: a[1], x: a[0], y: a[1], icoon: x.icoon, kleur: x.kleur, teken: x.teken || '#ffffff', label: tekstIn(x.label, taal), naast: x.plaatsing === 'naast', vast: false }); const n = tekstIn(x.naam, taal); if (n && x.legende !== false && !legende.some((q) => q.naam === n)) legende.push({ id: `los:${x.id}`, naam: n, icoon: x.icoon, kleur: x.kleur, teken: x.teken || '#ffffff', vorm: 'icoon' }); }
  schik(plekken, lijnMm, { maat, dikte, inst, naast, B, H });
  // Bomen
  if (toon.bomen) { const v = bomenVoor(inst, ctx, { m, og, parc, kader }).map((t) => { const p = naar(t); return [p[0], p[1], t[2] * proj.k * 2.29 * (Number(inst.bomen.grootte) || 1)]; }).filter((t) => !plekken.some((q) => Math.hypot(q.x - t[0], q.y - (t[1] - 3 * t[2])) < maat / 2 + 1.6 * t[2])).sort((a, b) => a[1] - b[1]); const uit = []; for (const [x, y, s] of v) { uit.push({ d: cirkelPad(x + 0.9 * s, y + 0.1 * s, 2 * s, 0.6 * s), vul: '#000000', dekking: 0.14 }, { d: vakPad(x - 0.42 * s, y - 2 * s, 0.84 * s, 2.1 * s), vul: '#a98656' }, { d: boomPad(BOOM[0], x, y, s), vul: K.boom }, { d: boomPad(BOOM[1], x, y, s), vul: donkerder(K.boom, 0.28) }); } laag('bomen', 'Bomen', uit); }
  if (ctx._herken?.length) laag('herkenning', 'Herkenningspunten', ctx._herken); delete ctx._herken;
  laag('zones', 'Zones', zoneVlak); laag('vlakken', 'Vlakken en lijnen', vlakken); laag('wandel', 'Wandelroutes', wandel);
  // Parcours
  if (parc.length) {
    const d = parc.map((q) => padVloeiend(q.l.map(naar), q.dicht)).join(''); const v = []; const rand = Number(inst.parcours.rand) || 0; if (rand > 0) v.push({ d, lijn: inst.parcours.randKleur, dikte: dikte + 2 * rand, kap: 'round' }); v.push({ d, lijn: inst.parcours.kleur || pal.parcours, dikte, kap: 'round' });
    if (inst.parcours.pijlen) for (const l of lijnMm) { const T = lengteVan(l); const stap = Math.max(8, (Number(inst.parcours.pijlAfstand) || 62) * proj.k); const n = Math.floor(T / stap); const kant = (s) => { const a = langs(l, Math.max(0, Math.min(T, s))).p; const b = langs(l, Math.max(0, Math.min(T, s + 0.9))).p; return Math.atan2(b[1] - a[1], b[0] - a[0]); }; const f = (dikte / 2.1) * (Number(inst.parcours.pijlGrootte) || 1);
      for (let i = 0; i < n; i++) { const s0 = ((i + 0.5) * T) / n; let best = null; for (let j = -9; j <= 9; j++) { const s = s0 + j * 1.2; if (s < 4 || s > T - 4) continue; const p = langs(l, s).p; if (plekken.some((q) => q.naast && Math.hypot(q.ax - p[0], q.ay - p[1]) < 3.2)) continue; const dr = Math.abs((((kant(s - 4) - kant(s + 4)) * 180) / Math.PI + 540) % 360 - 180) + Math.abs(j) * 0.6; if (!best || dr < best.dr) best = { dr, p, h: kant(s - 0.4) }; } if (!best) continue; const c = Math.cos(best.h) * f; const q = Math.sin(best.h) * f; const P = ([x, y]) => `${g2(best.p[0] + x * c - y * q)} ${g2(best.p[1] + x * q + y * c)}`; v.push({ d: `M${P([-0.8, -0.66])}L${P([0.3, 0])}L${P([-0.8, 0.66])}`, lijn: inst.parcours.pijlKleur, dikte: 0.46 * f, kap: 'round' }); } }
    laag('parcours', 'Parcours', v);
  }
  if (tenten.length) laag('tenten', 'Tenten en constructies', tenten.sort((a, b) => a.o - b.o).flatMap((t) => t.v));
  // Iconen met hun wijzerlijntje, daarna de labels
  const lijnKl = inst.iconen.lijnKleur || accent; const lw = Number(inst.iconen.lijn) || 0; const ic = []; const lb = [];
  if (voor !== 'gsm') {
    if (lw > 0) for (const p of plekken) { const af = Math.hypot(p.x - p.ax, p.y - p.ay); if (af < maat * 0.62 || p.geenLijn) continue; const d = `M${g2(p.ax)} ${g2(p.ay)}L${g2(p.x)} ${g2(p.y)}`; ic.push({ d, lijn: K.halo, dikte: lw + 0.8 }, { d, lijn: lijnKl, dikte: lw }, { d: cirkelPad(p.ax, p.ay, lw * 2.65), vul: K.halo, lijn: lijnKl, dikte: lw }); }
    for (const p of plekken) ic.push(...icoonVormen(iconen.get(p.icoon)?.vormen, p.x, p.y, maat, { kleur: p.kleur, teken: p.teken, achter: inst.iconen.vorm, ring: Number(inst.iconen.ring) || 0, ringKleur: inst.iconen.ringKleur }));
    for (const p of plekken) if (p.label) { const s = inst.schuif[`l:${p.sleutel}`] || [0, 0]; const gr = Number(inst.iconen.label) || 3.5; p.lx = p.x + s[0]; p.ly = p.y + maat / 2 + gr * 0.85 + s[1]; const t = tekstPad(p.label, p.lx, p.ly, { grootte: gr, gewicht: Number(inst.iconen.labelGewicht) || 700 }); p.lb = t.b; p.lh = t.h; lb.push(...metHalo(t.d, p.labelKleur || K.tekst, K.halo, gr * 0.28)); }
  }
  const zoneNamen = zoneNaam.map((q) => { const s = inst.schuif[q.sleutel] || [0, 0]; let [x, y] = q.p; const t0 = tekstPad(q.t, 0, 0, { grootte: q.gr, gewicht: q.vet || 600 }); if (q.vet) { const vrij = (a, b) => plekken.reduce((n, p) => n + (Math.abs(p.x - a) < t0.b / 2 + maat / 2 && Math.abs(p.y - b) < t0.h / 2 + maat / 2 ? 1 : 0), 0); let best = vrij(x, y); for (const [dx, dy] of best ? ZOEKPLEK : []) { const n = vrij(q.p[0] + dx, q.p[1] + dy); if (n < best) { best = n; x = q.p[0] + dx; y = q.p[1] + dy; if (!n) break; } } } x += s[0]; y += s[1]; const t = tekstPad(q.t, x, y, { grootte: q.gr, gewicht: q.vet || 600 }); lb.push(...metHalo(t.d, K.tekst, K.halo, q.gr * 0.28)); return { ...q, x, y, b: t.b, h: t.h }; });
  const straten = og && toon.straten ? straatnamen(inst, og, { proj, K, plekken, lijnMm }) : []; laag('straten', 'Straatnamen', straten.flatMap((s) => s.vormen)); laag('iconen', 'Iconen', ic);
  const teksten = []; for (const x of inst.los) if (x.soort === 'tekst' && x.aan !== false) { const a = proj.mm(x.ll); const t = tekstPad(tekstIn(x.tekst, taal), a[0], a[1], { grootte: Number(x.grootte) || 4, gewicht: Number(x.gewicht) || 600, cursief: !!x.cursief, familie: x.familie || 'montserrat', hoek: Number(x.hoek) || 0, spatie: Number(x.spatie) || 0 }); teksten.push({ x: a[0], y: a[1], b: t.b, h: t.h, los: x }); lb.push(...(x.halo === false || (x.kleur && licht(x.kleur) > 0.85 && licht(K.halo) > 0.85) ? [{ d: t.d, vul: x.kleur || K.tekst }] : metHalo(t.d, x.kleur || K.tekst, x.haloKleur || K.halo, (Number(x.grootte) || 4) * 0.28))); }
  laag('labels', 'Labels', lb);
  const vakken = voor === 'gsm' ? {} : kaderstukken(inst, { proj, K, accent, legende, iconen, parc, pal, taal, og, laag });
  return { b: B, h: H, afloop: A, lagen, plekken, straten, teksten, zoneNamen, vakken, legende, lengte: parc.reduce((s, q) => s + q.lengte, 0), parcoursMm: lijnMm };
}
const LEGENDEDIKTE = { palen: 0.4, kruis: 0.35, dwars: 0.4, schuin: 0.4, stippen: 1.1, planken: 2.4, band: 2, dubbel: 2, pijlen: 1.6, spoor: 1.6, lint: 1.2, blokjes: 0.9 };
const ZOEKPLEK = [4, 7, 10, 14, 18].flatMap((d) => [[0, -d], [0, d], [-d, 0], [d, 0], [-d, -d], [d, -d], [-d, d], [d, d]]);
const stijlVan = (r) => r.lijnStijl || (r.streep ? 'streep' : 'vol');
const metHalo = (d, kleur, halo, dikte) => [{ d, vul: halo, lijn: halo, dikte, kap: 'round' }, { d, vul: kleur }];

// Iconen schikken: uit elkaar, vrij van het parcours, en bij 'naast' op de vrijste kant met een wijzerlijntje. Wat met de hand verschoven is, blijft staan.
function schik(P, lijnen, { maat, dikte, inst, naast, B, H }) {
  const af = Number(inst.iconen.afstand) || 13; const tussen = Number(inst.iconen.uiteen) || 0;
  for (const p of P) { const s = inst.schuif[p.sleutel]; if (s) { p.x = p.ax + s[0]; p.y = p.ay + s[1]; p.vast = true; } }
  const kost = (p, x, y) => { let k = x < maat || y < maat || x > B - maat || y > H - maat ? 60 : 0; for (const l of lijnen) { const d = dichtsteOp(l, [x, y]).d; if (d < maat / 2 + dikte / 2 + 1.5) k += (maat - d) * 3; } for (const q of P) { if (q === p) continue; const d = Math.hypot(q.x - x, q.y - y); if (d < maat + tussen) k += (maat + tussen - d) * 4; if (q.naast && (q.x !== q.ax || q.y !== q.ay)) { const c = dichtsteOp([[q.ax, q.ay], [q.x, q.y]], [x, y]).d; if (c < maat / 2 + 1) k += 14; } } return k; };
  for (const p of P) if (p.naast) { const n = naast([p.ax, p.ay]); if (n && n.d < 25) { p.ax = n.p[0]; p.ay = n.p[1]; } if (p.vast) { const s = inst.schuif[p.sleutel]; p.x = p.ax + s[0]; p.y = p.ay + s[1]; continue; } let best = null; for (const f of [1, 1.25, 1.55]) for (let i = 0; i < 16; i++) { const h = (i * Math.PI) / 8; const x = p.ax + Math.cos(h) * af * f; const y = p.ay + Math.sin(h) * af * f; const k = kost(p, x, y) + f * 3; if (!best || k < best.k - 1e-6) best = { k, x, y }; } p.x = best.x; p.y = best.y; }
  const mn = maat / 2 + dikte / 2 + 1.8;
  for (let r = 0; r < 160; r++) { let bewoog = false; for (const a of P) { if (a.vast || a.naast) continue; for (const l of lijnen) { const n = dichtsteOp(l, [a.x, a.y]); if (n.d < mn) { const d = n.d || 0.1; const ux = n.d ? (a.x - n.p[0]) / d : 0; const uy = n.d ? (a.y - n.p[1]) / d : 1; a.x += ux * (mn - n.d) * 0.5; a.y += uy * (mn - n.d) * 0.5; if (mn - n.d > 0.05) bewoog = true; } } for (const c of P) { if (c === a) continue; let dx = a.x - c.x; let dy = a.y - c.y; let d = Math.hypot(dx, dy); if (d < 1e-6) { dx = a.sleutel < c.sleutel ? 1 : -1; dy = 0.3; d = 1; } if (d < maat + tussen) { const v = (maat + tussen - d) * 0.5; a.x += (dx / d) * v; a.y += (dy / d) * v; if (v > 0.03) bewoog = true; } } } if (!bewoog) break; }
}
// Bomen enkel in aangeduide zones: gemeten uit het hoogtemodel, of gelijkmatig gevuld. Plus losse bomen.
export function bomenVoor(inst, ctx, { m, og, parc, kader }) {
  const Z = inst.bomen.zones || []; const los = inst.bomen.los || []; if (!Z.length && !los.length) return []; const weg = new Set(inst.bomen.weg || []); const uit = []; const lijnen = parc.map((q) => (q.dicht ? [...q.l, q.l[0]] : q.l)); const vrij = (p, r) => p[0] > kader[0] && p[0] < kader[2] && p[1] > kader[1] && p[1] < kader[3] && !lijnen.some((l) => dichtsteOp(l, p).d < 6 + r) && !(og && (inVlak(p, og.wegen) || inVlak(p, og.water) || inVlak(p, og.zee) || (og.piste.length && inVlak(p, og.piste)))) && !og?.gebouwen.some((g) => inVlak(p, g.r));
  for (const z of Z) { const ring = z.ring.map(m); if (ring.length < 3) continue; const f = Number(z.grootte) || 1; const tus = Math.max(3, Number(z.afstand) || 10); const k = kaderVan([ring]);
    if (z.wijze === 'gemeten' && ctx.bomen) { for (const t of ctx.bomen) { if (!inVlak(t, [ring]) || !vrij(t, 2)) continue; if (uit.some((u) => (u[0] - t[0]) ** 2 + (u[1] - t[1]) ** 2 < tus * tus)) continue; uit.push([t[0], t[1], Math.max(0.55, Math.min(1.15, 0.45 + t[2] / 20)) * 0.92 * f, `${z.id}:${Math.round(t[0])}:${Math.round(t[1])}`]); } }
    else { let rij = 0; for (let y = k[1] + tus * 0.4; y < k[3]; y += tus * 0.86, rij += 1) for (let x = k[0] + (rij % 2 ? tus * 0.5 : 0); x < k[2]; x += tus) { const s = Math.sin((x * 12.9898 + y * 78.233) * 0.7) * 43758.5453; const r = s - Math.floor(s); const p = [x + (r - 0.5) * tus * 0.55, y + (((r * 7) % 1) - 0.5) * tus * 0.55]; if (inVlak(p, [ring]) && vrij(p, 2)) uit.push([p[0], p[1], (0.75 + r * 0.35) * f, `${z.id}:${rij}:${Math.round((x - k[0]) / tus * 2)}`]); } } }
  for (const l of los) uit.push([...m(l.ll), Number(l.grootte) || 1, `los:${l.id}`]); return uit.filter((t) => !weg.has(t[3]));
}
// Straatnamen op het langste rechte stuk, leesbaar gedraaid. Automatisch de langste straten; per straat aan, uit of verschoven.
function straatnamen(inst, og, { proj, K, plekken, lijnMm }) {
  const S = inst.straten; const gr = Number(S.grootte) || 2.8; const vak = [6, 6, proj.b - 6, proj.h - 6]; const uit = []; const kand = og.straten.map((s) => { const L = s.lijnen.flatMap((l) => knipLijn(l.map(proj.vanM), vak)); const l = L.sort((a, b) => lengteVan(b) - lengteVan(a))[0]; return l ? { naam: s.naam, l, T: lengteVan(l) } : null; }).filter(Boolean).sort((a, b) => b.T - a.T);
  let n = 0; for (const s of kand) {
    const k = S.keuze?.[s.naam] || {}; const br = tekstPad(s.naam, 0, 0, { grootte: gr, gewicht: Number(S.gewicht) || 400, familie: S.familie }).b; if (k.aan === false) continue; if (k.aan !== true && (n >= Number(S.auto) || s.T < br * 1.15)) continue;
    let best = null; const F = k.f != null ? [k.f] : [0.5, 0.35, 0.65, 0.2, 0.8, 0.12, 0.88]; for (const f of F) { const c = langs(s.l, s.T * f); const a = langs(s.l, Math.max(0, s.T * f - br / 2)).p; const b = langs(s.l, Math.min(s.T, s.T * f + br / 2)).p; const recht = Math.hypot(b[0] - a[0], b[1] - a[1]); let kost = Math.max(0, br * 0.97 - recht) * 6; for (const p of plekken) if (dichtsteOp([a, b], [p.x, p.y]).d < 5.5) kost += 25; for (const l of lijnMm) for (const q of [a, c.p, b]) if (dichtsteOp(l, q).d < 3) kost += 12; for (const u of uit) if (Math.hypot(u.x - c.p[0], u.y - c.p[1]) < (u.b + br) / 2 * 0.8) kost += 30; if (!best || kost < best.kost - 0.01) best = { kost, p: c.p, a, b }; }
    if (k.aan !== true && best.kost > 24) continue; let h = (Math.atan2(best.b[1] - best.a[1], best.b[0] - best.a[0]) * 180) / Math.PI; if (h > 90) h -= 180; if (h < -90) h += 180; const x = best.p[0] + (k.dx || 0); const y = best.p[1] + (k.dy || 0); const t = tekstPad(s.naam, x, y, { grootte: gr, gewicht: Number(S.gewicht) || 400, familie: S.familie, hoek: h }); uit.push({ naam: s.naam, x, y, b: t.b, hoek: h, vormen: metHalo(t.d, K.straat, K.halo, gr * 0.3) }); n += 1;
  }
  return uit;
}
// Legende, titelvak, noordpijl, schaalbalk en bronvermelding.
function kaderstukken(inst, { proj, K, accent, legende, iconen, parc, pal, taal, og, laag }) {
  const { b: B, h: H } = proj; const uit = {}; const L = inst.legende;
  if (L.aan) {
    let rijen = legende.slice(); if (L.parcours && parc.length) rijen.unshift({ id: 'parcours', naam: { nl: 'Parcours', fr: 'Parcours', en: 'Course', de: 'Strecke' }[taal] || 'Parcours', vorm: 'lijn', kleur: inst.parcours.kleur || pal.parcours, rand: inst.parcours.kleur || pal.parcours }); const o = new Map((L.volgorde || []).map((id, i) => [id, i])); rijen = rijen.map((r, i) => ({ r, i })).sort((a, b) => (o.has(a.r.id) ? o.get(a.r.id) : 1000 + a.i) - (o.has(b.r.id) ? o.get(b.r.id) : 1000 + b.i)).map((x) => x.r);
    if (rijen.length) {
      const kol = Math.max(1, Math.round(Number(L.kolommen) || 1)); const n = Math.ceil(rijen.length / kol); const rh = Number(L.regel) || 7.65; const kop = L.titel ? rh * 1.25 : 0; const icM = Number(L.icoon) || 5.7; // Een lange naam maakt zijn kolom breder, zodat er niets uit het vak loopt.
      const br = Array.from({ length: kol }, (_, k) => Math.max((Number(L.b) || 51) / kol, ...rijen.slice(k * n, (k + 1) * n).map((r) => 7.5 + icM / 2 + 3.2 + tekstPad(r.naam, 0, 0, { grootte: Number(L.tekst) || 3.7, gewicht: 600, anker: 'start' }).b + 4))); const b = br.reduce((t, q) => t + q, 0); const bx = br.map((_, k) => br.slice(0, k).reduce((t, q) => t + q, 0)); const h = n * rh + 7.2 + kop; const x = L.x ?? B - b - 14; const y = L.y ?? H - h - 14; const v = [{ d: vakPad(x, y, b, h, Number(L.hoek) || 0), vul: L.vlak, dekking: Number(L.dekking), ...(Number(L.rand) > 0 ? { lijn: L.randKleur, dikte: Number(L.rand) } : {}) }]; const tekstKl = licht(L.vlak) < 0.45 ? '#ffffff' : '#211e2e'; if (L.titel) v.push({ d: tekstPad(tekstIn(L.titel, taal), x + 4.6, y + 3.6 + rh * 0.55, { grootte: Number(L.tekst) * 1.25, gewicht: 700, anker: 'start' }).d, vul: tekstKl });
      rijen.forEach((r, i) => { const cx = x + 7.5 + bx[Math.floor(i / n)]; const cy = y + 3.6 + kop + rh * (0.5 + (i % n)); const m = Number(L.icoon) || 5.7; if (r.icoon) v.push(...icoonVormen(iconen.get(r.icoon)?.vormen, cx, cy, m, { kleur: r.kleur, teken: r.teken, achter: inst.iconen.vorm === 'druppel' ? 'rond' : inst.iconen.vorm, ring: 0 })); else if (r.vorm === 'lijn') v.push(...(r.id === 'parcours' ? [{ d: `M${g2(cx - m / 2)} ${g2(cy)}L${g2(cx + m / 2)} ${g2(cy)}`, lijn: r.kleur, dikte: 1.7, kap: 'round' }] : lijnVormen([[[cx - m * 0.62, cy], [cx + m * 0.62, cy]]], { stijl: r.stijl, kleur: r.kleur, dikte: LEGENDEDIKTE[r.stijl] || 0.8 }))); else v.push(...vlakVormen([[[cx - m / 2, cy - m / 2.6], [cx + m / 2, cy - m / 2.6], [cx + m / 2, cy + m / 2.6], [cx - m / 2, cy + m / 2.6]]], { stijl: r.vlakStijl, vul: r.kleur, arceer: r.arceer, tussen: 1.2, dekking: r.dekking ?? 1, lijn: r.rand || donkerder(r.kleur, 0.3), dikte: 0.25 })); v.push({ d: tekstPad(r.naam, cx + m / 2 + 3.2, cy, { grootte: Number(L.tekst) || 3.7, gewicht: 600, anker: 'start' }).d, vul: tekstKl }); });
      laag('legende', 'Legende', v); uit.legende = { x, y, b, h };
    }
  }
  const T = inst.titel; if (T.aan) { const gr = Number(T.grootte) || 12; const kl = T.kleur || accent; const v = []; let y = Number(T.y) + 7; const regels = []; const bov = tekstIn(T.boven, taal); const tit = tekstIn(T.tekst, taal); const ond = tekstIn(T.onder, taal); if (bov) { regels.push(tekstPad(bov, Number(T.x) + 6, y + 1.4, { grootte: 3.9, gewicht: 700, anker: 'start', spatie: 0.2 })); y += 6.4; } if (tit) { const t = tekstPad(tit, Number(T.x) + 6, y + gr * 0.4 * tit.split('\n').length, { grootte: gr, gewicht: 700, anker: 'start', familie: T.familie, regel: 1 }); regels.push(t); y += t.h * 0.86 + 2.4; } if (ond) { regels.push(tekstPad(ond, Number(T.x) + 6, y + 1.6, { grootte: 4, gewicht: 600, anker: 'start' })); y += 5; } const h = Math.max(12, y - Number(T.y) + 3.4); v.push({ d: vakPad(Number(T.x), Number(T.y), Number(T.b), h), vul: T.vlak, ...(Number(T.rand) > 0 ? { lijn: T.randKleur, dikte: Number(T.rand) } : {}) }); regels.forEach((r) => v.push({ d: r.d, vul: kl })); laag('titel', 'Titelvak', v); uit.titel = { x: Number(T.x), y: Number(T.y), b: Number(T.b), h }; }
  const k = []; const ks = K.tekst;
  if (inst.noord.aan) { const x = inst.noord.x ?? 20; const y = inst.noord.y ?? H - 24; const f = Number(inst.noord.maat) || 1; const c = Math.cos((-proj.hoek * Math.PI) / 180) * f; const s = Math.sin((-proj.hoek * Math.PI) / 180) * f; const P = ([a, q]) => [x + a * c - q * s, y + a * s + q * c]; k.push({ d: padRecht([[0, -6], [2.1, 3], [0, 1.7], [-2.1, 3]].map(P), true), vul: ks }, ...metHalo(tekstPad('N', ...P([0, 7]), { grootte: 3.2 * f, gewicht: 700 }).d, ks, K.halo, 0.7)); uit.noord = { x: x - 5 * f, y: y - 7 * f, b: 10 * f, h: 17 * f }; }
  if (inst.schaalbalk.aan) { const mt = Number(inst.schaalbalk.meter) || 100; const l = mt * proj.k; const x = inst.schaalbalk.x ?? 32; const y = inst.schaalbalk.y ?? H - 17; const d = `M${g2(x)} ${g2(y - 1.6)}L${g2(x)} ${g2(y)}L${g2(x + l)} ${g2(y)}L${g2(x + l)} ${g2(y - 1.6)}`; k.push({ d, lijn: K.halo, dikte: 1.3 }, { d, lijn: ks, dikte: 0.5 }, ...metHalo(tekstPad(`${mt} m`, x + l / 2, y - 2.9, { grootte: 3, gewicht: 600 }).d, ks, K.halo, 0.8)); uit.schaalbalk = { x: x - 1, y: y - 6, b: l + 2, h: 7.5 }; }
  if (inst.bron.aan) { const t = `${inst.bron.tekst ? `${inst.bron.tekst} · ` : ''}${{ nl: 'Kaart', fr: 'Carte', en: 'Map', de: 'Karte' }[taal] || 'Kaart'}: ${og?.bronnen || '© OpenStreetMap'}`; const p = tekstPad(t, 0, 0, { grootte: 1.9, gewicht: 500, anker: 'start' }); const x = inst.bron.x ?? 32; const y = inst.bron.y ?? H - 9; k.push(...metHalo(tekstPad(t, x, y, { grootte: 1.9, gewicht: 500, anker: 'start' }).d, K.straat, K.halo, 0.55)); uit.bron = { x: x - 1, y: y - 1.6, b: p.b + 2, h: 3.2 }; }
  laag('kader', 'Noordpijl, schaal en bron', k); return uit;
}
