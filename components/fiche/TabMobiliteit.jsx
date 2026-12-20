'use client';

import { Icoon } from '../maps/iconen';
// Mobiliteit in de fiche: alle parkings, zones en ingangen van het plan op één plek aanpasbaar. Er is één bron:
// wat hier staat zijn dezelfde gegevens als op de kaart (items.velden.mob, plan.instellingen.mobiliteit) en in de
// deellink. Vier weergaven: per dag (wat is open, uren en capaciteit van die dag), per zone, per parking (de dagen
// naast elkaar) en per ingang. Een parking kan je hier toevoegen zonder ze te tekenen; ze blijft "nog te tekenen"
// tot je in de werkplek een vlak tekent en het haar gegevens laat overnemen.
import { useMemo, useState } from 'react';
import { Bewaarveld, TabNotities } from './gedeeld';
import { OudeParkinglijst } from './TabLocaties';
import { bevestig, vraagTekst } from '../maps/dialoog';
import { mobBerekening, mobVan, teltAls, isTbc, mobTypes, TELT, DAG_FUNCTIE, heeftDagFunctie, LOOP_NAAM } from '../maps/mobiliteit';

const g0 = (x) => Number(x || 0).toLocaleString('nl-BE', { maximumFractionDigits: 0 });
const nieuwId = () => Math.random().toString(36).slice(2, 10);
const EENHEID = { wagens: '', fietsen: 'Fietsen', bussen: 'Bussen', campers: 'Campers' };

