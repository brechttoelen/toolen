// Punten van een zone laten vastklikken op gebouwen, andere zones en het parcours. Alles in mm op het blad.
import { dichtsteOp, kaderVan } from './meetkunde';
export function kleefVormen({ gebouwen = [], proj, zones = [], parcours = [], lijnen = [] }) {
  const k = kaderVan([proj.kaderM]); const uit = []; const erbij = (P) => { if (P.length > 1) uit.push({ P, k: kaderVan([P]) }); };
  for (const g of gebouwen) for (const r of g.r) { const q = kaderVan([r]); if (q[2] < k[0] || q[0] > k[2] || q[3] < k[1] || q[1] > k[3]) continue; const P = r.map(proj.vanM); erbij([...P, P[0]]); }
  for (const z of zones) { const P = z.ring.map((ll) => proj.mm(ll)); erbij([...P, P[0]]); } for (const l of lijnen) erbij(l); const hoeken = uit.length; for (const l of parcours) erbij(l); return { vormen: uit, hoeken };
}
// z = beeldpunten per mm. Een hoek trekt sterker dan een rand.
export function kleefAan({ vormen, hoeken }, p, z) {
  const rh = 11 / z; const rr = 8 / z; let h = null; let r = null;
  vormen.forEach(({ P, k }, i) => { if (p[0] < k[0] - rh || p[0] > k[2] + rh || p[1] < k[1] - rh || p[1] > k[3] + rh) return; if (i < hoeken) for (const q of P) { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < rh && (!h || d < h.d)) h = { d, p: q }; } const n = dichtsteOp(P, p); if (n && n.d < rr && (!r || n.d < r.d)) r = { d: n.d, p: n.p }; });
  const b = h || r; return b ? { p: [b.p[0], b.p[1]], vast: true } : { p, vast: false };
}
