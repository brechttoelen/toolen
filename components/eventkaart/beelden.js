// Meer beelden bij een plek: een fotoreeks en een draaibeeld (foto's rond het gebouw, die je met je vinger laat draaien).
export const MAX_FOTOS = 8; export const MIN_DRAAI = 12; export const MAX_DRAAI = 72;
const ID = /^[0-9a-f-]{36}$/;
const lijst = (l, max) => (Array.isArray(l) ? l : []).filter((x) => ID.test(x)).slice(0, max);
export const extraFotos = (e) => lijst(e?.fotos, MAX_FOTOS - 1).filter((x) => x !== e.foto);
export const draaiVan = (e) => { const l = lijst(e?.draai, MAX_DRAAI); return l.length >= MIN_DRAAI ? l : []; };
// Eén breed beeld van 360 graden, om binnen rond te kijken.
export const binnenVan = (e) => lijst([e?.binnen], 1)[0] || null;
// Bestanden op naam, zodat beeld 2 vóór beeld 10 komt.
export const opNaam = (l) => [...l].sort((a, b) => a.name.localeCompare(b.name, 'nl', { numeric: true }));
// Eerst een grof rondje, dan de beelden ertussen: zo kan je al draaien terwijl de rest nog laadt.
export function laadVolgorde(n) { const uit = []; const heb = new Set(); for (const stap of [6, 3, 1]) for (let i = 0; i < n; i += stap) if (!heb.has(i)) { heb.add(i); uit.push(i); } return uit; }
// Het dichtste beeld dat er al is, ook over de naad heen.
export function dichtsteBeeld(n, i, heb) { const w = ((Math.round(i) % n) + n) % n; for (let d = 0; d <= n / 2; d++) for (const k of [(w + d) % n, (w - d + n) % n]) if (heb(k)) return k; return -1; }
