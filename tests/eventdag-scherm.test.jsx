import { describe, it, expect, vi } from 'vitest';
import { renderToString as rts } from 'react-dom/server';

const renderToString = (x) => rts(x).replace(/<!-- -->/g, '');

const f = {
  plan: { id: 'p', naam: 'WB Antwerpen', wedstrijd_van: '2026-12-19', wedstrijd_tot: '2026-12-19', centrum: [4.4, 51.2] },
  event: { naam: 'WB Antwerpen', soortkleuren: { opbouw: { kleur: '#B07A2E' } } },
  items: [{ id: 'g1', element_id: 'gen', laag_id: 'stroom' }, { id: 'g2', element_id: 'gen', laag_id: 'stroom' }],
  lagen: [{ id: 'stroom', naam: 'Elektriciteit' }], elementen: [{ id: 'gen', naam: 'Generator 45 kVA' }],
  d: {
    personen: [{ id: 'lucas', naam: 'Lucas', telefoon: '0470 00 00 00', user_id: 'u1' }], leveranciers: [], site_leveranciers: [], site_rollen: [],
    taken: [{ id: 't1', titel: 'Uitrijden generatoren', soort: 'Opbouw' }, { id: 't2', titel: 'Herassen rond brug' }, { id: 't3', titel: 'Afspuiten', waar_tekst: 'Parking ijssalon', wie_persoon_id: 'lucas' }],
    taak_dagen: [{ id: 'd1', taak_id: 't1', anker: 'start', dag: -5, status: 'open' }, { id: 'd2', taak_id: 't2', anker: 'start', dag: -5, status: 'klaar' }, { id: 'd3', taak_id: 't3', anker: 'start', dag: -5, status: 'open' }],
    taak_koppelingen: [{ taak_id: 't1', laag_id: 'stroom' }], leveringen: [], taak_machines: [{ id: 'm1', taak_id: 't1', soort: 'Gator', nummer: '001' }],
  },
};
vi.mock('../components/maps/db', () => ({ maps: () => ({}), sb: () => ({}), BUCKET: 'maps', foutTekst: (e) => String(e?.message || e), publiekeUrl: (p) => `/b/${p}`, alles: async () => ({ data: [] }), magSchrijven: () => false }));
vi.mock('../components/mobiel/dagData', () => ({ useDagData: () => ({ f, fout: '', oud: null, herlaad: () => {}, zetDag: () => {} }), laadTodos: async () => [], laadWeer: async () => null, machinesVanTaak: (l, id) => (l || []).filter((m) => m.taak_id === id).map((m) => `${m.soort} ${m.nummer}`).join(' · ') }));

import Vandaag, { Taak } from '../components/mobiel/Vandaag';
import Todo, { TodoRij, NieuweTodo, TodoScherm } from '../components/mobiel/Todo';
import { dagInhoud } from '../components/fiche/dagStand';

describe('Eventdag op de gsm', () => {
  it('dagblad per plaats met kaartknop', () => {
    const h = renderToString(<Vandaag planId="p" profiel={{ id: 'u1' }} dag="start:-5" onDag={() => {}} onKiesPlan={() => {}} onKaart={() => {}} onNaarTodo={() => {}} />);
    expect(h).toContain('Inplantingskaart');
    expect(h).toContain('3 taken op 2 plaatsen');
    expect(h).toContain('Maandag 14 dec');
    expect(h).toMatch(/<b class="n">Elektriciteit<\/b>/);
    expect(h).toMatch(/<b class="n">Parking ijssalon<\/b>/);
    expect(h).toMatch(/<b class="n">Algemeen<\/b>/);
    expect(h).toContain('ed-strook');
    expect(h).toContain('aria-haspopup="listbox"');
    expect(h).toContain('Generator 45 kVA');
    expect(h).not.toMatch(/waarschuwing|ontbreekt/i);
  });
  it('taakscherm met items, met enkel een plaats, en zonder iets', () => {
    const { regels } = dagInhoud(f, 'start:-5');
    const p = { onTerug() {}, onKaart() {}, onStatus() {}, onTodo() {}, onTodoZet() {} };
    const met = renderToString(<Taak r={regels.find((r) => r.taak.id === 't1')} f={f} profiel={{ id: 'u1' }} todos={[]} plan={f.plan} dagK="start:-5" {...p} />);
    expect(met).toContain('Wat · 2 stuks'); expect(met).toContain('Gator 001'); expect(met).toContain('Klaar melden'); expect(met).toContain('Open de inplantingskaart');
    const plek = renderToString(<Taak r={regels.find((r) => r.taak.id === 't3')} f={f} profiel={{ id: 'u1' }} todos={[]} plan={f.plan} dagK="start:-5" {...p} />);
    expect(plek).toContain('Navigeer met Google Maps'); expect(plek).toContain('Bel Lucas');
    const niets = renderToString(<Taak r={regels.find((r) => r.taak.id === 't2')} f={f} profiel={{ id: 'u1' }} todos={[]} plan={f.plan} dagK="start:-5" {...p} />);
    expect(niets).toContain('Er hangt niets aan deze taak op de kaart'); expect(niets).toContain('terug openzetten');
  });
  it('to-do-lijst, rij en nieuw blad', () => {
    expect(renderToString(<Todo planId="p" profiel={{ id: 'u1' }} onKiesPlan={() => {}} onKaart={() => {}} />)).toContain('Nieuwe to-do');
    const o = { id: 'o1', tekst: 'Extra banner op dit hek', status: 'open', voor_persoon_id: 'lucas', taak_id: 't1', item_id: 'g1', foto_pad: 'p/todo/x.jpg', created_at: '2026-12-14T08:00:00Z' };
    const rij = renderToString(<TodoRij o={o} f={f} profiel={{ id: 'u1' }} onWaar={() => {}} />);
    expect(rij).toContain('voor Lucas'); expect(rij).toContain('bij Uitrijden generatoren'); expect(rij).toContain('Generator 45 kVA'); expect(rij).toContain('/b/p/todo/x.jpg');
    expect(renderToString(<NieuweTodo planId="p" f={f} profiel={{ id: 'u1' }} onSluit={() => {}} onKlaar={() => {}} />)).toContain('Voor wie');
  });
  it('to-do-scherm met meerdere foto\'s', () => {
    const o = { id: 'o2', tekst: 'Hek vastzetten', status: 'open', auteur_id: 'u1', foto_paden: ['p/todo/a.jpg', 'p/todo/b.jpg'], created_at: '2026-12-14T08:00:00Z' };
    const h = renderToString(<TodoScherm o={o} f={f} profiel={{ id: 'u1' }} planId="p" onTerug={() => {}} onZet={() => {}} />);
    expect(h).toContain('/b/p/todo/a.jpg'); expect(h).toContain('/b/p/todo/b.jpg'); expect(h).toContain('Foto nemen'); expect(h).toContain('Afvinken');
    const ander = renderToString(<TodoScherm o={{ ...o, auteur_id: 'x' }} f={f} profiel={{ id: 'u2' }} planId="p" onTerug={() => {}} onZet={() => {}} />);
    expect(ander).not.toContain('Foto nemen');
  });
});
