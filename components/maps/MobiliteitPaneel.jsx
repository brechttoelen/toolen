'use client';

// Paneel van de werkplek Mobiliteit (onderdelen Parkeren, Shuttle en Fiets): kerncijfers, doelgroepen met hun
// plaatsen, parkings, shuttles met hun capaciteit en fietsstallingen. Verkeer en Wegwijzers hebben hun eigen paneel.
import Blok from './blok';
import Info from './info';
import { DagKnoppen, Knoppen, Chips } from './paneelstijl';
import { useMemo, useState, useSyncExternalStore } from 'react';
import { ModusKeuze } from './SignalisatiePaneel';
import { mobBerekening, mobVan, groepenUitLagen, KLEUREN, M2_PER_PLAATS, MARGE_M, TELT, teltAls, mobTypes, DAG_FUNCTIE, heeftDagFunctie, loopTekst, LOOP_NAAM } from './mobiliteit';
import { Icoon } from './iconen';
import { vraagTekst } from './dialoog';

const g0 = (x, d = 0) => Number(x || 0).toLocaleString('nl-BE', { maximumFractionDigits: d });
const nieuwId = () => `g${Math.random().toString(36).slice(2, 8)}`;

// De gekozen dag is een weergave per gebruiker (niet van het plan): paneel en eigenschappen kijken naar dezelfde.
const dagLuisteraars = new Set(); const dagStand = new Map();
const dagSleutel = (planId) => `fm-mobdag-${planId}`;
function leesDag(planId) {
  if (!planId) return null;
  if (!dagStand.has(planId)) { let v = null; try { v = window.localStorage.getItem(dagSleutel(planId)) || null; } catch { /* geen opslag */ } dagStand.set(planId, v); }
  return dagStand.get(planId);
}
export function zetMobDag(planId, dag) {
  dagStand.set(planId, dag || null);
  try { if (dag) window.localStorage.setItem(dagSleutel(planId), dag); else window.localStorage.removeItem(dagSleutel(planId)); } catch { /* geen opslag */ }
  dagLuisteraars.forEach((f) => f());
}
export function useMobDag(planId) {
  return useSyncExternalStore((f) => { dagLuisteraars.add(f); return () => dagLuisteraars.delete(f); }, () => leesDag(planId), () => null);
}
const KLEUR_NAAM = { '#EAB308': 'Geel', '#7C3AED': 'Paars', '#EC4899': 'Roze', '#2563EB': 'Blauw', '#DC2626': 'Rood', '#16A34A': 'Groen', '#F97316': 'Oranje', '#0EA5E9': 'Lichtblauw' };
const materiaalTekst = (m) => `${g0(m.stuks)} × ${m.naam}${m.meter > 0 ? ` · ${g0(m.meter)} m` : ''}`;

// Zone (doelgroep) en de dagen waarop een aanrijroute, shuttlelijn of halte geldt.
function ZoneEnDagen({ item, r, ro, onWijzig, dagen = true }) {
  const m = mobVan(item); const groepen = r.inst.groepen || []; const alle = r.inst.dagen || []; const op = Array.isArray(m.op) ? m.op : [];
  const zet = (patch, extra = {}) => onWijzig({ velden: { ...(item.velden || {}), mob: { ...m, ...patch } }, ...extra });
  return (
    <>
      <label className="fm-veld">Zone
        <select value={m.groep || ''} disabled={ro} onChange={(e) => { const g = groepen.find((x) => x.id === e.target.value); zet({ groep: e.target.value || null }, g ? { stijl: { ...(item.stijl || {}), kleur: g.kleur } } : {}); }}>
          <option value="">Geen zone</option>
          {groepen.map((g) => <option key={g.id} value={g.id}>{g.naam}</option>)}
        </select>
      </label>
      {dagen && alle.length > 0 && (
        <div className="fm-veld">Geldt op{!op.length ? ' (elke dag)' : ''}
          <DagKnoppen dagen={alle} aan={op} uit={ro} onZet={(n) => zet({ op: n.length ? n : null })} />
        </div>
      )}
    </>
  );
}

// Wandel- of fietsroute naar de site: van welke parking, naar welke ingang, te voet of met de fiets, en de tijd.
function LoopVelden({ item, r, ro, onWijzig }) {
  const m = mobVan(item); const x = r.looproutes.find((q) => q.it.id === item.id);
  const zet = (patch, extra = {}) => onWijzig({ velden: { ...(item.velden || {}), mob: { ...m, ...patch } }, ...extra });
  const wijze = m.wijze === 'fiets' ? 'fiets' : 'voet';
  return (
    <>
      <div className="fm-raster2">
        <label className="fm-veld">Van
          <select value={m.van || ''} disabled={ro} onChange={(e) => zet({ van: e.target.value || null })}>
            <option value="">Alle parkings van de zone</option>
            {r.parkings.map((q) => <option key={q.it.id} value={q.it.id}>{q.naam}</option>)}
          </select>
        </label>
        <label className="fm-veld">Naar
          <select value={m.naar || ''} disabled={ro} onChange={(e) => zet({ naar: e.target.value || null })}>
            <option value="">Geen ingang</option>
            {(r.ingangen || []).map((q) => <option key={q.it.id} value={q.it.id}>{q.naam}</option>)}
          </select>
        </label>
      </div>
      <div className="fm-raster2">
        <label className="fm-veld">Soort
          <select value={wijze} disabled={ro} onChange={(e) => zet({ wijze: e.target.value }, { stijl: { ...(item.stijl || {}), kleur: e.target.value === 'fiets' ? '#7C3AED' : '#15803D', streep: e.target.value === 'fiets' ? 'streep' : 'stip' } })}>
            <option value="voet">{LOOP_NAAM.voet}</option><option value="fiets">{LOOP_NAAM.fiets}</option>
          </select>
        </label>
        <label className="fm-veld">Minuten<GetalVeld waarde={m.minuten} placeholder={x ? String(x.berekend) : ''} breed={70} uit={ro} onBewaar={(v) => zet({ minuten: v })} /></label>
      </div>
    </>
  );
}

// Eén berekening per dag (en één voor "Alle"), voor de dagtabs met hun cijfers.
function usePerDag(plan, items, lagenMap, elementenMap) {
  return useMemo(() => {
    const dagen = plan?.instellingen?.mobiliteit?.dagen || [];
    const reken = (dag) => { try { return mobBerekening({ plan, items, lagenMap, elementenMap, dag }); } catch { return null; } };
    return [{ id: null, naam: 'Alle', r: reken(null) }, ...dagen.map((d) => ({ id: d.id, naam: d.naam, r: reken(d.id) }))];
  }, [plan, items, lagenMap, elementenMap]);
}
// De dagkeuze: één knop per dag met het aantal plaatsen eronder. Klikken kiest de dag voor de hele werkplek.
function DagTabs({ planId, dag, perDag, cijfer }) {
  if (perDag.length < 2) return null;
  return (
    <div className="fm-mobdagtabs" role="group" aria-label="Dag">
      {perDag.map((d) => { const n = d.r ? cijfer(d.r) : null; return (
        <button key={d.id || 'alle'} type="button" className={(dag || null) === d.id ? 'aan' : ''} aria-pressed={(dag || null) === d.id} onClick={() => zetMobDag(planId, d.id)}>
          <small>{d.naam}</small><b>{n == null ? '–' : n === 'dicht' ? 'dicht' : g0(n)}</b>
        </button>
      ); })}
    </div>
  );
}

