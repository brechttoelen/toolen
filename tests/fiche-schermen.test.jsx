import { describe, it, expect, vi } from 'vitest';
import { renderToString } from 'react-dom/server';

vi.mock('../components/maps/db', () => ({ maps: () => ({}), sb: () => ({}), foutTekst: (e) => String(e?.message || e), wieBenIk: async () => null, magSchrijven: () => true }));
vi.mock('../components/maps/dialoog', () => ({ bevestig: async () => true, vraagTekst: async () => 'x', toonTekst: async () => {}, AppDialogen: () => null, useSluitBuiten: () => {} }));

import TabPlanning from '../components/fiche/TabPlanning';
import TaakPaneel from '../components/fiche/TaakPaneel';
import TabLeveranciers from '../components/fiche/TabLeveranciers';
import TabLaadlijst from '../components/fiche/TabLaadlijst';
import TabCatering from '../components/fiche/TabCatering';
import TabBudget from '../components/fiche/TabBudget';
import TabContacten from '../components/fiche/TabContacten';
import { TabLocaties } from '../components/fiche/TabLocaties';
import TabMobiliteit from '../components/fiche/TabMobiliteit';
import { TabOverzicht, TabNotitiesPagina, TabInfo } from '../components/fiche/TabOverig';

const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
function fiche(wedstrijd = true) {
  const plan = { id: id(1), naam: 'Wevelgem', organisatie_id: id(2), locatie: 'Wevelgem', ...(wedstrijd ? { wedstrijd_van: '2026-03-29', wedstrijd_tot: '2026-03-29' } : {}),
    instellingen: { locaties: [{ id: 'l1', naam: 'CC Guldenberg', item_id: id(30), ruimtes: [{ id: 'z1', naam: 'Zaal', functie: 'Jury' }] }], fiche: { locaties: [{ id: 'l1', naam: 'CC Guldenberg', item_id: id(30), ruimtes: [{ naam: 'Zaal', functie: 'Jury' }] }], parkings: [{ id: 'p1', nr: '5', voor: 'Teams', locatie: 'Kortrijkstraat', wanneer: 'Zondag' }] } } };
  const leveranciers = [{ id: id(10), naam: 'Delrue' }, { id: id(11), naam: 'Nammielicious' }, { id: id(12), naam: 'Gigant' }];
  const items = [{ id: id(30), naam: 'Aankomstzone', laag_id: id(40), element_id: id(50), velden: {} }, { id: id(31), naam: 'Trailer', element_id: id(51), velden: { herkomst: 'Delrue' }, groep_id: id(60) }];
  const d = {
    taken: [{ id: id(100), titel: 'Plaatsen hekken', soort: 'Levering', wie_leverancier_id: id(10), status: 'open' }, { id: id(101), titel: 'Vergunning', voorbereiding: true, status: 'open', deadline_anker: 'start', deadline_dag: -30 }, { id: id(102), titel: 'Afbraak hekken', ouder_id: id(100), relatie: 'afbraak', status: 'open' }, { id: id(103), titel: 'Start', soort: 'Programma', status: 'bevestigd' }],
    taak_dagen: [{ id: id(200), taak_id: id(100), anker: 'start', dag: -2, uur_van: '07:00:00', status: 'open' }, { id: id(201), taak_id: id(100), anker: 'start', dag: -1, status: 'klaar' }, { id: id(202), taak_id: id(102), anker: 'einde', dag: 1, status: 'open' }, { id: id(203), taak_id: id(103), anker: 'start', dag: 0, uur_van: '14:10:00', status: 'bevestigd' }],
    taak_koppelingen: [{ id: id(300), taak_id: id(100), soort: 'item', item_id: id(31), label: 'Trailer' }, { id: id(301), taak_id: id(100), soort: 'item', item_id: null, label: 'Weg' }],
    programma: [{ id: id(400), anker: 'start', dag: 0, uur_van: '14:10:00', wat: 'Start' }],
    site_leveranciers: [{ id: id(500), leverancier_id: id(10), status: 'offerte', wat: 'hekken' }, { id: id(501), leverancier_id: id(11), status: 'nog_niets' }],
    leveringen: [{ id: id(600), site_leverancier_id: id(500), soort: 'levering', anker: 'start', dag: -3, uur_van: '08:00:00', leverpunt_item_id: id(30), status: 'open', wat: '3 trailers' }],
    offertes: [{ id: id(700), site_leverancier_id: id(500), bedrag_excl: 1000, status: 'ontvangen' }],
    facturen: [{ id: id(701), site_leverancier_id: id(500), bedrag_excl: 1100, status: 'ontvangen' }],
    budgetposten: [{ id: id(702), omschrijving: 'Drukwerk', budget: 500, vennootschap_id: id(800) }],
    laadregels: [{ id: id(900), bron_id: id(910), aantal: 24, wat: 'Krijtspray', status: 'te_pakken' }, { id: id(901), aantal: 2, wat: 'Pijlen', status: 'gepakt' }],
    cateringregels: [{ id: id(1000), soort: 'crew', product: 'Warme maaltijd', eenheid: 'pers', voor_tekst: 'Gemeente', anker: 'start', dag: -2, aantal: 10, leverancier_id: id(11) },
      { id: id(1001), soort: 'crew', product: 'Warme maaltijd', eenheid: 'pers', voor_leverancier_id: id(12), anker: 'start', dag: -1, aantal: 6 },
      { id: id(1002), soort: 'wedstrijddag', product: 'Lunchpakket', eenheid: 'st', voor_tekst: 'Vrijwilligers', groep: 'Vrijwilligers', anker: 'start', dag: 0, uur: '06:30:00', leverplaats_tekst: 'Porseleinhallen', aantal: 210, leverancier_id: id(11) },
      { id: id(1003), soort: 'wedstrijddag', product: 'Maaltijd', eenheid: 'pers', voor_tekst: 'TV', anker: 'start', dag: 0, aantal: 59, rechtstreeks: true }],
    catering_prijzen: [{ id: id(1100), leverancier_id: id(11), product: 'Lunchpakket', eenheid: 'st', prijs: 8.5 }],
    notities: [{ id: id(1200), tekst: 'Soep was te kort', tab: 'catering', klaar: false, created_at: '2026-11-17T08:00:00Z' }],
    site_rollen: [{ id: id(1300), persoon_id: id(1400), rol: 'Projectmanager', toegang: 'lid', volgorde: 0 }, { id: id(1301), persoon_id: id(1401), rol: 'Parking', toegang: 'geen', volgorde: 1 }],
    plan_vennootschappen: [{ id: id(1500), vennootschap_id: id(800), standaard: true }],
    leveranciers, personen: [{ id: id(1400), naam: 'Brecht Toelen', user_id: id(3) }, { id: id(1401), naam: 'Tom', leverancier_id: id(12), telefoon: '+32 4' }],
    vennootschappen: [{ id: id(800), naam: 'Flanders Classics NV' }], laad_bronnen: [{ id: id(910), naam: 'Magazijn Vilvoorde', brengt_tekst: 'Eigen bus' }], laadpakketten: [],
  };
  const nop = async () => null;
  return { plan, event: { naam: 'IFF 2026', datum: '2026-03-29' }, items, lagen: [{ id: id(40), naam: 'Zones', map: 'Aankomst' }], elementen: [{ id: id(50), naam: 'Zone' }, { id: id(51), naam: 'Trailer schuine hekken', leverancier: 'Delrue' }], d,
    profiel: { display_name: 'Brecht' }, financieel: true, schrijven: true, planLev: [{ leverancier_id: id(12), items: 3 }], melding: '', meld: () => {}, herlaad: nop, voegToe: nop, wijzig: nop, wis: nop, planWijzig: nop, itemWijzig: nop, rpc: nop };
}

