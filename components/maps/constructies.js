// Constructies (truss, tenten, stellingen en bruggen, units, wanden): welke soort een item is, bij welke leverancier
// het hoort, en de plannen-PDF zoals de bouwer die maakt. Gebruikt door het onderdeel Constructies van een deellink
// (instellen in Delen, tonen in DeelConstructies).
import { isTrussBouw, trussStukken, trussTypeVoor, trussTelling } from './trussbouw';
import { isStellingBouw } from './stellingbouw';
import { isTentBouw, tentMaten, TENTTYPES, tentGroep as tentenSamen } from './tentbouw';
import { isContainerDeel, isAutoEl, containerHoofd } from './containerbouw';
import { isWand, isVrij } from './framewand';
import { herkomstVan } from './stijl';

export const SOORTEN = [['truss', 'Truss'], ['tent', 'Tenten'], ['stelling', 'Stellingen en bruggen'], ['unit', 'Units'], ['wand', 'Wanden']];
export const TONEN = [['drie', '3D met maten'], ['plannen', 'Plannen (PDF)'], ['kaart', 'Plaats op de kaart']];
export const TONEN_STD = { drie: true, plannen: true, kaart: true };

// Soort van een item, of null als het geen constructie is.
export function constructieSoort(it, el) {
  if (!it || !el || it.verborgen) return null;
  if (isTrussBouw(it)) return 'truss';
  if (isStellingBouw(it) || (el.eigenschappen?.stelling3d && it.parameters?.midden)) return 'stelling';
  if (isTentBouw(el) && it.parameters?.midden) return 'tent';
  if (isContainerDeel(el) && !isAutoEl(el) && it.parameters?.midden) return 'unit';
  if (isWand(el) && isVrij(it)) return 'wand';
  return null;
}
// Leverancier zoals in de deellink (herkomst): veld herkomst, anders de leverancier van het element, anders die van
// de categorie in de planinstellingen.
export const constructieLeverancier = (it, el, plan = null) => herkomstVan(it, el) || plan?.instellingen?.leveranciers?.[el?.categorie] || '';

export function constructiesVan(items, elementenMap, plan = null) {
  const uit = [];
  for (const it of items || []) {
    const el = elementenMap.get(it.element_id); const soort = constructieSoort(it, el); if (!soort) continue;
    // Een containeropstelling (groep) telt één keer: enkel het hoofd, de 3D en het plan tonen de hele groep.
    if (soort === 'unit' && it.groep_id && containerHoofd(it, items, elementenMap).id !== it.id) continue;
    uit.push({ it, el, soort, leverancier: constructieLeverancier(it, el, plan), naam: String(it.velden?.naam || it.naam || el?.naam || '') });
  }
  return uit.sort((a, b) => SOORTEN.findIndex((s) => s[0] === a.soort) - SOORTEN.findIndex((s) => s[0] === b.soort) || a.naam.localeCompare(b.naam, 'nl', { numeric: true }));
}

const getal = (v, d = 2) => (Math.round(v * 10 ** d) / 10 ** d).toLocaleString('nl-BE');

// Korte maten voor de lijst (b × d × h in m), uit wat de bouwer bewaart.
export function constructieMaten(c) {
  const { it, el, soort } = c;
  if (soort === 'tent') { const m = tentMaten(it, el); return `${getal(m.L)} × ${getal(m.B)} m · nok ${getal(m.nok)} m`; }
  if (soort === 'truss') {
    const st = trussStukken([[0, 0], [1, 0]], it); if (!st.length) return '';
    const h = Math.max(...st.map((x) => (x.op ? x.a[2] + x.L : x.a[2])));
    return `${getal(st.reduce((a, x) => a + x.L, 0), 1)} m truss · ${getal(h)} m hoog`;
  }
  if (soort === 'unit' || soort === 'stelling') { const b = Number(it.parameters?.breedte); const d = Number(it.parameters?.diepte); return b && d ? `${getal(b)} × ${getal(d)} m` : ''; }
  return '';
}

