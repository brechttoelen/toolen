// Naamplaatje: het teken en de naam samen in een balkje, in de plaats van een rond icoon.
import { tekstPad } from './lettertype';
import { icoonVormen } from './icoon';

const g = (n) => String(Math.round(n * 100) / 100);
export function balkPad(x, y, b, h, r) { const a = x - b / 2; const c = x + b / 2; const d = y - h / 2; const e = y + h / 2; const k = r * 0.4477; return `M${g(a + r)} ${g(d)}L${g(c - r)} ${g(d)}C${g(c - k)} ${g(d)} ${g(c)} ${g(d + k)} ${g(c)} ${g(d + r)}L${g(c)} ${g(e - r)}C${g(c)} ${g(e - k)} ${g(c - k)} ${g(e)} ${g(c - r)} ${g(e)}L${g(a + r)} ${g(e)}C${g(a + k)} ${g(e)} ${g(a)} ${g(e - k)} ${g(a)} ${g(e - r)}L${g(a)} ${g(d + r)}C${g(a)} ${g(d + k)} ${g(a + k)} ${g(d)} ${g(a + r)} ${g(d)}Z`; }
// gr = lettergrootte in mm. Alles schaalt mee met de letter.
export function plaatjeMaat(tekst, gr) { const n = String(tekst).split('\n').length; const t = tekstPad(tekst, 0, 0, { grootte: gr, gewicht: 700 }); return { b: t.b + gr * 3.1, h: gr * (2.1 + (n - 1) * 1.18), r: gr * 1.05, gr }; }
// p: { x, y, b, h, r, gr, tekst, kleur, teken, tekstkleur }
export function plaatjeVormen(p, vormen, { ring = 0, ringKleur = '#ffffff' } = {}) {
  const uit = []; if (ring > 0) uit.push({ d: balkPad(p.x, p.y, p.b + 2 * ring, p.h + 2 * ring, p.r + ring), vul: ringKleur }); uit.push({ d: balkPad(p.x, p.y, p.b, p.h, p.r), vul: p.kleur });
  uit.push(...icoonVormen(vormen, p.x - p.b / 2 + p.gr * 1.25, p.y, p.gr * 1.85, { kleur: p.teken, teken: p.teken, achter: 'geen', ring: 0, ringKleur: p.kleur }));
  uit.push({ d: tekstPad(p.tekst, p.x + p.gr * 0.72, p.y, { grootte: p.gr, gewicht: 700 }).d, vul: p.tekstkleur }); return uit;
}
// Ligt een punt op het icoon? Een plaatje is een rechthoek, de rest is rond.
export const opIcoon = (p, [x, y], maat, marge = 0) => (p.b ? Math.abs(x - p.x) <= p.b / 2 + marge && Math.abs(y - p.y) <= p.h / 2 + marge : Math.hypot(x - p.x, y - p.y) < (p.m || maat) / 2 + marge);
