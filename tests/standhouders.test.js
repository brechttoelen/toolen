import { describe, it, expect, vi, beforeEach } from 'vitest';
import { schoonGegevens, webadres, verschil, neemOver, statusVan, kandidaten, vindPlaats, plannen, raadKolommen, metExpo, standenVoor, opNummer } from '@/components/eventkaart/stand';
import { leesCsv, leesXlsx, leesBlad } from '@/components/eventkaart/rekenblad';
import { maakXlsx } from '@/components/maps/tabelExport';
import { maakScene } from '@/components/eventkaart/scene';
import { bladProjectie } from '@/components/eventkaart/projectie';
import { metStandaard, nieuweRegel } from '@/components/eventkaart/instellingen';
import { iconenKaart } from '@/components/eventkaart/motor';
import { maakGegevens } from '@/components/eventkaart/publicatie';
import { zoekIn } from '@/components/eventkaart/publiek/zoek';

const LOGO = '11111111-1111-1111-1111-111111111111';
const vak = (x, y) => ({ type: 'Polygon', coordinates: [[[x, y], [x + 0.00004, y], [x + 0.00004, y + 0.00003], [x, y + 0.00003], [x, y]]] });
const I = [
  { id: 'a', laag_id: 'p', naam: 'Belgian Cycling 1', geometrie: vak(2.9004, 51.22) }, { id: 'b', laag_id: 'p', naam: 'Belgian Cycling 2', geometrie: vak(2.9005, 51.22) },
  { id: 'c', laag_id: 'p', naam: null, element_id: 'e', geometrie: vak(2.9001, 51.22) }, { id: 'd', laag_id: 'p', naam: 'Kabel', geometrie: { type: 'LineString', coordinates: [[2.9, 51.22], [2.91, 51.22]] } },
];
const E = new Map([['e', { naam: 'Santini booth · showroomwagen (Renault)' }]]);
const rij = (o) => ({ id: 's1', nummer: '7', naam: 'Belgian Cycling', categorie: 'vereniging', items: ['a', 'b'], plaats: null, gegevens: { kort: { nl: 'Wielerbond' }, web: 'https://belgiancycling.be/', logo: LOGO, zoek: ['vergunning'] }, contact: 'Jan Geheim', email: 'jan@geheim.be', op_kaart: true, op_druk: true, token: 'f'.repeat(40), voorstel: { kort: { nl: 'Nog niet goedgekeurd' } }, voorstel_status: 'ingezonden', ...o });

describe('gegevens van een standhouder', () => {
  it('laat enkel bekende, veilige gegevens door', () => {
    const g = schoonGegevens({ kort: { nl: `  Hoi\u202e ${'x'.repeat(200)}`, xx: 'nee' }, tekst: 'geen object', web: 'javascript:alert(1)', betalen: ['kaart', 'goud'], uren: [{ dag: '2027-01-30', van: '10:00', tot: '25:00' }, { dag: 'x', van: '10:00' }], logo: '../../geheim', foto: LOGO, email: 'x', token: 'y' });
    expect(g.kort.nl).toHaveLength(90); expect(g.kort.nl).not.toMatch(/\u202e/); expect(Object.keys(g.kort)).toEqual(['nl']);
    expect(g).toMatchObject({ tekst: {}, web: '', betalen: ['kaart'], uren: [{ dag: '2027-01-30', van: '10:00', tot: '' }], logo: null, foto: LOGO });
    expect(g.email).toBeUndefined(); expect(g.token).toBeUndefined(); expect(schoonGegevens(null).web).toBe('');
  });
  it('kijkt het webadres na', () => { expect(webadres('beobank.be')).toBe('https://beobank.be/'); for (const u of ['https://a:b@x.be', 'data:text/html,x', 'zomaar', 'javascript:alert(1)']) expect(webadres(u)).toBe(''); });
  it('toont wat verandert en neemt enkel over wat je kiest', () => {
    const g = { kort: { nl: 'Oud' }, zoek: ['x'] }; const v = { kort: { nl: 'Nieuw' }, web: 'x.be' };
    expect(verschil(g, v)).toEqual(['kort', 'web']); expect(neemOver(g, v, ['web'])).toEqual({ kort: { nl: 'Oud' }, zoek: ['x'], web: 'https://x.be/' }); expect(neemOver(g, { ...v, zoek: ['hack'] }, ['zoek']).zoek).toEqual(['x']);
    expect(statusVan(rij())[0]).toBe('nakijken'); expect(statusVan(rij({ voorstel_status: null }))[0]).toBe('klaar'); expect(statusVan(rij({ voorstel_status: null, items: [] }))[0]).toBe('plaats');
  });
  it('sorteert op nummer', () => { expect(['10', '', '2', 'A1'].map((n) => ({ nummer: n, naam: 'x' })).sort(opNummer).map((x) => x.nummer)).toEqual(['2', '10', 'A1', '']); expect(standenVoor(null, 'druk')).toEqual([]); });
});