// De kaart van één parking (zoals in het ontwerp): zone, plaatsen op de gekozen dag, delen, per dag, aanrijroute,
// shuttle en materiaal. Alles om te lezen; instellen gebeurt onder "Aanpassen".
// Een blok op de kaart: kop met telling, inhoud eronder. Met `klap` is het in te klappen (lange lijsten staan dicht).
function Regel({ titel, tel = null, klap = false, open = true, rechts = null, children }) {
  const kop = <><span>{titel}</span>{tel != null && <small>{tel}</small>}{rechts}</>;
  if (klap) return <details className="fm-mobkaart-blok" open={open}><summary className="titel">{kop}</summary><div className="inhoud">{children}</div></details>;
  return <div className="fm-mobkaart-blok"><div className="titel">{kop}</div><div className="inhoud">{children}</div></div>;
}
function ParkingKaart({ item, r, onKiesItem, planId, perDag, v = null }) {
  const p = r.parkingVan.get(item.id); if (!p) return null;
  const g = r.groepen.find((x) => x.id === p.groep); const dagen = r.inst.dagen || [];
  const dagNaam = r.dag ? dagen.find((d) => d.id === r.dag)?.naam : null;
  const hoofd = p.it.id === item.id; const hm = p.mob;
  const rij = (key, naam, rechts, id) => (id && onKiesItem
    ? <button key={key} type="button" className="fm-mobkaart-rij" onClick={() => onKiesItem(id)}><span>{naam}</span><b>{rechts}</b></button>
    : <div key={key} className="fm-mobkaart-rij"><span>{naam}</span><b>{rechts}</b></div>);
  return (
    <div className="fm-mobkaart">
      <div className="fm-mobkop">
      <div className="fm-mobtitel" style={{ borderColor: g?.kleur || '#686D76' }}>
        <small>{g?.naam || 'Geen zone'}{!hoofd ? ` · deel van ${p.naam}` : ''}</small>
        <span className="groot">{p.dicht ? 'dicht' : `${g0(p.plaatsen)} ${{ wagens: 'plaatsen', fietsen: 'fietsplaatsen', bussen: 'bussen', campers: 'campers' }[teltAls(p)]}`}{dagNaam ? ` op ${dagNaam.toLowerCase()}` : ''}{p.dicht ? '' : ` · ${p.bron}`}</span>
      </div>
      {perDag && <DagTabs planId={planId} dag={r.dag} perDag={perDag} cijfer={(rr) => { const q = rr.parkingVan.get(p.it.id); return q ? (q.dicht ? 'dicht' : q.plaatsen) : null; }} />}
        {(hm.type || hm.doelgroep) && <div className="fm-mobchips">{hm.type && <span>{hm.type}</span>}{hm.doelgroep && <span>{hm.doelgroep}</span>}</div>}
      </div>
      {v && <Regel titel="Parking" klap>{v.parking}</Regel>}
      {v && <Regel titel="Capaciteit" klap open={!(hm.plaatsen || hm.plaatsen_samen)}>{v.capaciteit}</Regel>}
      {v?.dagen && <Regel titel="Per dag" klap>{v.dagen}</Regel>}
      {p.delen.length > 1 && <Regel titel="Delen">{p.delen.map((x, i) => rij(x.it.id, x.it.id === item.id ? `${x.naam} (dit vlak)` : `${x.naam}${p.delen.filter((y) => y.naam === x.naam).length > 1 ? ` ${i + 1}` : ''}`, p.samen != null ? '' : x.dicht ? 'dicht' : g0(x.plaatsen), x.it.id === item.id ? null : x.it.id))}</Regel>}
      {!v?.dagen && dagen.some((d) => hm.dagen?.[d.id]?.uren) && (
        <Regel titel="Open">
          {dagen.map((d) => { const dd = hm.dagen?.[d.id] || {}; return <div key={d.id} className={`fm-mobkaart-rij${r.dag === d.id ? ' nu' : ''}`}><span>{d.naam}</span><b>{dd.open === false ? 'dicht' : dd.uren || 'open'}</b></div>; })}
        </Regel>
      )}
      <Regel titel="Aanrijroute">
        {g?.afrit && <div className="fm-mobkaart-rij"><span>Afrit snelweg</span><b>{g.afrit}</b></div>}
        {p.routes.map((x) => rij(x.it.id, x.naam, `${g0(x.km, 1)} km`, x.it.id))}
        {!p.routes.length && <div className="leeg">{p.groep ? `Nog geen route voor ${g?.naam || 'deze zone'}${dagNaam ? ` op ${dagNaam.toLowerCase()}` : ''}.` : 'Kies eerst een zone.'}</div>}
        {v?.route}
      </Regel>
      <Regel titel="Shuttle">
        {p.shuttles.map((x) => rij(x.it.id, x.naam, x.perUur ? `${g0(x.perUur)} p/u` : `${g0(x.km, 1)} km`, x.it.id))}
        {!v && hm.opstap && <div className="fm-mobkaart-rij"><span>Opstappunt</span><b>{hm.opstap}</b></div>}
        {[...new Set(p.shuttles.map((x) => mobVan(x.it)?.uren).filter(Boolean))].map((u) => <div key={u} className="fm-mobkaart-rij"><span>Shuttle rijdt</span><b>{u}</b></div>)}
        {p.haltes.map((x) => rij(x.it.id, x.naam, 'halte', x.it.id))}
        {!p.shuttles.length && !p.haltes.length && !hm.opstap && <div className="leeg">Geen shuttle{dagNaam ? ` op ${dagNaam.toLowerCase()}` : ''}.</div>}
        {v?.opstap}
      </Regel>
      {(p.looproutes || []).length > 0 && <Regel titel="Te voet of met de fiets">
        {p.looproutes.map((x) => rij(x.it.id, x.naam, loopTekst(x), x.it.id))}
      </Regel>}
      {v?.ingang && <Regel titel="Ingang">{p.ingang && <div className="fm-mobkaart-rij"><span>{p.ingang.eventzone?.naam || 'Ingang'}</span><b>{p.ingang.naam}</b></div>}{v.ingang}</Regel>}
      {v?.terrein && <Regel titel="Op het terrein en eigenaar" klap open={false}>{v.terrein}</Regel>}
      <Regel titel="Materiaal" tel={p.materiaal.length} klap open={p.materiaal.length <= 4}>
        {p.materiaal.map((x) => <div key={x.el.id} className="fm-mobkaart-rij"><span>{x.naam}</span><b>{g0(x.stuks)}{x.meter > 0 ? ` · ${g0(x.meter)} m` : ''}</b></div>)}
        {!p.materiaal.length && <div className="leeg">Nog niets in of binnen {g0(r.marge)} m van de parking.</div>}
      </Regel>
      {!v && (hm.open || hm.steward) && <div className="fm-sub">{[hm.open ? `Open ${hm.open}` : null, hm.steward ? `Steward ${hm.steward}` : null].filter(Boolean).join(' · ')}</div>}
    </div>
  );
}
// De velden van een parking, per blok van de kaart. Zo staat alles wat je over één onderwerp weet en instelt bij
// elkaar (bv. de aanrijroute: afrit, lijn en keuze), in plaats van lezen bovenaan en instellen onder "Aanpassen".
function parkingVelden({ item, r, ro, zet, zetContact, neemOver, onWijzig, zoneKnop }) {
  const p = r.parkingVan.get(item.id); if (!p) return null;
  const m = mobVan(item); const hoofd = p.it.id === item.id; const dagen = r.inst.dagen || [];
  const ik = p.delen.find((x) => x.it.id === item.id);
  const g = r.groepen.find((x) => x.id === p.groep); const groepen = r.inst.groepen || [];
  const anderen = r.parkings.filter((x) => x.it.id !== item.id && !x.los);
  const zetDag = (id, patch) => { const nu = { ...(m.dagen?.[id] || {}), ...patch }; if (nu.open !== false) delete nu.open; if (!(Number(nu.plaatsen) > 0)) delete nu.plaatsen; for (const k of ['uren', ...DAG_FUNCTIE]) if (!nu[k]) delete nu[k]; const alle = { ...(m.dagen || {}) }; if (Object.keys(nu).length) alle[id] = nu; else delete alle[id]; zet({ dagen: Object.keys(alle).length ? alle : null }); };
  const los = Array.isArray(r.inst.los) ? r.inst.los : [];
  const types = mobTypes(r, m.type);
  const kiesType = async (v) => { if (v !== '__nieuw') { zet({ type: v || null }); return; } const t = await vraagTekst('Naam van het nieuwe type', '', { titel: 'Nieuw type parking', ok: 'Toevoegen' }); if (t && t.trim()) zet({ type: t.trim() }); };
  return {
    hoofd,
    parking: (
      <>
        {hoofd && !ro && neemOver && los.length > 0 && (
          <label className="fm-veld">Dit is een parking uit de fiche (nog te tekenen)
            <select value="" onChange={(e) => { if (e.target.value) neemOver(e.target.value); }}>
              <option value="">Kies om naam en gegevens over te nemen</option>
              {los.map((x) => <option key={x.id} value={x.id}>{x.naam || 'Parking zonder naam'}</option>)}
            </select>
          </label>
        )}
        {!(hoofd && p.delen.length > 1) && (
          <label className="fm-veld">Deel van
            <select value={hoofd ? '' : p.it.id} disabled={ro} onChange={(e) => zet({ deel_van: e.target.value || null })}>
              <option value="">Eigen parking</option>
              {anderen.map((x) => <option key={x.it.id} value={x.it.id}>{x.naam}</option>)}
            </select>
          </label>
        )}
        <label className="fm-veld">Zone
          <select value={m.groep || ''} disabled={ro} onChange={(e) => { const gg = groepen.find((x) => x.id === e.target.value); onWijzig({ velden: { ...(item.velden || {}), mob: { ...m, groep: e.target.value || null } }, ...(gg ? { stijl: { ...(item.stijl || {}), kleur: gg.kleur } } : {}) }); }}>
            <option value="">{g && !m.groep ? `${g.naam} (via de laag)` : 'Geen zone'}</option>
            {groepen.map((x) => <option key={x.id} value={x.id}>{x.naam}</option>)}
          </select>
        </label>
        {zoneKnop}
        {hoofd && (
          <>
            <div className="fm-raster2">
              <label className="fm-veld">Status
                <select value={m.status === 'tbc' ? 'tbc' : ''} disabled={ro} onChange={(e) => zet({ status: e.target.value || null })}>
                  <option value="">Bevestigd</option>
                  <option value="tbc">TBC (telt apart)</option>
                </select>
              </label>
              <label className="fm-veld">Telt als
                <select value={teltAls(p)} disabled={ro} onChange={(e) => zet({ telt: e.target.value === 'wagens' ? null : e.target.value })}>
                  {TELT.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
                </select>
              </label>
            </div>
            <div className="fm-raster2">
              <label className="fm-veld">Type
                <select value={m.type || ''} disabled={ro} onChange={(e) => kiesType(e.target.value)}>
                  <option value="">Geen</option>
                  {types.map((t) => <option key={t} value={t}>{t}</option>)}
                  <option value="__nieuw"><Icoon naam="plus" maat={14} /> Nieuw type</option>
                </select>
              </label>
              <label className="fm-veld">Voor wie<TekstVeld waarde={m.doelgroep} placeholder="bv. Publiek, VIP" uit={ro} onBewaar={(v) => zet({ doelgroep: v })} /></label>
            </div>
          </>
        )}
      </>
    ),
    capaciteit: (
      <>
        {hoofd && p.delen.length > 1 && <label className="fm-veld">Plaatsen voor alle delen samen (leeg = som van de delen)<GetalVeld waarde={m.plaatsen_samen} placeholder={String(p.delen.reduce((t, x) => t + (x.standaard || 0), 0))} uit={ro} onBewaar={(v) => zet({ plaatsen_samen: v })} /></label>}
        <div className="fm-raster2">
          <label className="fm-veld">Plaatsen van dit vlak<GetalVeld waarde={m.plaatsen} placeholder={ik ? String(ik.geteld || ik.geschat) : ''} uit={ro} onBewaar={(v) => zet({ plaatsen: v })} /></label>
          <label className="fm-veld">m² per plaats<GetalVeld waarde={m.m2_per_plaats} placeholder={String(M2_PER_PLAATS)} uit={ro} onBewaar={(v) => zet({ m2_per_plaats: v })} /></label>
        </div>
        {ik && <div className="fm-sub">{g0(ik.opp)} m² · geschat {g0(ik.geschat)} plaatsen{ik.geteld ? ` · ${g0(ik.geteld)} wagens getekend` : ''}<Info>Leeg laten = geteld of geschat.</Info></div>}
      </>
    ),
    dagen: dagen.length > 0 ? (
      <>
        <div className="fm-veld"><span>Per dag<Info>Open, uren en plaatsen per dag. Leeg = standaard.</Info></span>
          {dagen.map((d) => { const dd = m.dagen?.[d.id] || {}; const openD = dd.open !== false; return (
            <div key={d.id} style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 1 }}><input type="checkbox" checked={openD} disabled={ro} onChange={(e) => zetDag(d.id, { open: e.target.checked ? true : false })} />{d.naam}</label>
              {openD ? <><span style={{ width: 96 }}><TekstVeld waarde={dd.uren} placeholder="uren" uit={ro} onBewaar={(v) => zetDag(d.id, { uren: v })} /></span><GetalVeld waarde={dd.plaatsen} placeholder={String(ik?.standaard ?? '')} uit={ro} breed={58} onBewaar={(v) => zetDag(d.id, { plaatsen: v })} /></> : <small>dicht</small>}
            </div>
          ); })}
        </div>
        {hoofd && (
          <details className="fm-mobdagfunctie" open={dagen.some((d) => heeftDagFunctie(m, d.id))}>
            <summary>Andere functie op een dag</summary>
            <div className="fm-sub">Bv. zondag busparking en de andere dagen accreditatie. Leeg = zoals hierboven bij Parking.</div>
            {dagen.filter((d) => m.dagen?.[d.id]?.open !== false).map((d) => { const dd = m.dagen?.[d.id] || {}; return (
              <div key={d.id} className="fm-veld"><b>{d.naam}</b>
                <div className="fm-raster2">
                  <TekstVeld waarde={dd.doelgroep} placeholder={m.doelgroep ? `Voor wie (${m.doelgroep})` : 'Voor wie'} uit={ro} onBewaar={(v) => zetDag(d.id, { doelgroep: v })} />
                  <select value={dd.type || ''} disabled={ro} aria-label={`Type op ${d.naam}`} onChange={(e) => zetDag(d.id, { type: e.target.value || null })}>
                    <option value="">Type{m.type ? ` (${m.type})` : ''}</option>
                    {types.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                  <select value={dd.telt || ''} disabled={ro} aria-label={`Telt als op ${d.naam}`} onChange={(e) => zetDag(d.id, { telt: e.target.value || null })}>
                    <option value="">Telt als ({(TELT.find(([k]) => k === (m.telt || 'wagens')) || TELT[0])[1]})</option>
                    {TELT.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
                  </select>
                  <select value={dd.groep || ''} disabled={ro} aria-label={`Zone op ${d.naam}`} onChange={(e) => zetDag(d.id, { groep: e.target.value || null })}>
                    <option value="">Zone{g ? ` (${g.naam})` : ''}</option>
                    {groepen.map((x) => <option key={x.id} value={x.id}>{x.naam}</option>)}
                  </select>
                </div>
              </div>
            ); })}
          </details>
        )}
      </>
    ) : null,
    route: hoofd ? (
      <label className="fm-veld">Volgt aanrijroute
        <select value={p.eigenRoute ? m.route : ''} disabled={ro} onChange={(e) => zet({ route: e.target.value || null })}>
          <option value="">{p.groep ? 'Die van de zone' : 'Geen (kies eerst een zone)'}</option>
          {r.routes.map((x) => <option key={x.it.id} value={x.it.id}>{x.naam}</option>)}
        </select>
      </label>
    ) : null,
    opstap: hoofd ? <label className="fm-veld">Opstappunt shuttle<TekstVeld waarde={m.opstap} placeholder="bv. Zandvoordestraat" uit={ro} onBewaar={(v) => zet({ opstap: v })} /></label> : null,
    ingang: hoofd && (r.ingangen || []).length > 0 ? (
      <label className="fm-veld">Naar ingang (mag leeg blijven)
        <select value={m.ingang || ''} disabled={ro} onChange={(e) => zet({ ingang: e.target.value || null })}>
          <option value="">{p.groep ? 'Die van de zone, of geen' : 'Geen'}</option>
          {r.ingangen.map((x) => <option key={x.it.id} value={x.it.id}>{x.naam}{x.eventzone ? ` (${x.eventzone.naam})` : ''}</option>)}
        </select>
      </label>
    ) : null,
    terrein: hoofd ? (
      <>
        <div className="fm-raster2">
          <label className="fm-veld">Steward<TekstVeld waarde={m.steward} placeholder="naam of team" uit={ro} onBewaar={(v) => zet({ steward: v })} /></label>
          <label className="fm-veld">Opmerking uren<TekstVeld waarde={m.open} placeholder="bv. za 7–20 u" uit={ro} onBewaar={(v) => zet({ open: v })} /></label>
        </div>
        {hoofd && zetContact && (() => { const c = item.velden?.mob_contact || {}; return (
        <div className="fm-veld">Eigenaar van de parking (contact)
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 4 }}>
            <TekstVeld waarde={c.naam} placeholder="Naam of bedrijf" uit={ro} onBewaar={(v) => zetContact({ naam: v })} />
            <div className="fm-raster2">
              <TekstVeld waarde={c.tel} placeholder="Telefoon" uit={ro} onBewaar={(v) => zetContact({ tel: v })} />
              <TekstVeld waarde={c.mail} placeholder="E-mail" uit={ro} onBewaar={(v) => zetContact({ mail: v })} />
            </div>
            <TekstVeld waarde={c.notitie} placeholder="Opmerking, bv. bereikbaar na 17 u" uit={ro} onBewaar={(v) => zetContact({ notitie: v })} />
          </div>
          <div className="fm-sub">Alleen zichtbaar in een deellink waar je 'Contactgegevens van parkingeigenaars tonen' aanzet.</div>
        </div>
      ); })()}
      </>
    ) : null,
  };
}

