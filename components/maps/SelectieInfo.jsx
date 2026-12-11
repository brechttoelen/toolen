'use client';

// Rechterpaneel bij meerdere geselecteerde items: wat er geselecteerd is (per soort, met
// totalen) en wat je in één keer kunt aanpassen: laag, fasen, geleverd door, vergrendelen.
import { useState } from 'react';
import * as geo from './geo';
import { maten, isHekElement } from './stijl';
import { schoorTussen } from './verstevig';
import { LaagOpties } from './laagOpties';
import { stroomVan } from './stroom';
import { alsStroomItem, isStroomVa } from './vasteAansluitingen';
import PlanningBlok from '../fiche/PlanningBlok';
import { BestelBlok } from '../fiche/KaartBestellingen';
import { heeftModule } from './merk';
import Blok from './blok';
import Info from './info';
import { Rij, Knoppen, Gevaar, Schakelaar, Samenvatting } from './paneelstijl';

const SOORT = { punt: 'Punt', lijn: 'Lijn', vlak: 'Vlak', rechthoek: 'Rechthoek', cirkel: 'Cirkel', tekst: 'Tekst', notitie: 'Notitie', veelhoek: 'Veelhoek', ellips: 'Ellips', sector: 'Kijkhoek', afstand: 'Maatlijn' };
const g1 = (v) => (Math.round(v * 10) / 10).toLocaleString('nl-BE');

