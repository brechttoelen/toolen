'use client';

// To-do's op het terrein (vroeger: meldingen). Een to-do is een melding met optioneel een foto,
// een taak, een item of plek op de kaart, voor wie en een dag. Afvinken kan iedereen die hem maakte,
// voor wie hij is, of een bewerker.
import { useEffect, useMemo, useRef, useState } from 'react';
import { maps, sb, BUCKET, foutTekst, publiekeUrl } from '../maps/db';
import { Icoon } from '../maps/iconen';
import { isoDag } from '../fiche/dagen';
import { useDagData, laadTodos } from './dagData';
import { verklein } from './foto';
import EventKiezer from './EventKiezer';
import { useScrollGeheugen } from './geheugen';
import './eventdag.css';

const naamVan = (p) => p?.display_name || String(p?.email || '').replace(/@.*/, '') || 'Collega';
const wanneer = (t) => new Date(t).toLocaleString('nl-BE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const dagKort = (d) => { if (!d) return ''; const x = new Date(`${d}T12:00:00`); const v = isoDag(new Date()); return d === v ? 'vandaag' : x.toLocaleDateString('nl-BE', { weekday: 'short', day: 'numeric', month: 'short' }); };

export const isVoorMij = (o, mijnPersonen) => !!o.voor_persoon_id && mijnPersonen.has(o.voor_persoon_id);

export function TodoRij({ o, f, profiel, onZet, onWaar }) {
  const [bezig, setBezig] = useState(false);
  const klaar = o.status !== 'open';
  const voor = f?.d.personen.find((p) => p.id === o.voor_persoon_id)?.naam;
  const taak = f?.d.taken.find((t) => t.id === o.taak_id)?.titel;
  const item = o.item_id && f?.items.find((i) => i.id === o.item_id);
  const itemNaam = item ? item.naam || f.elementen.find((e) => e.id === item.element_id)?.naam || 'Item' : null;
  const waar = itemNaam || (o.punt ? 'Plek op de kaart' : null);
  const zet = async () => {
    setBezig(true);
    const nieuw = klaar ? 'open' : 'opgelost';
    const r = await maps().rpc('todo_status', { p_id: o.id, p_status: nieuw });
    setBezig(false);
    if (r.error || r.data === false) { onZet?.(o, r.error ? foutTekst(r.error) : 'Dit kan je niet afvinken.'); return; }
    onZet?.({ ...o, status: nieuw, klaar_op: nieuw === 'opgelost' ? new Date().toISOString() : null });
  };
  return (
    <div className={`ed-todo${klaar ? ' klaar' : ''}`}>
      <button type="button" className={`ed-rond${klaar ? ' aan' : ''}`} aria-label={klaar ? 'Terug openzetten' : 'Afvinken'} aria-pressed={klaar} disabled={bezig} onClick={zet}>{klaar && <Icoon naam="vink" maat={18} />}</button>
      <span className="t">
        <b>{o.tekst}</b>
        {waar && (onWaar && (o.item_id || o.punt) ? <button type="button" className="waar" onClick={() => onWaar(o)}><Icoon naam="locatie" maat={14} />{waar}</button> : <span className="waar"><Icoon naam="locatie" maat={14} />{waar}</span>)}
        <small>{[voor ? `voor ${voor}` : 'team', taak ? `bij ${taak}` : '', o.dag ? dagKort(o.dag) : '', o.auteur_id === profiel?.id ? 'van mij' : o.auteur_naam, klaar && o.klaar_op ? `klaar ${wanneer(o.klaar_op)}` : wanneer(o.created_at)].filter(Boolean).join(' · ')}</small>
      </span>
      {o.foto_pad && <a className="ed-foto" href={publiekeUrl(o.foto_pad)} target="_blank" rel="noreferrer" aria-label="Foto openen"><img src={publiekeUrl(o.foto_pad)} alt="" loading="lazy" /></a>}
    </div>
  );
}

export function NieuweTodo({ planId, f, profiel, taak = null, items = [], punt = null, dag = null, metFoto = false, onSluit, onKlaar }) {
  const [tekst, setTekst] = useState('');
  const [foto, setFoto] = useState(null); // { blob, url }
  const [voor, setVoor] = useState('');
  const [taakId, setTaakId] = useState(taak?.id || '');
  const [opDag, setOpDag] = useState(dag || isoDag(new Date()));
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState('');
  const input = useRef(null);
  useEffect(() => { if (metFoto) input.current?.click(); }, [metFoto]);
  // Een eigen scherm: de terugknop van de gsm sluit het, zonder de app te verlaten.
  const sluitRef = useRef(onSluit); sluitRef.current = onSluit;
  const gepusht = useRef(false);
  useEffect(() => {
    history.pushState({ ...(history.state || {}), todoScherm: true }, ''); gepusht.current = true;
    const terug = () => { gepusht.current = false; sluitRef.current(); };
    window.addEventListener('popstate', terug);
    return () => window.removeEventListener('popstate', terug);
  }, []);
  const sluit = () => { if (gepusht.current) history.back(); else onSluit(); };
  useEffect(() => () => { if (foto?.url) URL.revokeObjectURL(foto.url); }, [foto]);

  const personen = useMemo(() => {
    if (!f) return [];
    const opSite = new Set((f.d.site_rollen || []).map((r) => r.persoon_id));
    const lijst = f.d.personen.filter((p) => opSite.has(p.id) || p.user_id);
    return lijst.sort((a, b) => a.naam.localeCompare(b.naam, 'nl'));
  }, [f]);
  const taken = useMemo(() => (f ? f.d.taken.filter((t) => !t.voorbereiding).sort((a, b) => a.titel.localeCompare(b.titel, 'nl')) : []), [f]);

  const kies = async (bestand) => { if (!bestand) return; const blob = await verklein(bestand); setFoto((oud) => { if (oud?.url) URL.revokeObjectURL(oud.url); return { blob, url: URL.createObjectURL(blob) }; }); };
  const bewaar = async () => {
    if (!tekst.trim() && !foto) return;
    setBezig(true); setFout('');
    try {
      let pad = null;
      if (foto) {
        pad = `${planId}/todo/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
        const up = await sb().storage.from(BUCKET).upload(pad, foto.blob, { contentType: 'image/jpeg' });
        if (up.error) throw up.error;
      }
      const rij = { plan_id: planId, tekst: tekst.trim() || 'Foto', auteur_id: profiel?.id || null, auteur_naam: naamVan(profiel), foto_pad: pad, taak_id: taakId || null, voor_persoon_id: voor || null, dag: opDag || null, item_id: items.length === 1 ? items[0] : null, punt: punt || null };
      const r = await maps().from('opmerkingen').insert(rij).select('id, tekst, auteur_id, auteur_naam, status, punt, item_id, plan_id, taak_id, voor_persoon_id, foto_pad, dag, klaar_op, created_at').single();
      if (r.error) throw r.error;
      if (gepusht.current) { gepusht.current = false; history.back(); }
      onKlaar(r.data);
    } catch (err) {
      setFout(!navigator.onLine ? 'Geen bereik: de to-do is niet bewaard. Probeer opnieuw met netwerk.' : foutTekst(err));
    } finally { setBezig(false); }
  };

  const taakNaam = taak?.titel || null;
  return (
    <div className="ed ed-scherm" role="dialog" aria-modal="true" aria-label="Nieuwe to-do">
      <header className="ed-balk"><button type="button" className="ed-terug" onClick={sluit}><Icoon naam="chevronlinks" maat={24} />Terug</button><span className="vul" /></header>
      <main className="ed-romp ed-form">
        {taakNaam && <div className="ed-datum">Bij {taakNaam}</div>}
        <h1 className="ed-h1" style={{ marginTop: taakNaam ? -6 : 0 }}>Nieuwe to-do</h1>
        {fout && <div className="ed-melding">{fout}</div>}
        <section className="ed-kaart">
          <label>Wat moet er gebeuren?<textarea autoFocus={!metFoto} value={tekst} onChange={(e) => setTekst(e.target.value)} placeholder="Bv. extra banner op dit hek" rows={3} /></label>
        </section>
        <section className="ed-kaart">
          {foto ? (
            <div className="fotovak"><img src={foto.url} alt="Gekozen foto" /><button type="button" aria-label="Foto weghalen" onClick={() => setFoto(null)}>✕</button></div>
          ) : (
            <button type="button" className="ed-fotoknop" onClick={() => input.current?.click()}><Icoon naam="fotocamera" maat={26} /><b>Foto toevoegen</b><small>Neem een foto of kies er een</small></button>
          )}
          <input ref={input} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { kies(e.target.files?.[0]); e.target.value = ''; }} />
        </section>
        <section className="ed-kaart">
          <label>Voor wie<select value={voor} onChange={(e) => setVoor(e.target.value)}><option value="">Het team</option>{personen.map((p) => <option key={p.id} value={p.id}>{p.naam}</option>)}</select></label>
          <label>Dag<input type="date" value={opDag} onChange={(e) => setOpDag(e.target.value)} /></label>
          {!taak && <label>Bij taak<select value={taakId} onChange={(e) => setTaakId(e.target.value)}><option value="">Geen taak</option>{taken.map((t) => <option key={t.id} value={t.id}>{t.titel}</option>)}</select></label>}
        </section>
      </main>
      <div className="ed-onder">
        <button type="button" className="ed-knop licht" style={{ flex: '0 0 38%' }} onClick={sluit}>Annuleren</button>
        <button type="button" className="ed-knop oranje" disabled={bezig || (!tekst.trim() && !foto)} onClick={bewaar}>{bezig ? 'Bewaren…' : 'Bewaren'}</button>
      </div>
    </div>
  );
}

export default function Todo({ planId, profiel, onPlan, onKaart, onAantal }) {
  const { f } = useDagData(planId);
  const [lijst, setLijst] = useState(null);
  const [toon, setToonSt] = useState(() => { try { return localStorage.getItem('fm-mob-todo-toon') || 'mij'; } catch { return 'mij'; } });
  const setToon = (x) => { setToonSt(x); try { localStorage.setItem('fm-mob-todo-toon', x); } catch { /* */ } };
  const [nieuw, setNieuw] = useState(false);
  const [fout, setFout] = useState('');
  const rompRef = useScrollGeheugen(planId ? `todo|${planId}|${toon}` : null, lijst !== null);

  useEffect(() => {
    if (!planId) return;
    setLijst(null);
    laadTodos(planId).then(setLijst, (e) => { setFout(foutTekst(e)); setLijst([]); });
  }, [planId]);
  const mijn = useMemo(() => new Set((f?.d.personen || []).filter((p) => p.user_id && p.user_id === profiel?.id).map((p) => p.id)), [f, profiel]);
  const open = (lijst || []).filter((o) => o.status === 'open');
  const voorMij = open.filter((o) => isVoorMij(o, mijn));
  useEffect(() => { if (lijst) onAantal?.(voorMij.length); }, [lijst, voorMij.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const getoond = toon === 'mij' ? voorMij : toon === 'team' ? open : (lijst || []).filter((o) => o.status !== 'open');
  const zet = (o, melding) => { if (melding) { setFout(melding); return; } setLijst((l) => (l.some((x) => x.id === o.id) ? l.map((x) => (x.id === o.id ? o : x)) : [o, ...l])); };
  const waar = (o) => onKaart(null, o.punt ? { punt: o.punt, id: o.id } : { item: o.item_id });
  const plan = f?.plan;

  return (
    <div className="ed">
      <header className="ed-balk"><span className="vul" /></header>
      <main className="ed-romp" ref={rompRef}>
        <h1 className="ed-h1" style={{ marginTop: 0 }}>To-do</h1>
        <EventKiezer planId={planId} naam={[f?.event?.naam, plan?.naam !== f?.event?.naam ? plan?.naam : ''].filter(Boolean).join(' · ')} kleur={f?.event?.kleur} onKies={onPlan} />
        {!planId && <p className="ed-stil">Kies een event.</p>}
        {planId && (
          <>
            <div className="ed-segment" role="group" aria-label="Welke to-do's">
              {[['mij', `Voor mij · ${voorMij.length}`], ['team', `Alles open · ${open.length}`], ['klaar', 'Klaar']].map(([k, n]) => <button key={k} type="button" className={toon === k ? 'aan' : ''} aria-pressed={toon === k} onClick={() => setToon(k)}>{n}</button>)}
            </div>
            {fout && <div className="ed-melding" role="status" onClick={() => setFout('')}>{fout}</div>}
            {lijst === null && <><div className="ed-skelet" /><div className="ed-skelet" /></>}
            {lijst && !getoond.length && <p className="ed-leeg">{toon === 'mij' ? 'Niets voor jou. Bekijk ook wat er open staat voor het team.' : toon === 'team' ? 'Geen open to-do’s.' : 'Nog niets afgevinkt.'}</p>}
            {getoond.length > 0 && <section className="ed-kaart dun">{getoond.map((o) => <TodoRij key={o.id} o={o} f={f} profiel={profiel} onZet={zet} onWaar={waar} />)}</section>}
          </>
        )}
      </main>
      {planId && (
        <div className="ed-nieuw">
          <button type="button" className="veld" onClick={() => setNieuw(true)}><Icoon naam="plus" maat={20} />Nieuwe to-do…</button>
          <button type="button" className="ed-knop oranje vierkant" style={{ minHeight: 48, width: 48 }} aria-label="To-do met foto" onClick={() => setNieuw('foto')}><Icoon naam="fotocamera" maat={21} /></button>
        </div>
      )}
      {nieuw && <NieuweTodo planId={planId} f={f} profiel={profiel} metFoto={nieuw === 'foto'} onSluit={() => setNieuw(false)} onKlaar={(o) => { setNieuw(false); zet(o); }} />}
    </div>
  );
}
