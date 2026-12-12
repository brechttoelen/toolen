'use client';

// Tabs van een deellink zonder kaart: Planning en Locaties. Alleen lezen, altijd de laatste stand.
// "Op de kaart" en "Locatie" springen naar de tab Plan of Locaties van dezelfde link.
import { useEffect, useMemo, useRef, useState } from 'react';
import '../fiche/fiche.css';
import { SoortIcoon, soortBalk } from '../fiche/gedeeld';
import { soortInst, soortKleur, soortVol } from '../fiche/data';
import { sb } from './db';
import { useGsm } from './gsm';
import { Icoon } from './iconen';
import { SkeletRijen } from '../Skelet';
import { dagNaam, canoniek, sleutel, volgorde, label, uurKort, datumVan, dagLijst, fase, FASE_NAAM } from '../fiche/dagen';
import { locaties, functieVan, plekIndex, plekVanTaak, plekkenVanTaak, urenTaak, urenOp, beschikbaarheidVan, samenOpen, groepeerUren, spanTekst } from '../fiche/locaties';

const T = {
  nl: { openPlan: 'Open op het plan', toonKaart: 'Op de kaart tonen', route: 'Route', alleRuimtes: 'Alle ruimtes', ruimteZonder1: 'ruimte zonder functie', ruimteZonder: 'ruimtes zonder functie', ruimte1: 'ruimte', ruimteN: 'ruimtes', uur: 'Uur', wat: 'Wat', waar: 'Waar', wie: 'Wie', alles: 'Alles', soort: 'Soort', alleSoorten: 'Alle soorten', kaart: 'Op de kaart', locatie: 'Locatie', weg: 'Deze link bestaat niet of is ingetrokken.', leeg: 'Niets gepland.', gebouw: 'Gebouw', besch: 'Beschikbaar', open: 'Open', ruimtes: 'Ruimtes', geenUren: 'Geen openingsuren', binnen: 'Binnenplan', contact: 'Contactpersonen', planning: 'Planning', vanaf: 'Vanaf', tot: 'tot', bellen: 'Bellen', mailen: 'Mailen', uitbater: 'Uitbater' },
  fr: { openPlan: 'Ouvrir sur le plan', toonKaart: 'Montrer sur la carte', route: 'Itinéraire', alleRuimtes: 'Toutes les salles', ruimteZonder1: 'salle sans fonction', ruimteZonder: 'salles sans fonction', ruimte1: 'salle', ruimteN: 'salles', uur: 'Heure', wat: 'Quoi', waar: 'Où', wie: 'Qui', alles: 'Tout', soort: 'Type', alleSoorten: 'Tous les types', kaart: 'Sur la carte', locatie: 'Lieu', weg: "Ce lien n'existe pas ou a été retiré.", leeg: 'Rien de prévu.', gebouw: 'Bâtiment', besch: 'Disponible', open: 'Ouvert', ruimtes: 'Salles', geenUren: "Pas d'horaires", binnen: 'Plan intérieur', contact: 'Contacts', planning: 'Planning', vanaf: 'À partir de', tot: "jusqu'à", bellen: 'Appeler', mailen: 'E-mail', uitbater: 'Exploitant' },
  en: { openPlan: 'Open on the plan', toonKaart: 'Show on the map', route: 'Route', alleRuimtes: 'All rooms', ruimteZonder1: 'room without a function', ruimteZonder: 'rooms without a function', ruimte1: 'room', ruimteN: 'rooms', uur: 'Time', wat: 'What', waar: 'Where', wie: 'Who', alles: 'All', soort: 'Type', alleSoorten: 'All types', kaart: 'On the map', locatie: 'Location', weg: 'This link does not exist or was withdrawn.', leeg: 'Nothing planned.', gebouw: 'Building', besch: 'Available', open: 'Open', ruimtes: 'Rooms', geenUren: 'No opening hours', binnen: 'Floor plan', contact: 'Contacts', planning: 'Planning', vanaf: 'From', tot: 'until', bellen: 'Call', mailen: 'Email', uitbater: 'Operator' },
};
const telLink = (t) => `tel:${String(t).replace(/[^+\d]/g, '')}`;

