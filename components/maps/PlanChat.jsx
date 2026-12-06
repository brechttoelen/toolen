'use client';

// Chat per plan: korte berichten met iedereen die in het plan werkt. Live via Realtime (maps.plan_chat),
// bewaard zodat wie later binnenkomt de laatste berichten ziet. Een bericht kan naar een item verwijzen
// (het gekozen item meesturen): klik erop en de kaart zoomt ernaartoe.
import { useCallback, useEffect, useRef, useState } from 'react';
import { maps } from './db';
import { Icoon } from './iconen';
import { kleurVoor } from './Aanwezigheid';

const tijd = (t) => { const d = new Date(t); const vandaag = new Date().toDateString() === d.toDateString(); return d.toLocaleString('nl-BE', vandaag ? { hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); };
const gelezenSleutel = (planId) => `fm-chat-gelezen-${planId}`;

// chatRef.current = (bericht) => …: Editor geeft nieuwe berichten uit Realtime door.
export default function PlanChat({ planId, mijnId, mijnNaam, anderen = [], chatRef, gekozen = null, naamVan, onToon }) {
  const [open, setOpen] = useState(false); const [lijst, setLijst] = useState([]); const [tekst, setTekst] = useState('');
  const [metItem, setMetItem] = useState(false); const [aan, setAan] = useState(''); const [fout, setFout] = useState(''); const [bezig, setBezig] = useState(false);
  const [gelezen, setGelezen] = useState(() => { try { return Number(localStorage.getItem(gelezenSleutel(planId))) || 0; } catch { return 0; } });
  const lijstRef = useRef(null); const ref = useRef(null);
  const laad = useCallback(async () => {
    const { data, error } = await maps().from('plan_chat').select('id, plan_id, user_id, naam, tekst, item_id, aan, aan_naam, created_at').eq('plan_id', planId).order('created_at', { ascending: false }).limit(100);
    if (error) { setFout('Chat niet beschikbaar.'); return; }
    setLijst((data || []).reverse());
  }, [planId]);
  useEffect(() => { laad(); }, [laad]);
  // Nieuwe berichten uit Realtime (ook die van jezelf, dan staan ze maar één keer in de lijst).
  useEffect(() => {
    if (!chatRef) return undefined;
    chatRef.current = (b) => setLijst((l) => (l.some((x) => x.id === b.id) ? l : [...l, b].slice(-200)));
    return () => { chatRef.current = null; };
  }, [chatRef]);
  const laatste = lijst.length ? new Date(lijst[lijst.length - 1].created_at).getTime() : 0;
  const ongelezen = lijst.filter((b) => b.user_id !== mijnId && new Date(b.created_at).getTime() > gelezen).length;
  useEffect(() => {
    if (!open) return;
    const t = Math.max(laatste, Date.now()); setGelezen(t); try { localStorage.setItem(gelezenSleutel(planId), String(t)); } catch { /* geen opslag */ }
    requestAnimationFrame(() => { if (lijstRef.current) lijstRef.current.scrollTop = lijstRef.current.scrollHeight; });
  }, [open, laatste, planId]);
  useEffect(() => {
    if (!open) return undefined;
    const t = (e) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', t); return () => window.removeEventListener('keydown', t);
  }, [open]);
  const stuur = async () => {
    const t = tekst.trim(); if (!t || bezig) return;
    setBezig(true); setFout('');
    const ont = aan ? mensen.find((m) => m.uid === aan) : null;
    const rij = { plan_id: planId, user_id: mijnId, naam: (mijnNaam || '').slice(0, 120), tekst: t.slice(0, 2000), item_id: metItem && gekozen ? gekozen.id : null, aan: ont ? ont.uid : null, aan_naam: ont ? ont.naam.slice(0, 120) : null };
    const { data, error } = await maps().from('plan_chat').insert(rij).select('id, plan_id, user_id, naam, tekst, item_id, aan, aan_naam, created_at').single();
    setBezig(false);
    if (error) { setFout('Bericht niet verstuurd. Probeer opnieuw.'); return; }
    setTekst(''); setMetItem(false);
    setLijst((l) => (l.some((x) => x.id === data.id) ? l : [...l, data]));
  };
  const weg = async (b) => { const { error } = await maps().from('plan_chat').delete().eq('id', b.id); if (!error) setLijst((l) => l.filter((x) => x.id !== b.id)); };
  const online = new Set(anderen.map((p) => p.uid));
  // Aan wie je kan schrijven: wie nu in het plan zit en wie hier eerder iets schreef (niet jezelf).
  const mensen = []; const gezien = new Set([mijnId]);
  for (const p of anderen) if (p.uid && !gezien.has(p.uid)) { gezien.add(p.uid); mensen.push({ uid: p.uid, naam: p.naam || 'Collega' }); }
  for (const b of [...lijst].reverse()) if (!gezien.has(b.user_id)) { gezien.add(b.user_id); mensen.push({ uid: b.user_id, naam: b.naam || 'Collega' }); }
  return (
    <div className="fm-chat" ref={ref}>
      <button type="button" className={`fm-chat-knop${open ? ' aan' : ''}`} aria-expanded={open} title="Chat met wie in dit plan werkt" onClick={() => setOpen((o) => !o)}>
        <Icoon naam="gesprek" maat={18} />{ongelezen > 0 && <span className="fm-chat-badge">{ongelezen > 9 ? '9+' : ongelezen}</span>}
      </button>
      {open && (
        <div className="fm-chat-paneel" role="dialog" aria-label="Chat">
          <div className="fm-chat-kop"><b>Chat</b><span className="fm-sub">{anderen.length ? `${anderen.length} ${anderen.length === 1 ? 'collega' : "collega's"} nu in het plan` : 'Niemand anders nu in het plan'}</span><button type="button" className="fm-x" aria-label="Sluiten" onClick={() => setOpen(false)}>×</button></div>
          <div className="fm-chat-lijst" ref={lijstRef}>
            {!lijst.length && <div className="fm-sub" style={{ padding: 12 }}>{fout || 'Nog geen berichten. Wat je hier schrijft, ziet iedereen met toegang tot dit plan.'}</div>}
            {lijst.map((b) => {
              const ik = b.user_id === mijnId; const it = b.item_id ? naamVan?.(b.item_id) : null;
              return (
                <div key={b.id} className={`fm-chat-bericht${ik ? ' ik' : ''}${b.aan ? ' prive' : ''}`}>
                  {!ik && <div className="fm-chat-wie" title="Klik om privé te antwoorden" onClick={() => setAan(b.user_id)}><span className="fm-chat-stip" style={{ background: kleurVoor(b.user_id) }} />{b.naam || 'Collega'}{online.has(b.user_id) && <span className="fm-chat-online" title="Nu in het plan" />}</div>}
                  {b.aan && <div className="fm-chat-prive">{ik ? `Privé aan ${b.aan_naam || 'collega'}` : 'Privé aan jou'}</div>}
                  <div className="fm-chat-tekst">{b.tekst}</div>
                  {it && <button type="button" className="fm-chat-item" onClick={() => onToon?.(b.item_id)}>{it}</button>}
                  <div className="fm-chat-tijd">{tijd(b.created_at)}{ik && <button type="button" className="fm-chat-weg" onClick={() => weg(b)}>weghalen</button>}</div>
                </div>
              );
            })}
          </div>
          {fout && lijst.length > 0 && <div className="fm-melding fout" style={{ margin: '0 8px' }}>{fout}</div>}
          <div className="fm-chat-invoer">
            {mensen.length > 0 && <label className="fm-chat-aan">Aan<select value={aan} onChange={(e) => setAan(e.target.value)}><option value="">Iedereen in het plan</option>{mensen.map((m) => <option key={m.uid} value={m.uid}>{m.naam}{online.has(m.uid) ? ' (nu in het plan)' : ''}</option>)}</select></label>}
            {gekozen && <label className="fm-vink" title="Het gekozen item meesturen: wie klikt, ziet het op de kaart"><input type="checkbox" checked={metItem} onChange={(e) => setMetItem(e.target.checked)} />Over {naamVan?.(gekozen.id) || 'het gekozen item'}</label>}
            <div className="fm-chat-rij">
              <textarea rows={2} value={tekst} placeholder={aan ? `Privébericht aan ${mensen.find((m) => m.uid === aan)?.naam || 'collega'}…` : 'Bericht aan iedereen…'} maxLength={2000} onChange={(e) => setTekst(e.target.value)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); stuur(); } }} />
              <button type="button" className="fm-knop zwart" disabled={!tekst.trim() || bezig} onClick={stuur}>Stuur</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
