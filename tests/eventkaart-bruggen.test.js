import { describe, it, expect } from 'vitest';
import { brugSoort, splitsBruggen, verzetBrug, brugStap, telBruggen } from '@/components/eventkaart/brug';
import { kleefVormen, kleefAan } from '@/components/eventkaart/kleef';
import { metStandaard, nieuweRegel, nieuweZone } from '@/components/eventkaart/instellingen';
import { bladProjectie } from '@/components/eventkaart/projectie';
import { maakScene } from '@/components/eventkaart/scene';
import { iconenKaart } from '@/components/eventkaart/motor';
import { zoekRoute, maakNet, maakStappen } from '@/components/eventkaart/route';
import { wegDoelen } from '@/components/eventkaart/wegmenu';
import { maakGegevens } from '@/components/eventkaart/publicatie';

const st = (...soorten) => ({ stelling: { vakken: Object.fromEntries(soorten.map((s, i) => [`${i},0`, { soort: s }])) } });
const items = [{ id: 'a', naam: 'Brug 1', velden: st('helling', 'vloer') }, { id: 'b', naam: 'Brug 7', velden: st('trap', 'vloer') }, { id: 'c', naam: 'Brug 8 Rennersbrug', velden: st('trap', 'helling') }, { id: 'd', naam: 'Podium', velden: st('vloer', 'trap') }].map((x, i) => ({ ...x, geometrie: { type: 'Point', coordinates: [2.9 + i * 0.0004, 51.22] } }));
const regel = nieuweRegel({ id: 'r', naam: { nl: 'Brug' }, bron: { soort: 'items', ids: ['a', 'b', 'c'] } }); const inst = (o) => metStandaard({ uitsnede: { centrum: [2.9005, 51.22], schaal: 1000, hoek: 0 }, parcours: { aan: false }, regels: [regel], ...o });
const proj = (i) => bladProjectie({ ...i.uitsnede, papier: i.papier, afloop: 3 }); const teken = (i, x = {}) => maakScene(i, { proj: proj(i), og: null, bomen: [], items, elementen: new Map(), iconen: iconenKaart([]), ...x });

