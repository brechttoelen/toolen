'use client';

// Bestelling van een leverancier, anders bekeken dan de regels:
//   Per levering: één blok per leverpunt met zijn moment, met wat de kaart erin zet en wat buiten de kaart
//   meegeleverd wordt. Bovenaan wat op de kaart staat maar in geen levering zit; onderaan leveringen die nog geen
//   punt op de kaart hebben.
//   Per soort: reserveringen (aantal en periode, nog zonder plek) die zich vullen met wat getekend is, per leverpunt.
import { useMemo, useState } from 'react';
import { herkomstVan } from '../maps/stijl';
import { bevestig } from '../maps/dialoog';
import { leverLijst, leverLabel, leverTitel, leverInhoud, leverExtra, wanneerTekst, ophaalTekst, wijzigLeverpunt, nieuweLevering, plekkenVan, LEVER_KLEUR } from '../maps/leverpunten';
import { leverNaarPlanning } from '../maps/leverPlanning';
import { momentKort } from './bestelling';
import { soortenOverzicht, nieuwReserveringId } from './reserveringen';

const G = '#5B6472'; const L = '#E4E7EC'; const ROOD = '#B42318'; const LET = '#B54708';
const klein = (s) => String(s || '').trim().toLowerCase();
const veld = { height: 32, border: '1px solid #C4CAD4', padding: '0 8px', font: 'inherit', background: '#fff', width: '100%', boxSizing: 'border-box' };
const knop = { height: 32, padding: '0 12px', border: '1px solid #C4CAD4', background: '#fff', font: 'inherit', fontWeight: 600, cursor: 'pointer', color: '#101828', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', whiteSpace: 'nowrap' };
const zwart = { ...knop, background: '#101828', color: '#fff', borderColor: '#101828' };
const lab = { display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: G, minWidth: 0 };
const vak = (klein_ = false) => ({ width: klein_ ? 22 : 30, height: klein_ ? 22 : 30, flex: 'none', border: `2px solid ${LEVER_KLEUR}`, color: LEVER_KLEUR, background: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: klein_ ? 10.5 : 12, boxSizing: 'border-box' });
const RASTER = '70px minmax(0, 2.2fr) 120px minmax(0, 1.4fr)';
const dagTekst = (d) => { if (!d) return ''; const x = new Date(`${d}T12:00:00`); return Number.isNaN(x.getTime()) ? d : new Intl.DateTimeFormat('nl-BE', { weekday: 'short', day: 'numeric', month: 'short' }).format(x).replace(/\./g, ''); };

function useBasis(f, lev) {
  return useMemo(() => {
    const elementenMap = new Map((f.elementen || []).map((e) => [e.id, e]));
    const lagenMap = new Map((f.lagen || []).map((l) => [l.id, l]));
    const itemsMap = new Map((f.items || []).map((i) => [i.id, i]));
    const std = f.plan?.instellingen?.leveranciers || null;
    const herkomst = (i) => herkomstVan(i, elementenMap.get(i.element_id), std);
    const mijn = (f.items || []).filter((i) => !i.vast && !i.verborgen && i.geometrie && !i.velden?.binnen && klein(herkomst(i)) === klein(lev.naam));
    return { elementenMap, lagenMap, itemsMap, herkomst, mijn };
  }, [f.items, f.elementen, f.lagen, f.plan?.instellingen?.leveranciers, lev.naam]); // eslint-disable-line react-hooks/exhaustive-deps
}

function Tekstveld({ titel, waarde, onZet, type = 'text', uit = false, breed = false }) {
  return (
    <label style={{ ...lab, gridColumn: breed ? '1 / -1' : undefined }}>{titel}
      <input style={veld} type={type} disabled={uit} defaultValue={waarde || ''} key={`${titel}${waarde || ''}`} onBlur={(e) => { const v = e.target.value.trim(); if (v !== (waarde || '')) onZet(v); }} onKeyDown={(e) => { if (e.key === 'Enter') e.target.blur(); }} />
    </label>
  );
}
const Rij = ({ aantal, wat, bron, waar, kleur, actie = null }) => (
  <div style={{ display: 'grid', gridTemplateColumns: RASTER, gap: 10, padding: '8px 14px', borderTop: '1px solid #EEF0F3', alignItems: 'center' }}>
    <b style={{ textAlign: 'right' }}>{aantal}</b><span>{wat}</span><span style={{ color: kleur || G, fontSize: 12 }}>{bron}</span><span style={{ color: G, display: 'flex', gap: 8, alignItems: 'center' }}><span style={{ flex: 1 }}>{waar}</span>{actie}</span>
  </div>
);

export function BestelLeveringen({ f, lev, sl }) {
  const s = f.schrijven; const b = useBasis(f, lev);
  const [open, setOpen] = useState(null); const [bezig, setBezig] = useState(false);
  const alle = leverLijst(f.plan);
  const punten = alle.filter((l) => klein(l.leverancier) === klein(lev.naam)).sort((x, y) => String(x.dag || '9999').localeCompare(String(y.dag || '9999')) || (x.nr || 0) - (y.nr || 0));
  const lijstLengte = alle.length;
  const inPunt = new Set(alle.flatMap((l) => l.items || []));
  const vanPunt = new Set(alle.flatMap((l) => [l.levering_id, l.ophaling_id]).filter(Boolean));
  const losLev = (f.d.leveringen || []).filter((l) => l.site_leverancier_id === sl.id && !vanPunt.has(l.id));
  const inLosLev = new Set(losLev.flatMap((l) => l.item_ids || []));
  const zonder = leverInhoud({ items: b.mijn.filter((i) => !inPunt.has(i.id) && !inLosLev.has(i.id)).map((i) => i.id) }, b.itemsMap, b.elementenMap, b.lagenMap);

  // Een leverpunt wijzigen: bewaren op het plan en meteen gelijkzetten met de planning en de bestelling.
  const bewaar = (id, patch) => bewaarLijst(wijzigLeverpunt(leverLijst(f.plan), id, patch), id);
  // Een regel buiten de kaart toevoegen. Met een eigen lever- of ophaaldag die afwijkt van het leverpunt komt er een
  // nieuw leverpunt op dezelfde plek (zelfde omschrijving, contact, opmerking en foto) met dat moment.
  const voegRegelToe = (opPlek, { naam, aantal, dag, ophaal }) => {
    const regel = { id: Math.random().toString(36).slice(2, 10), naam, aantal };
    // Bij de levering met dat moment; is er geen, dan een nieuwe levering op dezelfde plek.
    const past = (l) => (!dag || !l.dag || l.dag === dag) && (!ophaal || !l.ophaal_dag || l.ophaal_dag === ophaal);
    const l = opPlek.find((x) => (dag ? x.dag === dag : true) && (ophaal ? x.ophaal_dag === ophaal : true)) || opPlek.find(past);
    if (l) return bewaar(l.id, { extra: [...leverExtra(l), regel], ...(dag && !l.dag ? { dag } : {}), ...(ophaal && !l.ophaal_dag ? { ophaal_dag: ophaal } : {}) });
    const bron = opPlek[0];
    const r = nieuweLevering(leverLijst(f.plan), bron, [], { leverancier: lev.naam, bestemming: bron.bestemming || '', dag: dag || '', uur: '', ophaal_dag: ophaal || '', ophaal_uur: '', extra: [regel] });
    return bewaarLijst(r.lijst, r.lp.id);
  };
  const bewaarLijst = async (lijst, id) => {
    if (bezig) return; setBezig(true);
    try {
      await f.planWijzig({ instellingen: { ...(f.plan.instellingen || {}), leverpunten: lijst } });
      const lp = lijst.find((l) => l.id === id);
      const p2 = await leverNaarPlanning(f.plan, lp, new Set((f.items || []).map((i) => i.id)));
      await f.planWijzig({ instellingen: { ...(f.plan.instellingen || {}), leverpunten: wijzigLeverpunt(lijst, id, p2) } });
      // De planning en de bestelling opnieuw lezen: de levering, de ophaling en de vrije regels zijn bijgewerkt.
      for (const t of ['leveringen', 'bestelregels', 'site_leveranciers']) await f.ververs?.(t, 'plan_id', f.plan.id);
    } catch (e) { f.meld?.(`Niet bewaard: ${e?.message || e}`); }
    setBezig(false);
  };
  const stuks = punten.reduce((t, l) => t + leverInhoud({ ...l, extra: [] }, b.itemsMap, b.elementenMap, b.lagenMap).reduce((a, r) => a + (r.aantal || 0), 0), 0) + zonder.reduce((a, r) => a + (r.aantal || 0), 0);
  const buiten = punten.reduce((t, l) => t + leverExtra(l).length, 0);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, fontSize: 13, color: '#101828' }}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <span style={{ color: G, flex: 1 }}>{punten.length} {punten.length === 1 ? 'levering' : 'leveringen'} op {new Set(punten.map((l) => l.plek || l.id)).size} {new Set(punten.map((l) => l.plek || l.id)).size === 1 ? 'leverpunt' : 'leverpunten'} · {stuks.toLocaleString('nl-BE')} stuks op de kaart{buiten ? ` · ${buiten} ${buiten === 1 ? 'regel' : 'regels'} buiten de kaart` : ''}</span>
        <a style={knop} href={`/maps/${f.plan.id}`}>Leverpunt maken op de kaart</a>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: RASTER, gap: 10, padding: '0 14px', fontSize: 11.5, fontWeight: 600, color: G }}><span style={{ textAlign: 'right' }}>Aantal</span><span>Wat</span><span>Bron</span><span>Komt te staan</span></div>
      {zonder.length > 0 && (
        <div style={{ background: '#fff', border: '1px solid #F0B429' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px' }}>
            <div style={{ flex: 1 }}><b style={{ display: 'block', fontSize: 14 }}>Nog zonder levering</b><span style={{ color: LET }}>{zonder.length} {zonder.length === 1 ? 'soort staat' : 'soorten staan'} op de kaart maar {zonder.length === 1 ? 'zit' : 'zitten'} in geen enkele levering</span></div>
            <a style={zwart} href={`/maps/${f.plan.id}`}>Leverpunt kiezen op de kaart</a>
          </div>
          {zonder.map((r) => <Rij key={r.sleutel} aantal={r.aantal || `${Math.round(r.meter)} m`} wat={r.naam} bron="Kaart" waar={r.lagen.join(', ')} />)}
        </div>
      )}
      {plekkenVan(alle).map((pl) => ({ ...pl, mijn: pl.leveringen.filter((l) => klein(l.leverancier) === klein(lev.naam)) })).filter((pl) => pl.mijn.length).map((pl) => {
        const eerste = pl.mijn[0]; const anderen = pl.leveringen.length - pl.mijn.length;
        return (
          <div key={pl.id} style={{ background: '#fff', border: `1px solid ${L}` }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', flexWrap: 'wrap' }}>
              <span style={vak()}>{leverLabel(eerste)}</span>
              <div style={{ flex: 1, minWidth: 200 }}><b style={{ display: 'block', fontSize: 14 }}>{pl.naam || leverTitel(eerste)}</b>
                <span style={{ color: G }}>{pl.mijn.length} {pl.mijn.length === 1 ? 'levering' : 'leveringen'} van {lev.naam}{anderen ? ` · ${anderen} van een andere leverancier` : ''}</span></div>
            </div>
            {pl.mijn.map((l, n) => {
              const inh = leverInhoud(l, b.itemsMap, b.elementenMap, b.lagenMap); const aan = open === l.id;
              return (
                <div key={l.id} style={{ borderTop: `1px solid ${L}` }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', background: '#FAFBFC', flexWrap: 'wrap' }}>
                    <span style={{ width: 22, height: 22, flex: 'none', background: '#101828', color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 11 }}>{n + 1}</span>
                    <div style={{ flex: 1, minWidth: 180 }}><b>{wanneerTekst(l) ? `Leveren ${wanneerTekst(l)}` : <span style={{ color: LET }}>Nog geen leverdag</span>}</b><span style={{ color: G }}>{ophaalTekst(l) ? ` · Ophalen ${ophaalTekst(l)}` : ' · Nog geen ophaaldag'}</span>
                      {l.plan_stand && <span style={{ display: 'block', color: LET, fontSize: 12 }}>{l.plan_stand}</span>}</div>
                    {s && <button type="button" style={aan ? zwart : knop} aria-expanded={aan} onClick={() => setOpen(aan ? null : l.id)}>{aan ? 'Sluiten' : 'Aanpassen'}</button>}
                  </div>
                  {aan && (
                    <div style={{ padding: '10px 14px 12px', display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 10, background: '#FAFBFC' }}>
                      <Tekstveld titel="Waar lossen (geldt voor de hele plek)" breed waarde={l.naam} uit={bezig} onZet={(v) => bewaar(l.id, { naam: v })} />
                      <Tekstveld titel="Leveren op" type="date" waarde={l.dag} uit={bezig} onZet={(v) => bewaar(l.id, { dag: v })} />
                      <Tekstveld titel="Kan tot en met" type="date" waarde={l.dag_tot} uit={bezig} onZet={(v) => bewaar(l.id, { dag_tot: v })} />
                      <Tekstveld titel="Leveren van" type="time" waarde={l.uur} uit={bezig} onZet={(v) => bewaar(l.id, { uur: v })} />
                      <Tekstveld titel="Tot" type="time" waarde={l.uur_tot} uit={bezig} onZet={(v) => bewaar(l.id, { uur_tot: v })} />
                      <Tekstveld titel="Ophalen op" type="date" waarde={l.ophaal_dag} uit={bezig} onZet={(v) => bewaar(l.id, { ophaal_dag: v })} />
                      <Tekstveld titel="Kan tot en met " type="date" waarde={l.ophaal_dag_tot} uit={bezig} onZet={(v) => bewaar(l.id, { ophaal_dag_tot: v })} />
                      <Tekstveld titel="Ophalen van" type="time" waarde={l.ophaal_uur} uit={bezig} onZet={(v) => bewaar(l.id, { ophaal_uur: v })} />
                      <Tekstveld titel="Tot " type="time" waarde={l.ophaal_uur_tot} uit={bezig} onZet={(v) => bewaar(l.id, { ophaal_uur_tot: v })} />
                      <Tekstveld titel="Komt te staan" breed waarde={l.bestemming} uit={bezig} onZet={(v) => bewaar(l.id, { bestemming: v })} />
                    </div>
                  )}
                  {inh.map((r) => <Rij key={r.sleutel} aantal={r.aantal || `${Math.round(r.meter)} m`} wat={r.naam} bron={r.los ? 'Buiten de kaart' : 'Kaart'} waar={r.los ? l.bestemming || '' : r.lagen.join(', ')}
                    actie={r.los && s ? <button type="button" aria-label={`${r.naam} weghalen`} title="Weghalen" disabled={bezig} onClick={() => bewaar(l.id, { extra: leverExtra(l).filter((x) => x.id !== r.los) })} style={{ border: 0, background: 'none', cursor: 'pointer', font: 'inherit', color: G, padding: '0 4px' }}>×</button> : null} />)}
                  {!inh.length && <div style={{ padding: '8px 14px', color: G, borderTop: '1px solid #EEF0F3' }}>Nog niets in deze levering.</div>}
                </div>
              );
            })}
            {s && (
              <form key={`x${pl.id}${pl.mijn.reduce((t, l) => t + leverExtra(l).length, 0)}${lijstLengte}`} onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); const naam = String(fd.get('naam') || '').trim(); if (!naam) return; voegRegelToe(pl.mijn, { naam, aantal: Math.max(1, Math.round(Number(fd.get('aantal')) || 1)), dag: String(fd.get('dag') || ''), ophaal: String(fd.get('ophaal') || '') }); }}
                style={{ display: 'grid', gridTemplateColumns: '70px minmax(0, 1fr) 150px 150px auto', gap: 10, padding: '10px 14px', borderTop: `1px solid ${L}`, alignItems: 'end' }}>
                <label style={lab}>Aantal<input name="aantal" style={{ ...veld, textAlign: 'right' }} inputMode="numeric" defaultValue="1" /></label>
                <label style={lab}>Niet op de kaart<input name="naam" style={veld} placeholder="bv. klapstoelen, kar met tafels" /></label>
                <label style={lab}>Leveren op<input name="dag" type="date" style={veld} defaultValue={eerste.dag || ''} /></label>
                <label style={lab}>Ophalen op<input name="ophaal" type="date" style={veld} defaultValue={eerste.ophaal_dag || ''} /></label>
                <button type="submit" style={knop} disabled={bezig}>Toevoegen</button>
              </form>
            )}
          </div>
        );
      })}
      {!punten.length && !zonder.length && <div style={{ color: G }}>Nog geen leverpunten voor {lev.naam}. Selecteer op de kaart de elementen en kies Leverpunt.</div>}
      {losLev.length > 0 && (
        <div style={{ background: '#fff', border: `1px solid ${L}` }}>
          <div style={{ padding: '12px 14px' }}><b style={{ display: 'block', fontSize: 14 }}>Zonder punt op de kaart</b><span style={{ color: G }}>Leveringen en ophalingen uit de planning die nog geen leverpunt hebben. Ze blijven staan zoals ze zijn; aanpassen doe je bij Regels of in de planning.</span></div>
          {losLev.map((l) => {
            const regels = (f.d.bestelregels || []).filter((r) => r.levering_id === l.id || r.ophaling_id === l.id);
            const opKaart = leverInhoud({ items: l.item_ids || [] }, b.itemsMap, b.elementenMap, b.lagenMap);
            const wat = [...opKaart.map((r) => `${r.aantal || `${Math.round(r.meter)} m`} ${r.naam}`), ...regels.filter((r) => !r.kaart_sleutel).map((r) => `${r.aantal ?? ''} ${r.wat}`.trim())].join(', ');
            return <Rij key={l.id} aantal="" wat={`${l.soort === 'ophaling' ? 'Ophaling' : 'Levering'}${l.naam ? ` · ${l.naam}` : ''}`} bron={momentKort(f.plan, l)} waar={wat || l.leverpunt_tekst || ''} />;
          })}
        </div>
      )}
    </div>
  );
}