// Kaartje dat onder een regel openklapt: het plan zoals op de kaart, met de items van die regel in kleur en de
// rest gedimd. Staat vast (de pagina blijft scrollen); in- en uitzoomen kan met de knoppen.
function MiniKaart({ ids, laad, t, onOpen }) {
  const vak = useRef(null);
  const [leeg, setLeeg] = useState(false);
  useEffect(() => {
    let weg = false; let map = null;
    Promise.all([laad(), import('maplibre-gl'), import('./ondergronden'), import('./stijl'), import('./tekeningen'), import('./geo'), import('./kaartwerker'), import('maplibre-gl/dist/maplibre-gl.css')]).then(([d, ml, og, st, tk, geo]) => {
      if (weg || !vak.current || !d) return;
      const set = new Set(ids);
      const items = (d.items || []).filter((i) => !i.velden?.binnen);
      const b = geo.kader(items.filter((i) => set.has(i.id)).map((i) => i.geometrie));
      if (!b) { setLeeg(true); return; }
      og.registreerProtocollen();
      map = new ml.Map({ container: vak.current, style: og.basisStijl('luchtfoto'), bounds: [[b[0], b[1]], [b[2], b[3]]], fitBoundsOptions: { padding: 40, maxZoom: 19.5 }, maxZoom: 21, interactive: false, attributionControl: false });
      map.addControl(new ml.NavigationControl({ showCompass: false }), 'bottom-right');
      let gedaan = false;
      const doe = () => {
        if (gedaan || !map.style?._loaded) return; gedaan = true;
        og.zetOndergrond(map, 'luchtfoto');
        const lagenMap = new Map((d.lagen || []).map((l) => [l.id, l]));
        const elementenMap = new Map(tk.metTekeningen(d.elementen || []).map((e) => [e.id, e]));
        const { vormen, labels } = st.naarGeojson(items, lagenMap, elementenMap, { focus: set });
        map.addSource('fm-vormen', { type: 'geojson', data: vormen });
        map.addSource('fm-labels', { type: 'geojson', data: labels });
        for (const l of st.kaartLagen((b[1] + b[3]) / 2)) map.addLayer(l);
        st.zorgVoorPatronen(map, vormen.features, labels.features);
      };
      map.on('styledata', doe); map.once('load', doe); setTimeout(doe, 0);
    }, () => setLeeg(true));
    return () => { weg = true; map?.remove(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="dl-mini">
      {leeg ? <div className="dl-mini-laad" /> : <div ref={vak} className="dl-mini-kaart" />}
      {onOpen && <button className="dl-mini-open" onClick={onOpen}>{t.openPlan}</button>}
    </div>
  );
}

// ---------- Planning ----------
// Zoals de planning in de fiche: dagstrook bovenaan, per dag een donkere kop, rijen met de kleur en het icoon van hun soort.
const MOMENT = { levering: 'Levering', ophaling: 'Ophaling', plaatsen: '', weghalen: '' };
export function DeelPlanning({ token, deel, taal = 'nl', onKaart = null, onLocatie = null, laadItems = null }) {
  const gsm = useGsm();
  const [kaartOpen, setKaartOpen] = useState(null);
  const t = T[taal] || T.nl;
  const [d, setD] = useState(undefined);
  const [soort, setSoort] = useState('');
  const [zoek, setZoek] = useState('');
  const [filterOpen, setFilterOpen] = useState(false); // zoek- en filterbalk: dicht tot je ze nodig hebt
  const [wie, setWie] = useState('');
  const [waar, setWaar] = useState('');
  const [actief, setActief] = useState(null);
  const rijRef = useRef(new Map());
  const strook = useRef(null);
  // Zoals in de fiche: de dag bovenaan het scherm is de gekozen dag in de strook, en die schuift mee in beeld.
  useEffect(() => {
    const op = () => {
      let k = null;
      for (const [kk, el] of rijRef.current) { const top = el.getBoundingClientRect().top; if (top < (document.querySelector('.dl-vast, .dl-mvast')?.getBoundingClientRect().bottom || 150) + 40 && (!k || top > k.top)) k = { k: kk, top }; }
      if (k) setActief((x) => (x === k.k ? x : k.k));
    };
    window.addEventListener('scroll', op, { passive: true });
    return () => window.removeEventListener('scroll', op);
  }, []);
  useEffect(() => {
    const b = actief && strook.current?.querySelector(`[data-k="${actief}"]`);
    if (b && strook.current) { const s0 = strook.current; const l = b.offsetLeft - s0.offsetLeft; if (l < s0.scrollLeft || l + b.offsetWidth > s0.scrollLeft + s0.clientWidth) s0.scrollTo({ left: l - 40, behavior: 'smooth' }); }
  }, [actief]);
  useEffect(() => { sb().schema('maps').rpc('deel_link_planning', { p_token: token, p_deel: deel }).then(({ data }) => setD(data || null), () => setD(null)); }, [token, deel]);
  const plan = d?.plan || {};
  const f = useMemo(() => ({ event: { soortkleuren: d?.soorten || {} }, plan }), [d]); // eslint-disable-line react-hooks/exhaustive-deps
  const rijen = useMemo(() => (d?.momenten || []).map((m) => {
    const c = canoniek(plan, m.anker, m.dag);
    const lab = m.label || MOMENT[m.soort] || (m.soort === 'levering' ? 'Levering' : 'Taak');
    return { ...m, c, k: sleutel(c.anker, c.dag), lab, sn: m.label || (['levering', 'ophaling'].includes(m.soort) ? 'Levering' : m.label || '') };
  }), [d]); // eslint-disable-line react-hooks/exhaustive-deps
  if (d === undefined) return <main className="dl-blad"><SkeletRijen rijen={8} kolommen={[64, '1fr', 160, 140]} /></main>;
  if (!d) return <main className="dl-blad"><p>{t.weg}</p></main>;
  const dagen = [...new Map(rijen.map((r) => [r.k, r.c])).values()].sort((a, b) => volgorde(plan, a, b));
  const soorten = [...new Set(rijen.map((r) => r.lab))].sort((a, b) => a.localeCompare(b, 'nl'));
  // Zoeken en filteren: op tekst (wat, waar, wie, soort), en op wie of waar apart.
  const tz = { nl: ['Zoek in de planning', 'Iedereen', 'Overal', 'Wis filters'], fr: ['Chercher dans le planning', 'Tout le monde', 'Partout', 'Effacer'], en: ['Search the schedule', 'Everyone', 'Everywhere', 'Clear filters'] }[taal] || ['Zoek in de planning', 'Iedereen', 'Overal', 'Wis filters'];
  const plat = (x) => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const delen = (x) => String(x || '').split(/\s*[,·;]\s*/).map((y) => y.trim()).filter(Boolean);
  const wieLijst = [...new Set(rijen.flatMap((r) => delen(r.wie)))].sort((a, b) => a.localeCompare(b, 'nl'));
  const waarLijst = [...new Set(rijen.flatMap((r) => delen(r.waar)))].sort((a, b) => a.localeCompare(b, 'nl'));
  const woorden = plat(zoek).split(/\s+/).filter(Boolean);
  const zicht = rijen.filter((r) => (!soort || r.lab === soort) && (!wie || delen(r.wie).includes(wie)) && (!waar || delen(r.waar).includes(waar))
    && (!woorden.length || woorden.every((w) => plat([r.titel, r.wat, r.waar, r.wie, r.lab, r.label].filter(Boolean).join(' ')).includes(w))));
  const gefilterd = !!(soort || wie || waar || zoek.trim());
  const wis = () => { setSoort(''); setWie(''); setWaar(''); setZoek(''); };
  const zoekVeld = <input type="search" className="dl-zoek" autoFocus={!gsm} value={zoek} placeholder={tz[0]} aria-label={tz[0]} onChange={(e) => setZoek(e.target.value)} />;
  const filterWie = wieLijst.length > 1 && <label className="dl-soort"><span>{t.wie}</span><select value={wie} onChange={(e) => setWie(e.target.value)}><option value="">{tz[1]}</option>{wieLijst.map((x) => <option key={x}>{x}</option>)}</select></label>;
  const filterWaar = waarLijst.length > 1 && <label className="dl-soort"><span>{t.waar}</span><select value={waar} onChange={(e) => setWaar(e.target.value)}><option value="">{tz[2]}</option>{waarLijst.map((x) => <option key={x}>{x}</option>)}</select></label>;
  const filterKnop = <button type="button" className={`dl-filterknop${filterOpen || gefilterd ? ' aan' : ''}`} aria-expanded={filterOpen} aria-label={tz[0]} title={tz[0]} onClick={() => setFilterOpen((v) => !v)}><Icoon naam="zoek" maat={18} /></button>;
  const teller = gefilterd && <span className="dl-filterstand"><b>{zicht.length}</b> / {rijen.length}<button type="button" className="dl-tekstknop" onClick={wis}>{tz[3]}</button></span>;
  // Zoals in de fiche: soorten "in één balk" (bv. Beschikbaarheid, Externe events) samen in een smalle balk bovenaan de dag.
  const inBalk = (sn) => !!sn && soortBalk(soortInst(f, sn), soortVol(f, sn));
  const samen = (rs) => {
    const per = new Map();
    for (const x of rs) if (inBalk(x.label)) { if (!per.has(x.label)) per.set(x.label, []); per.get(x.label).push(x); }
    const uit = []; const gedaan = new Set();
    for (const x of rs) {
      if (per.has(x.label) && inBalk(x.label)) { if (gedaan.has(x.label)) continue; gedaan.add(x.label); uit.push({ groep: true, id: `g${x.label}${x.k}`, naam: x.label, rijen: per.get(x.label) }); continue; }
      uit.push(x);
    }
    return [...uit.filter((x) => x.groep), ...uit.filter((x) => !x.groep)];
  };
  const groepen = dagen.map((c) => ({ c, k: sleutel(c.anker, c.dag), rijen: samen(zicht.filter((r) => r.k === sleutel(c.anker, c.dag)).sort((a, b) => (uurKort(a.uur_van) || '99').localeCompare(uurKort(b.uur_van) || '99'))) })).filter((g) => g.rijen.length);
  const naarDag = (k) => { setActief(k); const el = rijRef.current.get(k); if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - ((document.querySelector('.dl-vast, .dl-mvast')?.getBoundingClientRect().bottom || 130) + 10), behavior: 'smooth' }); };
  const ik = (x) => (soortInst(f, x).icoon ? <SoortIcoon naam={soortInst(f, x).icoon} kleur={soortKleur(f, x) || undefined} /> : null);
  const soortKlas = (sn) => (soortKleur(f, sn) ? `pf-soortrij ${soortVol(f, sn) ? 'vol' : ''} ${soortVol(f, sn) === 'beide' ? 'streep' : ''}` : '');
  const kaartKnop = (x) => (laadItems && x.item_ids?.length > 0
    ? <button className={`dl-ikknop${kaartOpen === x.id ? ' aan' : ''}`} aria-expanded={kaartOpen === x.id} aria-label={t.toonKaart} title={t.toonKaart} onClick={() => setKaartOpen(kaartOpen === x.id ? null : x.id)}><Icoon naam="kaart" maat={18} /></button>
    : null);
  const acties = (x) => <span className="naar">{onLocatie && x.locatie && <button onClick={() => onLocatie(x.locatie)}>{t.locatie}</button>}{kaartKnop(x)}</span>;
  const mini = (x) => <MiniKaart ids={x.item_ids} laad={laadItems} t={t} onOpen={onKaart ? () => onKaart(x.item_ids) : null} />;
  const zonderSoort = (x, naam) => String(x.titel || '').replace(new RegExp(`^(start\\s+)?${naam.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*`, 'i'), '') || x.titel;
  if (gsm) return (
    <main className="dl-blad dl-planning dl-m">
      <div className="dl-mvast">
        <div className="dl-dagrij">
        <div className="pf-dagstrook" ref={strook} role="tablist" aria-label="Spring naar een dag">
          {groepen.map((g) => {
            const dt = datumVan(plan, g.c.anker, g.c.dag);
            return <button key={g.k} data-k={g.k} role="tab" aria-selected={actief === g.k} className={actief === g.k ? 'aan' : ''} onClick={() => naarDag(g.k)}>
              <span>{dt ? dt.toLocaleDateString(taal === 'fr' ? 'fr-BE' : taal === 'en' ? 'en-GB' : 'nl-BE', { weekday: 'short', day: 'numeric' }) : label(plan, g.c.anker, g.c.dag)}</span><small>{label(plan, g.c.anker, g.c.dag)}</small>
            </button>;
          })}
        </div>
        {filterKnop}
        </div>
        {!filterOpen && gefilterd && <div className="dl-mfilter">{teller}</div>}
        {filterOpen && <div className="dl-mfilter">
          {zoekVeld}
          <div className="keuzes">
            {soorten.length > 1 && <select value={soort} aria-label={t.soort} className={soort ? 'aan' : ''} onChange={(e) => setSoort(e.target.value)}><option value="">{t.alleSoorten}</option>{soorten.map((x) => <option key={x}>{x}</option>)}</select>}
            {wieLijst.length > 1 && <select value={wie} aria-label={t.wie} className={wie ? 'aan' : ''} onChange={(e) => setWie(e.target.value)}><option value="">{tz[1]}</option>{wieLijst.map((x) => <option key={x}>{x}</option>)}</select>}
            {waarLijst.length > 1 && <select value={waar} aria-label={t.waar} className={waar ? 'aan' : ''} onChange={(e) => setWaar(e.target.value)}><option value="">{tz[2]}</option>{waarLijst.map((x) => <option key={x}>{x}</option>)}</select>}
          </div>
          {teller}
        </div>}
      </div>
      {!groepen.length && <p className="dl-leeg">{t.leeg}</p>}
      {groepen.map((g) => (
        <section key={g.k} className="dl-mdag" ref={(el) => { if (el) rijRef.current.set(g.k, el); else rijRef.current.delete(g.k); }}>
          <h2><b>{dagNaam(plan, g.c.anker, g.c.dag)}</b><span>{FASE_NAAM[fase(plan, g.c.anker, g.c.dag)]}</span><span className="vul" /><span>{label(plan, g.c.anker, g.c.dag)}</span></h2>
          {g.rijen.map((x) => (x.groep ? (
            <div key={x.id} className="dl-mband" style={soortKleur(f, x.naam) ? { '--soort': soortKleur(f, x.naam) } : undefined}>
              <span className="kop">{ik(x.naam)}{x.naam}</span>
              {x.rijen.map((y) => <span key={y.id} className="regel"><span>{zonderSoort(y, x.naam)}</span>{y.waar && <small>{y.waar}</small>}</span>)}
            </div>
          ) : (
            <div key={x.id} className={`dl-mrij${x.status === 'klaar' ? ' klaar' : ''}`} style={{ '--soort': soortKleur(f, x.sn) || '#C9D0DA' }}>
              <div className="hoofd">
                <span className="uur">{uurKort(x.uur_van)}<small>{uurKort(x.uur_tot)}</small></span>
                <span className="tekst"><b>{x.titel || x.wat || x.lab}</b><small>{[x.lab, x.waar, x.wie].filter(Boolean).join(' · ')}</small>
                  {onLocatie && x.locatie && <button className="dl-tekstknop" onClick={() => onLocatie(x.locatie)}>{t.locatie}</button>}</span>
                {kaartKnop(x)}
              </div>
              {kaartOpen === x.id && mini(x)}
            </div>
          )))}
        </section>
      ))}
    </main>
  );
  return (
    <main className="dl-blad dl-planning">
      <div className="dl-planbalk dl-vast">
        <div className="pf-dagstrook" ref={strook} role="tablist" aria-label="Spring naar een dag" onWheel={(e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && strook.current) strook.current.scrollLeft += e.deltaY; }}>
          {groepen.map((g) => {
            const dt = datumVan(plan, g.c.anker, g.c.dag);
            return <button key={g.k} data-k={g.k} role="tab" aria-selected={actief === g.k} className={`${actief === g.k ? 'aan' : ''} ${fase(plan, g.c.anker, g.c.dag)}`} onClick={() => naarDag(g.k)}>
              <span>{dt ? dt.toLocaleDateString(taal === 'fr' ? 'fr-BE' : taal === 'en' ? 'en-GB' : 'nl-BE', { weekday: 'short', day: 'numeric' }) : label(plan, g.c.anker, g.c.dag)}</span><small>{label(plan, g.c.anker, g.c.dag)}</small>
            </button>;
          })}
        </div>
        {filterKnop}
        {!filterOpen && gefilterd && <div className="dl-planfilter">{teller}</div>}
        {filterOpen && <div className="dl-planfilter">{zoekVeld}{soorten.length > 1 && <label className="dl-soort"><span>{t.soort}</span><select value={soort} onChange={(e) => setSoort(e.target.value)}><option value="">{t.alleSoorten}</option>{soorten.map((s) => <option key={s}>{s}</option>)}</select></label>}{filterWie}{filterWaar}{teller}</div>}
      </div>
      <div className="pf-tabvak dl-planvak">
        <table className="pf-tabel">
          <thead><tr><th style={{ width: 20 }} /><th style={{ width: 64 }}>{t.uur}</th><th>{t.wat}</th><th className="dl-kol" style={{ width: '22%' }}>{t.waar}</th><th className="dl-kol" style={{ width: '18%' }}>{t.wie}</th><th style={{ width: 150 }} /></tr></thead>
          <tbody>
            {!groepen.length && <tr><td colSpan={6} className="pf-leeg">{t.leeg}</td></tr>}
            {groepen.map((g, gi) => {
              const fs = fase(plan, g.c.anker, g.c.dag);
              return [
                gi > 0 && <tr key={`s${g.k}`} className="pf-dagruimte" aria-hidden="true"><td colSpan={6} /></tr>,
                <tr key={`g${g.k}`} ref={(el) => { if (el) rijRef.current.set(g.k, el); else rijRef.current.delete(g.k); }} className={`groep dag ${fs}`}><td colSpan={6}>
                  <span className="pf-dagkop"><b>{dagNaam(plan, g.c.anker, g.c.dag)}</b><span>{FASE_NAAM[fs]}</span><span>{label(plan, g.c.anker, g.c.dag)}</span></span>
                </td></tr>,
                ...g.rijen.flatMap((r) => {
                  if (r.groep) {
                    return r.rijen.flatMap((x, i) => {
                      const van = uurKort(x.uur_van); const tot = uurKort(x.uur_tot);
                      const titel = String(x.titel || '').replace(new RegExp(`^(start\\s+)?${r.naam.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*`, 'i'), '') || x.titel;
                      return [
                        <tr key={x.id} className={`pf-bandrij ${i === 0 ? 'eerste' : ''} ${i === r.rijen.length - 1 ? 'laatste' : ''} ${x.status === 'klaar' ? 'klaar' : ''} ${soortKlas(r.naam)}`} style={soortKleur(f, r.naam) ? { '--soort': soortKleur(f, r.naam) } : undefined}>
                          <td className="pf-pijlcel"><span className="pf-bandik">{i === 0 && ik(r.naam)}</span></td>
                          <td className="pf-uur">{van && <span>{van}</span>}{tot && <small>{tot}</small>}</td>
                          <td><span className="pf-bandwat"><span className="pf-bandsoort">{i === 0 ? r.naam : ''}</span><span>{titel}{(x.waar || x.wie) && <small className="dl-gsm">{[x.waar, x.wie].filter(Boolean).join(' · ')}</small>}</span></span></td>
                          <td className="dl-kol">{x.waar || ''}</td>
                          <td className="dl-kol">{x.wie || ''}</td>
                          <td>{acties(x)}</td>
                        </tr>,
                        kaartOpen === x.id && <tr key={`${x.id}k`} className="dl-minirij"><td colSpan={6}>{mini(x)}</td></tr>,
                      ];
                    });
                  }
                  const van = uurKort(r.uur_van); const tot = uurKort(r.uur_tot);
                  const sub = [r.lab, r.wat && r.titel ? r.wat : null].filter(Boolean).join(' · ');
                  return [
                    <tr key={r.id} className={`${r.status === 'klaar' ? 'klaar' : ''} ${soortKlas(r.sn)}`} style={soortKleur(f, r.sn) ? { '--soort': soortKleur(f, r.sn) } : undefined}>
                      <td className="pf-pijlcel" />
                      <td className="pf-uur">{van && <span>{van}</span>}{tot && <small className={van && tot < van ? 'pf-uurlicht' : ''}>{tot}</small>}</td>
                      <td><span className="pf-watkop">{ik(r.sn) || <span className="pf-soortik taak" aria-hidden="true" />}<span className="dl-wat">{r.titel || r.wat || r.lab}</span></span><small>{sub}</small>{(r.waar || r.wie) && <small className="dl-gsm">{[r.waar, r.wie].filter(Boolean).join(' · ')}</small>}</td>
                      <td className="dl-kol">{r.waar || <span className="pf-stil">–</span>}</td>
                      <td className="dl-kol">{r.wie || ''}</td>
                      <td>{acties(r)}</td>
                    </tr>,
                    kaartOpen === r.id && <tr key={`${r.id}k`} className="dl-minirij"><td colSpan={6}>{mini(r)}</td></tr>,
                  ];
                }),
              ];
            })}
          </tbody>
        </table>
      </div>
    </main>
  );
}

