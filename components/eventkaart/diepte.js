// Wie staat vooraan? Blokken en tenten van achter naar voor zetten. Op de onderste hoek sorteren volstaat niet: bij schuine
// buren steekt de achterste soms lager uit. Daarom vergelijken we twee vormen op een plek waar ze boven elkaar liggen.
import { opp } from './meetkunde';

// Van waar tot waar loopt een ring op deze x?
function opX(r, x) { let a = Infinity; let b = -Infinity; for (let i = 0; i < r.length; i++) { const p = r[i]; const q = r[(i + 1) % r.length]; if ((p[0] < x && q[0] < x) || (p[0] > x && q[0] > x)) continue; const y = p[0] === q[0] ? [p[1], q[1]] : [p[1] + ((q[1] - p[1]) * (x - p[0])) / (q[0] - p[0])]; for (const v of y) { a = Math.min(a, v); b = Math.max(b, v); } } return [a, b]; }
// l: { o, ring, v }. ring is de voet in mm op het blad, y naar onder.
export function vanAchterNaarVoor(l) {
  const L = l.slice().sort((a, b) => a.o - b.o).map((q) => ({ q, k: q.ring?.length > 2 ? [Math.min(...q.ring.map((p) => p[0])), Math.min(...q.ring.map((p) => p[1])), Math.max(...q.ring.map((p) => p[0])), Math.max(...q.ring.map((p) => p[1]))] : null, na: [], n: 0 }));
  for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
    const a = L[i].k; const b = L[j].k; if (!a || !b) continue; const x0 = Math.max(a[0], b[0]); const x1 = Math.min(a[2], b[2]); if (x1 - x0 < 0.02 || Math.max(a[1], b[1]) - Math.min(a[3], b[3]) > 14) continue;
    const x = (x0 + x1) / 2; const p = opX(L[i].q.ring, x); const q = opX(L[j].q.ring, x); const eerst = p[0] + p[1] <= q[0] + q[1]; (eerst ? L[i] : L[j]).na.push(eerst ? j : i); (eerst ? L[j] : L[i]).n += 1;
  }
  // Telkens de achterste nemen die niets meer voor zich heeft. Zit er een kring in (vormen door elkaar), dan beslist de onderste hoek.
  const uit = []; const klaar = new Array(L.length).fill(false); while (uit.length < L.length) { let i = L.findIndex((q, n) => !klaar[n] && q.n <= 0); if (i < 0) i = klaar.indexOf(false); klaar[i] = true; uit.push(L[i].q); for (const j of L[i].na) L[j].n -= 1; } return uit;
}
// Alle schaduwen samen, onder alles: zo valt er nooit een schaduw op het dak van een buur, en worden ze niet dubbel donker.
export function metSchaduwOnder(l) { const isS = (x) => x.vul === '#000000' && x.dekking < 0.2; const s = l.flatMap((q) => q.v.filter(isS)); return [...(s.length ? [{ d: s.map((x) => x.d).join(''), vul: '#000000', dekking: s[0].dekking }] : []), ...l.flatMap((q) => q.v.filter((x) => !isS(x)))]; }
export const rechtsom = (r) => (opp(r) < 0 ? r.slice().reverse() : r);
