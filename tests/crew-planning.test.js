import { describe, it, expect } from 'vitest';
import { zichtbareShiften, mensenOpDag, dagStand, pastIn, crewTekst, plaatsenOpDag, shiftenPerTaak, isoVan, crewVanDag, aantalVanDag } from '../components/fiche/crewPlanning';

const plan = {
  wedstrijd_van: '2027-01-29', wedstrijd_tot: '2027-01-31',
  instellingen: {
    crew: {
      event_id: 'ev1',
      taken: [{ id: 'ob', naam: 'Op- en afbouw' }, { id: 'hek', naam: 'Hekken', ouder: 'ob' }, { id: 'st', naam: 'Steward' }],
      shiften: [
        { id: 's1', taak_id: 'ob', dag: '2027-01-26', van: '08:00', tot: '17:00', nodig: 4, bezet: 3, mensen: [
          { k: 'a', n: 'Ludo V.', s: 'bevestigd' }, { k: 'b', n: 'Mieke P.', s: 'ingepland' }, { k: 'x', n: 'Weg W.', s: 'geweigerd' }, { k: 'c', n: 'Ilse W.', s: 'ingepland' }] },
        { id: 's2', taak_id: 'hek', dag: '2027-01-26', van: '13:00', tot: '21:00', nodig: 2, bezet: 2, mensen: [
          { k: 'b', n: 'Mieke P.', s: 'ingepland' }, { k: 'g', n: 'KSA Zonhoven', s: 'groep', aantal: 3 }] },
        { id: 's3', taak_id: 'st', dag: '2027-01-29', van: '08:00', tot: '18:00', nodig: 10, bezet: 1, mensen: [{ k: 'd', n: 'Sam T.', s: 'ingepland' }] },
        { id: 'fout', taak_id: 'ob', dag: '26/01', van: '8', tot: '17:00', nodig: 1, bezet: 0, mensen: [] },
      ],
    },
    crew_planning: { taken: ['ob'] },
  },
};

describe('vrijwilligers uit Crewdesk in de planning', () => {
  it('toont enkel de gekozen taken, deeltaken volgen hun hoofdtaak, ongeldige shiften vallen weg', () => {
    expect(zichtbareShiften(plan).map((s) => s.id)).toEqual(['s1', 's2']);
    expect(zichtbareShiften({ ...plan, instellingen: { ...plan.instellingen, crew_planning: { taken: [] } } })).toEqual([]);
  });

  it('telt shiften per taak, de hoofdtaak telt zijn deeltaken mee', () => {
    const { aantal } = shiftenPerTaak(plan);
    expect(aantal.get('ob')).toBe(2);
    expect(aantal.get('hek')).toBe(1);
  });

  it('voegt iemand op twee shiften samen tot één regel, zonder wie weigerde', () => {
    const m = mensenOpDag(zichtbareShiften(plan), '2027-01-26');
    expect(m.map((x) => x.n)).toEqual(['Ilse W.', 'Ludo V.', 'Mieke P.', 'KSA Zonhoven']);
    const mieke = m.find((x) => x.k === 'b');
    expect([mieke.van, mieke.tot]).toEqual(['08:00', '21:00']);
    expect(m.find((x) => x.k === 'g')).toMatchObject({ groep: true, aantal: 3 });
  });

  it('rekent de dag uit: vrij, aan een taak, een groep telt met haar aantal', () => {
    const sh = zichtbareShiften(plan);
    const td = [
      { d: { id: 'd1', crew: { mensen: [{ k: 'a', n: 'Ludo V.' }, { k: 'g', n: 'KSA Zonhoven' }] } }, t: { id: 't1', titel: 'Nadarhekken' } },
      { d: { id: 'd2', crew: { mensen: [], aantal: 1 } }, t: { id: 't2', titel: 'Signalisatie' } },
      { d: { id: 'd3', crew: null }, t: { id: 't3', titel: 'Tenten' } },
    ];
    const st = dagStand(sh, '2027-01-26', td);
    expect(st.totaal).toBe(6);
    expect(st.gekoppeld).toBe(5);
    expect(st.nVrij).toBe(1);
    expect(st.vrij.map((x) => x.k)).toEqual(['c', 'b']);
    expect(st.perTaak.map((x) => x.t.titel)).toEqual(['Nadarhekken', 'Signalisatie']);
    expect(plaatsenOpDag(sh, '2027-01-26')).toEqual({ nodig: 6, bezet: 5, open: 1 });
  });

  it('meldt wie niet de hele taak kan', () => {
    const d = { uur_van: '08:00:00', uur_tot: '16:00:00' };
    expect(pastIn({ van: '08:00', tot: '17:00' }, d).ok).toBe(true);
    expect(pastIn({ van: '13:00', tot: '21:00' }, d)).toEqual({ ok: false, reden: 'Begint om 13:00, de taak start om 08:00' });
    expect(pastIn({ van: '08:00', tot: '12:00' }, d)).toEqual({ ok: false, reden: 'Stopt om 12:00, de taak loopt tot 16:00' });
    expect(pastIn({ van: '22:00', tot: '06:00' }, { uur_van: '22:00:00', uur_tot: '04:00:00' }).ok).toBe(true);
    expect(pastIn({ van: '13:00', tot: '21:00' }, { uur_van: null, uur_tot: null }).ok).toBe(true);
  });

  it('schrijft de kolom Wie kort', () => {
    const opDag = mensenOpDag(zichtbareShiften(plan), '2027-01-26');
    expect(crewTekst({ crew: { mensen: [{ k: 'a' }, { k: 'b' }, { k: 'c' }] } }, opDag)).toBe('3 vrijwilligers: Ludo V., Mieke P. +1');
    expect(crewTekst({ crew: { mensen: [{ k: 'g' }] } }, opDag)).toBe('3 vrijwilligers: KSA Zonhoven');
    expect(crewTekst({ crew: { mensen: [], aantal: 4 } }, opDag, 10)).toBe('4 van 10 vrijwilligers');
    expect(crewTekst({ crew: null }, opDag)).toBe('');
    expect(crewTekst({ crew: { mensen: [{ k: 'zz', n: 'Oud O.' }] } }, opDag)).toBe('1 vrijwilliger: Oud O.');
  });

  it('leest een koppeling veilig en rekent dagen om naar datums', () => {
    expect(crewVanDag({ crew: { mensen: [{ n: 'zonder sleutel' }], aantal: -2 } })).toEqual({ mensen: [], aantal: null });
    expect(aantalVanDag({ crew: { mensen: [], aantal: 3 } })).toBe(3);
    expect(isoVan(plan, 'start', -3)).toBe('2027-01-26');
    expect(isoVan(plan, 'einde', 1)).toBe('2027-02-01');
  });
});

