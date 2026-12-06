// Een geplaatst voertuig (of een rij voertuigen) omzetten naar een ander voertuig uit de bibliotheek: de rij houdt haar
// aantal, opstelling en linkerkant; alleen de maat per wagen verandert. Geeft de wijziging voor het item terug.
import * as geo from './geo';
import { rijMaat } from './parkeren';

export function wisselVoertuig(it, nieuw) {
  const g = it.geometrie; const p = it.parameters || {};
  // Wagens langs een lijn: de lijn blijft, de wagens erop worden opnieuw verdeeld.
  if (!g || g.type === 'LineString' || !(Number(nieuw?.breedte_m) > 0) || !(Number(nieuw?.diepte_m) > 0)) return { element_id: nieuw.id };
  const n = Math.max(1, Math.round(Number(p.aantal) || 1)); const t = Math.max(0, Number(p.tussen) || 0);
  const op = p.parkeren || 'achter'; const hoek = Number(p.hoek) || 45; const schuin = op !== 'achter';
  const L = Number(nieuw.breedte_m); const W = Number(nieuw.diepte_m);
  const { B, D } = rijMaat({ n, t, L, W, parkeren: op, hoek });
  const r = ((Number(p.rot) || 0) * Math.PI) / 180;
  const mid0 = p.midden || geo.middelpunt(g);
  const dx = Number(p.breedte) > 0 ? (B - Number(p.breedte)) / 2 : 0;
  const mid = geo.verschuif({ type: 'Point', coordinates: mid0 }, dx * Math.cos(r), -dx * Math.sin(r)).coordinates;
  const parameters = { ...p, midden: mid, breedte: B, diepte: D, stuk_l: schuin ? L : undefined, stuk_w: schuin ? W : undefined };
  return { element_id: nieuw.id, parameters, geometrie: geo.elementVeelhoek(mid, B, D, p.rot || 0, n > 1 || schuin ? null : nieuw.omtrek) };
}