export default function SelectieInfo({ sel, lagen, lagenMap, fasen, elementenMap, schrijven, onWijzig, onVerwijder, onSluit, onKies, onMaak, plan = null, acties = null, stroom = null, onDraai = null }) {
  const [herkomst, setHerkomst] = useState('');
  const [schoor, setSchoor] = useState({ om: 5, patroon: 'zigzag' });
  // Twee nadarlijnen geselecteerd: schuine dranghekken ertussen om ze te verstevigen.
  const hekken = sel.filter((x) => x.geometrie?.type === 'LineString' && isHekElement(elementenMap.get(x.element_id)));
  const schuinEl = hekken.length === 2 && sel.length === 2 ? ([...elementenMap.values()].find((e) => /schuin/i.test(e.naam || '') && isHekElement(e)) || elementenMap.get(hekken[0].element_id)) : null;
  const plaatsSchoren = () => {
    const L = Number(schuinEl.eenheid_m) || 2.5;
    const { lijnen } = schoorTussen(hekken[0].geometrie.coordinates, hekken[1].geometrie.coordinates, { om: schoor.om, lengte: L, patroon: schoor.patroon });
    onMaak(lijnen.map((c) => ({ soort: 'element', element_id: schuinEl.id, laag_id: hekken[0].laag_id, fase_ids: hekken[0].fase_ids || null, geometrie: { type: 'LineString', coordinates: c }, parameters: {}, naam: 'Schuin hek (versteviging)' })));
  };
  // Twee stroomgroepen geselecteerd: koppelen als twin (de eerste draagt de aansluitingen).
  const gens = sel.length === 2 ? sel.map((x) => ({ it: x, s: stroomVan(x, elementenMap.get(x.element_id)) })).filter((x) => x.s.rol === 'bron' && !x.s.vast) : [];
  const twinVan = gens.length === 2 ? gens.find((x) => x.s.twin === gens.find((y) => y !== x).it.id) : null;
  const zetStroom = (x, patch) => onWijzig(x.it.id, { velden: { ...(x.it.velden || {}), stroom: { ...(x.it.velden?.stroom || {}), ...patch } } });
  const koppelTwin = (wijze) => { zetStroom(gens[0], { twin: gens[1].it.id, twinWijze: wijze }); if (gens[1].s.twin) zetStroom(gens[1], { twin: null }); };
  // Werkplek Stroom: alle verbruikers en kasten in de selectie in één keer aan een bron of kast hangen.
  const teVoeden = stroom ? sel.filter((x) => !x.vergrendeld && ['verbruiker', 'kast'].includes(stroomVan(x, elementenMap.get(x.element_id)).rol)) : [];
  const selIds = new Set(sel.map((x) => x.id));
  const voedingen = teVoeden.length ? [...(stroom.vast || []).filter(isStroomVa).map(alsStroomItem), ...stroom.items.filter((i) => !selIds.has(i.id) && ['bron', 'kast'].includes(stroomVan(i, elementenMap.get(i.element_id)).rol))] : [];
  const voedingNaam = (i) => (i.vast ? `${i.naam} (vast${i.vast.max_ampere ? `, ${i.vast.max_ampere} A` : ''})` : i.naam || elementenMap.get(i.element_id)?.naam || 'Zonder naam');
  const voedingNu = [...new Set(teVoeden.map((x) => x.velden?.stroom?.aansluitingen?.[0]?.voeding ?? x.velden?.stroom?.voeding ?? ''))];
  const zetVoeding = (v) => { for (const x of teVoeden) { const so = x.velden?.stroom || {}; onWijzig(x.id, { velden: { ...(x.velden || {}), stroom: so.aansluitingen?.length ? { ...so, aansluitingen: so.aansluitingen.map((q) => ({ ...q, voeding: v })) } : { ...so, voeding: v } } }); } };
  // Per soort element: aantal, stuks, meter, m².
  const per = new Map();
  for (const it of sel) {
    const el = it.element_id ? elementenMap.get(it.element_id) : null;
    const sleutel = el ? `e:${el.id}` : `s:${it.soort}`;
    const r = per.get(sleutel) || { naam: el?.naam || SOORT[it.soort] || it.soort, n: 0, stuks: 0, m: 0, m2: 0, ids: [] };
    r.n += 1; r.ids.push(it.id);
    const mt = maten(it, el);
    if (mt.stuks) r.stuks += mt.stuks;
    if (it.geometrie?.type === 'LineString') r.m += geo.lengte(it.geometrie);
    if (it.geometrie?.type === 'Polygon' && !el) r.m2 += geo.oppervlakte(it.geometrie);
    per.set(sleutel, r);
  }
  const rijen = [...per.values()].sort((a, b) => b.n - a.n);
  const laagIds = [...new Set(sel.map((x) => x.laag_id))];
  const herk = [...new Set(sel.filter((x) => x.element_id).map((x) => x.velden?.herkomst || ''))];
  const slot = sel.filter((x) => x.vergrendeld).length;
  const zet = (f) => { for (const it of sel) { const p = f(it); if (p) onWijzig(it.id, p); } };
  const faseStaat = (id) => { const n = sel.filter((x) => x.fase_ids?.includes(id)).length; return n === 0 ? 'geen' : n === sel.length ? 'alle' : 'deels'; };
  const totaalM = rijen.reduce((t, r) => t + r.m, 0);
  const klein = [`${rijen.length} ${rijen.length === 1 ? 'soort' : 'soorten'}`, totaalM ? `${g1(totaalM)} m` : '', laagIds.length > 1 ? `${laagIds.length} lagen` : (lagenMap.get(laagIds[0])?.naam || '')].filter(Boolean).join(' · ');
  const context = schrijven && ((gens.length === 2) || (schuinEl && onMaak));
  const [draai, setDraai] = useState('15');
  const graden = () => Number(String(draai).replace(',', '.')) || 0;
  return (
    <aside className="fm-eigenschappen">
      <div className="fm-paneelkop"><span className="fm-paneelnaam fm-familienaam">Selectie</span><button className="fm-sluit" aria-label="Selectie opheffen" onClick={onSluit}>×</button></div>
      <div className="fm-paneel-inhoud fm-selinfo">
        <Samenvatting groot={`${sel.length} geselecteerd`} klein={klein} />
        {schrijven && schuinEl && onMaak && (() => {
          const L = Number(schuinEl.eenheid_m) || 2.5;
          const v = schoorTussen(hekken[0].geometrie.coordinates, hekken[1].geometrie.coordinates, { om: schoor.om, lengte: L, patroon: schoor.patroon });
          return (
            <Blok titel="Verstevigen tussen de twee lijnen" vast>
              <div className="fm-raster2">
                <div className="fm-veld">Patroon
                  <div className="fm-segment" role="group" aria-label="Patroon">
                    {[['zigzag', 'Zigzag'], ['schuin', 'Schuin']].map(([k, n]) => <button key={k} className={schoor.patroon === k ? 'aan' : ''} onClick={() => setSchoor((x) => ({ ...x, patroon: k }))}>{n}</button>)}
                  </div>
                </div>
                <label className="fm-veld">Om de (m)<input type="number" min="2" step="0.5" value={schoor.om} onChange={(e) => setSchoor((x) => ({ ...x, om: Number(e.target.value) || 5 }))} /></label>
              </div>
              <Rij label="Schuine hekken" waarde={`${v.lijnen.length} × ${schuinEl.naam}`} />
              {v.tebreed > 0 && <div className="fm-sub">{v.tebreed} keer is de tussenruimte breder dan {g1(L)} m</div>}
              <button className="fm-knop zwart" disabled={!v.lijnen.length} onClick={plaatsSchoren}>Schuine hekken plaatsen</button>
            </Blok>
          );
        })()}
        {schrijven && gens.length === 2 && (
          <Blok titel="Twin" vast info="Twee stroomgroepen als één bron in de stroomberekening.">
            {twinVan ? (
              <>
                <Rij label="Gekoppeld" waarde={twinVan.s.twinWijze === 'reserve' ? `${twinVan.s.kva || '?'} kVA · reserve` : `${(Number(gens[0].s.kva) || 0) + (Number(gens[1].s.kva) || 0)} kVA samen`} />
                <div className="fm-segment" role="group" aria-label="Werking">
                  {[['samen', 'Samen leveren'], ['reserve', 'Reserve']].map(([k, n]) => <button key={k} className={twinVan.s.twinWijze === k ? 'aan' : ''} onClick={() => zetStroom(twinVan, { twinWijze: k })}>{n}</button>)}
                </div>
                <Knoppen><button className="fm-knop" onClick={() => zetStroom(twinVan, { twin: null })}>Ontkoppelen</button></Knoppen>
              </>
            ) : (
              <>
                <button className="fm-knop zwart" onClick={() => koppelTwin('samen')}>Koppelen · samen leveren</button>
                <Knoppen><button className="fm-knop" onClick={() => koppelTwin('reserve')}>Koppelen · één als reserve</button></Knoppen>
              </>
            )}
          </Blok>
        )}
        <Blok titel="In de selectie" teller={rijen.length} open={!context} samen={rijen.length === 1 ? rijen[0].naam : `${rijen.length} soorten`} info="Klik een soort om enkel die te selecteren.">
          {rijen.map((r) => (
            <Rij key={r.naam} label={r.naam} titel="Enkel deze selecteren" onKlik={onKies ? () => onKies(r.ids) : null}
              waarde={[`${r.n}×`, r.stuks && r.stuks !== r.n ? `${r.stuks} st.` : '', r.m ? `${g1(r.m)} m` : '', r.m2 ? `${Math.round(r.m2)} m²` : ''].filter(Boolean).join(' · ')} />
          ))}
        </Blok>
        {acties && (
          <Blok titel="Bewerken" open={!context} samen="Groeperen, dupliceren, uitlijnen">
            <div className="fm-selacties" role="toolbar" aria-label="Acties voor de selectie">{acties}</div>
          </Blok>
        )}
        {schrijven && onDraai && (
          <Blok titel="Draaien als geheel" open={false} samen="Rond het midden">
            <div className="fm-draaistap">
              <button type="button" className="fm-knop" aria-label="Linksom draaien" onClick={() => onDraai(-graden())}>↺</button>
              <label className="fm-veld">Graden<input type="text" inputMode="decimal" value={draai} onChange={(e) => setDraai(e.target.value)} /></label>
              <button type="button" className="fm-knop" aria-label="Rechtsom draaien" onClick={() => onDraai(graden())}>↻</button>
            </div>
          </Blok>
        )}
        {schrijven && (
          <Blok titel="Voor allemaal" open={!context} samen={laagIds.length === 1 ? lagenMap.get(laagIds[0])?.naam || '' : `${laagIds.length} lagen`}>
            <label className="fm-veld">Laag
              <select value={laagIds.length === 1 ? laagIds[0] || '' : ''} onChange={(e) => { const d = e.target.value; if (d) zet((x) => (x.laag_id !== d && !x.vergrendeld ? { laag_id: d } : null)); }}>
                {laagIds.length !== 1 && <option value="">{laagIds.length} verschillende lagen</option>}
                <LaagOpties lagen={lagen} />
              </select>
            </label>
            {sel.some((x) => x.element_id) && (
              <label className="fm-veld">Leverancier
                <input aria-label="Geleverd door" value={herkomst} placeholder={herk.length === 1 ? herk[0] || 'Zoals de bibliotheek' : `${herk.length} verschillende`} onChange={(e) => setHerkomst(e.target.value)}
                  onBlur={() => { const v = herkomst.trim(); if (!v) return; zet((x) => (x.element_id && !x.vergrendeld ? { velden: { ...(x.velden || {}), herkomst: v } } : null)); setHerkomst(''); }}
                  onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setHerkomst(''); }} />
              </label>
            )}
            {teVoeden.length > 0 && (
              <label className="fm-veld">Voeding
                <select value={voedingNu.length === 1 ? voedingNu[0] : '~'} onChange={(e) => zetVoeding(e.target.value || null)}>
                  {voedingNu.length > 1 && <option value="~" disabled>{voedingNu.length} verschillende</option>}
                  <option value="">Niet aangesloten</option>
                  {voedingen.map((v) => <option key={v.id} value={v.id}>{voedingNaam(v)}</option>)}
                </select>
              </label>
            )}
            {fasen.length > 0 && (
              <div className="fm-veld">Fasen<Info>Geen vinkje: in alle fasen.</Info>
                <div className="fm-raster2">
                  {fasen.map((f) => { const st = faseStaat(f.id); return (
                    <label key={f.id} className="fm-vink"><input type="checkbox" checked={st === 'alle'} ref={(el) => { if (el) el.indeterminate = st === 'deels'; }}
                      onChange={() => zet((x) => { if (x.vergrendeld) return null; const l = x.fase_ids || []; const nl = st === 'alle' ? l.filter((y) => y !== f.id) : [...new Set([...l, f.id])]; return { fase_ids: nl.length ? nl : null }; })} />{f.naam}</label>
                  ); })}
                </div>
              </div>
            )}
            <Schakelaar label="Vergrendeld" sub={slot > 0 && slot < sel.length ? `${slot} van ${sel.length}` : null} aan={slot === sel.length} onWissel={(v) => zet(() => ({ vergrendeld: v }))} />
            <Knoppen><button className="fm-knop" onClick={() => zet((x) => (x.vergrendeld ? null : { verborgen: true }))}>Verbergen</button></Knoppen>
          </Blok>
        )}
        {heeftModule('fiche') && sel[0]?.plan_id && <><PlanningBlok items={sel} plan={plan} schrijven={schrijven} elementenMap={elementenMap} /><BestelBlok planId={sel[0].plan_id} items={sel} /></>}
        {schrijven && <Gevaar onKlik={() => onVerwijder(sel.filter((x) => !x.vergrendeld).map((x) => x.id))}>{sel.length - slot} {sel.length - slot === 1 ? 'item' : 'items'} verwijderen</Gevaar>}
      </div>
    </aside>
  );
}
