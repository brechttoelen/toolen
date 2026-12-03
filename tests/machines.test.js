import { test, expect } from 'vitest';
import { machineSoorten, vrijVoorTaak, soortRooster, toewijzingen, dagRang } from '../components/fiche/machines';

const plan = { id: 'p', wedstrijd_van: '2027-01-30', wedstrijd_tot: '2027-01-31' };
const f = (extra = {}) => ({
  plan, items: [], lagen: [], elementen: [{ id: 'el', naam: 'Gator diesel', categorie: 'Machines' }],
  d: {
    leveranciers: [{ id: 'L', naam: 'Machinehuur' }, { id: 'G', naam: 'Gigant' }], personen: [],
    site_leveranciers: [{ id: 'sl', leverancier_id: 'L' }],
    leveringen: [{ id: 'lv', site_leverancier_id: 'sl', soort: 'levering', anker: 'start', dag: -20 }, { id: 'op', site_leverancier_id: 'sl', soort: 'ophaling', anker: 'einde', dag: 3 }],
    bestelregels: [{ id: 'r1', site_leverancier_id: 'sl', wat: 'Gator diesel', aantal: 3, eenheid: 'st', levering_id: 'lv', ophaling_id: 'op' },
      { id: 'r2', site_leverancier_id: 'sl', wat: 'Koffie', aantal: 10, eenheid: 'st' }],
    taken: [{ id: 't1', titel: 'Opbouw VIP', wie_leverancier_id: 'G' }, { id: 't2', titel: 'Hekwerken' }],
    taak_dagen: [{ id: 'd1', taak_id: 't1', anker: 'start', dag: -10 }, { id: 'd2', taak_id: 't1', anker: 'start', dag: -9 }, { id: 'd3', taak_id: 't2', anker: 'start', dag: -9 }],
    taak_machines: [{ id: 'm1', taak_id: 't1', soort: 'Gator diesel', nummer: '001' }, { id: 'm2', taak_id: 't1', soort: 'Gator diesel', nummer: '002' }, { id: 'm3', taak_id: 't2', soort: 'Gator diesel', nummer: '003' }],
    ...extra,
  },
});

test('machines: soorten uit de bestelling, per soort geteld met volgnummers', () => {
  const s = machineSoorten(f());
  expect(s.map((x) => x.naam)).toEqual(['Gator diesel']);
  expect(s[0].totaal).toBe(3); expect(s[0].nummers).toEqual(['001', '002', '003']);
});
test('machines: vrij voor een taak telt wat andere taken op dezelfde dagen hebben', () => {
  const ff = f(); const so = machineSoorten(ff)[0];
  const v1 = vrijVoorTaak(ff, so, 't1');
  expect(v1.totaal).toBe(3); expect(v1.vrij).toBe(2); expect(v1.vrijeNummers).toEqual(['001', '002']); expect(v1.door).toEqual(['Hekwerken']);
  const v2 = vrijVoorTaak(ff, so, 't2');
  expect(v2.vrij).toBe(1); expect(v2.vrijeNummers).toEqual(['003']);
});
test('machines: rooster toont te kort en wie welk nummer heeft', () => {
  const ff = f({ taak_machines: [{ id: 'm1', taak_id: 't1', soort: 'Gator diesel', nummer: '001' }, { id: 'm2', taak_id: 't1', soort: 'Gator diesel', nummer: '002' }, { id: 'm3', taak_id: 't2', soort: 'Gator diesel', nummer: '002' }, { id: 'm4', taak_id: 't2', soort: 'Gator diesel', nummer: '003' }] });
  const so = machineSoorten(ff)[0]; const r = soortRooster(ff, so, toewijzingen(ff));
  const dag9 = dagRang(plan, 'start', -9);
  expect(r.perDag.get(dag9).vrij).toBe(-1);
  expect(r.perNummer.get('002').get(dag9)).toHaveLength(2);
  expect(r.perNummer.get('001').get(dag9)[0].wie).toBe('Gigant');
});
test('machines: blokje met een eigen periode, zonder taak, telt mee en blokkeert zijn nummer', () => {
  const ff = f({ taak_machines: [{ id: 'b1', taak_id: null, soort: 'Gator diesel', nummer: '001', anker: 'start', dag: -10, dagen: 3, label: 'Gigant' }] });
  const al = toewijzingen(ff);
  expect(al[0].dagen.map((d) => d.dag)).toEqual([-10, -9, -8]); expect(al[0].wie).toBe('Gigant');
  const so = machineSoorten(ff)[0];
  const v = vrijVoorTaak(ff, so, 't2', al);
  expect(v.vrij).toBe(2); expect(v.vrijeNummers).toEqual(['002', '003']);
});
test('machines: zelfde machine met een andere periode krijgt eigen nummers en eigen dagen', () => {
  const ff = f({
    leveringen: [{ id: 'lv', site_leverancier_id: 'sl', soort: 'levering', anker: 'start', dag: -20 }, { id: 'op', site_leverancier_id: 'sl', soort: 'ophaling', anker: 'start', dag: -12 },
      { id: 'lv2', site_leverancier_id: 'sl', soort: 'levering', anker: 'start', dag: -5 }, { id: 'op2', site_leverancier_id: 'sl', soort: 'ophaling', anker: 'einde', dag: 2 }],
    bestelregels: [{ id: 'r1', site_leverancier_id: 'sl', wat: 'Gator diesel', aantal: 2, eenheid: 'st', levering_id: 'lv', ophaling_id: 'op' },
      { id: 'r3', site_leverancier_id: 'sl', wat: 'Gator diesel', aantal: 1, eenheid: 'st', levering_id: 'lv2', ophaling_id: 'op2', volgorde: 2 }],
    taak_machines: [],
  });
  const so = machineSoorten(ff)[0];
  expect(so.eenheden.map((e) => e.nummer)).toEqual(['001', '002', '003']);
  expect(so.eenheden[2].van).toBe(dagRang(plan, 'start', -5));
  // Taak t2 staat op dag -9: buiten beide periodes, dus geen enkel nummer vrij.
  expect(vrijVoorTaak(ff, so, 't2').vrijeNummers).toEqual([]);
});
test('machines: bewaarde volgnummers blijven vast als een andere regel verandert', async () => {
  const { nummersTeBewaren } = await import('../components/fiche/machines');
  const basis = { leveringen: [], taak_machines: [],
    bestelregels: [{ id: 'a', site_leverancier_id: 'sl', wat: 'Gator diesel', aantal: 1, volgorde: 0, machine_nummers: ['001'] }, { id: 'b', site_leverancier_id: 'sl', wat: 'Gator diesel', aantal: 1, volgorde: 1, machine_nummers: ['002'] }] };
  // Regel a krijgt er een toestel bij: het nieuwe wordt 003, regel b blijft 002.
  const ff = f({ ...basis, bestelregels: [{ ...basis.bestelregels[0], aantal: 2 }, basis.bestelregels[1]] });
  const so = machineSoorten(ff)[0];
  expect(so.regels[0].nummers).toEqual(['001', '003']); expect(so.regels[1].nummers).toEqual(['002']);
  expect(so.nummers).toEqual(['001', '002', '003']);
  expect(nummersTeBewaren([so])).toEqual([{ id: 'a', machine_nummers: ['001', '003'] }]);
});