describe('bruggen: renners erover of publiek erover', () => {
  it('herkent de soort uit naam en stelling', () => { expect(items.map(brugSoort)).toEqual(['renners', 'publiek', 'renners', null]); expect(telBruggen(items)).toEqual({ renners: 2, publiek: 1 }); });
  it('splitst een regel, met verschuivingen, en zet er een terug', () => {
    const i = inst({ schuif: { 'r:b': [1, 2], 'l:r:b': [3, 4], 'r:a': [5, 6] }, wijs: { 'r:b': [7, 8] } }); const u = splitsBruggen(i, 'r', items, 'n', iconenKaart([])); expect(u.regels.map((r) => [r.id, r.brug, r.bron.ids, r.icoon])).toEqual([['r', 'renners', ['a', 'c'], 'basis-brug-onder'], ['n', 'publiek', ['b'], 'basis-brug-trap']]); expect(u.schuif).toEqual({ 'n:b': [1, 2], 'l:n:b': [3, 4], 'r:a': [5, 6] }); expect(u.wijs).toEqual({ 'n:b': [7, 8] });
    const v = verzetBrug({ ...i, ...u }, 'r', ['c'], items); expect(v.velden.regels.map((r) => r.bron.ids)).toEqual([['a'], ['b', 'c']]); expect(splitsBruggen(i, 'r', items, 'n', new Map([['flcs-brug-onder', {}]])).regels[0].icoon).toBe('flcs-brug-onder');
  });
  it('de gsm zegt onder of over', () => { expect([brugStap(null, 'flcs-brug-onder'), brugStap({ brug: 'publiek' }, 'x'), brugStap(null, 'flcs-55'), brugStap(null, 'flcs-1')]).toEqual(['onder', 'trapover', 'brug', null]); const r = zoekRoute(maakNet([{ l: [[0, 0], [200, 0]] }]), [0, 0], [{ p: [200, 0] }]); expect(maakStappen(r, { bruggen: [[100, 0, 'onder']] }).map((s) => s.soort)).toEqual(['onder', 'er']); });
});
describe('wijspunt, namen en lagen', () => {
  it('het wijspunt verschuift, het icoon blijft', () => { const a = teken(inst()).plekken.find((p) => p.sleutel === 'r:a'); const i = inst({ wijs: { 'r:a': [20, 0] }, schuif: { 'r:a': [-20, 0] } }); const b = teken(i).plekken.find((p) => p.sleutel === 'r:a'); expect(b.ax - a.ax).toBeCloseTo(20, 1); expect(b.x).toBeCloseTo(a.ax, 1); });
  it('een los icoon met wijspunt', () => { const p = teken(inst({ regels: [], los: [{ id: 'x', soort: 'icoon', ll: [2.9005, 51.22], wijst: [2.9009, 51.22], icoon: 'basis-info' }] })).plekken[0]; expect(p.x).toBeCloseTo(148.5, 0); expect(p.ax).toBeGreaterThan(170); });
  it('een los icoon dat met de hand gezet is, blijft op de parcourslijn', () => { const lijn = { id: 'p', naam: 'Parcours', geometrie: { type: 'LineString', coordinates: [[2.8995, 51.22], [2.9015, 51.22]] } }; const x = (o) => teken(inst({ regels: [], parcours: { aan: true, items: ['p'] }, los: [{ id: 'x', soort: 'icoon', ll: [2.9005, 51.22], icoon: 'basis-start', ...o }] }), { items: [lijn] }).plekken[0]; const v = x({ vast: true }); expect(Math.hypot(v.x - v.ax, v.y - v.ay)).toBe(0); const n = x({}); expect(Math.hypot(n.x - n.ax, n.y - n.ay)).toBeGreaterThan(3); });
  const og = { zee: [], nat: [], zand: [], groen: [], piste: [], water: [], wegen: [], bedding: [], spoor: [], trein: [], haltes: [], straten: [], gebouwen: [{ h: 6, r: [[[-10, -10], [10, -10], [10, 10], [-10, 10]]] }] }; const z = nieuweZone('eten', [[2.9002, 51.2198], [2.9008, 51.2198], [2.9008, 51.2202], [2.9002, 51.2202]]);
  it('zones liggen onder de gebouwen, tenzij je het anders kiest', () => { const l = (o) => teken(inst({ toon: { straten: false, haltes: false }, zones: [{ ...z, ...o }] }), { og }).lagen.map((x) => x.id); const a = l({}); expect(a.indexOf('zones')).toBeLessThan(a.indexOf('gebouwen')); expect(a.indexOf('zones')).toBeGreaterThan(-1); const b = l({ boven: true }); expect(b.indexOf('zonesboven')).toBeGreaterThan(b.indexOf('gebouwen')); });
  it('een gebouw krijgt een naam die je kan verslepen en weghalen', () => { const i = inst({ toon: { straten: false, haltes: false }, herkenning: [{ id: 'g', ll: [2.9005, 51.22], naam: { nl: 'Kursaal' }, inKleur: false }], schuif: { 'h:g': [5, 0] } }); const S = teken(i, { og }); expect(S.zoneNamen[0]).toMatchObject({ t: 'Kursaal', gebouw: 'g' }); expect(S.zoneNamen[0].x).toBeCloseTo(153.5, 0); expect(S.lagen.some((l) => l.id === 'herkenning')).toBe(false); const n = S.zoneNamen[0]; const d = wegDoelen({ p: [n.x, n.y], z: 3, hit: { soort: 'zonenaam', id: n.sleutel, naam: n }, scene: S, inst: i, items, elementen: new Map(), proj: proj(i) })[0]; expect(d.weg.waarde[0].naam).toEqual({}); });
  it('een punt klikt vast op een hoek, anders op de rand', () => { const i = inst(); const k = kleefVormen({ gebouwen: og.gebouwen, proj: proj(i) }); const [x, y] = proj(i).vanM([10, 10]); expect(kleefAan(k, [x + 1, y - 1], 5).p[0]).toBeCloseTo(x, 5); const r = kleefAan(k, [x + 1, y + 10], 5); expect(r.vast).toBe(true); expect(r.p[1]).toBeCloseTo(y + 10, 5); expect(kleefAan(k, [x + 30, y], 5).vast).toBe(false); });
});
describe('de digitale kaart volgt de drukkaart', () => {
  it('zelfde plaats, geen bollen voor tenten, en een eigen expo-icoon opent de lijst', () => {
    const it2 = [...items, { id: 't', naam: 'Pagode intern', geometrie: { type: 'Polygon', coordinates: [[[2.9001, 51.2203], [2.9003, 51.2203], [2.9003, 51.2204], [2.9001, 51.2203]]] } }, { id: 'e', naam: 'Stand', geometrie: { type: 'Point', coordinates: [2.9002, 51.2196] } }];
    const druk = inst({ regels: [{ ...regel, samen: 0 }, nieuweRegel({ id: 'tent', naam: { nl: 'Tenten' }, vorm: 'blok', bron: { soort: 'items', ids: ['t'] } })], schuif: { 'r:a': [-12, 4] }, expo: { aan: false }, los: [{ id: 'x', soort: 'icoon', ll: [2.9002, 51.2196], icoon: 'basis-info', kleur: '#111111', naam: { nl: 'Expo Zone' } }] });
    const G = (soorten = {}) => maakGegevens({ kaartInst: druk, bez: { instellingen: { soorten } }, grond: { og: null, bomen: [] }, gegevens: { items: it2, elementen: new Map(), expo: { inst: {}, rijen: [{ id: 's', nummer: '1', naam: 'Santini', categorie: 'shop', items: ['e'], op_kaart: true, op_druk: true, gegevens: {} }] } }, iconen: iconenKaart([]), planNaam: 'P' });
    const g = G(); const S = teken(druk, { items: it2 }); for (const p of S.plekken.filter((q) => q.regel)) { const q = g.plekken.find((x) => x.id === p.item.id); expect(q.ix ?? q.x).toBeCloseTo(p.x, 0); expect(q.iy ?? q.y).toBeCloseTo(p.y, 0); }
    expect(g.soorten.filter((s) => !s.expo).every((s) => s.zicht === 'altijd' && !s.stil)).toBe(true); expect(g.soorten.some((s) => s.id === 'tent')).toBe(false); expect(g.soorten.find((s) => s.id === 'los-x').opent).toBe('expo'); expect(g.expo).toMatchObject({ icoon: 'basis-info', punten: [] });
    const t = G({ tent: { zicht: 'altijd' } }); expect(t.soorten.find((s) => s.id === 'tent').stil).toBe(true); expect(JSON.stringify(t)).not.toContain('Pagode intern');
  });
});
