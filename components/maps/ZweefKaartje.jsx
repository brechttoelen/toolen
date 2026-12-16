'use client';

import { Icoon } from './iconen';
// Zweefkaartje boven een item (bewerkmodus): naam, maat, laag, stroom, attest.
import * as geo from './geo';
import { maten, toebehorenTelling, toebehorenVan, toebehorenNaam } from './stijl';
import { stroomVan } from './stroom';
import { isSign, instSign } from './signalisatie';
import { BordVoorbeeld } from './bord';
import { attestStatus } from './attesten';
import { heeft3d, Mini3D } from './drie3d';
import { tvCamTekst } from './tvcamera';
import { dagLabel, slotStand, zonderUren, urenTekst, NAAM_STATUS, naamTekst, wasTekst } from './crew';

export default function ZweefKaartje({ zweef, items, elementenMap, lagenMap, plan }) {
  const zi = items.find((x) => x.id === zweef.id);
  if (!zi) return null;
  const el = zi.element_id ? elementenMap.get(zi.element_id) : null;
  const lg = lagenMap.get(zi.laag_id);
  const p = zi.parameters || {};
  const r1 = (v) => (Math.round(v * 10) / 10).toLocaleString('nl-BE');
  let maat = '';
  if (p.breedte && p.diepte) maat = `${r1(p.breedte)} × ${r1(p.diepte)} m`;
  else if (zi.geometrie?.type === 'LineString') maat = `${r1(geo.lengte(zi.geometrie))} m`;
  else if (zi.geometrie?.type === 'Polygon') maat = `${Math.round(geo.oppervlakte(zi.geometrie)).toLocaleString('nl-BE')} m²`;
  const sv = stroomVan(zi, el);
  const mt = maten(zi, el);
  if (mt.stuks != null) maat = `${maat ? `${maat} · ` : ''}${mt.stuks} ${mt.stuks === 1 ? 'stuk' : 'stuks'}${mt.raster ? ` (${mt.raster})` : ''}`;
  const tbt = toebehorenTelling(zi, el);
  if (el?.eigenschappen?.doek && el.eigenschappen.doek !== 'geen') maat = `${maat} · doek ${zi.velden?.doek_naam || el.eigenschappen.doek}${zi.velden?.doek_kant ? ` (${zi.velden.doek_kant})` : ''}`;
  if (tbt) maat = `${maat}${Object.entries(tbt).map(([k, n]) => ` · ${n} ${toebehorenNaam(el, k).toLowerCase()}`).join('')}`;
  const extra = [maat, mt.capaciteit ? `± ${mt.capaciteit.toLocaleString('nl-BE')} pers.` : '', p.rot ? `${Math.round(p.rot)}°` : '', sv?.rol === 'verbruiker' && sv.kw ? `${sv.kw} kW` : '', zi.vergrendeld ? 'vergrendeld' : ''].filter(Boolean).join(' · ');
  // Gekoppelde tenten (een groep): één kaartje voor het geheel, met de andere tenten erbij en alles samen in 3D.
  const andere = (zweef.groep || []).filter((id) => id !== zi.id).map((id) => items.find((x) => x.id === id)).filter((x) => x && !x.velden?.tentStuk)
    .map((x) => ({ id: x.id, naam: x.naam || elementenMap.get(x.element_id)?.naam || 'Item', maat: x.parameters?.breedte && x.parameters?.diepte ? `${r1(x.parameters.breedte)} × ${r1(x.parameters.diepte)} m` : '' })).slice(0, 6);
  const vloerStuks = zi.velden?.tent?.stukken?.length ? items.filter((x) => x.velden?.tentStuk?.tent === zi.id).length : 0;
  return (
    <div className="fm-zweef" style={{ left: zweef.x + 14, top: zweef.y + 14, ...(heeft3d(zi, el) ? { maxWidth: 266 } : {}) }}>
      <strong>{isSign(zi) ? `Punt ${zi.velden.sign.nr}${zi.velden.sign.straat ? ` · ${zi.velden.sign.straat}` : ''}` : zi.naam || el?.naam || 'Zonder naam'}</strong>
      {isSign(zi) && (zi.velden.sign.rijen || []).length > 0 && (() => { const ins = instSign(plan); return <BordVoorbeeld rijen={zi.velden.sign.rijen} bestMap={new Map(ins.bestemmingen.map((x) => [x.id, x]))} inst={ins} breedte={ins.bord === 'staand' ? 110 : 186} />; })()}
      {isSign(zi) && !(zi.velden.sign.rijen || []).length && <span>Nog geen panelen</span>}
      {zi.velden?.functie && <span className="functie">{zi.velden.functie}</span>}
      {zi.velden?.post && (() => {
        // Stewardpost: taak en per tijdvak dag, uren en bezetting uit Crewdesk.
        const post = zi.velden.post; const slots = [...(post.slots || [])].sort((a, b) => `${a.dag}${a.van}`.localeCompare(`${b.dag}${b.van}`));
        const nodig = slots.reduce((t, x) => t + (Number(x.aantal) || 0), 0); const bezet = slots.reduce((t, x) => t + (Number(slotStand(zi, x.id)?.bezet) || 0), 0);
        return (
          <>
            {post.extern?.sl
              ? <span className="functie" style={{ color: '#FDBA74' }}>Externe partij{post.extern.rol ? ` · ${post.extern.rol}` : ''}{nodig ? ` · ${nodig} ${nodig === 1 ? 'plaats' : 'plaatsen'}` : ''}</span>
              : <span className="functie">{post.taak || 'Crewpost'}{nodig ? ` · ${bezet}/${nodig} ingepland` : ''}</span>}
            {slots.length > 0 && (
              <div style={{ display: 'grid', gridTemplateColumns: 'auto auto auto', columnGap: 10, rowGap: 1, margin: '3px 0', fontSize: 11 }}>
                {slots.slice(0, 12).map((x) => {
                  const st = slotStand(zi, x.id); const b = Number(st?.bezet) || 0; const n = Number(x.aantal) || 0;
                  return [
                    <span key={`${x.id}d`} style={{ color: '#A3A3A0' }}>{dagLabel(x.dag)}</span>,
                    <span key={`${x.id}t`} style={{ color: zonderUren(x) ? '#FDBA74' : '#fff' }}>{urenTekst(x)}</span>,
                    <span key={`${x.id}b`} style={{ textAlign: 'right', fontWeight: 600, color: !st ? '#A3A3A0' : b >= n ? '#4ADE80' : b > 0 ? '#FBBF24' : '#F87171' }}>{st ? `${b}/${n}` : n}{st?.verzonden ? ' ✓' : ''}</span>,
                    (st?.gewijzigd_na_verzenden ? <span key={`${x.id}w`} style={{ gridColumn: '1 / -1', paddingLeft: 8, color: '#FBBF24' }}>gewijzigd{st.was ? `, was ${wasTekst(st.was)}` : ''}{st.opnieuw ? ` · ${st.opnieuw} opnieuw te bevestigen` : ''}</span> : null),
                  (st?.namen?.length ? <span key={`${x.id}n`} style={{ gridColumn: '1 / -1', paddingLeft: 8, marginBottom: 2 }}>{st.namen.slice(0, 5).map((y, k) => <span key={k} style={{ color: (NAAM_STATUS[y.s] || NAAM_STATUS.ingepland).donker, textDecoration: y.s === 'geweigerd' ? 'line-through' : undefined }}>{k ? ', ' : ''}{naamTekst(y)}</span>)}{st.namen.length > 5 ? ` +${st.namen.length - 5}` : ''}</span> : null),
                  ];
                })}
              </div>
            )}
            {slots.length > 12 && <span>en nog {slots.length - 12} tijdvakken</span>}
            {!slots.length && <span>Nog geen tijdvakken</span>}
            {post.instructie && <span style={{ fontStyle: 'italic' }}>{post.instructie.length > 90 ? `${post.instructie.slice(0, 90)}…` : post.instructie}</span>}
          </>
        );
      })()}
      {tvCamTekst(zi, el) && <span className="functie">{tvCamTekst(zi, el)}</span>}
      {el && zi.naam && zi.naam !== el.naam && <span>{el.naam}</span>}
      {extra && <span>{extra}</span>}
      {lg && <span className="laag"><i style={{ background: lg.kleur || '#686D76' }} />{lg.naam}</span>}
      {andere.map((x) => <span key={x.id}><Icoon naam="plus" maat={14} /> {x.naam}{x.maat ? ` · ${x.maat}` : ''}</span>)}
      {vloerStuks > 0 && <span>{vloerStuks} {vloerStuks === 1 ? 'vloerstuk' : 'vloerstukken'} buiten de tent</span>}
      {heeft3d(zi, el) && <div className="fm-zweef-3d"><Mini3D it={zi} el={el} elementenMap={elementenMap} items={zweef.groep || vloerStuks ? items : null} /></div>}
      {zi.velden?.attesten?.length > 0 && (() => { const st0 = zi.velden.attesten.map((a) => attestStatus(a)).sort((a, b) => ['vervallen', 'bijna', 'onbekend', 'geldig'].indexOf(a.code) - ['vervallen', 'bijna', 'onbekend', 'geldig'].indexOf(b.code))[0]; return <span>Attest: {st0.code === 'geldig' ? 'in orde' : st0.code === 'bijna' ? 'bijna vervallen' : st0.code === 'vervallen' ? 'vervallen' : 'geen datum'}</span>; })()}
    </div>
  );
}