describe('uit het plan en uit Excel', () => {
  it('zelfde naam met een volgnummer is één stand, van west naar oost', () => {
    const K = kandidaten(I, E); expect(K.map((k) => [k.naam, k.items.length])).toEqual([['Santini booth', 1], ['Belgian Cycling', 2]]); expect(kandidaten(I, E, new Set(['c']))).toHaveLength(1);
    expect(vindPlaats('Santini', K).items[0].id).toBe('c'); expect(vindPlaats('Koninklijke Belgian Cycling vzw', K).naam).toBe('Belgian Cycling'); expect(vindPlaats('Ethias', K)).toBe(null);
  });
  it('leest Excel en CSV', async () => {
    const x = await maakXlsx([{ naam: 'Lijst', rijen: [['Bedrijf', 'Stand nr', 'Type', 'E-mail'], ['Santini & co', 1, 'Shop', 'a@b.be'], ['Belgian Cycling', '2', 'Bond', 'fout'], ['', '', '', '']] }]);
    const r = await leesXlsx(await x.arrayBuffer()); expect(r).toEqual([['Bedrijf', 'Stand nr', 'Type', 'E-mail'], ['Santini & co', '1', 'Shop', 'a@b.be'], ['Belgian Cycling', '2', 'Bond', 'fout']]);
    expect(leesCsv('\ufeffnaam;info\r\n"A; B";"zegt ""hoi"" nu"\r\n')).toEqual([['naam', 'info'], ['A; B', 'zegt "hoi" nu']]); await expect(leesBlad({ name: 'oud.xls', size: 1 })).rejects.toThrow(/xlsx/);
    const kol = raadKolommen(r[0]); expect(kol).toMatchObject({ naam: 0, nummer: 1, categorie: 2, email: 3, kort: -1 });
    const bestaand = [rij({ id: 'oud', nummer: '9', items: [], gegevens: { kort: { nl: 'Zelf getypt' } } })]; const P = plannen(r.slice(1), kol, { bestaand, K: kandidaten(I, E), expo: metExpo({}) });
    expect(P.lijst.map((q) => [q.oud?.id || null, q.velden.nummer, q.velden.categorie, q.velden.email, q.velden.items])).toEqual([[null, '1', 'shop', 'a@b.be', ['c']], ['oud', '9', 'vereniging', 'jan@geheim.be', ['a', 'b']]]);
    expect(P.lijst[1].velden.gegevens.kort).toEqual({ nl: 'Zelf getypt' }); expect(P.nieuweCats.map((c) => c.naam.nl)).toEqual(['Bond']);
    const Q = plannen([['Santini', '', '', '']], kol, { bestaand: [rij({ id: 'x', naam: 'Santini booth' }), rij({ id: 'y', naam: 'Ethias' })], K: [], expo: metExpo({}) }); expect(Q.lijst.map((q) => [q.oud?.id, q.velden.naam])).toEqual([['x', 'Santini booth']]);
  });
});

describe('op de kaart', () => {
  const kaartInst = { uitsnede: { centrum: [2.9004, 51.22], schaal: 1000, hoek: 0 }, parcours: { aan: false } }; const G = (o) => ({ items: I, elementen: E, iconen: iconenKaart([]), expo: { inst: {}, rijen: [rij(o)] } });
  it('drukkaart: nummer, kleur en lijst', () => {
    const i = metStandaard({ ...kaartInst, regels: [nieuweRegel({ id: 'r', naam: { nl: 'Tenten' }, vorm: 'blok', bron: { soort: 'laag', laag: 'p' } })] }); const t = (o, e = {}) => maakScene(metStandaard({ ...i, expo: { ...i.expo, weergave: 'nummers', ...e } }), { proj: bladProjectie({ ...i.uitsnede, papier: i.papier, afloop: 3 }), og: null, bomen: [], ...G(o) });
    const S = t(); expect(S.plekken.filter((p) => p.stand).map((p) => p.nr)).toEqual(['7']); expect(S.vakken.expo).toBeTruthy(); expect(S.lagen.find((l) => l.id === 'tenten').vormen.some((v) => v.vul === '#1f7a3c')).toBe(true);
    const Q = t({}, { weergave: 'icoon' }); expect(Q.plekken.map((p) => [p.expo, p.icoon, p.naam])).toEqual([[true, 'basis-expo', 'Expozone']]); expect(Q.vakken.expo).toBeFalsy(); expect(Q.legende.some((l) => l.id === 'expo')).toBe(true); expect(metStandaard({}).expo.weergave).toBe('icoon');
    expect(t({ op_druk: false }).vakken.expo).toBeFalsy(); expect(t({}, { aan: false }).plekken).toHaveLength(0); expect(JSON.stringify(S.lagen)).not.toMatch(/NaN|undefined/);
  });
  it('online: geen contactgegevens, links of voorstellen', () => {
    const m = (o, e, i) => maakGegevens({ planNaam: 'T', iconen: iconenKaart([]), grond: { og: null, bomen: [] }, gegevens: { ...G(o), ...(e ? { expo: { inst: e, rijen: [rij(o)] } } : {}) }, kaartInst, bez: { instellingen: { knoppen: [{ soort: 'expo', id: '' }], ...i } } });
    const g = m(); expect(JSON.stringify(g)).not.toMatch(/Geheim|geheim|ffffffff|goedgekeurd|"items"/); expect(g.expo.naam.nl).toBe('Expozone'); expect(g.plekken[0]).toMatchObject({ id: 'stand-s1', nr: '7', naam: { nl: 'Belgian Cycling' }, web: 'https://belgiancycling.be/', zoek: ['vergunning'] });
    expect(g.fotos).toEqual([LOGO]); expect(g.knoppen).toHaveLength(1); expect(m({ op_kaart: false }).knoppen).toHaveLength(0); expect(m({}, { zicht: 'niet' }).plekken).toHaveLength(0); const zonder = m({}, null, { expo: false }); expect(zonder.plekken).toHaveLength(0); expect(zonder.expo).toBeUndefined(); expect(zonder.knoppen).toHaveLength(0);
    expect(zoekIn(g, 'vergunning', 'nl')[0].id).toBe('stand-s1'); expect(zoekIn(g, 'expozone', 'nl')[0].soort).toBe('expo');
  });
});