const RK = 'minmax(0, 1.7fr) 96px 96px 96px minmax(0, 1.5fr)';
export function BestelSoorten({ f, lev }) {
  const s = f.schrijven; const b = useBasis(f, lev);
  const [vorm, setVorm] = useState(null); // { id (of null voor nieuw), naam, aantal, van, tot }
  const soorten = useMemo(() => soortenOverzicht({ plan: f.plan, leverancier: lev.naam, items: f.items || [], elementenMap: b.elementenMap, lagenMap: b.lagenMap, herkomst: b.herkomst }), [f.plan, f.items, b, lev.naam]);
  const alleRes = Array.isArray(f.plan?.instellingen?.reserveringen) ? f.plan.instellingen.reserveringen : [];
  const zetRes = (lijst) => f.planWijzig({ instellingen: { ...(f.plan.instellingen || {}), reserveringen: lijst } });
  const bewaarVorm = async () => {
    const naam = String(vorm.naam || '').trim(); const aantal = Math.max(0, Math.round(Number(String(vorm.aantal).replace(',', '.')) || 0));
    if (!naam || !aantal) { f.meld?.('Vul een soort en een aantal in.'); return; }
    if (vorm.van && vorm.tot && vorm.tot < vorm.van) { f.meld?.('De einddag ligt voor de begindag.'); return; }
    const rij = { id: vorm.id || nieuwReserveringId(), leverancier: lev.naam, naam, aantal, van: vorm.van || '', tot: vorm.tot || '' };
    await zetRes(vorm.id ? alleRes.map((r) => (r.id === vorm.id ? rij : r)) : [...alleRes, rij]); setVorm(null);
  };
  const weg = async (r) => { if (await bevestig(`De reservering van ${r.aantal} × ${r.naam} verwijderen? Wat getekend is, blijft staan.`, { ok: 'Verwijderen', gevaar: true })) { await zetRes(alleRes.filter((x) => x.id !== r.id)); setVorm(null); } };
  const nRes = soorten.reduce((t, x) => t + x.reserveringen.length, 0); const totaal = soorten.reduce((t, x) => t + x.reserveringen.reduce((a, r) => a + r.r.aantal, 0), 0);
  const periode = (r) => (r.van || r.tot ? `Gereserveerd ${dagTekst(r.van) || '…'} → ${dagTekst(r.tot) || '…'}` : 'Gereserveerd, nog zonder periode');
  const deelRij = (d, k) => (
    <div key={k} style={{ display: 'grid', gridTemplateColumns: RK, gap: 10, padding: '7px 14px 7px 34px', alignItems: 'center', borderTop: '1px solid #EEF0F3', background: '#FAFBFC' }}>
      {d.lp ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><span style={vak(true)}>{leverLabel(d.lp)}</span>{d.lp.naam || leverTitel(d.lp)}</span> : <span style={{ color: LET }}>Getekend op de kaart, nog zonder leverpunt</span>}
      <span /><span style={{ textAlign: 'right', color: d.lp ? undefined : LET }}>{d.n.toLocaleString('nl-BE')}</span><span />
      <span style={{ color: d.buiten ? ROOD : G }}>{d.lp ? (wanneerTekst(d.lp) ? `Leveren ${wanneerTekst(d.lp)}${d.buiten ? ' · buiten de gereserveerde periode' : ''}` : 'Nog geen leverdag') : ''}</span>
    </div>
  );
  const formulier = () => (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) 110px 150px 150px auto auto', gap: 10, padding: '12px 14px', alignItems: 'end', borderTop: `1px solid ${L}`, background: '#F7F8FA' }}>
      <label style={lab}>Soort<input style={veld} list="pf-res-soorten" value={vorm.naam} onChange={(e) => setVorm({ ...vorm, naam: e.target.value })} placeholder="bv. Dranghek 2,5 m" autoFocus /></label>
      <label style={lab}>Aantal<input style={veld} inputMode="numeric" value={vorm.aantal} onChange={(e) => setVorm({ ...vorm, aantal: e.target.value })} /></label>
      <label style={lab}>Van<input style={veld} type="date" value={vorm.van} onChange={(e) => setVorm({ ...vorm, van: e.target.value })} /></label>
      <label style={lab}>Tot en met<input style={veld} type="date" value={vorm.tot} onChange={(e) => setVorm({ ...vorm, tot: e.target.value })} /></label>
      <button type="button" style={zwart} onClick={bewaarVorm}>Bewaren</button>
      <span style={{ display: 'flex', gap: 8 }}>{vorm.id && <button type="button" style={{ ...knop, color: ROOD }} onClick={() => weg(vorm)}>Verwijderen</button>}<button type="button" style={knop} onClick={() => setVorm(null)}>Annuleren</button></span>
      <datalist id="pf-res-soorten">{soorten.map((x) => <option key={x.naam} value={x.naam} />)}</datalist>
    </div>
  );
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, fontSize: 13, color: '#101828' }}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <span style={{ color: G, flex: 1 }}>{nRes ? `${nRes} ${nRes === 1 ? 'reservering' : 'reserveringen'} · ${totaal.toLocaleString('nl-BE')} stuks vastgelegd` : 'Nog geen reserveringen'}</span>
        {s && <button type="button" style={zwart} onClick={() => setVorm({ id: null, naam: '', aantal: '', van: '', tot: '' })}>Reservering toevoegen</button>}
      </div>
      <div style={{ background: '#fff', border: `1px solid ${L}` }}>
        <div style={{ display: 'grid', gridTemplateColumns: RK, gap: 10, padding: '9px 14px', fontSize: 11.5, fontWeight: 600, color: G, background: '#F1F3F6' }}><span>Wat</span><span style={{ textAlign: 'right' }}>Gereserveerd</span><span style={{ textAlign: 'right' }}>Toegewezen</span><span style={{ textAlign: 'right' }}>Nog vrij</span><span>Stand</span></div>
        {vorm && !vorm.id && formulier()}
        {soorten.map((x) => (x.reserveringen.length ? x.reserveringen.map((v, i) => {
          const pct = v.r.aantal ? Math.min(100, Math.round((100 * v.toegewezen) / v.r.aantal)) : 0; const zonderLp = v.delen.filter((d) => !d.lp).reduce((t, d) => t + d.n, 0); const teveel = v.vrij < 0;
          return (
            <div key={v.r.id}>
              <div style={{ display: 'grid', gridTemplateColumns: RK, gap: 10, padding: '11px 14px', alignItems: 'center', borderTop: `1px solid ${L}` }}>
                <div><b style={{ display: 'block' }}>{x.naam}{x.reserveringen.length > 1 ? ` · reservering ${i + 1}` : ''}</b><span style={{ color: G, fontSize: 12 }}>{periode(v.r)}</span>{s && <button type="button" onClick={() => setVorm({ id: v.r.id, naam: v.r.naam, aantal: String(v.r.aantal), van: v.r.van || '', tot: v.r.tot || '' })} style={{ border: 0, background: 'none', cursor: 'pointer', font: 'inherit', fontSize: 12, color: '#0B5FD0', padding: '0 0 0 8px' }}>Aanpassen</button>}</div>
                <b style={{ textAlign: 'right' }}>{v.r.aantal.toLocaleString('nl-BE')}</b><b style={{ textAlign: 'right' }}>{v.toegewezen.toLocaleString('nl-BE')}</b><b style={{ textAlign: 'right', color: teveel ? ROOD : undefined }}>{v.vrij.toLocaleString('nl-BE')}</b>
                <div><div style={{ height: 8, background: L }}><div style={{ height: 8, width: `${pct}%`, background: teveel ? ROOD : '#101828' }} /></div>
                  <span style={{ color: teveel ? ROOD : zonderLp ? LET : G, fontSize: 12 }}>{teveel ? `${Math.abs(v.vrij).toLocaleString('nl-BE')} meer toegewezen dan gereserveerd` : v.vrij === 0 ? 'Vol' : `${v.vrij.toLocaleString('nl-BE')} vrij`}{zonderLp ? ` · ${zonderLp.toLocaleString('nl-BE')} nog zonder leverpunt` : ''}</span></div>
              </div>
              {vorm?.id === v.r.id && formulier()}
              {v.delen.map(deelRij)}
            </div>
          );
        }) : (
          <div key={x.naam}>
            <div style={{ display: 'grid', gridTemplateColumns: RK, gap: 10, padding: '11px 14px', alignItems: 'center', borderTop: `1px solid ${L}` }}>
              <b>{x.naam}</b><b style={{ textAlign: 'right' }}>–</b><b style={{ textAlign: 'right' }}>{x.getekend.toLocaleString('nl-BE')}</b><b style={{ textAlign: 'right' }}>–</b>
              <span style={{ color: G, fontSize: 12 }}>Geen reservering: volgt de kaart{s && <button type="button" onClick={() => setVorm({ id: null, naam: x.naam, aantal: String(x.getekend), van: '', tot: '' })} style={{ border: 0, background: 'none', cursor: 'pointer', font: 'inherit', fontSize: 12, color: '#0B5FD0', padding: '0 0 0 8px' }}>Reserveren</button>}</span>
            </div>
            {x.delen.reduce((acc, d) => { const al = acc.find((q) => q.lp === d.lp); if (al) al.n += d.n; else acc.push({ ...d }); return acc; }, []).map(deelRij)}
          </div>
        )))}
        {!soorten.length && !vorm && <div style={{ padding: 14, color: G }}>Er staat nog niets van {lev.naam} op de kaart.</div>}
      </div>
    </div>
  );
}