// ---------- Locaties ----------
const kortDag = (plan, c) => dagNaam(plan, c.anker, c.dag).split(' ')[0];
const tijd = (plan, c) => { const dt = datumVan(plan, c.anker, c.dag); return dt ? dt.getTime() : (c.anker === 'einde' ? 1e6 : 0) + c.dag; };
const contactenVan = (l) => (Array.isArray(l?.contacten) ? l.contacten : Object.entries(l?.rollen || {}).map(([p, rol]) => ({ p, rol })));

export function DeelLocaties({ token, deel, taal = 'nl', open: startOpen = null, onKaart = null }) {
  const gsm = useGsm();
  const t = T[taal] || T.nl;
  const [d, setD] = useState(undefined);
  const [open, setOpen] = useState(startOpen);
  useEffect(() => { setOpen(startOpen); }, [startOpen]);
  useEffect(() => { sb().schema('maps').rpc('deel_link_locaties', { p_token: token, p_deel: deel }).then(({ data }) => setD(data || null), () => setD(null)); }, [token, deel]);
  const plan = useMemo(() => (d ? { ...d.plan, instellingen: { locaties: d.locaties || [] } } : null), [d]);
  const locs = useMemo(() => (plan ? locaties(plan, d.items || []) : []), [plan]); // eslint-disable-line react-hooks/exhaustive-deps
  const idx = useMemo(() => plekIndex(locs), [locs]);
  const taken = d?.taken || []; const tdagen = d?.dagen || []; const kop = d?.koppelingen || [];
  const perLoc = useMemo(() => {
    const m = new Map(locs.map((l) => [l.id, []])); const tm = new Map(taken.map((x) => [x.id, x]));
    for (const x of tdagen) {
      const tk = tm.get(x.taak_id); if (!tk || tk.openingsuren) continue;
      const c = canoniek(plan, x.anker, x.dag);
      for (const p of plekkenVanTaak(tk, idx, kop)) m.get(p.loc.id)?.push({ t: tk, c, van: uurKort(x.uur_van), tot: uurKort(x.uur_tot), plek: p, ms: tijd(plan, c) });
    }
    for (const l of m.values()) l.sort((a, b) => a.ms - b.ms || (a.van || '99').localeCompare(b.van || '99'));
    return m;
  }, [locs, taken, tdagen, idx, kop, plan]);
  if (d === undefined) return <main className="dl-blad"><SkeletRijen rijen={4} kolommen={['1fr', 160, 160, '1fr']} /></main>;
  if (!d) return <main className="dl-blad"><p>{t.weg}</p></main>;
  const tonen = d.tonen || {};
  const uren = (key, c) => urenOp(plan, urenTaak(taken, key), tdagen, c.anker, c.dag);
  const keys = new Set(locs.flatMap((l) => [l.key, ...l.ruimtes.map((r) => r.key)]));
  const gebruikt = tdagen.filter((x) => { const tk = taken.find((y) => y.id === x.taak_id); return tk?.openingsuren && keys.has(tk.locatie); });
  const urenDagen = dagLijst(plan, gebruikt);
  const openOp = (l, c) => samenOpen([uren(l.key, c), ...l.ruimtes.map((r) => uren(r.key, c))]);
  const moment = (m) => (m ? `${dagNaam(plan, m.c.anker, m.c.dag)}${m.uur ? ` ${m.uur}` : ''}` : '');
  const pm = new Map((d.personen || []).map((p) => [p.id, p]));
  const fm = new Map((d.firmas || []).map((x) => [x.id, x.naam]));
  if (gsm) {
    const l = locs.find((x) => x.id === open);
    if (!l) return (
      <main className="dl-blad dl-m">
        {!locs.length && <p className="dl-leeg">{t.leeg}</p>}
        <div className="dl-mlijst">
          {locs.map((x) => {
            const b = beschikbaarheidVan(x, perLoc.get(x.id) || []).find((g) => !g.wat);
            const ur = groepeerUren(urenDagen.map((c) => ({ kort: kortDag(plan, c), o: openOp(x, c) })));
            const fn = x.ruimtes.map((r) => functieVan(r)).filter(Boolean);
            return (
              <button key={x.id} className="dl-mloc" onClick={() => { setOpen(x.id); window.scrollTo(0, 0); }}>
                <span className="tekst"><b>{x.naam}</b>
                  {(x.soort || x.adres) && <small>{[x.soort, x.adres].filter(Boolean).join(' · ')}</small>}
                  {tonen.uren !== false && ur.length > 0 && <span>{t.open} {ur.map((g) => `${g.dagen} ${g.uren}`).join(' · ')}</span>}
                  {tonen.uren !== false && !ur.length && tonen.beschikbaarheid !== false && b && <span>{t.besch} {b.start ? moment(b.start) : ''}{b.eind ? ` ${t.tot} ${moment(b.eind)}` : ''}</span>}
                  {tonen.ruimtes !== false && fn.length > 0 && <small>{fn.slice(0, 3).join(', ')}{fn.length > 3 ? ` + ${fn.length - 3}` : ''}</small>}</span>
                <span className="pijl" aria-hidden="true"><Icoon naam="chevronrechts" maat={14} /></span>
              </button>
            );
          })}
        </div>
      </main>
    );
    const it = perLoc.get(l.id) || [];
    const besch = beschikbaarheidVan(l, it).find((g) => !g.wat);
    const cs = contactenVan(l).map((c) => ({ ...c, p: pm.get(c.p) })).filter((c) => c.p);
    const planning = it.filter((x) => !/beschikbaar/i.test(`${x.t.soort || ''} ${x.t.titel || ''}`));
    const urenRijen = [{ key: l.key, naam: l.naam }, ...l.ruimtes].filter((r) => urenDagen.some((c) => uren(r.key, c)));
    const metF = l.ruimtes.filter((r) => functieVan(r)); const zonderF = l.ruimtes.filter((r) => !functieVan(r));
    return (
      <main className="dl-blad dl-m">
        <button className="dl-mterug" onClick={() => setOpen(null)}><Icoon naam="chevronlinks" maat={14} /> {l.naam}</button>
        <div className="dl-msec">
          {(l.soort || l.adres) && <small>{[l.soort, l.adres].filter(Boolean).join(' · ')}</small>}
          <div className="dl-macties">
            {onKaart && l.item_id && <button onClick={() => onKaart([l.item_id])}>{t.kaart}</button>}
            {onKaart && l.item_id && l.bron === 'plan' && <button onClick={() => onKaart([l.item_id], l.item_id)}>{t.binnen}</button>}
            {l.adres && <a href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(l.adres)}`} target="_blank" rel="noreferrer">{t.route}</a>}
          </div>
        </div>
        {((tonen.uren !== false && urenRijen.length > 0) || (tonen.beschikbaarheid !== false && besch)) && (
          <div className="dl-msec"><h3>{t.open}</h3>
            {tonen.uren !== false && urenRijen.map((r) => (
              <div key={r.key} className="dl-mblok">{urenRijen.length > 1 && <b>{r.naam}</b>}
                {groepeerUren(urenDagen.map((c) => ({ kort: dagNaam(plan, c.anker, c.dag), o: uren(r.key, c) }))).map((g) => <div key={g.dagen} className="dl-mkv"><span>{g.dagen}</span><span>{g.uren}</span></div>)}
              </div>
            ))}
            {tonen.beschikbaarheid !== false && besch && <small>{t.besch} {besch.start ? `${t.vanaf.toLowerCase()} ${moment(besch.start)}` : ''}{besch.eind ? ` ${t.tot} ${moment(besch.eind)}` : ''}</small>}
          </div>
        )}
        {tonen.ruimtes !== false && l.ruimtes.length > 0 && (
          <div className="dl-msec"><h3>{t.ruimtes}</h3>
            {metF.map((r) => <div key={r.key} className="dl-mkv"><span>{r.naam}</span><b>{functieVan(r)}</b></div>)}
            {zonderF.length > 0 && <details><summary>{metF.length ? `+ ${zonderF.length}` : t.alleRuimtes}</summary>{zonderF.map((r) => <div key={r.key} className="dl-mkv"><span>{r.naam}</span><span /></div>)}</details>}
          </div>
        )}
        {cs.length > 0 && (
          <div className="dl-msec"><h3>{t.contact}</h3>
            {cs.map((c) => (
              <div key={c.p.id} className="dl-mcon"><span className="tekst"><b>{c.p.naam}</b><small>{[c.rol, c.p.functie].filter(Boolean).join(' · ')}</small></span>
                {c.p.email && <a className="licht" href={`mailto:${c.p.email}`}>{t.mailen}</a>}{c.p.telefoon && <a href={telLink(c.p.telefoon)}>{t.bellen}</a>}</div>
            ))}
          </div>
        )}
        {tonen.planning !== false && planning.length > 0 && (
          <div className="dl-msec"><h3>{t.planning}</h3>
            {planning.map((x, i) => <div key={`${x.t.id}${i}`} className="dl-mkv"><span>{dagNaam(plan, x.c.anker, x.c.dag)}{x.van ? ` · ${x.van}` : ''}</span><span>{x.t.titel}</span></div>)}
          </div>
        )}
      </main>
    );
  }
  return (
    <main className="dl-blad">
      <div className="pf-tabvak dl-planvak dl-stapel">
        <table className="pf-tabel">
          <thead><tr><th>{t.gebouw}</th>{tonen.beschikbaarheid !== false && <th style={{ width: '18%' }}>{t.besch}</th>}{tonen.uren !== false && <th style={{ width: '18%' }}>{t.open}</th>}{tonen.ruimtes !== false && <th style={{ width: '30%' }}>{t.ruimtes}</th>}<th style={{ width: 170 }} /></tr></thead>
          <tbody>
            {!locs.length && <tr><td colSpan={5} className="pf-leeg">{t.leeg}</td></tr>}
            {locs.map((l) => {
              const it = perLoc.get(l.id) || [];
              const b = beschikbaarheidVan(l, it).find((g) => !g.wat);
              const ur = groepeerUren(urenDagen.map((c) => ({ kort: kortDag(plan, c), o: openOp(l, c) })));
              const isOpen = open === l.id;
              const cs = contactenVan(l).map((c) => ({ ...c, p: pm.get(c.p) })).filter((c) => c.p);
              const planning = it.filter((x) => !/beschikbaar/i.test(`${x.t.soort || ''} ${x.t.titel || ''}`));
              const kol = 2 + (tonen.beschikbaarheid !== false) + (tonen.uren !== false) + (tonen.ruimtes !== false);
              return [
                <tr key={l.id} className={isOpen ? 'gekozen' : ''}>
                  <td><button className="pf-rijknop wat dl-wat" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : l.id)}>{l.naam}</button>{(l.soort || l.adres) && <small className="dl-sub">{[l.soort, l.adres].filter(Boolean).join(' · ')}</small>}</td>
                  {tonen.beschikbaarheid !== false && <td className="dl-pre">{b ? (b.start && b.eind ? `${moment(b.start)}\n${t.tot} ${moment(b.eind)}` : b.start ? `${t.vanaf} ${moment(b.start)}` : `${t.tot} ${moment(b.eind)}`) : <span className="pf-stil">–</span>}</td>}
                  {tonen.uren !== false && <td>{ur.length ? ur.map((g) => <span key={g.dagen} className="dl-ur"><span>{g.dagen}</span>{g.uren}</span>) : <span className="pf-stil">{t.geenUren}</span>}</td>}
                  {tonen.ruimtes !== false && <td>{(() => {
                    const metF = l.ruimtes.filter((r) => functieVan(r)); const zonder = l.ruimtes.length - metF.length;
                    return <>
                      {metF.length > 0 && <span className="dl-rm">{metF.map((r) => [<span key={`${r.key}n`}>{r.naam}</span>, <b key={`${r.key}f`}>{functieVan(r)}</b>])}</span>}
                      {zonder > 0 && <small className="dl-sub">{metF.length ? `+ ${zonder} ${zonder === 1 ? t.ruimteZonder1 : t.ruimteZonder}` : `${zonder} ${zonder === 1 ? t.ruimte1 : t.ruimteN}`}</small>}
                    </>;
                  })()}</td>}
                  <td><span className="naar">{onKaart && l.item_id && <button onClick={() => onKaart([l.item_id])}>{t.kaart}</button>}{onKaart && l.item_id && l.bron === 'plan' && <button onClick={() => onKaart([l.item_id], l.item_id)}>{t.binnen}</button>}</span></td>
                </tr>,
                isOpen && (
                  <tr key={`${l.id}-d`} className="dl-detailrij"><td colSpan={kol}>
                    <div className="dl-lcdetail">
                      {l.firma_id && fm.get(l.firma_id) && <p>{t.uitbater}: {fm.get(l.firma_id)}</p>}
                      {tonen.uren !== false && urenDagen.length > 0 && (
                        <table className="dl-uren">
                          <thead><tr><th />{urenDagen.map((c) => <th key={sleutel(c.anker, c.dag)}>{dagNaam(plan, c.anker, c.dag)}</th>)}</tr></thead>
                          <tbody>
                            {[{ key: l.key, naam: l.naam }, ...l.ruimtes].filter((r) => urenDagen.some((c) => uren(r.key, c))).map((r) => (
                              <tr key={r.key}><th>{r.naam}</th>{urenDagen.map((c) => <td key={sleutel(c.anker, c.dag)}>{spanTekst(uren(r.key, c)) || '–'}</td>)}</tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                      {cs.length > 0 && (
                        <div className="dl-lcsectie"><h3>{t.contact}</h3>
                          {cs.map((c) => (
                            <div key={c.p.id} className="dl-crij"><b>{c.p.naam}</b><span>{[c.rol, c.p.functie].filter(Boolean).join(' · ')}</span>
                              <span className="naar">{c.p.telefoon && <a href={telLink(c.p.telefoon)}>{t.bellen}</a>}{c.p.email && <a href={`mailto:${c.p.email}`}>{t.mailen}</a>}</span></div>
                          ))}
                        </div>
                      )}
                      {tonen.planning !== false && planning.length > 0 && (
                        <div className="dl-lcsectie"><h3>{t.planning}</h3>
                          {planning.map((x, i) => (
                            <div key={`${x.t.id}${i}`} className="dl-crij"><b>{[x.van, x.tot].filter(Boolean).join('–') || '–'} · {dagNaam(plan, x.c.anker, x.c.dag)}</b><span>{x.t.titel}{x.plek?.ruimte ? ` · ${x.plek.ruimte.naam}` : ''}</span><span>{x.t.soort || ''}</span></div>
                          ))}
                        </div>
                      )}
                    </div>
                  </td></tr>
                ),
              ];
            })}
          </tbody>
        </table>
      </div>
    </main>
  );
}