describe('vrijwilligers uit Crewdesk: tekenen', async () => {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { createElement: h } = await import('react');
  const { CrewKeuze, CrewDagKnop, CrewDagStrook, CrewMetWie } = await import('../components/fiche/CrewPlanning.jsx');
  const sh = zichtbareShiften(plan);
  const f = { plan, schrijven: true, wijzig: () => {}, planWijzig: () => {}, d: {} };

  it('werkbalk toont de gekozen taak', () => {
    const x = renderToStaticMarkup(h(CrewKeuze, { f }));
    expect(x).toContain('Vrijwilligers: Op- en afbouw');
  });

  it('dagknop en opengeklapte regel', () => {
    const td = [{ d: { id: 'd1', uur_van: '08:00:00', uur_tot: '16:00:00', crew: { mensen: [{ k: 'a', n: 'Ludo V.' }] } }, t: { id: 't1', titel: 'Nadarhekken' } }];
    const st = dagStand(sh, '2027-01-26', td);
    const knop = renderToStaticMarkup(h(CrewDagKnop, { stand: st, plaatsen: plaatsenOpDag(sh, '2027-01-26'), open: false, onKlik: () => {} }));
    expect(knop).toContain('6 vrijwilligers');
    expect(knop).toContain('1 aan een taak');
    expect(knop).toContain('5 vrij');
    expect(knop).toContain('1 nog niet ingepland');
    const strook = renderToStaticMarkup(h(CrewDagStrook, { f, iso: '2027-01-26', shiften: sh, stand: st, onTaak: () => {} }));
    expect(strook).toContain('08:00-17:00 · 4 plaatsen, 3 ingepland');
    expect(strook).toContain('KSA Zonhoven · 3');
    expect(strook).toContain('Nadarhekken');
    expect(strook).toContain('/admin/events/ev1/planning');
    expect(strook).not.toContain('Weg W.');
  });

  it('Met wie: gekozen namen, de keuzelijst in drie groepen', () => {
    const d = { id: 'd1', uur_van: '08:00:00', uur_tot: '16:00:00', crew: { mensen: [{ k: 'a', n: 'Ludo V.' }, { k: 'oud', n: 'Oud O.' }] } };
    const andere = new Map([['b', ['Signalisatie']]]);
    const x = renderToStaticMarkup(h(CrewMetWie, { f, dagen: [{ d, iso: '2027-01-26', naam: 'di 26 jan' }], shiften: sh, andereOp: () => andere, begin: 'd1' }));
    expect(x).toContain('Vrijwilligers uit Crewdesk');
    expect(x).toContain('niet meer ingepland');
    expect(x).toContain('Vrij en past in de uren');
    expect(x).toContain('Vrij, maar niet de hele taak');
    expect(x).toContain('Begint om 13:00, de taak start om 08:00');
    expect(x).toContain('Al aan een andere taak');
    expect(x).toContain('Signalisatie');
  });

  it('Met wie verschijnt niet op een dag zonder shiften', () => {
    const x = renderToStaticMarkup(h(CrewMetWie, { f, dagen: [{ d: { id: 'd9' }, iso: '2027-01-29', naam: 'vr 29 jan' }], shiften: sh, andereOp: () => new Map() }));
    expect(x).toBe('');
  });
});