test('machines: een accessoire staat vlak onder zijn machine, met eigen volgnummers', () => {
  const base = f().d.bestelregels;
  const ff = f({ bestelregels: [...base,
    { id: 'r3', site_leverancier_id: 'sl', wat: 'Aanhangwagen', aantal: 1, eenheid: 'st', machine: true },
    { id: 'r4', site_leverancier_id: 'sl', wat: 'Trekhaak', aantal: 2, eenheid: 'st', machine: true, machine_bij: 'Gator diesel', levering_id: 'lv', ophaling_id: 'op' },
    { id: 'r5', site_leverancier_id: 'sl', wat: 'Zeil', aantal: 1, eenheid: 'st', machine: true, machine_bij: 'Bestaat niet' }] });
  const s = machineSoorten(ff);
  expect(s.map((x) => x.naam)).toEqual(['Aanhangwagen', 'Gator diesel', 'Trekhaak', 'Zeil']);
  const tr = s.find((x) => x.naam === 'Trekhaak');
  expect(tr.bij).toBe('gator diesel'); expect(tr.bijNaam).toBe('Gator diesel'); expect(tr.nummers).toEqual(['001', '002']);
  expect(s.find((x) => x.naam === 'Gator diesel').accessoires.map((x) => x.naam)).toEqual(['Trekhaak']);
  expect(s.find((x) => x.naam === 'Zeil').bij).toBeUndefined();
});

test('machines op de gsm: per dag wie welk toestel heeft en wat vrij is', async () => {
  const { machinesOpDag } = await import('../components/mobiel/Machines');
  const ff = f();
  const op9 = machinesOpDag(ff, dagRang(plan, 'start', -9));
  expect(op9).toHaveLength(1);
  expect(op9[0]).toMatchObject({ beschikbaar: 3, gebruikt: 3 });
  expect(op9[0].rijen.map((r) => [r.nummer, r.wie.map((w) => w.bij.titel)])).toEqual([['001', ['Opbouw VIP']], ['002', ['Opbouw VIP']], ['003', ['Hekwerken']]]);
  const op10 = machinesOpDag(ff, dagRang(plan, 'start', -10));
  expect(op10[0].gebruikt).toBe(2); expect(op10[0].rijen[2]).toMatchObject({ nummer: '003', op: true, wie: [] });
  // Voor de levering: niet op de site, en zonder toewijzingen valt de soort weg.
  expect(machinesOpDag(ff, dagRang(plan, 'start', -25))).toEqual([]);
});
