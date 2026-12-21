// Ontvangers: wie iets van dit plan krijgt (tentenbouwer, politie, stad) en wat precies.
// Een ontvanger is een deellink (maps.deel_links) met onderdelen in opties.onderdelen.
// Uit die onderdelen volgen zowel de deellink als de PDF. Zie db/0008_ontvangers.sql.
import { heeftModule } from './merk';

export const nieuwId = () => Math.random().toString(36).slice(2, 10);

// Snelkeuze bij een nieuwe ontvanger: wat hij standaard mag in de link.
export const SOORTEN = [
  { id: 'Hulpdiensten', uitleg: 'Notities en keuringsattesten zien, opmerkingen plaatsen', opties: { notities: true, attesten: true, opmerkingen: true, materialen: false, pdf: true } },
  { id: 'Leverancier', uitleg: 'Enkel hun materiaal, met materiaallijst', opties: { notities: true, attesten: false, opmerkingen: true, materialen: true, pdf: true } },
  { id: 'Gemeente', uitleg: 'Het plan bekijken en opmerkingen plaatsen', opties: { notities: true, attesten: false, opmerkingen: true, materialen: false, pdf: true } },
  { id: 'Stroom', module: 'stroom', uitleg: 'Stroompunten, aansluitschema en wat mee moet', opties: { stroom: true, notities: false, attesten: false, opmerkingen: false, materialen: false, pdf: true } },
  { id: 'Mobiliteit', module: 'signalisatie', uitleg: 'Parkings per doelgroep, shuttles en fiets, met plaatsen en capaciteit', opties: { mobiliteit: true, notities: true, attesten: false, opmerkingen: true, materialen: false, pdf: true } },
  { id: 'Team', uitleg: 'Het plan bekijken en afdrukken', opties: { notities: true, attesten: false, opmerkingen: false, materialen: false, pdf: true } },
  { id: 'Publiek', uitleg: 'Enkel de kaart: geen notities, attesten of aantallen', opties: { notities: false, attesten: false, opmerkingen: false, materialen: false, pdf: true } },
];
export const soortenVoorPakket = () => SOORTEN.filter((s) => !s.module || heeftModule(s.module));

// Plannen per werkplek die in de PDF van een ontvanger kunnen.
export const WERKPLEKKEN = [
  { id: 'stroomplan', naam: 'Stroomdossier', module: 'stroom' },
  { id: 'veiligheidsplan', naam: 'Veiligheidsplan', module: 'veiligheid' },
  { id: 'brandingplan', naam: 'Brandingplan', module: 'branding' },
];

export const SOORT_NAAM = { plan: 'Plan', drie: '3D', binnen: 'Binnenplan', werkplek: 'Werkplek', planning: 'Planning', locaties: 'Locaties', contacten: 'Contacten', stroom: 'Stroom', leverplan: 'Leverplan', constructies: 'Constructies', crew: 'Crew', lijst: 'Materiaallijst' };

// Werkplek in de link (kaart met de info van die werkplek). Voorlopig enkel mobiliteit.
export const LINK_WERKPLEKKEN = [{ id: 'mobiliteit', naam: 'Mobiliteit', module: 'signalisatie' }];
export const isLinkWerkplek = (d) => d?.soort === 'werkplek' && LINK_WERKPLEKKEN.some((w) => w.id === d.werkplek);

// Oude deellinks (zonder onderdelen) als één onderdeel.
function afgeleid(l) {
  const o = l.opties || {};
  if (o.drie) return [{ id: 'd1', soort: 'drie', naam: 'In 3D', item: o.drie }];
  if (o.binnen) return [{ id: 'b1', soort: 'binnen', naam: 'Binnenplan', item: o.binnen }];
  return [{
    id: 'p1', soort: 'plan', naam: 'Plan', laag_ids: l.laag_ids || [],
    verberg_elementen: o.verberg_elementen, verberg_soorten: o.verberg_soorten, verberg_items: o.verberg_items, beeld: o.beeld || undefined,
  }];
}

export function onderdelenVan(l) {
  const o = l?.opties?.onderdelen;
  return Array.isArray(o) ? o : afgeleid(l || {});
}

export const linkAan = (l) => !l.ingetrokken_op && !(l.geldig_tot && new Date(l.geldig_tot) < new Date());

// Lagen van een plan-onderdeel: gekozen lagen plus alles in de gekozen mappen. Niets gekozen = alles wat afgedrukt mag.
export function laagIdsVan(d, lagen) {
  if (!Array.isArray(d?.laag_ids) && !Array.isArray(d?.mappen)) return lagen.filter((l) => l.printbaar !== false).map((l) => l.id);
  const ids = new Set(d.laag_ids || []); const mappen = new Set(d.mappen || []);
  return lagen.filter((l) => ids.has(l.id) || (l.map && mappen.has(l.map))).map((l) => l.id);
}