const st = vi.hoisted(() => ({ fiche: null, rpc: [], op: [] }));
vi.mock('@/lib/supabase/admin', () => ({ supabaseAdmin: () => ({ rpc: async (n, a) => { st.rpc.push([n, a]); return { data: n === 'stand_fiche' ? st.fiche : n === 'stand_foto_mag' ? (st.fiche?.open ? 'plan' : null) : true, error: null }; }, storage: { from: () => ({ upload: async (p) => { st.op.push(p); return { error: null }; } }) } }) }));
describe('invulpagina', () => {
  const T = 'a'.repeat(40); const P = (token, ...rest) => ({ params: Promise.resolve({ token, rest }) }); const A = () => import('@/app/s/[token]/route'); const B = () => import('@/app/s/[token]/[...rest]/route'); beforeEach(() => { st.fiche = { naam: 'X', gegevens: {}, voorstel: null, open: true }; st.rpc = []; st.op = []; });
  it('verkeerde link geeft 404 en vraagt niets aan de databank', async () => { const r = await (await A()).GET(null, P('kort')); expect(r.status).toBe(404); expect(st.rpc).toEqual([]); expect(r.headers.get('cache-control')).toMatch(/no-store/); expect(r.headers.get('referrer-policy')).toBe('no-referrer'); });
  it('stuurt enkel opgekuiste velden door, en niets als het gesloten is', async () => {
    const a = await A(); const req = (b) => ({ text: async () => b }); expect((await a.POST(req(JSON.stringify({ kort: { nl: 'Hoi' }, organisatie_id: 'x', web: 'javascript:1' })), P(T))).status).toBe(200);
    const v = st.rpc.find((q) => q[0] === 'stand_insturen')[1].p_voorstel; expect(v.kort).toEqual({ nl: 'Hoi' }); expect(v.web).toBe(''); expect(v.organisatie_id).toBeUndefined();
    expect((await a.POST(req('{'), P(T))).status).toBe(400); expect((await a.POST(req('x'.repeat(50000)), P(T))).status).toBe(413); st.fiche.open = false; expect((await a.POST(req('{}'), P(T))).status).toBe(403);
  });
  it('neemt enkel een echte jpg aan', async () => {
    const b = await B(); const req = (u, n = u.length) => ({ headers: new Headers({ 'content-length': String(n) }), arrayBuffer: async () => u.buffer }); const jpg = new Uint8Array(200); jpg.set([0xff, 0xd8, 0xff]);
    expect((await b.POST(req(new Uint8Array(200)), P(T, 'foto'))).status).toBe(415); expect((await b.POST(req(jpg, 9e6), P(T, 'foto'))).status).toBe(413);
    const r = await b.POST(req(jpg), P(T, 'foto')); expect(r.status).toBe(200); expect(st.op[0]).toMatch(/^plan\/bezoekers\/[0-9a-f-]{36}\.jpg$/); st.fiche.open = false; expect((await b.POST(req(jpg), P(T, 'foto'))).status).toBe(403);
    expect((await b.GET(null, P(T, 'foto', `${LOGO}.jpg`))).status).toBe(404);
  });
});