describe('schermen van de fiche renderen zonder fouten', () => {
  for (const w of [true, false]) {
    const f = fiche(w);
    const tabs = { TabPlanning, TabLeveranciers, TabLaadlijst, TabCatering, TabBudget, TabContacten, TabLocaties, TabMobiliteit, TabOverzicht, TabNotitiesPagina, TabInfo };
    for (const [naam, C] of Object.entries(tabs)) {
      it(`${naam}${w ? '' : ' zonder wedstrijddag'}`, () => {
        const html = renderToString(<C f={f} planId={f.plan.id} naar={() => {}} />);
        expect(html.length).toBeGreaterThan(100);
      });
    }
    it(`TaakPaneel${w ? '' : ' zonder wedstrijddag'}`, () => {
      expect(renderToString(<TaakPaneel f={f} taakId={id(100)} onSluit={() => {}} instelOpen />)).toContain('Plaatsen hekken');
      expect(renderToString(<TaakPaneel f={f} taakId={id(101)} onSluit={() => {}} instelOpen />)).toContain('Deadline');
    });
  }
  it('locaties toont uren en taken van de dag', () => {
    const f = fiche(true);
    f.d = { ...f.d, taken: [...f.d.taken, { id: id(110), titel: 'CC Guldenberg open', soort: 'Programma', openingsuren: true, locatie: 'loc:l1' }, { id: id(111), titel: 'Juryvergadering', locatie: 'ruimte:z1' }],
      taak_dagen: [...f.d.taak_dagen, { id: id(210), taak_id: id(110), anker: 'start', dag: 0, uur_van: '09:00:00', uur_tot: '18:00:00' }, { id: id(211), taak_id: id(111), anker: 'start', dag: 0, uur_van: '08:00:00', uur_tot: '09:00:00' }] };
    const html = renderToString(<TabLocaties f={f} />);
    for (const t of ['CC Guldenberg', 'Zaal', 'Jury', '09–18']) expect(html).toContain(t);
    const tl = renderToString(<TabLocaties f={f} start="tijdlijn" />);
    for (const t of ['CC Guldenberg', 'Wedstrijdweek', '09–18']) expect(tl).toContain(t);
    const gb = renderToString(<TabLocaties f={f} start="l1" />);
    for (const t of ['Alle locaties', 'Ruimtes en openingsuren', 'Jury', '09:00–18:00', 'Juryvergadering', 'Materiaal van het huis', 'Contactpersonen', 'Dag ervoor']) expect(gb).toContain(t);
    f.plan = { ...f.plan, instellingen: { ...f.plan.instellingen, locaties: [{ ...f.plan.instellingen.locaties[0], firma_id: id(10), contacten: [{ p: id(1400), rol: 'Aanspreekpunt' }], extra_dagen: [{ anker: 'start', dag: -3 }] }] } };
    const gb2 = renderToString(<TabLocaties f={f} start="l1" />);
    for (const t of ['Brecht Toelen', 'Aanspreekpunt', 'do 26 mrt']) expect(gb2).toContain(t);
    expect(gb2).not.toContain('>Tom<');
  });
  it('planning toont taak, levering en programma op de juiste dag', () => {
    const f = fiche(true);
    const html = renderToString(<TabPlanning f={f} planId={f.plan.id} />);
    // Standaard alle dagen in één lijst, met een dagstrook om te springen.
    for (const t of ['pf-dagstrook', 'do 26 mrt', 'za 28 mrt', 'ma 30 mrt', 'Levering · Delrue', 'Afbraak hekken', 'Start']) expect(html).toContain(t);
    expect(html.indexOf('do 26 mrt')).toBeLessThan(html.indexOf('ma 30 mrt'));
  });
  it('budget telt facturen en catering', () => {
    const html = renderToString(<TabBudget f={fiche(true)} />);
    expect(html).toContain('Drukwerk');
    expect(html).toContain('Catering');
  });
  it('catering per dag toont de groepen', () => {
    const html = renderToString(<TabCatering f={fiche(true)} />);
    expect(html).toContain('Gemeente');
    expect(html).toContain('Gigant');
  });
});

