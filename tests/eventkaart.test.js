import { describe, it, expect, vi, beforeEach } from 'vitest';
import { maakNet, zoekRoute, maakStappen, opRoute, eilanden } from '@/components/eventkaart/route';
import { bladProjectie, passend } from '@/components/eventkaart/projectie';
import { metStandaard, samen, nieuweRegel } from '@/components/eventkaart/instellingen';
import { itemsVanRegel } from '@/components/eventkaart/uitplan';
import { zoekIn, score, nuEnStraks, isOpen, klok, bezig } from '@/components/eventkaart/publiek/zoek';
import { leesSvgVormen, maakIcoon } from '@/components/eventkaart/icoon';
import { keurIcoon } from '@/components/eventkaart/importeren';
import { vormSvg } from '@/components/eventkaart/svgvorm';
import { naarCmyk, svgBestand, pdfBestand, pdfBytes } from '@/components/eventkaart/uitvoer';
import { maakGegevens, metBezoek } from '@/components/eventkaart/publicatie';
import { BASIS_ICONEN } from '@/components/eventkaart/basisiconen';
import { iconenKaart } from '@/components/eventkaart/motor';
import { slugVan } from '@/components/eventkaart/slug';

const W = [{ l: [[0, 0], [100, 0], [200, 0]] }, { l: [[100, 0], [100, 100]], trap: true }, { l: [[200, 0], [200, 100], [101, 100]] }];
describe('routes over wandelwegen', () => {
  it('kiest de kortste weg, en zonder trappen de omweg', () => {
    const n = maakNet(W); const a = zoekRoute(n, [0, 0], [{ p: [100, 100], id: 'a' }]); expect(a.meter).toBeCloseTo(200, 0); expect(a.trap.some(Boolean)).toBe(true);
    const b = zoekRoute(n, [0, 0], [{ p: [100, 100], id: 'a' }], { zonderTrap: true }); expect(b.meter).toBeGreaterThan(390); expect(b.trap.some(Boolean)).toBe(false);
  });
  it('kiest het dichtste doel over de weg, niet in vogelvlucht', () => { const n = maakNet([{ l: [[0, 0], [300, 0], [300, 50], [0, 50]] }, { l: [[0, 0], [0, -90]] }]); expect(zoekRoute(n, [0, 0], [{ p: [0, 50], id: 'overkant' }, { p: [0, -90], id: 'verder' }]).doel.id).toBe('verder'); });
  it('sluit kruisende wegen aan en ziet losse delen', () => { const n = maakNet([{ l: [[0, 0], [100, 0]] }, { l: [[50, -50], [50, 50]] }, { l: [[500, 0], [600, 0]] }]); expect(zoekRoute(n, [0, 0], [{ p: [50, 50] }]).meter).toBeCloseTo(100, 0); expect(eilanden(n).aantal).toBe(2); expect(zoekRoute(n, [0, 0], [{ p: [600, 0] }])).toBe(null); });
  it('vertrek en doel op hetzelfde stuk', () => { const r = zoekRoute(maakNet([{ l: [[0, 0], [100, 0]] }]), [20, 0], [{ p: [30, 0] }]); expect(r.meter).toBeCloseTo(10, 1); });
  it('geeft bochten met de juiste kant (y naar beneden)', () => { const r = zoekRoute(maakNet([{ l: [[0, 0], [100, 0], [100, 100]] }]), [0, 0], [{ p: [100, 100] }]); const s = maakStappen(r); expect(s.map((x) => x.soort)).toEqual(['rechts', 'er']); expect(s[0].d).toBeGreaterThan(85); expect(s[0].d).toBeLessThan(115); });
  it('volgt de plaats op een route die zichzelf kruist', () => { const P = [[0, 0], [100, 0], [100, 50], [50, 50], [50, -50]]; expect(opRoute(P, [50, 0], 45).d).toBeCloseTo(50, 0); expect(opRoute(P, [50, 0], 245).d).toBeCloseTo(250, 0); });
});
describe('blad en instellingen', () => {
  it('rekent heen en terug, ook gedraaid', () => { const p = bladProjectie({ centrum: [2.9, 51.22], schaal: 2000, hoek: 30, papier: { formaat: 'A3' }, afloop: 3 }); const q = p.mm(p.ll([40, 60])); expect(q[0]).toBeCloseTo(40, 4); expect(q[1]).toBeCloseTo(60, 4); });
  it('past alle punten op het blad', () => { const P = [[2.9, 51.22], [2.91, 51.225]]; const u = passend(P, { formaat: 'A4' }, 20, 0.1); const p = bladProjectie({ ...u, hoek: 20, papier: { formaat: 'A4' }, afloop: 0 }); for (const x of P) { const [a, b] = p.mm(x); expect(a).toBeGreaterThan(0); expect(a).toBeLessThan(210); expect(b).toBeGreaterThan(0); expect(b).toBeLessThan(297); } });
  it('vult aan met standaarden en vervangt lijsten', () => { const i = metStandaard({ iconen: { maat: 12 } }); expect(i.iconen.maat).toBe(12); expect(i.iconen.ring).toBe(0.55); expect(samen({ a: [1, 2] }, { a: [3] }).a).toEqual([3]); expect(i.titel.aan).toBe(false); });
  it('een regel op laag volgt het plan, zonder verborgen items', () => { const g = { type: 'Point', coordinates: [0, 0] }; const L = [{ id: '1', laag_id: 'a', geometrie: g }, { id: '2', laag_id: 'a', geometrie: g, verborgen: true }, { id: '3', laag_id: 'b', geometrie: g }]; expect(itemsVanRegel(nieuweRegel({ bron: { soort: 'laag', laag: 'a' } }), L).map((x) => x.id)).toEqual(['1']); });
  it('maakt nette adressen', () => { expect(slugVan('WK Veldrijden – Oostende 2027!')).toBe('wk-veldrijden-oostende-2027'); });
});
describe('zoeken en programma', () => {
  const D = { soorten: [{ id: 't', naam: { nl: 'Toiletten', en: 'Toilets' }, zicht: 'zoom', zoek: ['wc'] }, { id: 'x', naam: { nl: 'Intern' }, zicht: 'niet' }], plekken: [{ id: 'p', s: 't', naam: { nl: 'The Beach Barn' }, tekst: { nl: 'Frietjes en bier' } }, { id: 'q', s: 'x', naam: { nl: 'Interne plek' } }], programma: [], paginas: [] };
  it('vindt synoniemen, andere talen, tikfouten en tekst', () => { expect(zoekIn(D, 'wc', 'nl')[0].id).toBe('t'); expect(zoekIn(D, 'toilet', 'en')[0].id).toBe('t'); expect(zoekIn(D, 'toilleten', 'nl')[0].id).toBe('t'); expect(zoekIn(D, 'friet', 'nl')[0].id).toBe('p'); expect(score('xyz', 'Toiletten')).toBe(0); });
  it('toont nooit wat niet zichtbaar is', () => { expect(zoekIn(D, 'intern', 'nl')).toEqual([]); });
  it('nu, straks en voorbij middernacht', () => { const P = [{ dag: '2027-01-30', van: '13:00', tot: '14:00' }, { dag: '2027-01-30', van: '15:00' }, { dag: '2027-01-30', van: '22:00', tot: '02:00' }]; const r = nuEnStraks(P, { dag: '2027-01-30', uur: '13:30' }); expect(r.nu).toHaveLength(1); expect(r.straks[0].van).toBe('15:00'); expect(bezig(P[2], { dag: '2027-01-31', uur: '01:00' })).toBe(true); expect(isOpen([{ dag: '2027-01-30', van: '10:00', tot: '12:00' }], { dag: '2027-01-30', uur: '12:00' })).toBe(false); expect(isOpen([], {})).toBe(null); });
  it('rekent in Belgische tijd', () => { expect(klok(new Date('2027-01-30T23:30:00Z'))).toEqual({ dag: '2027-01-31', uur: '00:30' }); });
});
describe('iconen en uitvoer', () => {
  it('basisset is geldig', () => { expect(BASIS_ICONEN.length).toBeGreaterThan(50); expect(new Set(BASIS_ICONEN.map((i) => i.sleutel)).size).toBe(BASIS_ICONEN.length); expect(BASIS_ICONEN.every(keurIcoon)).toBe(true); });
  it('herkent achtergrond en teken', () => { const v = maakIcoon(leesSvgVormen('<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="50" fill="#124c8c"/><rect x="30" y="30" width="40" height="40" fill="#fff"/></svg>')); expect(v).toHaveLength(1); expect(v[0].rol).toBe('teken'); });
  it('laat geen vreemde code door in de SVG', () => { const s = vormSvg({ d: 'M0 0"/><script>alert(1)</script>', vul: '"onload="x', lijn: 'red', dikte: '1"', kap: '"x' }); expect(s).not.toMatch(/script|onload|alert\(/); expect(s.match(/</g)).toHaveLength(1); expect(keurIcoon({ naam: 'x', vormen: [{ d: 'M0 0<script>' }] })).toBe(false); });
  it('CMYK: zwart, eigen waarden', () => { expect(naarCmyk('#000000')).toEqual([0, 0, 0, 1]); expect(naarCmyk('#124c8c', { '#124c8c': [100, 70, 10, 5] })).toEqual([1, 0.7, 0.1, 0.05]); });
  const scene = { b: 100, h: 50, afloop: 3, lagen: [{ id: 'a', naam: 'Laag & meer', vormen: [{ d: 'M0 0L10 0L10 10Z', vul: '#ff0000' }, { klip: 'M0 0L5 0L5 5Z', vormen: [{ d: 'M0 0C1 1 2 2 3 3', lijn: '#00ff00', dikte: 1, streep: [1, 1] }] }] }] };
  it('SVG in millimeter met benoemde lagen', () => { const s = svgBestand(scene); expect(s).toContain('width="106mm"'); expect(s).toContain('viewBox="-3 -3 106 56"'); expect(s).toContain('id="Laag &amp; meer"'); });
  it('PDF met snijformaat, afloop en CMYK', async () => { const d = await pdfBestand(scene, { kleur: 'cmyk', snijtekens: true }); const t = new TextDecoder('latin1').decode(pdfBytes(d)); expect(t).not.toContain('/Font <<'); const pt = 72 / 25.4; const box = (n) => t.match(new RegExp(`/${n} \\[([^\\]]+)\\]`))[1].trim().split(/\s+/).map(Number); const tr = box('TrimBox'); expect((tr[2] - tr[0]) / pt).toBeCloseTo(100, 1); expect((tr[3] - tr[1]) / pt).toBeCloseTo(50, 1); const bl = box('BleedBox'); expect((bl[2] - bl[0]) / pt).toBeCloseTo(106, 1); });
});
describe('wat online gaat', () => {
  it('bevat enkel wat gekozen is', () => {
    const pt = (x) => ({ type: 'Point', coordinates: x }); const items = [{ id: 'i1', laag_id: 'wc', naam: 'Interne naam leverancier X', notitie: 'geheim', geometrie: pt([2.9, 51.22]) }, { id: 'i2', laag_id: 'wc', naam: 'WC 2', geometrie: pt([2.9005, 51.2203]) }, { id: 'i3', laag_id: 'crew', naam: 'Crew office', geometrie: pt([2.9002, 51.2202]) }];
    const r1 = nieuweRegel({ id: 'r1', naam: { nl: 'Toiletten' }, bron: { soort: 'laag', laag: 'wc' }, icoon: 'basis-toilet' }); const r2 = nieuweRegel({ id: 'r2', naam: { nl: 'Crew' }, bron: { soort: 'laag', laag: 'crew' }, icoon: 'basis-punt' });
    const g = maakGegevens({ planNaam: 'Test', iconen: iconenKaart([]), grond: { og: null, bomen: [] }, gegevens: { items, elementen: new Map(), iconen: iconenKaart([]) }, kaartInst: { uitsnede: { centrum: [2.9, 51.22], schaal: 1000, hoek: 0 }, parcours: { aan: false }, regels: [r1, r2] }, bez: { wegen: [{ ll: [[2.9, 51.22], [2.901, 51.22]] }], instellingen: { soorten: { r2: { zicht: 'niet' } }, plekken: { i2: { aan: false } } } } });
    const t = JSON.stringify(g); expect(g.plekken.map((p) => p.id)).toEqual(['i1']); expect(t).not.toMatch(/leverancier|geheim|Crew/); expect(g.soorten[0].naam).toEqual({ nl: 'Toiletten' }); expect(g.wegen[0].l[1][0] - g.wegen[0].l[0][0]).toBeCloseTo(69.7, 0); expect(g.titel).toEqual({ nl: 'Test' });
  });
  it('standaard drie talen en geen knoppen', () => { expect(metBezoek({}).talen).toEqual(['nl', 'en', 'fr']); });
});

const db = vi.hoisted(() => ({ rij: null, rpc: [], pad: null }));
vi.mock('@/lib/supabase/admin', () => ({ supabaseAdmin: () => { const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: db.rij, error: null }) }; return { from: () => q, rpc: async (n, a) => { db.rpc.push([n, a]); return {}; }, storage: { from: () => ({ download: async (p) => { db.pad = p; return { data: new Blob(['x']) }; } }) } }; } }));
describe('publieke adressen', () => {
  const P = (slug, ...rest) => ({ params: Promise.resolve({ slug, rest }) }); beforeEach(() => { db.rij = { kaart_id: 'k', plan_id: 'pl', versie: 3, meldingen: [], gegevens: { v: 1 }, fotos: ['11111111-1111-1111-1111-111111111111'], titel: { nl: '<b>x' }, accent: '#112233' }; db.rpc = []; db.pad = null; });
  it('geeft versie, kaart en foto met de juiste bewaartijd', async () => { const { GET } = await import('@/app/k/[slug]/[...rest]/route'); expect(await (await GET(null, P('wk-27', 'nu.json'))).status).toBe(200); const k = await GET(null, P('wk-27', 'kaart-3.json')); expect(k.headers.get('cache-control')).toContain('immutable'); const oud = await GET(null, P('wk-27', 'kaart-2.json')); expect(oud.headers.get('cache-control')).not.toContain('immutable'); expect((await GET(null, P('wk-27', 'kaart-4.json'))).status).toBe(404); expect((await GET(null, P('wk-27', 'foto', '11111111-1111-1111-1111-111111111111.jpg'))).status).toBe(200); expect(db.pad).toBe('pl/bezoekers/11111111-1111-1111-1111-111111111111.jpg'); expect((await GET(null, P('wk-27', 'foto', '22222222-2222-2222-2222-222222222222.jpg'))).status).toBe(404); expect((await GET(null, P('wk-27', 'foto', '../x.jpg'))).status).toBe(404); });
  it('pagina zonder kaart is 404, titel wordt veilig gezet', async () => { const { GET } = await import('@/app/k/[slug]/route'); const r = await GET(null, P('wk-27')); const t = await r.text(); expect(t).toContain('&lt;b&gt;x'); expect(r.headers.get('content-security-policy')).toContain("script-src 'self'"); db.rij = null; expect((await GET(null, P('wk-27'))).status).toBe(404); expect((await GET(null, P('voorbeeld'))).status).toBe(200); });
  it('telt enkel woorden', async () => { const { POST } = await import('@/app/k/[slug]/[...rest]/route'); const req = (b) => ({ text: async () => b }); await POST(req(JSON.stringify([{ w: 'friet', n: true, ip: '1.2.3.4' }, { x: 1 }])), P('wk-27', 'zoek')); expect(db.rpc[0][1].p_woorden).toEqual([{ w: 'friet', n: true }]); expect((await POST(req('geen json'), P('wk-27', 'zoek'))).status).toBe(204); expect(db.rpc).toHaveLength(1); });
});