// Getal dat pas bewaard wordt bij verlaten of Enter (zoals elders in de app).
function GetalVeld({ waarde, onBewaar, placeholder = '', uit = false, breed = 70 }) {
  return (
    <input key={String(waarde ?? '')} type="number" min="0" defaultValue={waarde ?? ''} placeholder={placeholder} disabled={uit} style={{ width: breed }}
      onBlur={(e) => { const v = e.target.value === '' ? null : Math.max(0, Number(String(e.target.value).replace(',', '.')) || 0); if (v !== (waarde ?? null)) onBewaar(v); }}
      onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') e.currentTarget.blur(); }} />
  );
}
function TekstVeld({ waarde, onBewaar, placeholder = '', uit = false }) {
  return (
    <input key={String(waarde ?? '')} type="text" defaultValue={waarde ?? ''} placeholder={placeholder} disabled={uit}
      onBlur={(e) => { const v = e.target.value.trim() || null; if (v !== (waarde ?? null)) onBewaar(v); }}
      onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') e.currentTarget.blur(); }} />
  );
}

export default function MobiliteitPaneel({ plan, items, lagen, elementenMap, schrijven, modus, onModus, onPlan, onKiesItem, onWijzigItem, onTool, geselecteerd, zone = null, onZone = null }) {
  const lagenMap = useMemo(() => new Map(lagen.map((l) => [l.id, l])), [lagen]);
  const dag = useMobDag(plan?.id);
  const r = useMemo(() => mobBerekening({ plan, items, lagenMap, elementenMap, dag }), [plan, items, lagenMap, elementenMap, dag]);
  const [dagenOpen, setDagenOpen] = useState(false);
  const [zoek, setZoek] = useState('');
  const ro = !schrijven;
  const inst = r.inst;
  const zetInst = (patch) => onPlan({ instellingen: { ...(plan?.instellingen || {}), mobiliteit: { ...inst, ...patch } } });
  const zetGroepen = (groepen) => zetInst({ groepen });
  const groepenRuw = inst.groepen || [];
  const zetGroep = (id, patch) => zetGroepen(groepenRuw.map((g) => (g.id === id ? { ...g, ...patch } : g)));
  const voorstel = groepenUitLagen(lagen, groepenRuw);
  const zetMob = (it, patch) => onWijzigItem(it.id, { velden: { ...(it.velden || {}), mob: { ...(it.velden?.mob || {}), ...patch } } });
  const mobLagen = lagen.filter((l) => l.map === 'Mobiliteit' || /^mob\b/i.test(l.naam || ''));

  const kpis = (
    <div className="fm-tellers">
      <div className="fm-kpi"><small>Parkeerplaatsen</small><strong>{g0(r.plaatsen)}</strong>{r.nodig != null && <small style={{ color: r.plaatsen < r.nodig ? '#B91C1C' : '#15803D' }}>{r.plaatsen < r.nodig ? `${g0(r.nodig - r.plaatsen)} te weinig` : `nodig ${g0(r.nodig)}`}</small>}</div>
      <div className="fm-kpi"><small>Shuttle per uur</small><strong>{r.perUur ? g0(r.perUur) : '–'}</strong>{r.bezoekers != null && r.perUur > 0 && <small style={{ color: r.perUur < r.bezoekers ? '#B91C1C' : '#15803D' }}>{r.perUur < r.bezoekers ? `${g0(r.bezoekers - r.perUur)} te weinig` : `nodig ${g0(r.bezoekers)}`}</small>}</div>
      <div className="fm-kpi"><small>Fietsplaatsen</small><strong>{g0(r.fietsen)}</strong></div>
      <div className="fm-kpi"><small>Parkings</small><strong>{r.parkings.length}</strong>{r.zonderGroep.length > 0 && <small style={{ color: '#B45309' }}>{r.zonderGroep.length} zonder groep</small>}</div>
    </div>
  );

  const parkingRij = (p) => (
    <button key={p.it.id} type="button" className={`fm-mobrij twee${r.parkingVan.get(geselecteerd) === p ? ' aan' : ''}${p.dicht ? ' dicht' : ''}`} onClick={() => onKiesItem(p.it.id)}>
      <span className="naam">{p.naam}<small>{[p.delen.length > 1 ? `${p.delen.length} delen` : null, p.routes.length ? p.routes[0].naam : 'geen route', p.shuttles.length ? 'shuttle' : null].filter(Boolean).join(' · ')}</small></span>
      <span className="cijfer">{p.dicht ? <small>dicht</small> : p.bron === 'geschat' ? <small>± {g0(p.plaatsen)} geschat</small> : <b>{g0(p.plaatsen)}</b>}</span>
    </button>
  );
  const zoekt = zoek.trim().length > 0; const gevonden = zoekt ? r.parkings.filter((q) => q.delen.some((x) => (x.naam || '').toLowerCase().includes(zoek.trim().toLowerCase()))) : [];
  const dagen = inst.dagen || [];
  const dagNaam = r.dag ? dagen.find((d) => d.id === r.dag)?.naam : null;
  const dagKeuze = (
    <div className="fm-sectie">
      <div>
        <div className="fm-segment fm-mobdagen" role="group" aria-label="Dag">
          <button type="button" className={!r.dag ? 'aan' : ''} onClick={() => zetMobDag(plan.id, null)}>Alle</button>
          {dagen.map((d) => <button key={d.id} type="button" className={r.dag === d.id ? 'aan' : ''} onClick={() => zetMobDag(plan.id, d.id)}>{d.naam}</button>)}
        </div>
      </div>
      {modus === 'parkeren' && (() => {
        const zeker = r.plaatsen - r.plaatsenGeschat;
        return (
          <div className="fm-mobtotaal">
            <div className="fm-mobgroot"><b>{g0(zeker)}</b><span>plaatsen{dagNaam ? ` op ${dagNaam.toLowerCase()}` : ''} · {r.parkings.filter((q) => !q.dicht).length} parkings{r.parkings.some((q) => q.dicht) ? ` · ${r.parkings.filter((q) => q.dicht).length} dicht` : ''}</span></div>
            {r.plaatsenGeschat > 0 && <div className="fm-sub"><Icoon naam="plus" maat={14} /> ongeveer {g0(r.plaatsenGeschat)} geschat uit de oppervlakte bij {r.parkingsGeschat} parking{r.parkingsGeschat === 1 ? '' : 's'} zonder aantal</div>}
            {r.nodig != null && <div className="fm-sub" style={{ color: zeker < r.nodig ? '#B91C1C' : '#15803D' }}>{zeker < r.nodig ? `${g0(r.nodig - zeker)} te weinig (nodig ${g0(r.nodig)})` : `nodig ${g0(r.nodig)}`}</div>}
          </div>
        );
      })()}
      {!ro && <button type="button" className="fm-moblink" aria-expanded={dagenOpen} onClick={() => setDagenOpen((v) => !v)}>{dagenOpen ? 'Dagen sluiten' : dagen.length ? 'Dagen aanpassen' : 'Dagen instellen'}</button>}
      {dagenOpen && !ro && (
        <div style={{ marginTop: 8 }}>
          {dagen.map((d) => (
            <div key={d.id} style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 4 }}>
              <TekstVeld waarde={d.naam} onBewaar={(v) => zetInst({ dagen: dagen.map((x) => (x.id === d.id ? { ...x, naam: v || x.naam } : x)) })} />
              <button type="button" className="fm-knop klein" aria-label={`Dag ${d.naam} weghalen`} onClick={() => { if (r.dag === d.id) zetMobDag(plan.id, null); zetInst({ dagen: dagen.filter((x) => x.id !== d.id) }); }}><Icoon naam="prullenbak" maat={13} /></button>
            </div>
          ))}
          <button type="button" className="fm-knop klein" onClick={() => zetInst({ dagen: [...dagen, { id: nieuwId(), naam: ['Vrijdag', 'Zaterdag', 'Zondag'][dagen.length] || `Dag ${dagen.length + 1}` }] })}><Icoon naam="plus" maat={14} /> Dag</button>
        </div>
      )}
    </div>
  );
  return (
    <div className="fm-mobpaneel">
      <div className="fm-sectie">
        <ModusKeuze modus={modus} onModus={onModus} />
        {modus !== 'parkeren' && kpis}
      </div>

      {modus === 'parkeren' && (
        <>
          <div className="fm-sectie">
            <div className="fm-kop" style={{ display: 'flex', alignItems: 'center' }}>Zones<span style={{ flex: 1 }} />
              {!ro && <button type="button" className="fm-knop klein" onClick={() => { const id = nieuwId(); zetGroepen([...groepenRuw, { id, naam: 'Nieuwe zone', kleur: KLEUREN[groepenRuw.length % KLEUREN.length], nodig: null, laag_ids: [] }]); onZone?.(id); }}><Icoon naam="plus" maat={14} /> Zone</button>}
            </div>
            <input type="search" className="fm-mobzoek" placeholder="Zoek een parking" value={zoek} onChange={(e) => setZoek(e.target.value)} onKeyDown={(e) => e.stopPropagation()} aria-label="Zoek een parking" />
            {!groepenRuw.length && <div className="fm-sub">Nog geen zones. Maak er een per kleur of doelgroep (VIP, pers, ploegen, publiek rood …).</div>}
            {voorstel.length > 0 && !groepenRuw.length && !ro && <button type="button" className="fm-knop klein" onClick={() => zetGroepen([...groepenRuw, ...voorstel])}>{voorstel.length} zone{voorstel.length > 1 ? 's' : ''} overnemen uit de MOB-parkinglagen</button>}
            {zoekt ? (
              <>
                {gevonden.map(parkingRij)}
                {!gevonden.length && <div className="fm-sub">Geen parking met die naam.</div>}
              </>
            ) : r.groepen.map((g) => {
              const ok = g.nodig == null || g.plaatsen >= g.nodig; const aan = zone === g.id;
              return (
                <div key={g.id} className={`fm-mobzone${aan ? ' aan' : ''}`}>
                  <button type="button" className="kop" aria-expanded={aan} onClick={() => onZone?.(aan ? null : g.id)}>
                    <span className="kleur" style={{ background: g.kleur }} />
                    <b>{g.naam}</b>
                    <small>{g.parkings.length} parking{g.parkings.length === 1 ? '' : 's'}</small>
                    <span className={`stand${ok ? '' : ' tekort'}`}>{g0(g.plaatsen)}{g.nodig != null ? ` / ${g0(g.nodig)}` : ''}</span>
                  </button>
                  {aan && g.parkings.map(parkingRij)}
                  {aan && !g.parkings.length && <div className="fm-sub" style={{ padding: '6px 8px' }}>Nog geen parkings in deze zone.</div>}
                </div>
              );
            })}
          </div>
          {!zoekt && (r.zonderGroep.length > 0 || !r.parkings.length) && <div className="fm-sectie">
            <div className="fm-kop" style={{ display: 'flex', alignItems: 'center' }}>Parkings zonder zone<span style={{ flex: 1 }} />{!ro && <button type="button" className="fm-knop klein" onClick={() => onTool('parking')}><Icoon naam="plus" maat={14} /> Parking</button>}</div>
            {r.zonderGroep.map(parkingRij)}
            {!r.zonderGroep.length && <div className="fm-sub">{r.parkings.length ? 'Elke parking hoort bij een groep.' : 'Teken een parking als vlak: de planning schat de plaatsen uit de oppervlakte en telt de wagens die je erin zet.'}</div>}
          </div>}
        </>
      )}

      {modus === 'shuttle' && (
        <>
          {dagKeuze}
          <div className="fm-sectie">
            <label className="fm-veld">Bezoekers per uur op het drukste moment<GetalVeld waarde={inst.bezoekers} breed={110} uit={ro} onBewaar={(v) => zetInst({ bezoekers: v })} /></label>
            <div className="fm-sub">{r.bussenGetekend} bussen getekend · standaard {r.zitStd} plaatsen per bus</div>
          </div>
          <div className="fm-sectie">
            <div className="fm-kop" style={{ display: 'flex', alignItems: 'center' }}>Shuttlelijnen<span style={{ flex: 1 }} />{!ro && <button type="button" className="fm-knop klein" onClick={() => onTool('shuttlelijn')}><Icoon naam="plus" maat={14} /> Lijn</button>}</div>
            {!r.shuttles.length && <div className="fm-sub">Teken een lijn van halte tot halte en vul de rittijd en het aantal bussen in: dan zie je hoeveel mensen per uur je vervoert.</div>}
            {r.shuttles.map((s) => {
              const m = mobVan(s.it);
              return (
                <div key={s.it.id} className={`fm-mobshuttle${geselecteerd === s.it.id ? ' aan' : ''}`}>
                  <button type="button" className="kop" onClick={() => onKiesItem(s.it.id)}><b>{s.naam}</b><span className="stand">{s.perUur ? `${g0(s.perUur)} p/u` : 'vul in'}</span></button>
                  <div className="fm-raster3">
                    <label className="fm-veld">Rit (min)<GetalVeld waarde={m.rittijd} breed={56} uit={ro} onBewaar={(v) => zetMob(s.it, { rittijd: v })} /></label>
                    <label className="fm-veld">Bussen<GetalVeld waarde={m.bussen} breed={56} uit={ro} onBewaar={(v) => zetMob(s.it, { bussen: v })} /></label>
                    <label className="fm-veld">Plaatsen/bus<GetalVeld waarde={m.zitplaatsen} placeholder={String(r.zitStd)} breed={56} uit={ro} onBewaar={(v) => zetMob(s.it, { zitplaatsen: v })} /></label>
                  </div>
                  <div className="fm-sub">{g0(s.km, 1)} km{s.omloop ? ` · rondrit ${g0(s.omloop)} min (met ${g0(s.wacht)} min per halte)` : ''}{s.interval ? ` · om de ${g0(s.interval, 1)} min een bus` : ''}</div>
                </div>
              );
            })}
          </div>
          <div className="fm-sectie">
            <div className="fm-kop" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>Wandel- en fietsroutes<span style={{ flex: 1 }} />{!ro && <><button type="button" className="fm-knop klein" onClick={() => onTool('looproute')}><Icoon naam="plus" maat={14} /> Te voet</button><button type="button" className="fm-knop klein" onClick={() => onTool('fietsroute')}><Icoon naam="plus" maat={14} /> Fiets</button></>}</div>
            {r.looproutes.map((x) => (
              <div key={x.it.id} className={`fm-mobshuttle${geselecteerd === x.it.id ? ' aan' : ''}`}>
                <button type="button" className="kop" onClick={() => onKiesItem(x.it.id)}><b>{x.naam}</b><span className="stand">{loopTekst(x)}</span></button>
                {geselecteerd === x.it.id && <LoopVelden item={x.it} r={r} ro={ro} onWijzig={(patch) => onWijzigItem(x.it.id, patch)} />}
              </div>
            ))}
            {!r.looproutes.length && <div className="fm-sub">Nog geen wandel- of fietsroutes.</div>}
          </div>
          <div className="fm-sectie">
            <div className="fm-kop" style={{ display: 'flex', alignItems: 'center' }}>Haltes<span style={{ flex: 1 }} />{!ro && <button type="button" className="fm-knop klein" onClick={() => onTool('halte')}><Icoon naam="plus" maat={14} /> Halte</button>}</div>
            {r.haltes.map((h) => <button key={h.it.id} type="button" className={`fm-mobrij${geselecteerd === h.it.id ? ' aan' : ''}`} onClick={() => onKiesItem(h.it.id)}><span className="naam">{h.naam}</span></button>)}
            {!r.haltes.length && <div className="fm-sub">Nog geen haltes.</div>}
          </div>
        </>
      )}

      {modus === 'fiets' && (
        <div className="fm-sectie">
          <div className="fm-kop" style={{ display: 'flex', alignItems: 'center' }}>Fietsstallingen<span style={{ flex: 1 }} />{!ro && <button type="button" className="fm-knop klein" onClick={() => onTool('stalling')}><Icoon naam="plus" maat={14} /> Stalling</button>}</div>
          {r.stallingen.map((s) => (
            <div key={s.it.id}>
              <button type="button" className={`fm-mobrij${geselecteerd === s.it.id ? ' aan' : ''}`} onClick={() => onKiesItem(s.it.id)}><span className="naam">{s.naam}</span><span className="cijfer"><b>{g0(s.plaatsen)}</b> <small>{s.zelf != null ? 'opgegeven' : 'geteld'}</small></span></button>
              {geselecteerd === s.it.id && <label className="fm-veld">Plaatsen (zelf, anders de rekken erin)<GetalVeld waarde={mobVan(s.it).plaatsen} placeholder={String(s.geteld)} uit={ro} onBewaar={(v) => zetMob(s.it, { plaatsen: v })} /></label>}
            </div>
          ))}
          <div className="fm-sub">{r.rekken.length} rekken · {g0(r.rekken.reduce((t, x) => t + x.fietsen, 0))} fietsen</div>
        </div>
      )}
    </div>
  );
}