// Plannen-PDF (3D, grondplan en de vier aanzichten met maten), zoals in de bouwer.
export async function constructiePdf(c, { items = [], elementenMap = new Map(), metDoek = true, bestand, doc = null, bewaar = true } = {}) {
  const { it, el, soort } = c; const naam = c.naam || el?.naam || 'Constructie';
  const sub = [el?.naam, c.leverancier].filter(Boolean).join(' · ');
  const [{ bouwerPdf }, gl] = await Promise.all([import('./bouwerPdf'), import('./TentDrieGL')]);
  const doekMap = new Map([...elementenMap.values()].filter((x) => x.tekenwijze === 'doek').map((d) => [d.id, d]));
  if (soort === 'truss') {
    const { trussPrims, zetTrussType } = await import('./TrussStudio'); const { wandPunten } = await import('./WandStudio');
    const TY = trussTypeVoor(el, it.velden?.truss); zetTrussType(TY);
    const st = trussStukken(wandPunten(it), it); const prims = trussPrims(st, metDoek ? it.velden?.truss?.doeken || [] : [], doekMap, /zwart/i.test(el?.naam || ''));
    const tel = trussTelling(st, TY); const hoog = Math.max(0, ...st.map((x) => (x.op ? x.a[2] + x.L : x.a[2])));
    return bouwerPdf({ doc, bewaar, soort: 'truss', titel: naam, sub, bestand, maakGroep: (T) => gl.tentGroep(T, prims), hoogtes: [...new Set(st.filter((x) => !x.op).map((x) => Math.round((x.a[2] + (TY.B || 0.29)) * 100) / 100))],
      kenmerken: [['Soort', TY.naam], ['Gewicht', `± ${tel.kg} kg`], ['Stukken', st.length], ['Hoogte', `${getal(hoog)} m`], ['Baseplates', tel.voet], ...Object.entries(tel.blokken).map(([kg, n]) => [`Betonblok ${getal(Number(kg))} kg`, n])] });
  }
  if (soort === 'tent') {
    const { tentTeken } = await import('./TentStudio');
    const groep = tentenSamen(it, el, items, elementenMap); const m = tentMaten(it, el);
    const { prims } = tentTeken({ it, el, tent: it.velden?.tent, groep, items, doekMap: elementenMap, vloer: !!it.velden?.vloer });
    return bouwerPdf({ doc, bewaar, soort: 'tent', titel: naam, sub, bestand, maakGroep: (T) => gl.tentGroep(T, prims), hoogtes: [m.zijH, m.nok], snede: Math.min(1.2, m.zijH * 0.5),
      namen: { voor: 'Linkerzijde', achter: 'Rechterzijde', links: 'Voorgevel', rechts: 'Achtergevel' },
      kenmerken: [['Type', TENTTYPES.find((x) => x.k === m.type)?.naam || 'Tent'], ['Afmeting', `${getal(m.L)} × ${getal(m.B)} m`], ['Zijwand', `${getal(m.zijH)} m`], ['Nok', `${getal(m.nok)} m`]] });
  }
  if (soort === 'unit') {
    const { unitGroep, containerPrims } = await import('./containerbouw'); const { publiekeUrl } = await import('./db');
    const groep = unitGroep(it, el, items, elementenMap); const pr = containerPrims(groep, null, { doekMap, url: publiekeUrl });
    return bouwerPdf({ doc, bewaar, soort: 'container', titel: naam, sub, bestand, maakGroep: (T) => gl.tentGroep(T, pr), hoogtes: [...new Set(groep.filter((x) => !x.trap && !x.auto).map((x) => Math.round((x.z0 + x.H) * 100) / 100))],
      kenmerken: [['Units', groep.filter((x) => !x.trap && !x.auto).length]] });
  }
  if (soort === 'stelling') {
    const { stellingGroep } = await import('./StellingDrieGL');
    const st = isStellingBouw(it) ? it.velden.stelling : el.eigenschappen?.stelling3d;
    return bouwerPdf({ doc, bewaar, soort: 'stelling', titel: naam, sub, bestand, maakGroep: (T) => stellingGroep(T, st, doekMap), kenmerken: [] });
  }
  throw new Error('Voor deze constructie is er nog geen PDF.');
}
