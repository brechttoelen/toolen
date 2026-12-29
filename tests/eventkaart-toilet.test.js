import { describe, it, expect } from 'vitest';
import { koppelToiletten, isRolstoel } from '@/components/eventkaart/toilet';
import { bijSoort, zoekIn } from '@/components/eventkaart/publiek/zoek';
const maak = () => { const D = { soorten: [{ id: 'wc', naam: { nl: 'Toiletten' }, icoon: 'flcs-31', zicht: 'altijd' }, { id: 'rol', naam: { nl: 'Rolstoeltoilet' }, icoon: 'flcs-toilet-rolstoel', zicht: 'altijd' }, { id: 'los', naam: { nl: 'Toiletten' }, icoon: 'flcs-toilet-rolstoel', zicht: 'altijd' }, { id: 'eten', naam: { nl: 'Eten' }, zicht: 'altijd' }], plekken: [{ id: '1', s: 'wc' }, { id: '2', s: 'rol' }, { id: '3', s: 'los' }, { id: '4', s: 'eten' }] }; koppelToiletten(D.soorten, D.plekken); return D; };
describe('toiletten met een rolstoeltoilet erbij', () => {
  it('tellen mee bij Toiletten, en gewone toiletten niet bij rolstoel', () => { const D = maak(); expect(D.plekken.filter((p) => bijSoort(p, 'wc')).map((p) => p.id)).toEqual(['1', '2', '3']); expect(D.plekken.filter((p) => bijSoort(p, 'rol')).map((p) => p.id)).toEqual(['2']); expect(D.plekken.map((p) => !!p.toeg)).toEqual([false, true, true, false]); });
  it('zijn te vinden met rolstoel', () => { const D = maak(); const l = zoekIn(D, 'rolstoel', 'nl').map((x) => x.id); expect(l).toContain('rol'); expect(l).toContain('los'); expect(l).not.toContain('wc'); });
  it('laat andere soorten met rust', () => { expect(isRolstoel({ naam: { nl: 'Podium rolstoelen' } })).toBe(false); const s = [{ id: 'rol', naam: { nl: 'Rolstoeltoilet' } }]; const p = [{ id: '2', s: 'rol' }]; koppelToiletten(s, p); expect(p[0].ook).toBeUndefined(); });
});