// In de eigenschappen van een parking, shuttlelijn of fietsstalling: wat de werkplek erover weet en wat je instelt.
export function MobSectie({ item, plan, items, lagenMap, elementenMap, ro, onWijzig, onPlan, onKiesItem, onActie = null }) {
  const dag = useMobDag(plan?.id);
  const perDag = usePerDag(plan, items, lagenMap, elementenMap);
  const r = useMemo(() => mobBerekening({ plan, items, lagenMap, elementenMap, dag }), [plan, items, lagenMap, elementenMap, dag]);
  const m = mobVan(item); if (!m) return null;
  const zet = (patch) => onWijzig({ velden: { ...(item.velden || {}), mob: { ...m, ...patch } } });
  // Contact van de eigenaar staat apart van de mobiliteitsvelden, zodat een deellink het alleen toont als dat aanstaat.
  const zetContact = (patch) => { const c = { ...(item.velden?.mob_contact || {}), ...patch }; for (const k of Object.keys(c)) if (!c[k]) delete c[k]; const velden = { ...(item.velden || {}) }; if (Object.keys(c).length) velden.mob_contact = c; else delete velden.mob_contact; onWijzig({ velden }); };
  // Een parking die in de fiche is toegevoegd zonder vlak: dit vlak neemt haar naam, gegevens en contact over en ze
  // verdwijnt uit de lijst "nog te tekenen".
  const neemOver = (losId) => {
    const l = (r.inst.los || []).find((x) => x.id === losId); if (!l) return;
    const inst0 = plan?.instellingen || {}; const contact = inst0.mobiliteit_contact?.[losId];
    const velden = { ...(item.velden || {}), mob: { ...m, ...(l.mob || {}), soort: 'parking' } }; if (contact) velden.mob_contact = contact;
    const g = (r.inst.groepen || []).find((x) => x.id === l.mob?.groep);
    onWijzig({ naam: l.naam || item.naam, velden, ...(g ? { stijl: { ...(item.stijl || {}), kleur: g.kleur } } : {}) });
    const rest = { ...(inst0.mobiliteit_contact || {}) }; delete rest[losId];
    onPlan({ instellingen: { ...inst0, mobiliteit: { ...r.inst, los: (r.inst.los || []).filter((x) => x.id !== losId) }, mobiliteit_contact: rest } });
  };
  const groepen = r.inst.groepen || [];
  // Een route of shuttlelijn bijsturen: punten slepen of toevoegen (de lijn volgt meteen de weg), de rijrichting
  // omkeren, of een losjes getekende lijn in één keer over het wegennet leggen. Ctrl Z zet elke stap terug.
  const opDeWeg = !ro && onActie && item.geometrie?.type === 'LineString' ? (
    <div className="fm-veld">
      <div className="fm-knopinfo">
        <button type="button" className="fm-knop zwart" onClick={() => onActie('route')}><Icoon naam="navigeer" maat={15} /> Punten aanpassen</button>
        <Info>Sleep een punt, of sleep de lijn zelf voor een nieuw punt (het bolletje toont waar). Verlengen: klik op het begin- of eindpunt en klik dan verder. Punt weg: rechtsklik of dubbelklik erop. Shift ingedrukt houden tekent een stuk recht. Enter sluit af.</Info>
      </div>
      <Knoppen>
        <button type="button" className="fm-knop" onClick={() => onActie('omkeren')}>Richting omkeren</button>
        <button type="button" className="fm-knop" onClick={() => onActie('langs-weg', 'car')}>Op de weg leggen</button>
      </Knoppen>
    </div>
  ) : null;
  if (m.soort === 'parking') {
    const zoneKnop = (
      <>
          {!groepen.length && !ro && <button type="button" className="fm-knop klein" onClick={() => { const id = nieuwId(); onPlan({ instellingen: { ...(plan?.instellingen || {}), mobiliteit: { ...r.inst, groepen: [{ id, naam: 'Nieuwe zone', kleur: KLEUREN[0], nodig: null, laag_ids: [] }] } } }); zet({ groep: id }); }}><Icoon naam="plus" maat={14} /> Zone maken</button>}
      </>
    );
    const v = parkingVelden({ item, r, ro, zet, zetContact, neemOver, onWijzig, zoneKnop });
    return (
      <div className="fm-sectie">
        <ParkingKaart item={item} r={r} onKiesItem={onKiesItem} planId={plan?.id} perDag={perDag} v={v} />
      </div>
    );
  }
  if (m.soort === 'looproute') {
    const x = r.looproutes.find((q) => q.it.id === item.id);
    return (
      <div className="fm-sectie fm-mobsel">
        <div className="fm-mobgroot"><b>{x ? `${x.minuten} min` : '–'}</b><span>{x ? `${LOOP_NAAM[x.wijze].toLowerCase()} · ${g0(x.km, 1)} km` : 'Geldt niet op de gekozen dag'}</span></div>
        <LoopVelden item={item} r={r} ro={ro} onWijzig={onWijzig} />
        {opDeWeg}
        <ZoneEnDagen item={item} r={r} ro={ro} onWijzig={onWijzig} />
      </div>
    );
  }
  if (m.soort === 'shuttle') {
    const s = r.shuttles.find((x) => x.it.id === item.id);
    return (
      <div className="fm-sectie fm-mobsel">
        {s?.perUur ? <div className="fm-mobgroot"><b>{g0(s.perUur)}</b><span>personen per uur{s?.interval ? ` · om de ${g0(s.interval, 1)} min een bus` : ''}</span></div> : <div className="fm-mobgroot"><b className="leeg">Personen per uur</b><span>Vul de rittijd en het aantal bussen in</span></div>}
        <div className="fm-raster3">
          <label className="fm-veld">Rit (min)<GetalVeld waarde={m.rittijd} breed={56} uit={ro} onBewaar={(v) => zet({ rittijd: v })} /></label>
          <label className="fm-veld">Bussen<GetalVeld waarde={m.bussen} breed={56} uit={ro} onBewaar={(v) => zet({ bussen: v })} /></label>
          <label className="fm-veld">Plaatsen/bus<GetalVeld waarde={m.zitplaatsen} placeholder={String(r.zitStd)} breed={56} uit={ro} onBewaar={(v) => zet({ zitplaatsen: v })} /></label>
        </div>
        <label className="fm-veld">Rijdt van tot<TekstVeld waarde={m.uren} placeholder="bv. 08u10 - 21u" uit={ro} onBewaar={(v) => zet({ uren: v })} /></label>
        {s && <div className="fm-sub">{g0(s.km, 1)} km{s.omloop ? ` · rondrit ${g0(s.omloop)} min` : ''}</div>}
        {!s && <div className="fm-sub">Geldt niet op de gekozen dag.</div>}
        {opDeWeg}
        <ZoneEnDagen item={item} r={r} ro={ro} onWijzig={onWijzig} />
      </div>
    );
  }
  if (m.soort === 'aanrijroute') {
    const x = r.routes.find((y) => y.it.id === item.id); const n = r.parkings.filter((q) => q.routes.some((y) => y.it.id === item.id));
    return (
      <div className="fm-sectie fm-mobsel">
        <div className="fm-mobgroot"><b>{g0(n.reduce((t, q) => t + q.plaatsen, 0))}</b><span>plaatsen langs deze route · {n.length} parking{n.length === 1 ? '' : 's'}</span></div>
        <div className="fm-sub">{x ? `${g0(x.km, 1)} km` : 'Geldt niet op de gekozen dag.'}</div>
        {opDeWeg}
        <ZoneEnDagen item={item} r={r} ro={ro} onWijzig={onWijzig} />
        {n.map((q) => <button key={q.it.id} type="button" className="fm-mobrij" onClick={() => onKiesItem?.(q.it.id)}><span className="naam">{q.naam}</span><span className="cijfer"><b>{g0(q.plaatsen)}</b></span></button>)}
      </div>
    );
  }
  if (m.soort === 'halte') return <div className="fm-sectie fm-mobsel"><ZoneEnDagen item={item} r={r} ro={ro} onWijzig={onWijzig} /></div>;
  if (m.soort === 'eventzone') {
    const e = (r.eventzones || []).find((x) => x.it.id === item.id);
    return (
      <div className="fm-sectie fm-mobsel">
        <div className="fm-sub">Het terrein waar men naartoe gaat. Zet de ingangen op de rand met het gereedschap Ingang; een parking of zone kan je daarna aan een ingang koppelen.</div>
        {(e?.ingangen || []).map((x) => <button key={x.it.id} type="button" className="fm-mobrij" onClick={() => onKiesItem?.(x.it.id)}><span className="naam">{x.naam}</span><span className="cijfer">{[x.voor, x.uren].filter(Boolean).join(' · ')}</span></button>)}
        {!(e?.ingangen || []).length && <div className="fm-sub">Nog geen ingangen.</div>}
      </div>
    );
  }
  if (m.soort === 'ingang') {
    const x = (r.ingangen || []).find((y) => y.it.id === item.id);
    const naar = r.parkings.filter((q) => q.ingang?.it.id === item.id);
    return (
      <div className="fm-sectie fm-mobsel">
        <div className="fm-sub">{x?.eventzone ? `Ingang van ${x.eventzone.naam}` : 'Ligt niet bij een eventzone'}</div>
        <div className="fm-raster2">
          <label className="fm-veld">Voor wie<TekstVeld waarde={m.voor} placeholder="bv. Publiek, VIP" uit={ro} onBewaar={(v) => zet({ voor: v })} /></label>
          <label className="fm-veld">Open<TekstVeld waarde={m.uren} placeholder="bv. 08u - 18u" uit={ro} onBewaar={(v) => zet({ uren: v })} /></label>
        </div>
        {naar.length > 0 && <div className="fm-sub">{naar.length} {naar.length === 1 ? 'parking verwijst' : 'parkings verwijzen'} naar deze ingang.</div>}
      </div>
    );
  }
  if (m.soort === 'zone') {
    const g = r.groepen.find((y) => y.id === m.groep);
    return (
      <div className="fm-sectie fm-mobsel">
        {g && <div className="fm-mobgroot"><b>{g0(g.plaatsen)}</b><span>plaatsen in {g.naam} · {g.parkings.length} parking{g.parkings.length === 1 ? '' : 's'}</span></div>}
        <ZoneEnDagen item={item} r={r} ro={ro} onWijzig={onWijzig} dagen={false} />
        <div className="fm-sub">Een zone is het gebied van een kleur; de plaatsen komen van de parkings met dezelfde zone.</div>
      </div>
    );
  }
  if (m.soort === 'fietsstalling') {
    const s = r.stallingen.find((x) => x.it.id === item.id);
    return (
      <div className="fm-sectie fm-mobsel">
        <div className="fm-mobgroot"><b>{g0(s?.plaatsen)}</b><span>fietsplaatsen · {s?.zelf != null ? 'opgegeven' : 'getelde rekken'}</span></div>
        <label className="fm-veld">Plaatsen (zelf)<GetalVeld waarde={m.plaatsen} placeholder={String(s?.geteld || 0)} uit={ro} onBewaar={(v) => zet({ plaatsen: v })} /></label>
      </div>
    );
  }
  return null;
}

