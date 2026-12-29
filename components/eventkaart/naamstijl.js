// De naam bij een icoon: aan welke kant van het bolletje, en op één regel of twee. Per icoon in inst.naamplek[sleutel]:
// { kant: 'onder' | 'boven' | 'links' | 'rechts', breek: { auto: true, nl: 3 } }. breek.nl = na het hoeveelste woord in die taal.
export const KANTEN = [['onder', 'Onder'], ['boven', 'Boven'], ['links', 'Links'], ['rechts', 'Rechts']];
export const kantVan = (np) => (KANTEN.some(([k]) => k === np?.kant) ? np.kant : 'onder');
const woorden = (t) => String(t || '').trim().split(/\s+/).filter(Boolean);
// Zo gelijk mogelijk verdeeld, maar "Fan zone" en "by Leapmotor" blijven graag bij elkaar.
export function besteBreuk(t) { const w = woorden(t); let best = 0; let min = Infinity; for (let i = 1; i < w.length; i++) { const s = Math.max(w.slice(0, i).join(' ').length, w.slice(i).join(' ').length) - (/^(by|fan|fanzone|\()/i.test(w[i]) ? 5 : 0); if (s < min) { min = s; best = i; } } return best; }
export function breukVan(np, t, taal) { const b = np?.breek; const n = woorden(t).length; if (!b || n < 2) return 0; const i = Number(b[taal]); return i > 0 && i < n ? i : besteBreuk(t); }
export function metBreuk(np, t, taal) { const i = breukVan(np, t, taal); if (!i) return t; const w = woorden(t); return `${w.slice(0, i).join(' ')}\n${w.slice(i).join(' ')}`; }
export function breuken(t) { const w = woorden(t); return w.slice(1).map((_, i) => [String(i + 1), `${w.slice(0, i + 1).join(' ')} / ${w.slice(i + 1).join(' ')}`]); }
// Waar de tekst komt, tegenover het midden van het icoon. gr = lettergrootte, regels = 1 of 2.
export function naamAnker(kant, maat, gr, regels) { const extra = ((regels - 1) * gr * 1.18) / 2; return kant === 'boven' ? { dx: 0, dy: -(maat / 2 + gr * 0.85 + extra), anker: 'midden' } : kant === 'links' ? { dx: -(maat / 2 + gr * 0.75), dy: 0, anker: 'eind' } : kant === 'rechts' ? { dx: maat / 2 + gr * 0.75, dy: 0, anker: 'begin' } : { dx: 0, dy: maat / 2 + gr * 0.85 + extra, anker: 'midden' }; }
// Een andere kant of andere regels: wat je eerder versleepte, vervalt bij een andere kant.
export function zetNaam(inst, sleutels, v) { const np = { ...(inst.naamplek || {}) }; const schuif = { ...inst.schuif }; for (const s of sleutels) { np[s] = { ...(np[s] || {}), ...v }; if (v.kant) delete schuif[`l:${s}`]; } return { naamplek: np, schuif }; }