import PlanningBlok from '../components/fiche/PlanningBlok';
import { regelsVoor, zonder, kortPerItem } from '../components/fiche/itemPlanning';
describe('planning op de kaart', () => {
  const f = fiche(true);
  const items = f.items.map((x) => ({ ...x, plan_id: f.plan.id }));
  it('planningsblok toont dezelfde knoppen voor een selectie', () => {
    const html = renderToString(<PlanningBlok items={items} plan={f.plan} schrijven />).replace(/<!-- -->/g, '');
    expect(html).toContain('Planning van 2 items');
    // Vier vaste stappen, elk met zijn eigen knop Plannen.
    expect(html).toContain('<b>Plaatsen</b>'); expect(html).toContain('<b>Weghalen</b>'); expect(html).toContain('>Plannen</button>'); expect(html).toContain('Alles in één keer plannen');
  });
  it('planningsblok biedt bij één item de hele groep aan', () => {
    const html = renderToString(<PlanningBlok items={[{ ...items[1], groep_id: 'g1' }]} plan={f.plan} schrijven groepAantal={3} groepNaam="Trailers" />).replace(/<!-- -->/g, '');
    expect(html).toContain('Voor de hele groep (3 items)');
  });
  it('regels per item: plaatsen, weghalen, levering en ophaling uit de fiche', () => {
    const [a, b] = [{ id: 'a', laag_id: 'L' }, { id: 'b', groep_id: 'G' }];
    const d = { plan: { wedstrijd_van: '2027-01-30', wedstrijd_tot: '2027-01-31' }, fout: false, levNaam: new Map([['s1', 'D-plates']]),
      taken: [{ id: 't1', titel: 'Plaatsen rijplaten' }, { id: 't2', titel: 'Weghalen rijplaten', relatie: 'afbraak' }, { id: 't3', titel: 'Controle', relatie: 'vervolg' }],
      dagen: [{ taak_id: 't1', anker: 'start', dag: -1, uur_van: '06:00:00', status: 'open' }, { taak_id: 't2', anker: 'einde', dag: 1, status: 'open' }, { taak_id: 't3', anker: 'start', dag: 0, status: 'open' }],
      koppelingen: [{ taak_id: 't1', item_id: 'a' }, { taak_id: 't1', groep_id: 'G' }, { taak_id: 't2', laag_id: 'L' }, { taak_id: 't3', item_id: 'a' }],
      leveringen: [{ id: 'l1', site_leverancier_id: 's1', soort: 'ophaling', anker: 'einde', dag: 2, uur_van: '08:00:00', status: 'open', item_ids: ['a'], laag_ids: [] }] };
    expect(regelsVoor(d, [a]).map((r) => r.soort)).toEqual(['plaatsen', 'taak', 'weghalen', 'ophaling']);
    expect(regelsVoor(d, [a, b]).find((r) => r.soort === 'plaatsen').n).toBe(2);
    expect(kortPerItem(d, a).plaatsen).toContain('06:00');
    expect(zonder(d, [a, b], 'weghalen').map((i) => i.id)).toEqual(['b']);
    expect(zonder(d, [a, b, { id: 'c' }], 'gepland').map((i) => i.id)).toEqual(['c']);
  });
});

