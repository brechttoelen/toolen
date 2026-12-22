'use client';

import { Icoon } from './iconen';
// Doeken kiezen en toevoegen, overal op dezelfde manier (Branding, hekken, stelling, truss, frame-wand, tent).
// - DoekTegels: tegels met beeld, zoeken, filter op bereik (dit event, organisatie, Toolen) en op soort.
//   Als strook in het scherm (Branding, hekken, frame-wand, stelling) of in een venster via DoekKnop.
// - NieuwDoekVenster: opladen of uit GridLab, soort en afmeting, en het bereik (dit event of de organisatie).
// Bereik van een doek: bibliotheek.event_id = enkel in de plannen van dat event; leeg = de hele organisatie.
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { maps, sb, BUCKET, publiekeUrl, foutTekst, wieBenIk } from './db';
import { DRAGERS, dragerOp, ontwerpDrager, voorbeeldVan } from './branding';
import { heeftModule, heeftKoppeling, getOrganisatie } from './merk';
import { ConceptVenster, ConceptBewerkKnop, isConcept, kopieConcept, verwijderDoek } from './conceptvenster';
import { gridlabOntwerpen, tekenGridlab, gridlabAlsDoek, gridlabAllesOvernemen, statusVan, afmetingVan } from './gridlab';

export const NIEUW_ONTWERP = 'fm-ontwerp-nieuw';
const pad = (ext) => `ontwerpen/${getOrganisatie()?.slug || 'organisatie'}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;

// Het event van een plan (één keer per plan opgehaald).
const _events = new Map();
export function usePlanEvent(planId) {
  const [ev, setEv] = useState(() => (planId ? _events.get(planId) ?? null : null));
  useEffect(() => {
    if (!planId) { setEv(null); return undefined; }
    if (_events.has(planId)) { setEv(_events.get(planId)); return undefined; }
    let weg = false;
    (async () => {
      const { data: p } = await maps().from('plannen').select('event_id').eq('id', planId).maybeSingle();
      let r = null;
      if (p?.event_id) { const { data: e } = await maps().from('events').select('id, naam').eq('id', p.event_id).maybeSingle(); r = e || { id: p.event_id, naam: 'Dit event' }; }
      _events.set(planId, r); if (!weg) setEv(r);
    })().catch(() => {});
    return () => { weg = true; };
  }, [planId]);
  return ev;
}

let _ik = null;
function useIk() {
  const [p, setP] = useState(_ik);
  useEffect(() => { let weg = false; if (!_ik) wieBenIk().then((x) => { _ik = x; if (!weg) setP(x); }).catch(() => {}); return () => { weg = true; }; }, []);
  return p;
}

// Waar hoort een doek: event, organisatie of de centrale bibliotheek van Toolen.
export function bereikVan(d, profiel = _ik, ev = null) {
  if (profiel?.organisatie?.id && d?.organisatie_id && d.organisatie_id !== profiel.organisatie.id) return { k: 'toolen', naam: 'Toolen' };
  if (d?.event_id) return { k: 'event', naam: ev && ev.id === d.event_id ? ev.naam : 'Event' };
  if (d?.plan_id) return { k: 'event', naam: 'Dit plan' };
  return { k: 'org', naam: 'Organisatie' };
}

function Beeld({ d, groot = false }) {
  const src = d?.eigenschappen?.beeld ? publiekeUrl(d.eigenschappen.beeld) : null;
  return (
    <span className={`fm-dk-beeld${groot ? ' groot' : ''}`} style={{ background: d?.eigenschappen?.kleur || dragerOp(ontwerpDrager(d)).kleur }}>
      {src && <img src={src} alt="" loading="lazy" />}
    </span>
  );
}

// Tegels om een doek te kiezen. strook = vast in het scherm (compacter), anders in een venster.
export function DoekTegels({ doeken = [], drager = null, afmeting = null, waarde = null, onKies, planId = null, schrijven = true, geenLabel = 'Geen doek', metGeen = true, strook = false, telling = null, onNieuw = null, sleep = false, uitleg = null, rijen = false, zonderNieuw = false }) {
  const [groot, setGroot] = useState(null); // { d, x, y } voorbeeld bij hoveren (rijen)
  const [menu, setMenu] = useState(null); // { d, x, y } menu ⋯ bij een rij
  useEffect(() => { if (!menu) return undefined; const t = () => setMenu(null); window.addEventListener('pointerdown', t); window.addEventListener('scroll', t, true); return () => { window.removeEventListener('pointerdown', t); window.removeEventListener('scroll', t, true); }; }, [menu]);
  const ev = usePlanEvent(planId); const ik = useIk();
  const [zoek, setZoek] = useState(''); const [map, setMap] = useState('alle'); const [alleSoorten, setAlleSoorten] = useState(!drager);
  const [nieuw, setNieuw] = useState(false);
  const metBereik = useMemo(() => doeken.map((d) => ({ d, b: bereikVan(d, ik, ev) })), [doeken, ik, ev]);
  const soortOk = (d) => alleSoorten || !drager || ontwerpDrager(d) === drager;
  const tel = (k) => metBereik.filter((x) => soortOk(x.d) && (k === 'alle' || x.b.k === k)).length;
  const z = zoek.trim().toLowerCase();
  const lijst = metBereik.filter((x) => soortOk(x.d) && (map === 'alle' || x.b.k === map) && (!z || `${x.d.naam} ${x.d.eigenschappen?.afmeting || ''}`.toLowerCase().includes(z)))
    
    // Vaste volgorde (niet het gekozen doek vooraan): anders springt de lijst bij elke keuze.
    .sort((a, b) => ({ event: 0, org: 1, toolen: 2 }[a.b.k] - { event: 0, org: 1, toolen: 2 }[b.b.k]) || a.d.naam.localeCompare(b.d.naam, 'nl', { numeric: true }));
  const mappen = [['alle', 'Alle'], ['event', ev ? ev.naam : 'Dit event'], ['org', 'Organisatie'], ['toolen', 'Toolen']].filter(([k]) => k === 'alle' || tel(k) > 0 || (k === 'event' && ev));
  return (
    <div className={`fm-dk${strook ? ' strook' : ''}`}>
      <div className="fm-dk-balk">
        <input type="search" value={zoek} onChange={(e) => setZoek(e.target.value)} placeholder="Zoek een doek" aria-label="Zoek een doek" />
        {schrijven && !zonderNieuw && heeftModule('branding') && <button type="button" className="fm-knop klein zwart" onClick={() => setNieuw(true)}>Nieuw doek</button>}
      </div>
      {rijen && (
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <select value={map} onChange={(e) => setMap(e.target.value)} aria-label="Bereik" style={{ flex: 1, minWidth: 0 }}>{mappen.map(([k, n]) => <option key={k} value={k}>{n} · {tel(k)}</option>)}</select>
          {drager && <label className="fm-dk-soorten" style={{ whiteSpace: 'nowrap' }}><input type="checkbox" checked={alleSoorten} onChange={(e) => setAlleSoorten(e.target.checked)} />Andere soorten</label>}
        </div>
      )}
      {!rijen && <div className="fm-dk-filter" role="group" aria-label="Bereik">
        {mappen.map(([k, n]) => <button key={k} type="button" aria-pressed={map === k} className={map === k ? 'aan' : ''} onClick={() => setMap(k)}>{n} · {tel(k)}</button>)}
        {drager && <label className="fm-dk-soorten"><input type="checkbox" checked={alleSoorten} onChange={(e) => setAlleSoorten(e.target.checked)} />Andere soorten</label>}
      </div>}
      {uitleg && <div className="fm-sub">{uitleg}</div>}
      {rijen && (
        <div role="listbox" aria-label="Doeken" style={{ display: 'flex', flexDirection: 'column', gap: 2, maxHeight: 420, overflowY: 'auto' }} onMouseLeave={() => setGroot(null)}>
          {metGeen && <button type="button" role="option" aria-selected={!waarde} disabled={!schrijven} onClick={() => onKies?.(null)} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '5px 6px', border: !waarde ? '2px solid #175CD3' : '1px solid #E4E7EC', background: '#fff', textAlign: 'left', font: 'inherit', cursor: 'pointer' }}><span className="fm-dk-beeld leeg" style={{ width: 52, flex: 'none' }} /><b style={{ fontSize: 13 }}>{geenLabel}</b></button>}
          {lijst.map(({ d, b }) => { const aan = waarde === d.id; const n = telling ? telling(d.id) : null; return (
            <div key={d.id} style={{ display: 'flex', gap: 4, alignItems: 'stretch' }}>
            <button type="button" role="option" aria-selected={aan} disabled={!schrijven} onClick={() => onKies?.(d.id, d)}
              onMouseEnter={(e) => { const r = (e.currentTarget.parentElement || e.currentTarget).getBoundingClientRect(); setGroot({ d, x: r.right + 12, y: r.top }); }} onFocus={(e) => { const r = (e.currentTarget.parentElement || e.currentTarget).getBoundingClientRect(); setGroot({ d, x: r.right + 12, y: r.top }); }} onBlur={() => setGroot(null)}
              draggable={sleep && schrijven} onDragStart={sleep ? (e) => { e.dataTransfer.setData('text/fm-doek', d.id); e.dataTransfer.effectAllowed = 'copy'; } : undefined}
              style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 8, padding: '5px 6px', border: aan ? '2px solid #175CD3' : '1px solid #E4E7EC', background: aan ? '#EFF8FF' : '#fff', textAlign: 'left', font: 'inherit', cursor: 'pointer', minWidth: 0 }}>
              <span style={{ width: 52, flex: 'none' }}><Beeld d={d} /></span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <b style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', fontSize: 13, lineHeight: 1.25, overflow: 'hidden', wordBreak: 'break-word' }}>{d.naam}</b>
                <small style={{ display: 'block', fontSize: 11, color: '#475467', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{[b.naam, d.eigenschappen?.afmeting, isConcept(d) ? 'concept' : null, n != null ? (n ? `${n}× op plan` : null) : null].filter(Boolean).join(' · ')}</small>
              </span>
            </button>
            {schrijven && <button type="button" className="fm-knop klein" aria-label={`Meer voor ${d.naam}`} title="Dupliceren, verwijderen" style={{ width: 30, padding: 0, justifyContent: 'center' }} onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setGroot(null); setMenu({ d, x: r.right, y: r.bottom + 4 }); }}>⋯</button>}
            {isConcept(d) && schrijven && <ConceptBewerkKnop d={d} tekst={<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 13.5 L3.2 10.6 L10.8 3 L13 5.2 L5.4 12.8 Z M9.6 4.2 L11.8 6.4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" /></svg>} label={`${d.naam} bewerken`} afmeting={afmeting} metKopie={false} knopStijl={{ width: 34, padding: 0, justifyContent: 'center' }} />}
            </div>
          ); })}
          {!lijst.length && <div className="fm-sub" style={{ padding: 8 }}>{z ? 'Niets gevonden.' : 'Nog geen doeken.'}</div>}
          {menu && typeof document !== 'undefined' && createPortal(
            <div className="fm" role="menu" onPointerDown={(e) => e.stopPropagation()} style={{ position: 'fixed', left: Math.max(8, menu.x - 200), top: Math.min(menu.y, window.innerHeight - 110), width: 200, zIndex: 4001, background: '#fff', border: '1px solid #D0D5DD', boxShadow: '0 8px 24px rgba(16,24,40,.2)', display: 'flex', flexDirection: 'column' }}>
              <button type="button" role="menuitem" style={{ textAlign: 'left', padding: '10px 12px', border: 0, background: '#fff', font: 'inherit', cursor: 'pointer' }} onClick={async () => { const d = menu.d; setMenu(null); try { const n = await kopieConcept(d); onNieuw?.(n); } catch (x) { window.alert(foutTekst(x)); } }}>Dupliceren</button>
              <button type="button" role="menuitem" style={{ textAlign: 'left', padding: '10px 12px', border: 0, borderTop: '1px solid #E4E7EC', background: '#fff', color: '#B42318', font: 'inherit', cursor: 'pointer' }} onClick={async () => { const d = menu.d; setMenu(null); const n = telling ? telling(d.id) : null; if (!window.confirm(`'${d.naam}' uit de lijst van ontwerpen verwijderen?${n ? ` Het hangt nu op ${n} ${n === 1 ? 'plek' : 'plekken'}: daar blijft het staan tot je het vervangt.` : ''} Terugzetten kan in de bibliotheek.`)) return; try { await verwijderDoek(d); if (waarde === d.id) onKies?.(null); } catch (x) { window.alert(foutTekst(x)); } }}>Verwijderen</button>
            </div>, document.body)}
          {groot && typeof document !== 'undefined' && createPortal(
            <div className="fm" style={{ position: 'fixed', left: Math.min(groot.x, window.innerWidth - 440), top: Math.max(8, Math.min(groot.y - 40, window.innerHeight - 330)), width: 420, zIndex: 4000, background: '#fff', border: '1px solid #D0D5DD', boxShadow: '0 8px 28px rgba(16,24,40,.22)', padding: 10, pointerEvents: 'none' }}>
              <div style={{ height: 240, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#F2F4F7' }}>
                {groot.d.eigenschappen?.beeld ? <img src={publiekeUrl(groot.d.eigenschappen.beeld)} alt="" style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} /> : <span style={{ width: '60%', height: '50%', background: groot.d.eigenschappen?.kleur || '#98A2B3' }} />}
              </div>
              <b style={{ display: 'block', marginTop: 8, fontSize: 14 }}>{groot.d.naam}</b>
              <small style={{ color: '#475467' }}>{[groot.d.eigenschappen?.afmeting, isConcept(groot.d) ? 'concept' : null].filter(Boolean).join(' · ')}</small>
            </div>, document.body)}
        </div>
      )}
      {!rijen && <div className="fm-dk-tegels">
        {metGeen && <button type="button" className={`fm-dk-tegel geen${!waarde ? ' aan' : ''}`} disabled={!schrijven} onClick={() => onKies?.(null)}><span className="fm-dk-beeld leeg" /><b>{geenLabel}</b></button>}
        {lijst.map(({ d, b }) => {
          const n = telling ? telling(d.id) : null;
          return (
            <div key={d.id} style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
              <button type="button" className={`fm-dk-tegel${waarde === d.id ? ' aan' : ''}`} disabled={!schrijven} title={d.naam} onClick={() => onKies?.(d.id, d)}
                draggable={sleep && schrijven} onDragStart={sleep ? (e) => { e.dataTransfer.setData('text/fm-doek', d.id); e.dataTransfer.effectAllowed = 'copy'; } : undefined}>
                <Beeld d={d} />
                <b>{d.naam}</b>
                <small>{[b.naam, d.eigenschappen?.afmeting, isConcept(d) ? 'concept' : null, n != null ? (n ? `${n}× op plan` : 'niet gebruikt') : null].filter(Boolean).join(' · ')}</small>
              </button>
              {isConcept(d) && schrijven && <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 4 }}><ConceptBewerkKnop d={d} tekst="Bewerken" afmeting={afmeting} metKopie knopStijl={{ width: '100%', justifyContent: 'center', padding: '0 4px', fontSize: 12, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} /></div>}
            </div>
          );
        })}
        {!lijst.length && <div className="fm-sub" style={{ gridColumn: '1 / -1', padding: 8 }}>{z ? 'Niets gevonden.' : drager && !alleSoorten ? `Nog geen ${dragerOp(drager).naam.toLowerCase()}. Voeg er een toe of toon andere soorten.` : 'Nog geen doeken.'}</div>}
      </div>}
      {nieuw && <NieuwDoekVenster planId={planId} drager={drager || 'hek'} afmeting={afmeting} onSluit={() => setNieuw(false)} onNieuw={(d) => { setNieuw(false); onNieuw?.(d); onKies?.(d.id, d); }} />}
    </div>
  );
}

// Knop met het gekozen doek; een klik opent de tegels in een venster.
export function DoekKnop({ doeken = [], waarde = null, drager = null, afmeting = null, onKies, planId = null, schrijven = true, titel = 'Doek kiezen', geenLabel = 'Geen doek' }) {
  const [open, setOpen] = useState(false);
  const d = waarde ? doeken.find((x) => x.id === waarde) : null;
  const ev = usePlanEvent(planId); const ik = useIk();
  useEffect(() => {
    if (!open) return undefined;
    const t = (e) => { if (document.querySelector('[data-concept-ontwerper]')) return; if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); } };
    window.addEventListener('keydown', t, true); return () => window.removeEventListener('keydown', t, true);
  }, [open]);
  return (
    <>
      <button type="button" className={`fm-dk-knop${d ? ' gekozen' : ''}`} disabled={!schrijven && !d} aria-haspopup="dialog" onClick={() => schrijven && setOpen(true)}>
        {d ? <Beeld d={d} /> : <span className="fm-dk-beeld leeg" />}
        <span className="tekst"><b>{d ? d.naam : waarde ? 'Onbekend doek' : geenLabel}</b>{d && <small>{[bereikVan(d, ik, ev).naam, d.eigenschappen?.afmeting].filter(Boolean).join(' · ')}</small>}</span>
        {schrijven && <span className="actie">{d ? 'Wijzigen' : 'Kiezen'}</span>}
      </button>
      {d && isConcept(d) && <ConceptBewerkKnop d={d} schrijven={schrijven} afmeting={afmeting} />}
      {open && typeof document !== 'undefined' && createPortal(
        <div className="fm fm-appdialoog-achter" onMouseDown={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
          <div className="fm-appdialoog fm-dk-venster" role="dialog" aria-modal="true" aria-label={titel}>
            <div className="fm-dk-kop"><span className="titel">{titel}</span><span style={{ flex: 1 }} /><button type="button" className="fm-sluit" aria-label="Sluiten" onClick={() => setOpen(false)}><Icoon naam="sluit" maat={14} /></button></div>
            <DoekTegels doeken={doeken} drager={drager} afmeting={afmeting} waarde={waarde} planId={planId} schrijven={schrijven} geenLabel={geenLabel} onKies={(id, x) => { onKies?.(id, x); setOpen(false); }} />
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}

// Knop "Nieuw doek" (in bouwers en panelen): opent het venster; het nieuwe doek gaat naar onNieuw.
export function NieuwDoekKnop({ planId = null, drager = 'hek', afmeting = null, onNieuw, klein = false, tekst = 'Nieuw doek' }) {
  const [open, setOpen] = useState(false);
  if (!heeftModule('branding')) return null;
  return (
    <>
      <button type="button" className={`fm-knop${klein ? ' klein' : ''}`} onClick={() => setOpen(true)}>{tekst}</button>
      {open && <NieuwDoekVenster planId={planId} drager={drager} afmeting={afmeting} onSluit={() => setOpen(false)} onNieuw={(d) => { setOpen(false); onNieuw?.(d); }} />}
    </>
  );
}

// Het venster Nieuw doek. event = { id, naam } om een event op te leggen (Branding-scherm met een event-map open).
export function NieuwDoekVenster({ planId = null, event: evIn = null, drager: dr0 = 'hek', afmeting: af0 = null, onNieuw, onSluit, start = 'opladen' }) {
  const evPlan = usePlanEvent(planId); const ev = evIn || evPlan;
  const ik = useIk(); const admin = ik?.role === 'admin';
  const [bron, setBron] = useState(start === 'concept' ? 'concept' : 'opladen');
  const [drager, setDrager] = useState(dr0);
  const [v, setV] = useState({ naam: '', afmeting: af0 || dragerOp(dr0).afmeting });
  const [bereik, setBereik] = useState(null);
  const [bezig, setBezig] = useState(''); const [fout, setFout] = useState('');
  const dr = dragerOp(drager);
  const kanGl = heeftKoppeling('gridlab');
  // Standaard: dit event als het plan er een heeft; anders de organisatie (enkel beheerders).
  const b = bereik || (ev ? 'event' : 'org');
  useEffect(() => {
    const t = (e) => { if (document.querySelector('[data-concept-ontwerper]')) return; if (e.key === 'Escape') { e.stopPropagation(); onSluit?.(); } };
    window.addEventListener('keydown', t, true); return () => window.removeEventListener('keydown', t, true);
  }, [onSluit]);
  useEffect(() => () => { if (v.url) URL.revokeObjectURL(v.url); }, [v.url]);

  const bestand = async (f) => {
    if (!f) return; setFout(''); setBezig('Voorbeeld maken…');
    try { const vb = await voorbeeldVan(f); setV((o) => ({ ...o, naam: o.naam || f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '), bestand: f, voorbeeld: vb, kleur: vb.kleur, url: URL.createObjectURL(vb.blob) })); }
    catch (e) { setFout(e?.message || 'Dit bestand kan niet gelezen worden.'); }
    setBezig('');
  };
  // GridLab
  const [gl, setGl] = useState(undefined); const [glZoek, setGlZoek] = useState(''); const [keuze, setKeuze] = useState(null); const [canvasId, setCanvasId] = useState(null); const [glBeeld, setGlBeeld] = useState(null);
  useEffect(() => { if (bron !== 'gridlab' || gl !== undefined) return; gridlabOntwerpen().then(setGl).catch((e) => { setGl([]); setFout(foutTekst(e)); }); }, [bron, gl]);
  useEffect(() => {
    if (!keuze) { setGlBeeld(null); return undefined; }
    let weg = false; let url = null; setBezig('Voorbeeld tekenen…');
    tekenGridlab(keuze, canvasId).then((r) => { if (weg) return; url = URL.createObjectURL(r.blob); setGlBeeld({ url, afmeting: r.afmeting }); setBezig(''); }).catch((e) => { if (!weg) { setFout(e?.message || 'Tekenen mislukt.'); setBezig(''); } });
    return () => { weg = true; if (url) URL.revokeObjectURL(url); };
  }, [keuze, canvasId]);

  const magBewaren = (b === 'event' ? !!ev : admin) && (bron === 'concept' ? !!v.naam.trim() : bron === 'opladen' ? !!v.bestand && !!v.naam.trim() : !!keuze && !!glBeeld) && !bezig;
  const [tekenen, setTekenen] = useState(false);
  const bewaar = async () => {
    setFout(''); setBezig('Toevoegen…');
    try {
      const eventId = b === 'event' ? ev?.id || null : null;
      let data;
      if (bron === 'gridlab') {
        data = await gridlabAlsDoek({ ontwerp: keuze, canvasId, drager, eventId, alle: !eventId, naam: v.naam.trim() || null });
      } else {
        const ext = (v.bestand.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
        const origineel = pad(ext); const beeld = pad('jpg');
        const a = await sb().storage.from(BUCKET).upload(origineel, v.bestand, { contentType: v.bestand.type || undefined }); if (a.error) throw a.error;
        const c = await sb().storage.from(BUCKET).upload(beeld, v.voorbeeld.blob, { contentType: 'image/jpeg' }); if (c.error) throw c.error;
        const rij = { naam: v.naam.trim(), categorie: drager === 'vlag' ? 'Vlaggen' : 'Doeken en drukwerk', tekenwijze: 'doek', stijl: {}, actief: true, plan_id: null, event_id: eventId,
          eigenschappen: { kleur: v.kleur, afmeting: v.afmeting || dr.afmeting, beeld, bestand: origineel, bestandsnaam: v.bestand.name, ...(drager !== 'hek' ? { drager } : {}) } };
        const r = await maps().from('bibliotheek').insert(rij).select().single(); if (r.error) throw r.error;
        data = r.data;
        window.dispatchEvent(new CustomEvent(NIEUW_ONTWERP, { detail: data }));
      }
      try { new BroadcastChannel('fm-bibliotheek').postMessage({ t: Date.now() }); } catch {}
      setBezig(''); onNieuw?.(data);
    } catch (e) { setFout(foutTekst(e)); setBezig(''); }
  };

  // Alle GridLab-ontwerpen in één keer overnemen naar het gekozen bereik (enkel beheerders).
  const alles = async () => {
    setFout('');
    try {
      const r = await gridlabAllesOvernemen((n, tot, naam) => setBezig(tot ? `Overnemen ${n} van ${tot}${naam ? ` · ${naam}` : ''}` : ''), { eventId: b === 'event' ? ev?.id || null : null, drager });
      setBezig(''); try { new BroadcastChannel('fm-bibliotheek').postMessage({ t: Date.now() }); } catch {}
      setFout(r.fouten.length ? `${r.nieuw} doeken toegevoegd, ${r.fouten.length} mislukt: ${r.fouten.slice(0, 3).join(' · ')}` : r.nieuw ? `${r.nieuw} doeken toegevoegd. Sluit dit venster en vernieuw de pagina om ze te zien.` : 'Alle ontwerpen stonden er al.');
    } catch (e) { setBezig(''); setFout(foutTekst(e)); }
  };
  const glLijst = (gl || []).filter((o) => !glZoek || `${o.name} ${o.event || ''}`.toLowerCase().includes(glZoek.toLowerCase()));
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div className="fm fm-appdialoog-achter" onMouseDown={(e) => { if (e.target === e.currentTarget) onSluit?.(); }}>
      <div className="fm-appdialoog fm-dk-nieuw" role="dialog" aria-modal="true" aria-label="Nieuw doek">
        <div className="fm-dk-kop"><span className="titel">Nieuw doek</span><span className="fm-sub">{dr.naam} · {v.afmeting || dr.afmeting}</span><span style={{ flex: 1 }} /><button type="button" className="fm-sluit" aria-label="Sluiten" onClick={onSluit}><Icoon naam="sluit" maat={14} /></button></div>
        <div className="fm-segment fm-dk-bron" role="tablist">
          <button type="button" role="tab" aria-selected={bron === 'opladen'} className={bron === 'opladen' ? 'aan' : ''} onClick={() => setBron('opladen')}>Opladen</button>
          <button type="button" role="tab" aria-selected={bron === 'concept'} className={bron === 'concept' ? 'aan' : ''} onClick={() => setBron('concept')}>Concept tekenen</button>
          {kanGl && <button type="button" role="tab" aria-selected={bron === 'gridlab'} className={bron === 'gridlab' ? 'aan' : ''} onClick={() => setBron('gridlab')}>Uit GridLab</button>}
        </div>
        {bron === 'concept' ? (
          <div className="fm-dk-vorm">
            <div className="fm-dk-drop" style={{ cursor: 'default' }}><b>Concept voor de grafische dienst</b><span>Teken pijlen, tekst, vlakken en picto's op de echte maat van het doek, met maatlijnen. De grafische dienst krijgt een PDF op schaal 1:10 met vectoren.</span></div>
            <div className="fm-dk-velden">
              <label className="fm-veld">Naam<input value={v.naam} onChange={(e) => setV({ ...v, naam: e.target.value })} placeholder="bv. Richting parking P1" /></label>
              <div className="fm-dk-twee">
                <label className="fm-veld">Soort<select value={drager} onChange={(e) => { const n = e.target.value; setDrager(n); setV((o) => ({ ...o, afmeting: !o.afmeting || o.afmeting === dragerOp(drager).afmeting ? dragerOp(n).afmeting : o.afmeting })); }}>{DRAGERS.map((x) => <option key={x.id} value={x.id}>{x.naam}</option>)}</select></label>
                <label className="fm-veld">Afmeting<input value={v.afmeting} onChange={(e) => setV({ ...v, afmeting: e.target.value })} placeholder={dr.afmeting} /></label>
              </div>
            </div>
          </div>
        ) : bron === 'opladen' ? (
          <div className="fm-dk-vorm">
            <label className="fm-dk-drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); bestand(e.dataTransfer.files?.[0]); }}>
              {v.url ? <img src={v.url} alt="Voorbeeld" /> : <><b>{bezig || 'Sleep een bestand'}</b><span>of kies een PDF, JPG of PNG</span></>}
              <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf,.pdf" style={{ display: 'none' }} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; bestand(f); }} />
            </label>
            <div className="fm-dk-velden">
              <label className="fm-veld">Naam<input value={v.naam} onChange={(e) => setV({ ...v, naam: e.target.value })} placeholder="bv. Sponsor X · brug" /></label>
              <div className="fm-dk-twee">
                <label className="fm-veld">Soort<select value={drager} onChange={(e) => { const n = e.target.value; setDrager(n); setV((o) => ({ ...o, afmeting: !o.afmeting || o.afmeting === dragerOp(drager).afmeting ? dragerOp(n).afmeting : o.afmeting })); }}>{DRAGERS.map((x) => <option key={x.id} value={x.id}>{x.naam}</option>)}</select></label>
                <label className="fm-veld">Afmeting<input value={v.afmeting} onChange={(e) => setV({ ...v, afmeting: e.target.value })} placeholder={dr.afmeting} /></label>
              </div>
            </div>
          </div>
        ) : (
          <div className="fm-dk-gl">
            <div className="fm-dk-gl-lijst">
              <input type="search" value={glZoek} onChange={(e) => setGlZoek(e.target.value)} placeholder="Zoek in GridLab" aria-label="Zoek in GridLab" />
              {admin && (gl || []).length > 0 && <button type="button" className="fm-knop klein" disabled={!!bezig} title="Elk ontwerp (elk canvas) als doek in het gekozen bereik; wat er al staat, wordt overgeslagen" onClick={alles}>{bezig.startsWith('Overnemen') ? bezig : `Alle ${gl.length} ontwerpen overnemen`}</button>}
              {gl === undefined && <div className="fm-sub">Ontwerpen laden…</div>}
              {gl === null && <div className="fm-melding">De koppeling met GridLab staat niet aan.</div>}
              {glLijst.map((o) => (
                <button key={o.id} type="button" className={keuze?.id === o.id ? 'aan' : ''} onClick={() => { setKeuze(o); setCanvasId(o.canvases?.[0]?.id || null); setV((x) => ({ ...x, naam: o.name })); }}>
                  <b>{o.name}</b><small>{[o.event, afmetingVan(o.canvases?.[0]?.format), `${statusVan(o)} · v${o.version ?? 1}`].filter(Boolean).join(' · ')}</small>
                </button>
              ))}
            </div>
            <div className="fm-dk-gl-beeld">
              {keuze && (keuze.canvases || []).length > 1 && <div className="fm-segment">{keuze.canvases.map((c) => <button key={c.id} type="button" className={canvasId === c.id ? 'aan' : ''} onClick={() => setCanvasId(c.id)}>{c.label || 'Canvas'}</button>)}</div>}
              <div className="fm-dk-drop">{glBeeld ? <img src={glBeeld.url} alt={keuze?.name || ''} /> : <span>{bezig || 'Kies links een ontwerp.'}</span>}</div>
              {keuze && <label className="fm-veld">Soort<select value={drager} onChange={(e) => setDrager(e.target.value)}>{DRAGERS.map((x) => <option key={x.id} value={x.id}>{x.naam}</option>)}</select></label>}
              {keuze && <div className="fm-sub">Het doek volgt GridLab: wijzig je het ontwerp daar, dan wordt het hier vanzelf bijgewerkt.</div>}
            </div>
          </div>
        )}
        <fieldset className="fm-dk-bereik">
          <legend>Waar komt het</legend>
          <label className={b === 'event' ? 'aan' : ''} aria-disabled={!ev}>
            <input type="radio" name="dk-bereik" checked={b === 'event'} disabled={!ev} onChange={() => setBereik('event')} />
            <span><b>{ev ? `Dit event · ${ev.naam}` : 'Dit event'}</b><small>{ev ? 'In alle plannen van dit event' : 'Koppel dit plan aan een event om doeken per event te bewaren.'}</small></span>
          </label>
          <label className={b === 'org' ? 'aan' : ''} aria-disabled={!admin}>
            <input type="radio" name="dk-bereik" checked={b === 'org'} disabled={!admin} onChange={() => setBereik('org')} />
            <span><b>Organisatie</b><small>{admin ? `In alle plannen van ${getOrganisatie()?.naam || 'de organisatie'}` : 'Enkel beheerders zetten iets in de organisatiebibliotheek.'}</small></span>
          </label>
        </fieldset>
        {fout && <div className="fm-melding fout">{fout}</div>}
        <div className="knoppen"><button type="button" className="fm-knop" onClick={onSluit}>Annuleren</button><button type="button" className="fm-knop rood" disabled={!magBewaren} onClick={bron === 'concept' ? () => setTekenen(true) : bewaar}>{bron === 'concept' ? 'Concept tekenen' : bezig === 'Toevoegen…' ? bezig : 'Doek toevoegen'}</button></div>
        {tekenen && <ConceptVenster afmeting={v.afmeting || dr.afmeting} naam={v.naam.trim()} drager={drager} eventId={b === 'event' ? ev?.id || null : null} onSluit={() => setTekenen(false)} onKlaar={(r) => { setTekenen(false); onNieuw?.(r); }} />}
      </div>
    </div>,
    document.body,
  );
}