// Wat van een plan-onderdeel op de kaart en in de PDF komt.
export function itemsVanOnderdeel(d, items, lagen) {
  const lg = new Set(laagIdsVan(d, lagen));
  const vEl = new Set(d.verberg_elementen || []); const vSo = new Set(d.verberg_soorten || []); const vIt = new Set(d.verberg_items || []);
  return items.filter((i) => !i.verborgen && (!i.laag_id || lg.has(i.laag_id))
    && !vIt.has(i.id) && (i.element_id ? !vEl.has(i.element_id) : !vSo.has(i.soort)));
}

// Korte omschrijving van een onderdeel voor de lijst.
export function onderdeelMeta(d, { lagen, locaties = [], linkLev = '' }) {
  if (d.soort === 'plan') {
    const n = laagIdsVan(d, lagen).length;
    const fijn = ['verberg_elementen', 'verberg_soorten', 'verberg_items'].some((k) => d[k]?.length);
    const kaart = [!d.binnen_uit ? 'binnenplannen' : null, !d.drie_uit ? '3D' : null].filter(Boolean);
    return [linkLev ? `Enkel het materiaal van ${linkLev}` : null, `${n} van ${lagen.length} lagen`, fijn ? 'deels verborgen' : null, kaart.length ? `${kaart.join(' en ')} vanaf de kaart` : null].filter(Boolean).join(' · ');
  }
  if (isLinkWerkplek(d)) return 'Parkings, zones, routes en shuttles per dag';
  if (d.soort === 'werkplek') return 'Eigen PDF, niet in de link';
  if (d.soort === 'planning') return d.soorten?.length ? `Soorten: ${d.soorten.join(', ')}` : 'Alle soorten, per dag';
  if (d.soort === 'locaties') {
    const g = Array.isArray(d.gebouwen) ? locaties.filter((l) => d.gebouwen.includes(l.id)).map((l) => l.naam) : null;
    return g ? (g.length ? g.join(', ') : 'Nog geen gebouw gekozen') : 'Alle gebouwen';
  }
  if (d.soort === 'contacten') { const c = d.contacten || {}; return c.enkel_sleutel ? 'Enkel hoofdcontacten' : c.categorieen?.length ? c.categorieen.join(', ') : 'Alle contacten'; }
  if (d.soort === 'stroom') return d.partij || (Array.isArray(d.partijen) && d.partijen.length) ? 'Stroompunten en verbruikers van de gekozen partijen' : Array.isArray(d.zonder) && d.zonder.length ? 'Een keuze van stroompunten, met hun verbruikers en materiaal' : 'Alle stroompunten, verbruikers, uren en materiaal';
  if (d.soort === 'leverplan') return d.leverancier || linkLev ? `Leverpunten van ${d.leverancier || linkLev}, met kaart, foto en route, en wat nog geen leverpunt heeft` : 'Leverpunten van de leverancier van de link, anders alle, met kaart, foto en route';
  if (d.soort === 'lijst') return d.leverancier || linkLev ? `Lijst van ${d.leverancier || linkLev}: aantal, levering, ophaling` : 'Lijst van de leverancier van de link: aantal, levering, ophaling';
  if (d.soort === 'constructies') return [linkLev || (Array.isArray(d.leveranciers) && d.leveranciers.length ? d.leveranciers.join(', ') : 'Alle leveranciers'), Array.isArray(d.soorten) && d.soorten.length ? d.soorten.map((k) => ({ truss: 'truss', tent: 'tenten', stelling: 'stellingen', unit: 'units', wand: 'wanden' }[k] || k)).join(', ') : 'alle soorten', 'met 3D en plannen'].join(' · ');
  if (d.soort === 'crew') return d.partij_naam ? `Posten van ${d.partij_naam}: uren, rol, instructie en kaart, met PDF` : 'Kies de partij';
  if (d.soort === 'drie') return 'In de link: draaien en zoomen. Niet in de PDF.';
  if (d.soort === 'binnen') return 'In de link: alle verdiepingen en inrichting. Niet in de PDF.';
  return '';
}

// Rij voor maps.deel_links bij het bewaren van onderdelen. laag_ids blijft gevuld voor oudere schermen.
export function rijMetOnderdelen(link, onderdelen, lagen) {
  const o = { ...(link.opties || {}) };
  delete o.binnen; delete o.drie; delete o.verberg_elementen; delete o.verberg_soorten; delete o.verberg_items; delete o.beeld;
  const laag = new Set(); for (const d of onderdelen) if (d.soort === 'plan') laagIdsVan(d, lagen).forEach((x) => laag.add(x));
  return { opties: { ...o, onderdelen }, laag_ids: [...laag], fase_ids: null };
}

export const pdfVerouderd = (link, plan) => !!link.opties?.laatste_pdf && Number(link.opties.laatste_pdf.versie) < Number(plan.versie);
export const pdfOnderdelen = (lijst) => lijst.filter((d) => d.soort === 'plan' || (d.soort === 'werkplek' && !isLinkWerkplek(d)));