import { materiaalVan, itemsVanLevering } from '../components/fiche/TabLeveranciers';
describe('materiaal per leverancier', () => {
  it('telt met de leverancier per item, zoals het materiaalscherm', () => {
    const f = fiche(true);
    f.elementen.push({ id: 'plaat', naam: 'Rijplaat', categorie: 'Grondbescherming', tekenwijze: 'schaal' });
    f.items.push({ id: 'p1', naam: 'Plaat', element_id: 'plaat', laag_id: 'L1', velden: { herkomst: 'Delrue' }, geometrie: { type: 'Point', coordinates: [3, 51] }, parameters: {} },
      { id: 'p2', naam: 'Plaat', element_id: 'plaat', laag_id: 'L2', velden: { herkomst: 'Delrue' }, geometrie: { type: 'Point', coordinates: [3, 51] }, parameters: {} });
    const alles = materiaalVan(f, f.d.leveranciers[0].id);
    expect(alles.find((r) => r.naam === 'Rijplaat')?.aantal).toBe(2);
    const deel = itemsVanLevering(f, { laag_ids: ['L1'] });
    expect(materiaalVan(f, f.d.leveranciers[0].id, deel).find((r) => r.naam === 'Rijplaat')?.aantal).toBe(1);
  });
});

import { Bestelling } from '../components/fiche/TabLeveranciers';
import { samenvatting } from '../components/fiche/bestelling';
describe('bestelling van een leverancier', () => {
  it('toont de bestelling als één lijst regels, met leverpunten en reserveringen', () => {
    const f = fiche(true);
    const sl = f.d.site_leveranciers[0]; const lev = f.d.leveranciers[0];
    f.plan = { ...f.plan, instellingen: { ...(f.plan.instellingen || {}),
      leverpunten: [{ id: 'lp1', nr: 1, punt: [3, 51], naam: 'Stuiverstraat', leverancier: lev.naam, dag: '2027-01-18', uur: '08:00', items: [f.items[0].id], extra: [{ id: 'x1', naam: 'Kar met stoelen', aantal: 2 }] }],
      reserveringen: [{ id: 'r1', leverancier: lev.naam, naam: 'Werfhek', aantal: 200, van: '2027-01-05', tot: '2027-02-08' }] } };
    const toon = (w) => renderToString(<Bestelling f={f} sl={sl} lev={lev} s={samenvatting(f, sl)} suggesties={[]} terug={() => {}} onExcel={() => {}} weergave0={w} />).replace(/<!-- -->/g, '');
    const a = toon('lijst');
    expect(a).toContain('Groeperen op'); expect(a).toContain('L1 · Stuiverstraat'); expect(a).toContain('Kar met stoelen'); expect(a).toContain('Niet op de kaart');
    expect(a).toContain('Werfhek'); expect(a).toContain('Reservering van 200'); expect(a).toContain('gereserveerd 200 · 0 geplaatst op de kaart'); expect(a).toContain('Nog niet vast');
  });
  it('toont materiaal van de kaart, een vrije regel en de periode', () => {
    const f = fiche(true);
    const sl = f.d.site_leveranciers[0];
    f.d.bestelregels = [{ id: 'v1', site_leverancier_id: sl.id, wat: 'Toiletrollen', kaart_naam: null, eenheid: 'st', aantal: 200, groep: 'Event', levering_id: f.d.leveringen[0].id }];
    for (const vast of [false, true]) {
      const x = { ...sl, vastgezet_op: vast ? '2026-11-18T10:00:00Z' : null };
      const html = renderToString(<Bestelling f={f} sl={x} lev={f.d.leveranciers[0]} s={samenvatting(f, x)} suggesties={[]} terug={() => {}} onExcel={() => {}} weergave0="klassiek" />).replace(/<!-- -->/g, '');
      expect(html).toContain('Toiletrollen');
      expect(html).toContain('niet getekend');
      expect(html).toContain(vast ? 'Vastgezet' : 'Loopt mee met de kaart');
      expect(html).toContain(vast ? 'Op de kaart maar niet in de bestelling' : 'Trailer schuine hekken');
    }
  });
});
