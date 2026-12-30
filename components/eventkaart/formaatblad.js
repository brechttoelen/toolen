// Dezelfde kaart in verschillende formaten. Elk formaat is een eigen blad met een eigen uitsnede, getekend op de maat van de drukkaart
// en daarna verkleind of vergroot. Zo blijven iconen, tekst en parcours in verhouding.
import { bladProjectie, papierMaat, passend } from './projectie';
import { schaalPlekken } from './versie';

export const FORMAATLIJST = [
  { id: 'a4', naam: 'A4', sub: 'PDF voor druk', mm: [210, 297], legende: true, schaal: true },
  { id: '16-9', naam: '16:9', sub: 'Scherm of presentatie', px: [1920, 1080], legende: true, schaal: true, groot: 110 },
  { id: '4-5', naam: '4:5', sub: 'Bericht op sociale media', px: [1080, 1350], legende: false, schaal: false },
  { id: '1-1', naam: '1:1', sub: 'Vierkant', px: [1080, 1080], legende: false, schaal: false },
  { id: '9-16', naam: '9:16', sub: 'Story', px: [1080, 1920], legende: false, schaal: false },
  { id: 'a3', naam: 'A3', sub: 'PDF voor druk', mm: [297, 420], legende: true, schaal: true },
];
export const GROOT = 150;
export const FORMAATSTANDAARD = { aan: ['a4', '16-9', '4-5', '1-1'], vul: 'alles', dubbel: true, per: {} };
export const formaatKeuze = (inst) => ({ ...FORMAATSTANDAARD, ...(inst.formaten || {}) });
export const perFormaat = (keuze, f) => ({ groot: f.groot || GROOT, legende: f.legende, schaal: f.schaal, ...(keuze.per?.[f.id] || {}) });

// Een vak houdt zijn afstand tot de dichtste rand en blijft op het blad.
const opRand = (v, maat, oud, nieuw) => { if (v == null) return v; const x = Number(v) + maat / 2 < oud / 2 ? Number(v) : Number(v) + nieuw - oud; return Math.max(5, Math.min(Math.max(5, nieuw - maat - 5), x)); };
export function formaatInst(inst, f, { punten, vakken = {}, groot = GROOT, legende = true, schaal = true, vrij = 0 }) {
  const oud = papierMaat(inst.papier); const maat = (f.mm || f.px).slice(); if (f.mm && oud.b > oud.h) maat.reverse(); const r = maat[0] / maat[1]; const b = Math.sqrt(oud.b * oud.h * r) / (groot / 100); const h = b / r;
  const maal = f.mm ? maat[0] / b : 1; const papier = { ...inst.papier, formaat: 'eigen', liggend: false, b, h, afloop: f.mm ? (Number(inst.papier.afloop) || 0) / maal : 0 };
  const u = passend(punten, papier, inst.uitsnede.hoek, vrij / Math.min(b, h)) || {}; const uitsnede = { ...inst.uitsnede, ...u }; const n = { ...inst, papier, uitsnede, ...schaalPlekken(inst, inst.uitsnede.schaal / uitsnede.schaal) };
  const zet = (k, extra = {}, m = 1) => { const v = vakken[k] || { b: 0, h: 0 }; n[k] = { ...inst[k], ...extra, x: opRand(inst[k].x, v.b * m, oud.b, b), y: opRand(inst[k].y, v.h * m, oud.h, h) }; };
  // Een legende die te groot is voor het blad, wordt in haar geheel kleiner.
  const L = vakken.legende; const m = L ? Math.min(1, (b * 0.45) / L.b, (h * 0.6) / L.h) : 1; zet('legende', { aan: inst.legende.aan && legende, b: inst.legende.b * m, regel: inst.legende.regel * m, icoon: inst.legende.icoon * m, tekst: inst.legende.tekst * m }, m);
  for (const k of ['titel', 'noord', 'schaalbalk', 'bron', 'expo']) zet(k);
  if (!schaal) { n.noord = { ...n.noord, aan: false }; n.schaalbalk = { ...n.schaalbalk, aan: false }; n.bron = { ...n.bron, x: 6, y: h - 5 }; }
  // Is er opzij plaats over, dan schuift de kaart weg van de legende.
  if (L && n.legende.aan) {
    const P = bladProjectie({ ...uitsnede, papier, afloop: 0 }); const X = punten.map((q) => P.mm(q)[0]); const x0 = Math.min(...X); const x1 = Math.max(...X); const lb = L.b * m; const lx = n.legende.x ?? b - lb - 14; const rechts = lx + lb / 2 > b / 2; const naam = 16; // ruimte voor een naam naast het buitenste icoon
    const nodig = rechts ? x1 + naam - lx : lx + lb + naam - x0; const kan = Math.max(0, (rechts ? x0 : b - x1) - vrij); const dx = Math.max(0, Math.min(nodig, kan)) * (rechts ? 1 : -1); if (dx) n.uitsnede = { ...uitsnede, centrum: P.ll([b / 2 + dx, h / 2]) };
  }
  return { inst: n, maal, maat };
}
