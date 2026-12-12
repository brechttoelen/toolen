'use client';

// To-do's op het terrein (vroeger: meldingen). Een to-do is een melding met foto's (op te tekenen),
// een taak, een item of plek op de kaart, voor wie en een dag. Afvinken en foto's wijzigen kan wie hem maakte,
// voor wie hij is, of een bewerker.
import { useEffect, useMemo, useRef, useState } from 'react';
import { maps, sb, BUCKET, foutTekst, publiekeUrl, magSchrijven } from '../maps/db';
import { Icoon } from '../maps/iconen';
import { isoDag } from '../fiche/dagen';
import { useDagData, laadTodos } from './dagData';
import { verklein } from './foto';
import EventKiezer from './EventKiezer';
import VoorbereidingMob from './VoorbereidingMob';
import FotoTekenen from './FotoTekenen';
import { useScrollGeheugen } from './geheugen';
import { useEigenScherm } from './scherm';
import './eventdag.css';

const naamVan = (p) => p?.display_name || String(p?.email || '').replace(/@.*/, '') || 'Collega';
const wanneer = (t) => new Date(t).toLocaleString('nl-BE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const dagKort = (d) => { if (!d) return ''; const x = new Date(`${d}T12:00:00`); const v = isoDag(new Date()); return d === v ? 'vandaag' : x.toLocaleDateString('nl-BE', { weekday: 'short', day: 'numeric', month: 'short' }); };
export const TODO_VELDEN = 'id, tekst, auteur_id, auteur_naam, status, punt, item_id, plan_id, taak_id, voor_persoon_id, foto_pad, foto_paden, dag, klaar_op, created_at';

export const isVoorMij = (o, mijnPersonen) => !!o.voor_persoon_id && mijnPersonen.has(o.voor_persoon_id);
export const fotosVan = (o) => (o?.foto_paden?.length ? o.foto_paden : o?.foto_pad ? [o.foto_pad] : []);
const magWijzigen = (o, f, profiel) => magSchrijven(profiel) || (!!profiel && (o.auteur_id === profiel.id || !!f?.d.personen.find((p) => p.id === o.voor_persoon_id && p.user_id === profiel.id)));

async function laadOp(planId, blob) {
  const pad = `${planId}/todo/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  const up = await sb().storage.from(BUCKET).upload(pad, blob, { contentType: 'image/jpeg' });
  if (up.error) throw up.error;
  return pad;
}
async function zetStatus(o) {
  const nieuw = o.status === 'open' ? 'opgelost' : 'open';
  const r = await maps().rpc('todo_status', { p_id: o.id, p_status: nieuw });
  if (r.error || r.data === false) throw new Error(r.error ? foutTekst(r.error) : 'Dit kan je niet afvinken.');
  return { ...o, status: nieuw, klaar_op: nieuw === 'opgelost' ? new Date().toISOString() : null };
}

function waarVan(o, f) {
  const item = o.item_id && f?.items.find((i) => i.id === o.item_id);
  return item ? item.naam || f.elementen.find((e) => e.id === item.element_id)?.naam || 'Item' : o.punt ? 'Plek op de kaart' : null;
}

/** Eén to-do in een lijst. Tikken opent het to-do-scherm; het rondje vinkt af. */
export function TodoRij({ o, f, profiel, onZet, onOpen }) {
  const [bezig, setBezig] = useState(false);
  const klaar = o.status !== 'open';
  const voor = f?.d.personen.find((p) => p.id === o.voor_persoon_id)?.naam;
  const taak = f?.d.taken.find((t) => t.id === o.taak_id)?.titel;
  const waar = waarVan(o, f);
  const fotos = fotosVan(o);
  const vink = async () => { setBezig(true); try { onZet?.(await zetStatus(o)); } catch (e) { onZet?.(o, e.message); } setBezig(false); };
  return (
    <div className={`ed-todo${klaar ? ' klaar' : ''}`}>
      <button type="button" className={`ed-rond${klaar ? ' aan' : ''}`} aria-label={klaar ? 'Terug openzetten' : 'Afvinken'} aria-pressed={klaar} disabled={bezig} onClick={vink}>{klaar && <Icoon naam="vink" maat={18} />}</button>
      <button type="button" className="ed-todo-open" onClick={() => onOpen?.(o)} aria-label={`To-do openen: ${o.tekst}`}>
        <span className="t">
          <b>{o.tekst}</b>
          {waar && <span className="waar"><Icoon naam="locatie" maat={14} />{waar}</span>}
          <small>{[voor ? `voor ${voor}` : 'team', taak ? `bij ${taak}` : '', o.dag ? dagKort(o.dag) : '', klaar && o.klaar_op ? `klaar ${wanneer(o.klaar_op)}` : ''].filter(Boolean).join(' · ')}</small>
        </span>
        {fotos.length > 0 && <span className="ed-foto"><img src={publiekeUrl(fotos[0])} alt="" loading="lazy" />{fotos.length > 1 && <i>{fotos.length}</i>}</span>}
      </button>
    </div>
  );
}

/** Foto's op volledig scherm: vegen tussen de foto's, tekenen en weghalen. */
function FotoBekijken({ urls, start = 0, mag, onTeken, onWeg, onSluit }) {
  const { sluit } = useEigenScherm(onSluit);
  const [i, setI] = useState(start);
  const ref = useRef(null);
  useEffect(() => { const el = ref.current; if (el) el.scrollLeft = start * el.clientWidth; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const scroll = () => { const el = ref.current; if (el) setI(Math.round(el.scrollLeft / el.clientWidth)); };
  return (
    <div className="ed ed-scherm ed-bekijk" role="dialog" aria-modal="true" aria-label="Foto">
      <header className="ed-balk donker">
        <button type="button" className="ed-terug" onClick={sluit}><Icoon naam="chevronlinks" maat={24} />Terug</button>
        <span className="vul" />{urls.length > 1 && <span className="ed-teller">{i + 1} / {urls.length}</span>}
      </header>
      <div className="ed-fotos-veeg" ref={ref} onScroll={scroll}>
        {urls.map((u, n) => <div key={u} className="dia"><img src={u} alt={`Foto ${n + 1}`} /></div>)}
      </div>
      {mag && (
        <div className="ed-tekenbalk">
          <button type="button" className="ed-knop licht" onClick={() => onWeg(i)}><Icoon naam="prullenbak" maat={20} />Weghalen</button>
          <button type="button" className="ed-knop oranje" onClick={() => onTeken(i)}><Icoon naam="tekenen" maat={20} />Tekenen</button>
        </div>
      )}
    </div>
  );
}

/** Foto nemen (camera) of kiezen uit je foto's (meerdere): twee knoppen, geen pop-up. */
function FotoKnoppen({ onKies, tegels = false, meteenCamera = false }) {
  const cam = useRef(null); const gal = useRef(null);
  useEffect(() => { if (meteenCamera) cam.current?.click(); }, [meteenCamera]);
  const kies = async (e) => { const l = [...(e.target.files || [])]; e.target.value = ''; if (!l.length) return; const uit = []; for (const b of l) uit.push(await verklein(b)); onKies(uit); };
  return (
    <>
      <button type="button" className={tegels ? 'erbij' : 'ed-fotoknop'} onClick={() => cam.current?.click()}><Icoon naam="fotocamera" maat={tegels ? 22 : 26} /><b>Foto nemen</b></button>
      <button type="button" className={tegels ? 'erbij' : 'ed-fotoknop'} onClick={() => gal.current?.click()}><Icoon naam="document" maat={tegels ? 22 : 26} /><b>Uit je foto's</b></button>
      <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={kies} />
      <input ref={gal} type="file" accept="image/*" multiple hidden onChange={kies} />
    </>
  );
}

/** Rooster van foto's, met eronder over de volle breedte de knoppen om er bij te nemen. Zonder foto's enkel twee grote knoppen. */
function FotoRooster({ urls, mag, onOpen, onKies, meteenCamera = false }) {
  if (!urls.length) return mag ? <div className="ed-fotoknoppen"><FotoKnoppen onKies={onKies} meteenCamera={meteenCamera} /></div> : null;
  return (
    <>
      <div className={`ed-rooster${urls.length === 1 ? ' een' : ''}`}>
        {urls.map((u, n) => <button key={u} type="button" className="foto" onClick={() => onOpen(n)} aria-label={`Foto ${n + 1} openen`}><img src={u} alt="" loading="lazy" /></button>)}
      </div>
      {mag && <div className="ed-fotoknoppen klein"><FotoKnoppen onKies={onKies} tegels /></div>}
    </>
  );
}

export function NieuweTodo({ planId, f, profiel, taak = null, items = [], punt = null, dag = null, metFoto = false, onSluit, onKlaar }) {
  const { sluit, weg } = useEigenScherm(onSluit);
  const [tekst, setTekst] = useState('');
  const [fotos, setFotos] = useState([]); // [{ blob, url }]
  const [voor, setVoor] = useState('');
  const [taakId, setTaakId] = useState(taak?.id || '');
  const [opDag, setOpDag] = useState(dag || isoDag(new Date()));
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState('');
  const [bekijk, setBekijk] = useState(null); // index
  const [teken, setTeken] = useState(null); // index
  const fotosRef = useRef(fotos); fotosRef.current = fotos;
  useEffect(() => () => { for (const x of fotosRef.current) URL.revokeObjectURL(x.url); }, []);

  const personen = useMemo(() => {
    if (!f) return [];
    const opSite = new Set((f.d.site_rollen || []).map((r) => r.persoon_id));
    return f.d.personen.filter((p) => opSite.has(p.id) || p.user_id).sort((a, b) => a.naam.localeCompare(b.naam, 'nl'));
  }, [f]);
  const taken = useMemo(() => (f ? f.d.taken.filter((t) => !t.voorbereiding).sort((a, b) => a.titel.localeCompare(b.titel, 'nl')) : []), [f]);

  const voegToe = (blobs) => { setFotos((l) => [...l, ...blobs.map((blob) => ({ blob, url: URL.createObjectURL(blob) }))]); };
  const vervang = (i, blob) => setFotos((l) => l.map((x, n) => { if (n !== i) return x; URL.revokeObjectURL(x.url); return { blob, url: URL.createObjectURL(blob) }; }));
  const haalWeg = (i) => setFotos((l) => l.filter((x, n) => { if (n === i) URL.revokeObjectURL(x.url); return n !== i; }));

  const bewaar = async () => {
    if (!tekst.trim() && !fotos.length) return;
    setBezig(true); setFout('');
    try {
      const paden = [];
      for (const x of fotos) paden.push(await laadOp(planId, x.blob));
      const rij = { plan_id: planId, tekst: tekst.trim() || 'Foto', auteur_id: profiel?.id || null, auteur_naam: naamVan(profiel), foto_pad: paden[0] || null, foto_paden: paden, taak_id: taakId || null, voor_persoon_id: voor || null, dag: opDag || null, item_id: items.length === 1 ? items[0] : null, punt: punt || null };
      const r = await maps().from('opmerkingen').insert(rij).select(TODO_VELDEN).single();
      if (r.error) throw r.error;
      weg(); onKlaar(r.data);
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
          <FotoRooster urls={fotos.map((x) => x.url)} mag onOpen={setBekijk} onKies={voegToe} meteenCamera={metFoto} />
          {fotos.length > 0 && <p className="ed-stil" style={{ margin: '8px 0 0', fontSize: 13 }}>Tik op een foto om erop te tekenen.</p>}
        </section>
        <section className="ed-kaart">
          <label>Voor wie<select value={voor} onChange={(e) => setVoor(e.target.value)}><option value="">Het team</option>{personen.map((p) => <option key={p.id} value={p.id}>{p.naam}</option>)}</select></label>
          <label>Dag<input type="date" value={opDag} onChange={(e) => setOpDag(e.target.value)} /></label>
          {!taak && <label>Bij taak<select value={taakId} onChange={(e) => setTaakId(e.target.value)}><option value="">Geen taak</option>{taken.map((t) => <option key={t.id} value={t.id}>{t.titel}</option>)}</select></label>}
        </section>
      </main>
      <div className="ed-onder">
        <button type="button" className="ed-knop licht" style={{ flex: '0 0 38%' }} onClick={sluit}>Annuleren</button>
        <button type="button" className="ed-knop oranje" disabled={bezig || (!tekst.trim() && !fotos.length)} onClick={bewaar}>{bezig ? 'Bewaren…' : 'Bewaren'}</button>
      </div>
      {bekijk != null && <FotoBekijken urls={fotos.map((x) => x.url)} start={bekijk} mag onSluit={() => setBekijk(null)} onTeken={(i) => setTeken(i)} onWeg={(i) => { haalWeg(i); if (fotos.length <= 1) history.back(); else setBekijk(Math.max(0, i - 1)); }} />}
      {teken != null && <FotoTekenen bron={fotos[teken]?.url} onSluit={() => setTeken(null)} onKlaar={(blob) => { vervang(teken, blob); setTeken(null); }} />}
    </div>
  );
}

/** Eén to-do op een eigen scherm: foto's groot, wie en waar, afvinken. */
export function TodoScherm({ o, f, profiel, planId, onTerug, onZet, onWaar }) {
  const rompRef = useScrollGeheugen(o ? `todo-scherm|${o.id}` : null, !!o);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState('');
  const [bekijk, setBekijk] = useState(null);
  const [teken, setTeken] = useState(null);
  if (!o) {
    return <div className="ed"><header className="ed-balk"><button type="button" className="ed-terug" onClick={onTerug}><Icoon naam="chevronlinks" maat={24} />Terug</button><span className="vul" /></header><main className="ed-romp"><div className="ed-skelet" style={{ height: 220 }} /><div className="ed-skelet" /></main></div>;
  }
  const klaar = o.status !== 'open';
  const paden = fotosVan(o);
  const urls = paden.map((p) => publiekeUrl(p));
  const mag = magWijzigen(o, f, profiel);
  const voor = f?.d.personen.find((p) => p.id === o.voor_persoon_id)?.naam;
  const taak = f?.d.taken.find((t) => t.id === o.taak_id)?.titel;
  const waar = waarVan(o, f);

  const bewaarFotos = async (nieuw) => {
    setBezig(true); setFout('');
    try {
      const r = await maps().rpc('todo_fotos', { p_id: o.id, p_paden: nieuw });
      if (r.error || r.data === false) throw new Error(r.error ? foutTekst(r.error) : 'Dit kan je niet aanpassen.');
      onZet({ ...o, foto_paden: nieuw, foto_pad: nieuw[0] || null });
    } catch (e) { setFout(e.message); }
    setBezig(false);
  };
  const erbij = async (blobs) => { setBezig(true); try { const l = []; for (const b of blobs) l.push(await laadOp(planId || o.plan_id, b)); await bewaarFotos([...paden, ...l]); } catch (e) { setFout(foutTekst(e)); setBezig(false); } };
  // Getekende foto: opladen en in de plaats van de oude zetten. Gooit een fout als het niet lukt, zodat het
  // tekenscherm open blijft met de tekening erop.
  const getekend = async (i, blob) => {
    const p = await laadOp(planId || o.plan_id, blob);
    const nieuw = paden.map((x, n) => (n === i ? p : x));
    const r = await maps().rpc('todo_fotos', { p_id: o.id, p_paden: nieuw });
    if (r.error || r.data === false) throw new Error(r.error ? foutTekst(r.error) : 'je mag deze to-do niet aanpassen');
    onZet({ ...o, foto_paden: nieuw, foto_pad: nieuw[0] || null });
    setTeken(null);
  };
  const vink = async () => { setBezig(true); try { onZet(await zetStatus(o)); } catch (e) { setFout(e.message); } setBezig(false); };

  return (
    <div className="ed">
      <header className="ed-balk"><button type="button" className="ed-terug" onClick={onTerug}><Icoon naam="chevronlinks" maat={24} />Terug</button><span className="vul" /></header>
      <main className="ed-romp" ref={rompRef}>
        <div className="ed-datum">{klaar ? 'Klaar' : 'Open'}{o.dag ? ` · ${dagKort(o.dag)}` : ''}</div>
        <h1 className="ed-h1 kl" style={{ overflowWrap: 'anywhere' }}>{o.tekst}</h1>
        {fout && <div className="ed-melding" role="status" onClick={() => setFout('')}>{fout}</div>}
        {(urls.length > 0 || mag) && <section className="ed-kaart"><FotoRooster urls={urls} mag={mag} onOpen={setBekijk} onKies={erbij} />{bezig && <p className="ed-stil" style={{ margin: '8px 0 0' }}>Bezig met bewaren…</p>}</section>}
        <section className="ed-kaart dun">
          <dl style={{ margin: 0 }}>
            <div className="ed-kv"><dt>Voor wie</dt><dd>{voor || 'Het team'}</dd></div>
            {taak && <div className="ed-kv"><dt>Bij taak</dt><dd>{taak}</dd></div>}
            {waar && <div className="ed-kv"><dt>Waar</dt><dd>{(o.item_id || o.punt) && onWaar ? <button type="button" className="ed-link" style={{ padding: 0, color: 'var(--ed-blauw)' }} onClick={() => onWaar(o)}>{waar} <Icoon naam="chevronrechts" maat={14} /></button> : waar}</dd></div>}
            <div className="ed-kv"><dt>Gemaakt</dt><dd>{[o.auteur_id === profiel?.id ? 'door jou' : o.auteur_naam, wanneer(o.created_at)].filter(Boolean).join(' · ')}</dd></div>
            {klaar && o.klaar_op && <div className="ed-kv"><dt>Klaar</dt><dd>{wanneer(o.klaar_op)}</dd></div>}
          </dl>
        </section>
      </main>
      <div className="ed-onder">
        {klaar
          ? <button type="button" className="ed-knop groen" disabled={bezig} onClick={vink}><Icoon naam="vink" maat={20} />Klaar · terug openzetten</button>
          : <button type="button" className="ed-knop oranje" disabled={bezig} onClick={vink}><Icoon naam="vink" maat={20} />Afvinken</button>}
      </div>
      {bekijk != null && <FotoBekijken urls={urls} start={bekijk} mag={mag} onSluit={() => setBekijk(null)} onTeken={(i) => setTeken(i)} onWeg={(i) => { history.back(); bewaarFotos(paden.filter((x, n) => n !== i)); }} />}
      {teken != null && <FotoTekenen bron={urls[teken]} onSluit={() => setTeken(null)} onKlaar={(blob) => getekend(teken, blob)} />}
    </div>
  );
}

export default function Todo({ planId, profiel, onPlan, onKaart, onAantal, sub = null, onSub, onTerug }) {
  const { f } = useDagData(planId);
  const [lijst, setLijst] = useState(null);
  const [toon, setToonSt] = useState(() => { try { return localStorage.getItem('fm-mob-todo-toon') || 'mij'; } catch { return 'mij'; } });
  const setToon = (x) => { setToonSt(x); try { localStorage.setItem('fm-mob-todo-toon', x); } catch { /* */ } };
  const [nieuw, setNieuw] = useState(false);
  const [fout, setFout] = useState('');
  const [deel, setDeelSt] = useState(() => { try { return localStorage.getItem('fm-mob-todo-deel') || 'todo'; } catch { return 'todo'; } });
  const setDeel = (x) => { setDeelSt(x); try { localStorage.setItem('fm-mob-todo-deel', x); } catch { /* */ } };
  const openId = sub?.startsWith('todo:') ? sub.slice(5) : null;
  const rompRef = useScrollGeheugen(planId && !openId ? `todo|${planId}|${toon}` : null, lijst !== null && !openId);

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

  const kop = <>
    <h1 className="ed-h1" style={{ marginTop: 0 }}>To-do</h1>
    <EventKiezer planId={planId} naam={[f?.event?.naam, plan?.naam !== f?.event?.naam ? plan?.naam : ''].filter(Boolean).join(' · ')} kleur={f?.event?.kleur} onKies={onPlan} />
    {planId && <div className="ed-segment ed-deel" role="group" aria-label="Onderdeel">
      {[['todo', "To-do's"], ['vb', 'Voorbereiding']].map(([k, n]) => <button key={k} type="button" className={deel === k ? 'aan' : ''} aria-pressed={deel === k} onClick={() => setDeel(k)}>{n}</button>)}
    </div>}
  </>;
  if (planId && (sub?.startsWith('vb:') || (deel === 'vb' && !openId))) return <VoorbereidingMob planId={planId} f={f} profiel={profiel} sub={sub} onSub={onSub} onTerug={onTerug} segment={kop} />;
  if (openId) return <TodoScherm o={(lijst || []).find((x) => x.id === openId) || null} f={f} profiel={profiel} planId={planId} onTerug={onTerug} onZet={zet} onWaar={waar} />;

  return (
    <div className="ed">
      <main className="ed-romp" ref={rompRef}>
        {kop}
        {!planId && <p className="ed-stil">Kies een event.</p>}
        {planId && (
          <>
            <div className="ed-segment" role="group" aria-label="Welke to-do's">
              {[['mij', `Voor mij · ${voorMij.length}`], ['team', `Alles open · ${open.length}`], ['klaar', 'Klaar']].map(([k, n]) => <button key={k} type="button" className={toon === k ? 'aan' : ''} aria-pressed={toon === k} onClick={() => setToon(k)}>{n}</button>)}
            </div>
            {fout && <div className="ed-melding" role="status" onClick={() => setFout('')}>{fout}</div>}
            {lijst === null && <><div className="ed-skelet" /><div className="ed-skelet" /></>}
            {lijst && !getoond.length && <p className="ed-leeg">{toon === 'mij' ? 'Niets voor jou. Bekijk ook wat er open staat voor het team.' : toon === 'team' ? 'Niets meer open bij de to-do’s.' : 'Nog niets afgevinkt.'}</p>}
            {getoond.length > 0 && <section className="ed-kaart dun">{getoond.map((o) => <TodoRij key={o.id} o={o} f={f} profiel={profiel} onZet={zet} onOpen={(x) => onSub?.(`todo:${x.id}`)} />)}</section>}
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