// In de eigenschappen van materiaal in een MOB-laag (hek, rijplaat, lichtmast …): bij welke parking het hoort.
export function MobBijSectie({ item, plan, items, lagenMap, elementenMap, ro, onWijzig }) {
  const laag = lagenMap.get(item.laag_id); const hand = item.velden?.mob_bij || '';
  const inMob = !!laag && (laag.map === 'Mobiliteit' || /^mob\b/i.test(laag.naam || ''));
  const telt = !mobVan(item) && (inMob || !!hand);
  // Alleen rekenen voor materiaal van Mobiliteit: elders in het plan kost een klik op een element dan niets.
  const r = useMemo(() => (telt ? mobBerekening({ plan, items, lagenMap, elementenMap }) : null), [telt, plan, items, lagenMap, elementenMap]);
  if (!r || !r.parkings.length) return null;
  const nu = r.bijVan.get(item.id);
  const vanzelf = hand ? null : nu?.parking;
  const zet = (v) => { const velden = { ...(item.velden || {}) }; if (v) velden.mob_bij = v; else delete velden.mob_bij; onWijzig({ velden }); };
  return (
    <Blok titel="Parking" open={false} samen={hand === 'geen' ? 'Geen parking' : hand ? (r.parkingVan.get(hand)?.naam || 'Gekozen') : vanzelf ? `Vanzelf: ${vanzelf.naam}` : 'Vanzelf'}>
      <label className="fm-veld">Hoort bij parking
        <select value={hand && hand !== 'geen' ? (r.parkingVan.get(hand)?.it.id || '') : hand} disabled={ro} onChange={(e) => zet(e.target.value)}>
          <option value="">{vanzelf ? `Vanzelf: ${vanzelf.naam}` : 'Vanzelf (staat bij geen parking)'}</option>
          {r.parkings.map((p) => <option key={p.it.id} value={p.it.id}>{p.naam}</option>)}
          <option value="geen">Geen parking</option>
        </select>
      </label>
    </Blok>
  );
}

