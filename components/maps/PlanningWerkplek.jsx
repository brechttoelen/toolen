'use client';

// Werkplek Planning (ontwerp K1): links wat op de kaart nog niet volledig gepland is, per leverancier en per soort
// materiaal, met welke stap ontbreekt. Een klik op een groep licht ze op de kaart op en opent rechts Inplannen
// (PlanningBlok voor die items: levering, plaatsen, weghalen, ophaling, met bestaande regels of leverpunten).
import { useMemo, useState } from 'react';
import { herkomstVan } from './stijl';
import { regelsVoor, heeftSoort } from '../fiche/itemPlanning';
import Blok from './blok';
import { Samenvatting } from './paneelstijl';
import Info from './info';
import { ZoekVeld, zoekPast } from '../ZoekVeld';

const STAPPEN = [['levering', 'Levering'], ['plaatsen', 'Plaatsen'], ['weghalen', 'Weghalen'], ['ophaling', 'Ophaling']];
const ZONDER = 'Zonder leverancier';

// Per item welke stappen nog ontbreken. Enkel elementen op de kaart (geen vrije vormen, niet verborgen, niet binnen).
export function openStappen(d, items, elementenMap, std = null) {
  const uit = [];
  if (!d || d.fout) return uit;
  for (const it of items) {
    if (!it.element_id || it.verborgen || it.velden?.binnen) continue;
    const el = elementenMap.get(it.element_id); if (!el) continue;
    const r = regelsVoor(d, [it]);
    const open = STAPPEN.map(([k]) => k).filter((k) => !heeftSoort(r, k));
    if (!open.length) continue;
    const lev = herkomstVan(it, el, std) || ZONDER;
    uit.push({ it, el, lev, open, niets: r.length === 0 });
  }
  return uit;
}

export function groepeer(rijen, stap) {
  const per = new Map();
  for (const x of rijen) {
    if (stap !== 'alles' && !x.open.includes(stap)) continue;
    const g = per.get(x.lev) || { lev: x.lev, n: 0, stappen: new Set(), soorten: new Map() };
    g.n += 1; x.open.forEach((s) => g.stappen.add(s));
    const naam = x.el.eigenschappen?.telt_als || x.el.naam;
    const s = g.soorten.get(naam) || { naam, ids: [], stappen: new Set() };
    s.ids.push(x.it.id); x.open.forEach((k) => s.stappen.add(k));
    g.soorten.set(naam, s); per.set(x.lev, g);
  }
  return [...per.values()].sort((a, b) => (a.lev === ZONDER) - (b.lev === ZONDER) || b.n - a.n || a.lev.localeCompare(b.lev, 'nl'));
}

const stapTekst = (set) => STAPPEN.filter(([k]) => set.has(k)).map(([, n]) => n.toLowerCase()).join(', ');

export default function PlanningWerkplek({ planning, items, elementenMap, std = null, gekozen = null, onKies }) {
  const [stap, setStap] = useState('alles');
  const [zoek, setZoek] = useState('');
  const [open, setOpen] = useState(() => new Set());
  const rijen = useMemo(() => openStappen(planning, items, elementenMap, std), [planning, items, elementenMap, std]);
  const groepen = useMemo(() => groepeer(rijen, stap).map((g) => ({ ...g, soorten: [...g.soorten.values()].filter((s) => !zoek || zoekPast(`${g.lev} ${s.naam}`, zoek)).sort((a, b) => b.ids.length - a.ids.length) })).filter((g) => g.soorten.length), [rijen, stap, zoek]);
  const totaal = groepen.reduce((t, g) => t + g.soorten.reduce((u, s) => u + s.ids.length, 0), 0);
  const gepland = items.filter((i) => i.element_id && !i.verborgen && !i.velden?.binnen).length - rijen.length;
  if (!planning) return <div className="fm-lijf"><div className="fm-sub" style={{ padding: 12 }}>Planning laden…</div></div>;
  if (planning.fout) return <div className="fm-lijf"><div className="fm-sub" style={{ padding: 12 }}>De planning van de fiche kon niet laden.</div></div>;
  const kies = (label, ids, lev) => onKies?.(gekozen?.label === label ? null : { label, ids, lev });
  const wissel = (lev) => setOpen((o) => { const n = new Set(o); if (n.has(lev)) n.delete(lev); else n.add(lev); return n; });
  return (
    <div className="fm-lijf fm-planwp">
      <Samenvatting groot={`${totaal.toLocaleString('nl-BE')} ${totaal === 1 ? 'item' : 'items'}`} klein={`nog niet volledig gepland · ${groepen.length} ${groepen.length === 1 ? 'leverancier' : 'leveranciers'} · ${Math.max(0, gepland).toLocaleString('nl-BE')} gepland`} />
      <label className="fm-veld">Stap
        <select value={stap} onChange={(e) => setStap(e.target.value)} aria-label="Stap">
          <option value="alles">Alles wat nog ontbreekt</option>
          {STAPPEN.map(([k, n]) => <option key={k} value={k}>Zonder {n.toLowerCase()}</option>)}
        </select>
      </label>
      <ZoekVeld waarde={zoek} onChange={setZoek} label="Zoek leverancier of materiaal" />
      {!groepen.length && <div className="fm-sub" style={{ padding: '8px 4px' }}>Alles is gepland{stap !== 'alles' ? ` voor ${STAPPEN.find(([k]) => k === stap)?.[1].toLowerCase()}` : ''}.</div>}
      {groepen.map((g) => {
        const ids = g.soorten.flatMap((s) => s.ids);
        const aan = gekozen?.label === g.lev;
        return (
          <Blok key={g.lev} titel={g.lev} teller={ids.length} open={open.has(g.lev) || !!zoek} onWissel={() => wissel(g.lev)}
            info={g.lev === ZONDER ? 'Kies eerst wie levert (rechts in het item, of in de fiche bij Leveranciers › Toewijzen); daarna kan je ze inplannen.' : null}
            >
            <button type="button" className={`fm-planwp-rij alles${aan ? ' aan' : ''}`} onClick={() => kies(g.lev, ids, g.lev)}>
              <span className="l">Alles van {g.lev}</span><span className="s">{stapTekst(g.stappen)}</span><b>{ids.length}</b>
            </button>
            {g.soorten.map((s) => {
              const label = `${s.naam} · ${g.lev}`;
              return (
                <button key={s.naam} type="button" className={`fm-planwp-rij${gekozen?.label === label ? ' aan' : ''}`} onClick={() => kies(label, s.ids, g.lev)}>
                  <span className="l">{s.naam}</span><span className="s">zonder {stapTekst(s.stappen)}</span><b>{s.ids.length}</b>
                </button>
              );
            })}
          </Blok>
        );
      })}
      <div className="fm-sub" style={{ padding: '4px 4px 8px' }}>Shift + klik of een kader op de kaart<Info>Kies zelf een deel van de items op de kaart (bv. enkel de hekken van één zone): rechts verschijnt dan Inplannen voor die selectie.</Info></div>
    </div>
  );
}