export default function TabMobiliteit({ f }) {
  const s = f.schrijven;
  const [weergave, setWeergave] = useState('dag');
  const inst = f.plan.instellingen?.mobiliteit || {};
  const dagen = Array.isArray(inst.dagen) ? inst.dagen : [];
  const [dagKeuze, setDag] = useState(null);
  const [functieOpen, setFunctieOpen] = useState({}); // per parking: de regel "andere functie per dag" open
  const dag = dagen.some((d) => d.id === dagKeuze) ? dagKeuze : dagen[0]?.id || null;
  const lagenMap = useMemo(() => new Map((f.lagen || []).map((l) => [l.id, l])), [f.lagen]);
  const elementenMap = useMemo(() => new Map((f.elementen || []).map((e) => [e.id, e])), [f.elementen]);
  const r = useMemo(() => mobBerekening({ plan: f.plan, items: f.items, lagenMap, elementenMap }), [f.plan, f.items, lagenMap, elementenMap]);
  const perDag = useMemo(() => dagen.map((d) => ({ ...d, r: mobBerekening({ plan: f.plan, items: f.items, lagenMap, elementenMap, dag: d.id }) })), [f.plan, f.items, lagenMap, elementenMap]);
  const rDag = perDag.find((d) => d.id === dag)?.r || r;

  // ---- Bewaren: een getekende parking in haar item, een niet-getekende in de instellingen van het plan ----
  const instellingen = () => f.plan.instellingen || {};
  const zetInst = (patch, extra = {}) => f.planWijzig({ instellingen: { ...instellingen(), mobiliteit: { ...inst, ...patch }, ...extra } });
  const los = Array.isArray(inst.los) ? inst.los : [];
  const zetLos = (id, fn) => zetInst({ los: los.map((x) => (x.id === id ? fn(x) : x)) });
  const zetMob = (p, patch) => {
    const schoon = (m) => { const n = { ...m, ...patch }; for (const k of Object.keys(n)) if (n[k] == null || n[k] === '') delete n[k]; return n; };
    if (p.los) return zetLos(p.los, (x) => ({ ...x, mob: schoon(x.mob || {}) }));
    return f.itemWijzig(p.it.id, { velden: { ...(p.it.velden || {}), mob: { ...schoon(mobVan(p.it)), soort: 'parking' } } });
  };
  const zetNaam = (p, naam) => (p.los ? zetLos(p.los, (x) => ({ ...x, naam })) : f.itemWijzig(p.it.id, { naam }));
  const zetDagVan = (p, id, patch) => {
    const nu = { ...(p.mob.dagen?.[id] || {}), ...patch };
    if (nu.open !== false) delete nu.open; if (!(Number(nu.plaatsen) > 0)) delete nu.plaatsen; for (const k of ['uren', ...DAG_FUNCTIE]) if (!nu[k]) delete nu[k];
    const alle = { ...(p.mob.dagen || {}) }; if (Object.keys(nu).length) alle[id] = nu; else delete alle[id];
    return zetMob(p, { dagen: Object.keys(alle).length ? alle : null });
  };
  const contactVan = (p) => (p.los ? instellingen().mobiliteit_contact?.[p.los] : p.it.velden?.mob_contact) || {};
  const zetContact = (p, patch) => {
    const c = { ...contactVan(p), ...patch }; for (const k of Object.keys(c)) if (!c[k]) delete c[k];
    if (p.los) { const alle = { ...(instellingen().mobiliteit_contact || {}) }; if (Object.keys(c).length) alle[p.los] = c; else delete alle[p.los]; return zetInst({}, { mobiliteit_contact: alle }); }
    const velden = { ...(p.it.velden || {}) }; if (Object.keys(c).length) velden.mob_contact = c; else delete velden.mob_contact;
    return f.itemWijzig(p.it.id, { velden });
  };
  const zetGroep = (id, patch) => zetInst({ groepen: (inst.groepen || []).map((g) => (g.id === id ? { ...g, ...patch } : g)) });
  const voegToe = (groep) => { setWeergave('dag'); return zetInst({ los: [...los, { id: nieuwId(), naam: '', mob: groep ? { groep } : {} }] }); };
  const wegLos = async (p) => {
    if (!(await bevestig(`Parking "${p.naam}" verwijderen? Ze is nog niet getekend, dus er verdwijnt niets van de kaart.`, { ok: 'Verwijderen', gevaar: true }))) return;
    const alle = { ...(instellingen().mobiliteit_contact || {}) }; delete alle[p.los];
    zetInst({ los: los.filter((x) => x.id !== p.los) }, { mobiliteit_contact: alle });
  };
  const capSleutel = (p) => (p.delen.length > 1 ? 'plaatsen_samen' : 'plaatsen');
  const getal = (v) => { if (v == null || String(v).trim() === '') return null; const n = Number(String(v).replace(',', '.')); return Number.isFinite(n) && n >= 0 ? Math.round(n) : null; };

  // ---- De lijst: alle parkings per zone (ook de gesloten), zones in de volgorde van het plan ----
  const groepenVan = (rr) => {
    const uit = rr.groepen.map((g) => ({ id: g.id, naam: g.naam, kleur: g.kleur || '#686D76', afrit: g.afrit || '', ingang: g.ingang || '', shuttles: g.shuttles || [], looproutes: g.looproutes || [], parkings: g.parkings }));
    if (rr.zonderGroep.length) uit.push({ id: '', naam: 'Zonder zone', kleur: '#98A2B3', afrit: '', ingang: '', shuttles: [], parkings: rr.zonderGroep, zonder: true });
    return uit;
  };
  const groepenDag = useMemo(() => groepenVan(rDag), [rDag]); // eslint-disable-line react-hooks/exhaustive-deps
  // In Per dag: heeft de parking die dag een eigen functie, dan pas je die aan; anders haar gewone gegevens.
  const zetFunctie = (p, veld, v) => (dag && heeftDagFunctie(p.mob, dag) ? zetDagVan(p, dag, { [veld]: v }) : zetMob(p, { [veld]: v }));
  const groepen = useMemo(() => {
    const uit = r.groepen.map((g) => ({ id: g.id, naam: g.naam, kleur: g.kleur || '#686D76', afrit: g.afrit || '', ingang: g.ingang || '', shuttles: g.shuttles || [], looproutes: g.looproutes || [], parkings: g.parkings }));
    if (r.zonderGroep.length) uit.push({ id: '', naam: 'Zonder zone', kleur: '#98A2B3', afrit: '', ingang: '', shuttles: [], parkings: r.zonderGroep, zonder: true });
    return uit;
  }, [r]);
  const op = (p, id) => { const x = perDag.find((d) => d.id === id)?.r.parkingVan.get(p.it.id); return x || null; };
  const wagens = (xs) => xs.filter((q) => teltAls(q) === 'wagens');
  const som = (xs) => xs.reduce((t, q) => t + (q.plaatsen || 0), 0);
  const openOp = (rd) => rd.parkings.filter((q) => !q.dicht);
  // Cijfers = bevestigd; TBC (nog te bevestigen) staat er apart naast.
  const vast = (xs) => xs.filter((q) => !isTbc(q)); const tbcVan = (xs) => som(xs.filter(isTbc));
  const plusTbc = (xs) => (tbcVan(xs) > 0 ? `+ ${g0(tbcVan(xs))} TBC` : '');
  const standaard = (p) => (p.zelf != null ? '' : p.los ? 'Aantal' : `± ${g0(p.standaard)}`);
  const shuttleUren = (g) => [...new Set(g.shuttles.map((x) => mobVan(x.it)?.uren).filter(Boolean))].join(', ');
  const zetShuttle = (g, v) => { if (g.shuttles.length === 1) { const it = g.shuttles[0].it; f.itemWijzig(it.id, { velden: { ...(it.velden || {}), mob: { ...mobVan(it), uren: v.trim() || undefined } } }); } };

  const naamVeld = (p) => (
    <div className="naam">
      <Bewaarveld klasse="pf-mobveld vet" waarde={p.los ? (los.find((x) => x.id === p.los)?.naam || '') : p.naam} uit={!s} label="Naam van de parking" placeholder="Naam van de parking" selecteer={!!p.los && !p.it.naam.trim()} onBewaar={(v) => zetNaam(p, v.trim())} />
      {p.los && <span className="pf-mobte">Nog te tekenen</span>}
      {p.mob.dagFunctie && <span className="pf-mobte dag">Functie van deze dag</span>}
    </div>
  );
  const statusVeld = (p) => (
    <select className={`pf-mobveld${isTbc(p) ? ' tbc' : ''}`} value={isTbc(p) ? 'tbc' : ''} disabled={!s} aria-label={`Status van ${p.naam}`} onChange={(e) => zetMob(p, { status: e.target.value || null })}>
      <option value="">Bevestigd</option>
      <option value="tbc">TBC</option>
    </select>
  );
  const typeVeld = (p, zet = (v) => zetMob(p, { type: v })) => (
    <select className="pf-mobveld" value={p.mob.type || ''} disabled={!s} aria-label="Type" onChange={async (e) => { const v = e.target.value; if (v !== '__nieuw') { zet(v || null); return; } const t = await vraagTekst('Naam van het nieuwe type', '', { titel: 'Nieuw type parking', ok: 'Toevoegen' }); if (t && t.trim()) zet(t.trim()); }}>
      <option value="">{teltAls(p) !== 'wagens' ? EENHEID[teltAls(p)] : 'Geen'}</option>
      {mobTypes(r).map((t) => <option key={t} value={t}>{t}</option>)}
      <option value="__nieuw">Nieuw type</option>
    </select>
  );
  const eigenaarVeld = (p) => { const c = contactVan(p); return (
    <>
      <Bewaarveld key="en" klasse="pf-mobveld" waarde={c.naam || ''} uit={!s} label="Eigenaar" placeholder="Naam of bedrijf" onBewaar={(v) => zetContact(p, { naam: v.trim() })} />
      <Bewaarveld klasse="pf-mobveld" waarde={c.tel || ''} uit={!s} label="Telefoon van de eigenaar" placeholder="Telefoon" onBewaar={(v) => zetContact(p, { tel: v.trim() })} />
    </>
  ); };
  const zoneKop = (g, rechts) => (
    <div className="zonekop" style={{ borderLeftColor: g.kleur }}>
      <b>{g.naam}</b>
      {!g.zonder && <><span className="l">Afrit</span><span style={{ width: 220 }}><Bewaarveld klasse="pf-mobveld" waarde={g.afrit} uit={!s} label={`Afrit van zone ${g.naam}`} placeholder="Afrit van de snelweg" onBewaar={(v) => zetGroep(g.id, { afrit: v.trim() })} /></span></>}
      {!g.zonder && g.shuttles.length > 0 && <><span className="l">Shuttle</span>{g.shuttles.length === 1 ? <span style={{ width: 130 }}><Bewaarveld klasse="pf-mobveld" waarde={shuttleUren(g)} uit={!s} label={`Shuttle-uren van zone ${g.naam}`} placeholder="Uren" onBewaar={(v) => zetShuttle(g, v)} /></span> : <span className="l">{shuttleUren(g)}</span>}</>}
      {(g.looproutes || []).map((x) => <span key={x.it.id} className="l">{LOOP_NAAM[x.wijze]} {String(Math.round(x.km * 10) / 10).replace('.', ',')} km · {x.minuten} min</span>)}
      <span style={{ flex: 1 }} />
      {s && <button type="button" className="pf-link" onClick={() => voegToe(g.id || null)}><Icoon naam="plus" maat={14} /> Parking</button>}
      {rechts}
    </div>
  );

  const WEERGAVEN = [['dag', 'Per dag'], ['zone', 'Per zone'], ['parking', 'Per parking'], ['ingang', 'Per ingang']];
  const dagNaam = dagen.find((d) => d.id === dag)?.naam || '';
  const oud = f.plan.instellingen?.fiche?.parkings || [];
  const types = [...new Set(wagens(openOp(rDag)).map((q) => q.mob.type || '').filter(Boolean))].sort();
  const zonderEigenaar = r.parkings.filter((p) => !contactVan(p).naam).length;

  return (
    <div className="pf-romp pf-mob">
      <div className="pf-rij">
        <span className="pf-stil">Eén bron: wat je hier aanpast, staat meteen ook op de kaart en in de deellink.</span>
        <div className="pf-vul" />
        {s && <button className="t-knop" onClick={() => voegToe(null)}>Parking toevoegen</button>}
        <a className="t-knop" href={`/maps/${f.plan.id}`} style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}>Open op de kaart</a>
        <div className="pf-mobwissel" role="group" aria-label="Weergave">
          {WEERGAVEN.map(([k, n]) => <button key={k} type="button" className={weergave === k ? 'aan' : ''} aria-pressed={weergave === k} onClick={() => setWeergave(k)}>{n}</button>)}
        </div>
      </div>

      {!r.parkings.length && <div className="pf-leeg">Nog geen parkings. Teken ze in de werkplek Mobiliteit op de kaart, of voeg ze hier toe en teken ze later.</div>}

      {weergave === 'dag' && r.parkings.length > 0 && (
        <>
          <div className="pf-mobdagen">
            {perDag.map((d) => { const w = wagens(openOp(d.r)); return (
              <button key={d.id} type="button" className={dag === d.id ? 'aan' : ''} aria-pressed={dag === d.id} onClick={() => setDag(d.id)}>
                <span>{d.naam}</span><b>{g0(som(vast(w)))}</b><small>{plusTbc(w) ? `${plusTbc(w)} · ` : ''}{w.length} {w.length === 1 ? 'Parking' : 'Parkings'} open</small>
              </button>
            ); })}
            {!dagen.length && <div className="pf-stil" style={{ alignSelf: 'center' }}>Nog geen dagen ingesteld. Stel ze in de werkplek Mobiliteit in om per dag te werken.</div>}
            <span style={{ flex: 1 }} />
            {types.map((t) => <div key={t} className="tegel"><b>{g0(som(vast(wagens(openOp(rDag))).filter((q) => q.mob.type === t)))}</b><span>{t}</span></div>)}
            <div className="tegel"><b>{g0(tbcVan(wagens(openOp(rDag))))}</b><span>TBC, nog te bevestigen</span></div>
            <div className="tegel"><b>{zonderEigenaar}</b><span>Zonder eigenaar</span></div>
          </div>
          {dag && rDag.perDoelgroep.length > 0 && (
            <div className="pf-mobvak">
              <div className="pf-mobverwacht kop"><span>Voor wie op {dagNaam}</span><span className="r">Verwacht</span><span className="r">Beschikbaar</span><span className="r">Over</span></div>
              {rDag.perDoelgroep.map((x) => { const over = x.verwacht > 0 ? x.plaatsen - x.verwacht : null; return (
                <div key={x.naam} className="pf-mobverwacht rij">
                  <span><b>{x.naam}</b> <small>{x.n} {x.n === 1 ? 'Parking' : 'Parkings'}</small></span>
                  <Bewaarveld klasse="pf-mobveld r vet" waarde={x.verwacht || ''} uit={!s} label={`Verwacht voor ${x.naam} op ${dagNaam}`} placeholder="Aantal" onBewaar={(v) => zetInst({ verwacht: { ...(inst.verwacht || {}), [dag]: { ...(inst.verwacht?.[dag] || {}), [x.naam]: getal(v) } } })} />
                  <span className="r"><b>{g0(x.plaatsen)}</b></span>
                  <span className={`r${over != null && over < 0 ? ' tekort' : ''}`}>{over == null ? '' : over < 0 ? `${g0(-over)} te weinig` : g0(over)}</span>
                </div>
              ); })}
            </div>
          )}
          <div className="pf-mobvak">
            <div className="pf-mobrooster dag kop"><span>Open</span><span>Parking</span><span>Status</span><span>Type</span><span>Voor</span><span>Uren</span><span className="r">Capaciteit</span><span>Opstappunt</span><span>Eigenaar</span><span>Telefoon</span><span /></div>
            {groepenDag.map((g) => { const open = g.parkings.filter((p) => !(op(p, dag) || p).dicht); return (
              <div key={g.id || 'zonder'}>
                {zoneKop(g, <><span className="l">{dagen.length ? `${open.length} van ${g.parkings.length} open` : `${g.parkings.length} ${g.parkings.length === 1 ? 'Parking' : 'Parkings'}`}</span>{plusTbc(g.parkings.map((p) => op(p, dag) || p)) && <span className="l tbc">{plusTbc(g.parkings.map((p) => op(p, dag) || p))}</span>}<b className="tot">{g0(som(vast(g.parkings.map((p) => op(p, dag) || p))))}</b></>)}
                {g.parkings.map((p) => { const x = op(p, dag) || p; const dd = p.mob.dagen?.[dag] || {}; const o = !x.dicht; return (
                  <div key={p.it.id} className={`pf-mobrooster dag rij${o ? '' : ' dicht'}`} style={{ borderLeftColor: g.kleur }}>
                    <span>{dag ? <input type="checkbox" checked={o} disabled={!s} aria-label={`${p.naam} open op ${dagNaam}`} onChange={(e) => zetDagVan(p, dag, { open: e.target.checked ? true : false })} /> : null}</span>
                    {naamVeld(p)}
                    {statusVeld(p)}
                    {typeVeld(p, (v) => zetFunctie(p, 'type', v))}
                    <Bewaarveld klasse="pf-mobveld" waarde={p.mob.doelgroep || ''} uit={!s} label="Voor wie" placeholder="Voor wie" onBewaar={(v) => zetFunctie(p, 'doelgroep', v.trim())} />
                    {dag ? <Bewaarveld klasse="pf-mobveld" waarde={o ? dd.uren || '' : ''} uit={!s || !o} label={`Uren op ${dagNaam}`} placeholder={o ? 'Uren' : 'Dicht'} onBewaar={(v) => zetDagVan(p, dag, { uren: v.trim() })} /> : <span />}
                    {dag
                      ? <Bewaarveld klasse="pf-mobveld r vet" waarde={o ? dd.plaatsen || '' : ''} uit={!s || !o} label={`Capaciteit op ${dagNaam}`} placeholder={o ? (p.zelf != null ? g0(p.zelf) : standaard(p)) : ''} onBewaar={(v) => zetDagVan(p, dag, { plaatsen: getal(v) })} />
                      : <Bewaarveld klasse="pf-mobveld r vet" waarde={p.zelf ?? ''} uit={!s} label="Capaciteit" placeholder={standaard(p)} onBewaar={(v) => zetMob(p, { [capSleutel(p)]: getal(v) })} />}
                    <Bewaarveld klasse="pf-mobveld" waarde={p.mob.opstap || ''} uit={!s} label="Opstappunt" placeholder="Geen" onBewaar={(v) => zetMob(p, { opstap: v.trim() })} />
                    {eigenaarVeld(p)}
                    <span>{p.los && s ? <button type="button" className="pf-link" onClick={() => wegLos(p)} aria-label={`${p.naam} verwijderen`}>Weg</button> : null}</span>
                  </div>
                ); })}
              </div>
            ); })}
          </div>
          {dag && <div className="pf-stil">De totalen tellen alleen bevestigde parkings; wat op TBC staat, staat er apart naast. Capaciteit en uren gelden hier voor {dagNaam}. Laat de capaciteit leeg om het vaste aantal van de parking te nemen (grijs getoond); dat pas je aan in Per parking. ± = geschat uit de oppervlakte.</div>}
        </>
      )}

      {weergave === 'zone' && r.parkings.length > 0 && (
        <div className="pf-mobvak">
          <div className="pf-mobrooster zone kop"><span>Zone</span><span>Afrit snelweg</span><span>Shuttle rijdt</span><span>Naar ingang</span><span>Type en doelgroep</span><span>Parkings</span>{perDag.map((d) => <span key={d.id}>{d.naam}</span>)}{!perDag.length && <span className="r">Capaciteit</span>}</div>
          {groepen.map((g) => (
            <div key={g.id || 'zonder'} className="pf-mobrooster zone rij" style={{ borderLeftColor: g.kleur }}>
              {g.zonder ? <b className="zn">{g.naam}</b> : <Bewaarveld klasse="pf-mobveld vet groot" waarde={g.naam} uit={!s} label="Naam van de zone" onBewaar={(v) => v.trim() && zetGroep(g.id, { naam: v.trim() })} />}
              {g.zonder ? <span /> : <Bewaarveld klasse="pf-mobveld" waarde={g.afrit} uit={!s} label="Afrit" placeholder="Afrit van de snelweg" onBewaar={(v) => zetGroep(g.id, { afrit: v.trim() })} />}
              {g.shuttles.length === 1 ? <Bewaarveld klasse="pf-mobveld" waarde={shuttleUren(g)} uit={!s} label="Shuttle-uren" placeholder="Uren" onBewaar={(v) => zetShuttle(g, v)} /> : <span className="tekst">{shuttleUren(g) || (g.shuttles.length ? '' : 'Geen shuttle')}</span>}
              {g.zonder || !r.ingangen.length ? <span className="tekst">{r.ingangen.length ? '' : 'Nog geen ingangen'}</span> : (
                <select className="pf-mobveld" value={g.ingang || ''} disabled={!s} aria-label="Naar ingang" onChange={(e) => zetGroep(g.id, { ingang: e.target.value || null })}>
                  <option value="">Geen</option>
                  {r.ingangen.map((x) => <option key={x.it.id} value={x.it.id}>{x.naam}</option>)}
                </select>
              )}
              <span className="tekst">{[...new Set(g.parkings.map((p) => p.mob.type).filter(Boolean))].join(', ')}<small>{[...new Set(g.parkings.map((p) => p.mob.doelgroep).filter(Boolean))].join(', ')}</small></span>
              <span className="tekst"><b>{g.parkings.length}</b></span>
              {perDag.map((d) => { const ps = g.parkings.map((p) => d.r.parkingVan.get(p.it.id) || p); const o = ps.filter((q) => !q.dicht); return <span key={d.id} className={`dagcel${o.length ? '' : ' dicht'}`}><b>{o.length ? g0(som(vast(o))) : 'Dicht'}</b>{o.length ? <small>{plusTbc(o) ? `${plusTbc(o)} · ` : ''}{o.length} van {ps.length} open</small> : null}</span>; })}
              {!perDag.length && <span className="tekst r"><b>{g0(som(vast(g.parkings)))}</b><small>{plusTbc(g.parkings)}</small></span>}
            </div>
          ))}
          {perDag.length > 0 && (
            <div className="pf-mobrooster zone rij totaal"><b style={{ gridColumn: '1 / span 6' }}>Totaal wagens, bevestigd (zonder fietsen, bussen en campers)</b>{perDag.map((d) => <span key={d.id} className="dagcel"><b>{g0(som(vast(wagens(openOp(d.r)))))}</b><small>{plusTbc(wagens(openOp(d.r)))}</small></span>)}</div>
          )}
        </div>
      )}

      {weergave === 'parking' && r.parkings.length > 0 && (
        <div className="pf-mobvak">
          <div className="pf-mobrooster park kop" style={{ '--dagen': Math.max(1, perDag.length) }}><span>Parking</span><span>Status</span><span>Zone</span><span>Type</span><span>Voor</span><span>Telt als</span><span className="r">Capaciteit</span>{perDag.map((d) => <span key={d.id}>{d.naam} · Uren en capaciteit</span>)}{!perDag.length && <span />}<span>Eigenaar</span><span>Telefoon</span></div>
          {groepen.map((g) => (
            <div key={g.id || 'zonder'}>
              {zoneKop(g, <span className="l">{g.parkings.length} {g.parkings.length === 1 ? 'Parking' : 'Parkings'}</span>)}
              {g.parkings.map((p) => [(
                <div key={p.it.id} className="pf-mobrooster park rij" style={{ borderLeftColor: g.kleur, '--dagen': Math.max(1, perDag.length) }}>
                  <span className="naam">{naamVeld(p)}{s && dagen.length > 0 && <button type="button" className="pf-link" style={{ flex: 'none', fontSize: 11.5 }} aria-expanded={!!(functieOpen[p.it.id] ?? dagen.some((d) => heeftDagFunctie(p.mob, d.id)))} onClick={() => setFunctieOpen((o) => ({ ...o, [p.it.id]: !(o[p.it.id] ?? dagen.some((d) => heeftDagFunctie(p.mob, d.id))) }))}>Per dag anders</button>}</span>
                  {statusVeld(p)}
                  <select className="pf-mobveld" value={p.groep || ''} disabled={!s} aria-label="Zone" onChange={(e) => zetMob(p, { groep: e.target.value || null })}>
                    <option value="">Geen zone</option>
                    {(inst.groepen || []).map((x) => <option key={x.id} value={x.id}>{x.naam}</option>)}
                  </select>
                  {typeVeld(p)}
                  <Bewaarveld klasse="pf-mobveld" waarde={p.mob.doelgroep || ''} uit={!s} label="Voor wie" placeholder="Voor wie" onBewaar={(v) => zetMob(p, { doelgroep: v.trim() })} />
                  <select className="pf-mobveld" value={teltAls(p)} disabled={!s} aria-label="Telt als" onChange={(e) => zetMob(p, { telt: e.target.value === 'wagens' ? null : e.target.value })}>
                    {TELT.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
                  </select>
                  <Bewaarveld klasse="pf-mobveld r vet" waarde={p.zelf ?? ''} uit={!s} label="Capaciteit" placeholder={standaard(p)} onBewaar={(v) => zetMob(p, { [capSleutel(p)]: getal(v) })} />
                  {perDag.map((d) => { const dd = p.mob.dagen?.[d.id] || {}; const o = dd.open !== false; return (
                    <span key={d.id} className={`dagveld${o ? '' : ' dicht'}`}>
                      <input type="checkbox" checked={o} disabled={!s} aria-label={`${p.naam} open op ${d.naam}`} onChange={(e) => zetDagVan(p, d.id, { open: e.target.checked ? true : false })} />
                      <Bewaarveld klasse="pf-mobveld" waarde={o ? dd.uren || '' : ''} uit={!s || !o} label={`Uren op ${d.naam}`} placeholder={o ? 'Uren' : 'Dicht'} onBewaar={(v) => zetDagVan(p, d.id, { uren: v.trim() })} />
                      <Bewaarveld klasse="pf-mobveld r smal" waarde={o ? dd.plaatsen || '' : ''} uit={!s || !o} label={`Capaciteit op ${d.naam}`} placeholder={o ? '=' : ''} onBewaar={(v) => zetDagVan(p, d.id, { plaatsen: getal(v) })} />
                    </span>
                  ); })}
                  {!perDag.length && <span />}
                  {eigenaarVeld(p)}
                </div>
              ), (functieOpen[p.it.id] ?? dagen.some((d) => heeftDagFunctie(p.mob, d.id))) && (
                <div key={`${p.it.id}-functie`} className="pf-mobfunctie" style={{ borderLeftColor: g.kleur }}>
                  <span className="l">Andere functie op een dag (leeg = zoals hierboven)</span>
                  {dagen.filter((d) => p.mob.dagen?.[d.id]?.open !== false).map((d) => { const dd = p.mob.dagen?.[d.id] || {}; return (
                    <span key={d.id} className="dag">
                      <b>{d.naam}</b>
                      <Bewaarveld klasse="pf-mobveld" waarde={dd.doelgroep || ''} uit={!s} label={`Voor wie op ${d.naam}`} placeholder="Voor wie" onBewaar={(v) => zetDagVan(p, d.id, { doelgroep: v.trim() })} />
                      <select className="pf-mobveld" value={dd.type || ''} disabled={!s} aria-label={`Type op ${d.naam}`} onChange={(e) => zetDagVan(p, d.id, { type: e.target.value || null })}><option value="">Type</option>{mobTypes(r).map((t) => <option key={t} value={t}>{t}</option>)}</select>
                      <select className="pf-mobveld" value={dd.telt || ''} disabled={!s} aria-label={`Telt als op ${d.naam}`} onChange={(e) => zetDagVan(p, d.id, { telt: e.target.value || null })}><option value="">Telt als</option>{TELT.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
                      <select className="pf-mobveld" value={dd.groep || ''} disabled={!s} aria-label={`Zone op ${d.naam}`} onChange={(e) => zetDagVan(p, d.id, { groep: e.target.value || null })}><option value="">Zone</option>{(inst.groepen || []).map((x) => <option key={x.id} value={x.id}>{x.naam}</option>)}</select>
                    </span>
                  ); })}
                </div>
              )])}
            </div>
          ))}
        </div>
      )}
      {weergave === 'parking' && perDag.length > 0 && <div className="pf-stil">Per dag: vink open of dicht aan, vul de uren in en alleen een capaciteit als ze die dag afwijkt (= neemt het vaste aantal).</div>}

      {weergave === 'ingang' && (
        r.ingangen.length ? (
          <div className="pf-mobvak">
            <div className="pf-mobrooster ingang kop"><span>Ingang</span><span>Eventzone</span><span>Voor wie</span><span>Open</span><span>Zones</span><span>Parkings</span>{perDag.map((d) => <span key={d.id}>{d.naam}</span>)}{!perDag.length && <span className="r">Capaciteit</span>}</div>
            {r.ingangen.map((x) => { const m = mobVan(x.it); const ps = r.parkings.filter((p) => p.ingang?.it.id === x.it.id); const zet = (patch) => f.itemWijzig(x.it.id, { velden: { ...(x.it.velden || {}), mob: { ...m, ...patch } } }); return (
              <div key={x.it.id} className="pf-mobrooster ingang rij" style={{ borderLeftColor: '#022056' }}>
                <Bewaarveld klasse="pf-mobveld vet" waarde={x.naam} uit={!s} label="Naam van de ingang" onBewaar={(v) => v.trim() && f.itemWijzig(x.it.id, { naam: v.trim() })} />
                <span className="tekst">{x.eventzone?.naam || 'Geen'}</span>
                <Bewaarveld klasse="pf-mobveld" waarde={m.voor || ''} uit={!s} label="Voor wie" placeholder="Voor wie" onBewaar={(v) => zet({ voor: v.trim() })} />
                <Bewaarveld klasse="pf-mobveld" waarde={m.uren || ''} uit={!s} label="Open" placeholder="Uren" onBewaar={(v) => zet({ uren: v.trim() })} />
                <span className="tekst">{[...new Set(ps.map((p) => r.groepen.find((g) => g.id === p.groep)?.naam).filter(Boolean))].join(', ')}</span>
                <span className="tekst"><b>{ps.length}</b></span>
                {perDag.map((d) => { const o = ps.map((p) => d.r.parkingVan.get(p.it.id) || p).filter((q) => !q.dicht); return <span key={d.id} className={`dagcel${o.length ? '' : ' dicht'}`}><b>{o.length ? g0(som(vast(o))) : ps.length ? 'Dicht' : ''}</b><small>{plusTbc(o)}</small></span>; })}
                {!perDag.length && <span className="tekst r"><b>{g0(som(ps))}</b></span>}
              </div>
            ); })}
            <div className="pf-stil" style={{ padding: '10px 16px' }}>De cijfers tellen alleen parkings die aan een ingang gekoppeld zijn (zelf of via hun zone). Koppelen is niet verplicht, dus dit is geen volledige toestroom.</div>
          </div>
        ) : <div className="pf-leeg">Nog geen ingangen. Teken in de werkplek Mobiliteit een eventzone en zet er ingangen op; daarna koppel je hier zones en parkings.</div>
      )}

      {oud.length > 0 && (
        <details className="pf-kaart">
          <summary style={{ cursor: 'pointer', fontWeight: 600 }}>Vorige parkinglijst ({oud.length})</summary>
          <div className="pf-stil" style={{ margin: '8px 0' }}>De lijst van voor deze pagina. Ze wordt nergens meer gebruikt; neem over wat je nog nodig hebt.</div>
          <OudeParkinglijst f={f} />
        </details>
      )}
      <TabNotities f={f} tab="mobiliteit" />
    </div>
  );
}
