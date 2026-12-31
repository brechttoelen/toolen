// Berekende capaciteit bewaren voor koppelingen (de Hub, db/0140): per zone en per parking de plaatsen zoals Toolen ze
// zelf toont, ook geschat uit de oppervlakte of geteld uit getekende wagens. Zo rekent niemand anders na en staat er
// overal hetzelfde. Per dag van het plan en voor "Alle".
import { mobBerekening, mobInst, teltAls, isTbc } from './mobiliteit';

export function mobSamenvatting({ plan, items, lagenMap, elementenMap }) {
  const inst = mobInst(plan);
  const dagen = (inst.dagen || []).filter((d) => d && d.id).map((d) => ({ id: String(d.id), naam: String(d.naam || d.id) }));
  const groepen = {};
  const parkings = {};
  for (const dag of [null, ...dagen.map((d) => d.id)]) {
    const r = mobBerekening({ plan, items, lagenMap, elementenMap, dag });
    for (const g of r.groepen || []) {
      const x = (groepen[g.id] ||= { naam: g.naam || g.id, dag: {} });
      if (dag) x.dag[dag] = Math.round(g.plaatsen || 0); else x.alle = Math.round(g.plaatsen || 0);
    }
    for (const p of r.parkings || []) {
      const id = String(p.it.id);
      const x = (parkings[id] ||= { naam: p.naam, delen: (p.delen || []).map((d) => String(d.it.id)), dag: {} });
      const stand = { plaatsen: Math.round(p.plaatsen || 0), groep: p.groep || null, telt: teltAls(p), bron: p.bron || null, ...(p.dicht ? { dicht: true } : {}), ...(isTbc(p) ? { tbc: true } : {}) };
      if (dag) x.dag[dag] = stand; else x.alle = stand;
    }
  }
  return { versie: 1, dagen, groepen, parkings };
}