// Rechterpaneel van Parkeren: zonder keuze het overzicht van alle zones, met een gekozen zone haar detail. Bovenaan
// altijd de dagkeuze met de plaatsen per dag. Instellen zit onder "Aanpassen"; het gebied van een zone staat alleen
// op de kaart zolang haar "Aanpassen" open staat.
export function MobZoneKaart({ plan, items, lagen, elementenMap, schrijven, zone, onPlan, onKiesItem, onZone, onTool, onInstel, onExport, onSluit }) {
  const lagenMap = useMemo(() => new Map(lagen.map((l) => [l.id, l])), [lagen]);
  const dag = useMobDag(plan?.id);
  const perDag = usePerDag(plan, items, lagenMap, elementenMap);
  const r = (perDag.find((d) => d.id === (dag || null)) || perDag[0]).r;
  const [open, setOpenRuw] = useState(false);
  const [samen, setSamen] = useState(null); // doelgroepen samenvoegen: { naam, leden }
  const setOpen = (v) => { setOpenRuw(v); onInstel?.(v && zone ? zone : null); };
  if (!r) return null;
  const g = zone ? r.groepen.find((x) => x.id === zone) : null;
  const ro = !schrijven; const inst = r.inst; const dagen = inst.dagen || []; const groepenRuw = inst.groepen || [];
  const zetInst = (patch) => onPlan({ instellingen: { ...(plan?.instellingen || {}), mobiliteit: { ...inst, ...patch } } });
  const zetGroep = (patch) => zetInst({ groepen: groepenRuw.map((x) => (x.id === zone ? { ...x, ...patch } : x)) });
  const mobLagen = lagen.filter((l) => l.map === 'Mobiliteit' || /^mob\b/i.test(l.naam || ''));
  const dagNaam = r.dag ? dagen.find((d) => d.id === r.dag)?.naam : null;
  const opDag = dagNaam ? ` op ${dagNaam.toLowerCase()}` : '';
  const rij = (id, naam, rechts) => <button key={id} type="button" className="fm-mobkaart-rij" onClick={() => onKiesItem(id)}><span>{naam}</span><b>{rechts}</b></button>;
  const matRijen = (lijst) => lijst.map((x) => <div key={x.el.id} className="fm-mobkaart-rij"><span>{x.naam}</span><b>{g0(x.stuks)}{x.meter > 0 ? ` · ${g0(x.meter)} m` : ''}</b></div>);
  const plaatsTekst = (p) => (p.dicht ? 'dicht' : p.bron === 'geschat' ? `± ${g0(p.plaatsen)}` : g0(p.plaatsen));

  if (!g) {
    // Overzicht van alle zones.
    const zeker = r.plaatsen - r.plaatsenGeschat; const openP = r.parkingsWagens.filter((q) => !q.dicht).length; const dichtP = r.parkingsWagens.length - openP;
    return (
      <aside className="fm-eigenschappen" aria-label="Overzicht mobiliteit">
        <div className="fm-paneelkop"><span className="fm-paneelnaam">Parkeren</span><button className="fm-sluit" aria-label="Overzicht sluiten" onClick={onSluit}><Icoon naam="sluit" maat={14} /></button></div>
        <div className="fm-sectie">
          <div className="fm-mobkaart">
            <div className="fm-mobkop">
            <div className="fm-mobtitel" style={{ borderColor: '#022056' }}>
              <small>Alle zones</small>
              <strong>{g0(zeker)} plaatsen{opDag}</strong>
              <span>{openP} parkings voor wagens{dichtP ? ` · ${dichtP} dicht` : ''}{r.plaatsenGeschat > 0 ? ` · + ongeveer ${g0(r.plaatsenGeschat)} geschat bij ${r.parkingsGeschat} zonder aantal` : ''}</span>
            </div>
            <DagTabs planId={plan.id} dag={r.dag} perDag={perDag} cijfer={(rr) => rr.plaatsen - rr.plaatsenGeschat} />
            </div>
            {r.nodig != null && <div className="fm-sub" style={{ color: zeker < r.nodig ? '#B91C1C' : '#15803D' }}>{zeker < r.nodig ? `${g0(r.nodig - zeker)} te weinig (nodig ${g0(r.nodig)})` : `nodig ${g0(r.nodig)}`}</div>}
            <Regel titel="Per doelgroep" rechts={!ro && !samen && r.perDoelgroep.length > 1 ? <button type="button" className="fm-knop klein fm-mob-samenknop" onClick={() => setSamen({ naam: 'Bezoekers', leden: [] })}>Samenvoegen</button> : null}>
              {samen && (() => {
                const alle = r.perDoelgroep.flatMap((x) => (x.leden ? x.leden : [x])).filter((x) => x.naam !== 'Zonder doelgroep');
                const som = alle.filter((x) => samen.leden.includes(x.naam)).reduce((t, x) => t + x.plaatsen, 0);
                const ok = samen.naam.trim() && samen.leden.length > 1;
                return (
                  <div className="fm-mob-samen">
                    <label className="fm-veld">Naam<input value={samen.naam} onChange={(e) => setSamen({ ...samen, naam: e.target.value })} autoFocus /></label>
                    <div className="fm-veld">Welke doelgroepen
                      <Chips label="Doelgroepen" opties={alle.map((x) => ({ k: x.naam, naam: x.naam, aan: samen.leden.includes(x.naam) }))} onWissel={(k, aan) => setSamen({ ...samen, leden: aan ? [...samen.leden, k] : samen.leden.filter((y) => y !== k) })} />
                    </div>
                    <button type="button" className="fm-knop zwart" disabled={!ok} onClick={() => { const rest = (inst.doelgroepSamen || []).map((g) => ({ ...g, leden: (g.leden || []).filter((n) => !samen.leden.includes(n)) })).filter((g) => g.leden.length > 1); zetInst({ doelgroepSamen: [...rest, { id: nieuwId(), naam: samen.naam.trim(), leden: samen.leden }] }); setSamen(null); }}>{ok ? `Samenvoegen · ${g0(som)} plaatsen` : 'Kies minstens twee doelgroepen'}</button>
                    <button type="button" className="fm-knop" onClick={() => setSamen(null)}>Annuleren</button>
                  </div>
                );
              })()}
              {r.perDoelgroep.map((x) => (x.leden ? (
                <div key={x.naam} className="fm-mob-samengroep">
                  <div className="fm-mobkaart-rij"><span><b>{x.naam}</b><small className="afrit"> · {x.leden.map((y) => y.naam).join(' + ')} · {x.n} parking{x.n === 1 ? '' : 's'}</small></span><b>{g0(x.plaatsen)}</b>{!ro && <button type="button" className="fm-x" title="Samenvoeging opheffen" aria-label={`${x.naam} opheffen`} onClick={() => zetInst({ doelgroepSamen: (inst.doelgroepSamen || []).filter((g) => g.id !== x.id && g.naam !== x.naam) })}><Icoon naam="sluit" maat={14} /></button>}</div>
                  {x.leden.map((y) => <div key={y.naam} className="fm-mobkaart-rij deel"><span>{y.naam}<small className="afrit"> · {y.n} parking{y.n === 1 ? '' : 's'}</small></span><span>{g0(y.plaatsen)}</span></div>)}
                </div>
              ) : <div key={x.naam} className="fm-mobkaart-rij"><span>{x.naam}<small className="afrit"> · {x.n} parking{x.n === 1 ? '' : 's'}</small></span><b>{g0(x.plaatsen)}</b></div>))}
              {!r.perDoelgroep.length && <div className="leeg">Nog geen open parkings{opDag}.</div>}
              {r.andere.map((x) => <div key={x.k} className="fm-mobkaart-rij"><span>{x.naam}<small className="afrit"> · niet in het totaal</small></span><b>{g0(x.plaatsen)}</b></div>)}
            </Regel>
            <Regel titel="Zones" tel={r.groepen.length}>
              {r.groepen.map((x) => <button key={x.id} type="button" className="fm-mobkaart-rij" onClick={() => onZone(x.id)}><span><i className="stipje" style={{ background: x.kleur }} />{x.naam}{x.afrit ? <small className="afrit"> · {x.afrit}</small> : null}</span><b>{g0(x.plaatsen)}{x.nodig != null ? ` / ${g0(x.nodig)}` : ''}</b></button>)}
              {!r.groepen.length && <div className="leeg">Nog geen zones.</div>}
            </Regel>
            <Regel titel="Shuttlelijnen" tel={r.alleShuttles.length} klap open={false}>
              {r.alleShuttles.map((x) => rij(x.it.id, x.naam, x.rijdt ? (dagNaam ? 'rijdt' : x.dagen || 'elke dag') : 'rijdt niet'))}
              {!r.alleShuttles.length && <div className="leeg">Nog geen shuttlelijnen.</div>}
            </Regel>
            <Regel titel="Materiaal op de parkings" tel={r.materiaalTotaal.length} klap open={false}>
              {matRijen(r.materiaalTotaal)}
              {!r.materiaalTotaal.length && <div className="leeg">Nog geen hekken, rijplaten of lichtmasten in de MOB-lagen.</div>}
              {r.materiaalLos.length > 0 && <div className="fm-sub" style={{ marginTop: 4 }}>Hoort nog nergens bij: {r.materiaalLos.map((x) => `${g0(x.stuks)} × ${x.naam}`).join(', ')}</div>}
            </Regel>
          </div>
          {onExport && (
            <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <button type="button" className="fm-knop" style={{ width: '100%' }} onClick={() => onExport(`mobpdf:${document.getElementById('fm-mobpdf-contact')?.checked ? 'c' : ''}${document.getElementById('fm-mobpdf-route')?.checked ? 'r' : ''}`)}><Icoon naam="pijlomlaag" maat={15} /> PDF per zone en parking</button>
              <label className="fm-vink"><input type="checkbox" id="fm-mobpdf-contact" />Met contactgegevens van de eigenaars</label>
              <label className="fm-vink"><input type="checkbox" id="fm-mobpdf-route" />Routebeschrijving stap voor stap (BETA)</label>
              <button type="button" className="fm-knop" style={{ width: '100%' }} onClick={() => onExport('mobkml')}><Icoon naam="pijlomlaag" maat={15} /> Exporteren naar KML</button>
            </div>
          )}
          {!ro && (
            <details className="fm-mobaanpassen">
              <summary>Aanpassen</summary>
              <div className="fm-veld">Dagen
                {dagen.map((d) => (
                  <div key={d.id} style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 4 }}>
                    <TekstVeld waarde={d.naam} onBewaar={(v) => zetInst({ dagen: dagen.map((x) => (x.id === d.id ? { ...x, naam: v || x.naam } : x)) })} />
                    <button type="button" className="fm-knop klein" aria-label={`Dag ${d.naam} weghalen`} onClick={() => { if (r.dag === d.id) zetMobDag(plan.id, null); zetInst({ dagen: dagen.filter((x) => x.id !== d.id) }); }}><Icoon naam="prullenbak" maat={13} /></button>
                  </div>
                ))}
                <button type="button" className="fm-knop klein" style={{ marginTop: 6 }} onClick={() => zetInst({ dagen: [...dagen, { id: nieuwId(), naam: ['Vrijdag', 'Zaterdag', 'Zondag'][dagen.length] || `Dag ${dagen.length + 1}` }] })}><Icoon naam="plus" maat={14} /> Dag</button>
              </div>
              <label className="fm-veld">Materiaal hoort vanzelf bij een parking binnen (m)<GetalVeld waarde={inst.marge} placeholder={String(MARGE_M)} onBewaar={(v) => zetInst({ marge: v })} /></label>
            </details>
          )}
        </div>
      </aside>
    );
  }

  const mat = new Map();
  for (const p of g.parkings) for (const x of p.materiaal) { const m = mat.get(x.el.id) || { el: x.el, naam: x.naam, stuks: 0, meter: 0 }; m.stuks += x.stuks; m.meter += x.meter; mat.set(x.el.id, m); }
  return (
    <aside className="fm-eigenschappen" aria-label={`Zone ${g.naam}`}>
      <div className="fm-paneelkop"><button type="button" className="fm-mobterug" onClick={() => onZone(null)}><Icoon naam="chevronlinks" maat={14} /> Alle zones</button><span style={{ flex: 1 }} /><button className="fm-sluit" aria-label="Sluiten" onClick={onSluit}><Icoon naam="sluit" maat={14} /></button></div>
      <div className="fm-sectie">
        <div className="fm-mobkaart">
          <div className="fm-mobkop">
          <div className="fm-mobtitel" style={{ borderColor: g.kleur }}>
            <small>Zone</small>
            <strong>{g.naam}</strong>
            <span>{g0(g.plaatsen)} plaatsen{opDag} · {g.parkings.length} parking{g.parkings.length === 1 ? '' : 's'}{g.nodig != null ? (g.plaatsen < g.nodig ? ` · ${g0(g.nodig - g.plaatsen)} te weinig` : ` · nodig ${g0(g.nodig)}`) : ''}</span>
          </div>
          <DagTabs planId={plan.id} dag={r.dag} perDag={perDag} cijfer={(rr) => rr.groepen.find((x) => x.id === zone)?.plaatsen ?? 0} />
          </div>
          {!ro && (
            <Regel titel="Zone" klap>
            <div className="fm-raster2">
              <label className="fm-veld">Naam<TekstVeld waarde={g.naam} onBewaar={(v) => zetGroep({ naam: v || 'Zone' })} /></label>
              <label className="fm-veld">Plaatsen nodig<GetalVeld waarde={g.nodig} onBewaar={(v) => zetGroep({ nodig: v })} /></label>
            </div>
              <label className="fm-veld">Kleur op de kaart
                <select value={KLEUREN.includes(g.kleur) ? g.kleur : ''} onChange={(e) => e.target.value && zetGroep({ kleur: e.target.value })}>
                  {!KLEUREN.includes(g.kleur) && <option value="">Eigen kleur</option>}
                  {KLEUREN.map((k) => <option key={k} value={k}>{KLEUR_NAAM[k] || k}</option>)}
                </select>
              </label>
            </Regel>
          )}
          <Regel titel="Parkings" tel={g.parkings.length}>
            {g.parkings.map((p) => rij(p.it.id, <>{p.naam}{p.mob.type || p.mob.doelgroep ? <small className="afrit"> · {[p.mob.type, p.mob.doelgroep].filter(Boolean).join(' · ')}</small> : null}</>, plaatsTekst(p)))}
            {!g.parkings.length && <div className="leeg">Nog geen parkings in deze zone.</div>}
          </Regel>
          <Regel titel="Aanrijroute">
            {ro && g.afrit && <div className="fm-mobkaart-rij"><span>Afrit snelweg</span><b>{g.afrit}</b></div>}
            {g.routes.map((x) => rij(x.it.id, x.naam, `${g0(x.km, 1)} km`))}
            {!g.routes.length && <div className="leeg">Geen route{opDag}.</div>}
            {!ro && (
            <label className="fm-veld">Afrit van de snelweg<TekstVeld waarde={g.afrit} placeholder="bv. E40 afrit 6 Jabbeke" onBewaar={(v) => zetGroep({ afrit: v })} /></label>
            )}
          </Regel>
          <Regel titel="Shuttle">
            {g.shuttles.map((x) => rij(x.it.id, x.naam, mobVan(x.it)?.uren || (x.perUur ? `${g0(x.perUur)} p/u` : `${g0(x.km, 1)} km`)))}
            {g.haltes.map((x) => rij(x.it.id, x.naam, 'halte'))}
            {!g.shuttles.length && !g.haltes.length && <div className="leeg">Geen shuttle{opDag}.</div>}
          </Regel>
          {!ro && (r.ingangen || []).length > 0 && (
            <Regel titel="Ingang">
              {(() => { const x = r.ingangen.find((y) => y.it.id === g.ingang); return x ? <div className="fm-mobkaart-rij"><span>{x.eventzone?.naam || 'Ingang'}</span><b>{x.naam}</b></div> : null; })()}
            {(r.ingangen || []).length > 0 && (
              <label className="fm-veld">Naar ingang (mag leeg blijven)
                <select value={g.ingang || ''} onChange={(e) => zetGroep({ ingang: e.target.value || null })}>
                  <option value="">Geen</option>
                  {r.ingangen.map((x) => <option key={x.it.id} value={x.it.id}>{x.naam}{x.eventzone ? ` (${x.eventzone.naam})` : ''}</option>)}
                </select>
              </label>
            )}
            </Regel>
          )}
          <Regel titel="Materiaal" tel={mat.size} klap open={mat.size <= 4}>
            {matRijen([...mat.values()].sort((a, b) => a.naam.localeCompare(b.naam, 'nl')))}
            {!mat.size && <div className="leeg">Nog niets bij de parkings van deze zone.</div>}
          </Regel>
          {!ro && (
            <details className="fm-mobkaart-blok" open={open} onToggle={(e) => { if (e.currentTarget.open !== open) setOpen(e.currentTarget.open); }}>
              <summary className="titel"><span>Gebied en lagen</span></summary>
              <div className="inhoud">
            <div className="fm-veld">Gebied van de zone
              {g.zones.map((z) => rij(z.it.id, z.naam, 'aanpassen'))}
              <button type="button" className="fm-knop klein" style={{ marginTop: 4 }} onClick={() => onTool('mobzone', { naam: `Zone ${g.naam}`, stijl: { kleur: g.kleur, streep: 'streep', dikte: 3, wit_rand: true, label: true }, velden: { mob: { soort: 'zone', groep: g.id } } })}><Icoon naam="plus" maat={14} /> {g.zones.length ? 'Nog een gebied tekenen' : 'Gebied tekenen'}</button>
              <div className="fm-sub">Het gebied staat alleen op de kaart zolang dit blok open staat.</div>
            </div>
            <label className="fm-veld">Wagens in deze lagen tellen mee
              <select value="" onChange={(e) => { if (e.target.value) zetGroep({ laag_ids: [...new Set([...(g.laag_ids || []), e.target.value])] }); }}>
                <option value="">Laag toevoegen…</option>
                {(mobLagen.length ? mobLagen : lagen).filter((l) => !(g.laag_ids || []).includes(l.id)).map((l) => <option key={l.id} value={l.id}>{l.naam}</option>)}
              </select>
            </label>
            {(g.laag_ids || []).length > 0 && <div className="fm-mobchips">{g.laag_ids.map((id) => <span key={id}>{lagenMap.get(id)?.naam || 'Laag'}<button type="button" aria-label="Laag loskoppelen" onClick={() => zetGroep({ laag_ids: g.laag_ids.filter((x) => x !== id) })}><Icoon naam="sluit" maat={14} /></button></span>)}</div>}
            <button type="button" className="fm-knop klein" onClick={() => { zetInst({ groepen: groepenRuw.filter((x) => x.id !== zone) }); onZone(null); }}><Icoon naam="prullenbak" maat={13} /> Zone weghalen</button>
              </div>
            </details>
          )}
        </div>
      </div>
    </aside>
  );
}
