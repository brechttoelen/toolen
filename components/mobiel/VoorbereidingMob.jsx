'use client';

// Voorbereiding op de gsm (in de tab To-do): wat vóór de opbouw geregeld moet zijn, per deadline.
// Afvinken, status, info, stappen en bijlagen; aanpassen kan wie mag bewerken.
import { useEffect, useMemo, useState } from 'react';
import { maps, foutTekst, publiekeUrl, magSchrijven } from '../maps/db';
import { Icoon } from '../maps/iconen';
import { VB_STATUS, VB_VELDEN, VB_VAKKEN, vbVak, vbStatus, deadlineVan, overTekst, sindsTekst, linkNaam, LINK_RE, statusPatch } from '../fiche/vbkern';
import { teamVan } from '../fiche/team';
import { useScrollGeheugen } from './geheugen';

const korteDatum = (d) => d.toLocaleDateString('nl-BE', { weekday: 'short', day: 'numeric', month: 'short' });
const nieuwId = () => Math.random().toString(36).slice(2, 9);

export async function laadVoorbereiding(planId) {
  const r = await maps().from('taken').select(VB_VELDEN).eq('plan_id', planId).eq('voorbereiding', true);
  if (r.error) throw r.error;
  return r.data || [];
}
function wieIds(t) { return [t.wie_persoon_id, ...teamVan(t).filter((x) => x.rol === 'verantwoordelijk' && x.p).map((x) => x.p)].filter(Boolean); }
function wieNamen(t, f) {
  const n = (id) => f?.d.personen.find((p) => p.id === id)?.naam;
  return [t.wie_persoon_id ? n(t.wie_persoon_id) : t.wie_persoon_tekst, ...teamVan(t).filter((x) => x.rol === 'verantwoordelijk').map((x) => (x.p ? n(x.p) : x.n))].filter(Boolean);
}

function VbRij({ t, f, mag, onZet, onOpen }) {
  const st = vbStatus(t); const klaar = st === 'klaar'; const dl = deadlineVan(f, t); const stp = Array.isArray(t.stappen) ? t.stappen : [];
  const wie = wieNamen(t, f);
  return (
    <div className={`ed-todo${klaar ? ' klaar' : ''}`}>
      <button type="button" className={`ed-rond${klaar ? ' aan' : ''}`} aria-label={klaar ? 'Terug openzetten' : 'Afvinken'} aria-pressed={klaar} disabled={!mag} onClick={() => onZet(t, statusPatch(t, klaar ? 'open' : 'klaar'))}>{klaar && <Icoon naam="vink" maat={18} />}</button>
      <button type="button" className="ed-todo-open" onClick={() => onOpen(t)} aria-label={`Openen: ${t.titel}`}>
        <span className="t">
          <b>{t.titel}</b>
          {st === 'wacht' && <span className="waar" style={{ color: 'var(--ed-oranje, #C2410C)' }}>Wacht op {t.wacht_op || 'extern'}{t.wacht_sinds ? ` · ${sindsTekst(t.wacht_sinds)}` : ''}</span>}
          <small>{[dl?.d ? `${korteDatum(dl.d)}${!klaar ? ` · ${overTekst(dl.over)}` : ''}` : '', wie.length ? wie.join(', ') : 'nog niemand', stp.length ? `${stp.filter((x) => x.klaar).length}/${stp.length} stappen` : '', t.soort || ''].filter(Boolean).join(' · ')}</small>
        </span>
        {dl?.over != null && dl.over < 0 && !klaar && <span className="ed-vb-laat">te laat</span>}
      </button>
    </div>
  );
}

function VbScherm({ t, f, mag, onTerug, onZet }) {
  const rompRef = useScrollGeheugen(t ? `vb-scherm|${t.id}` : null, !!t);
  const [info, setInfo] = useState(t?.info || '');
  const [stap, setStap] = useState('');
  useEffect(() => { setInfo(t?.info || ''); }, [t?.id, t?.info]);
  if (!t) return <div className="ed"><header className="ed-balk"><button type="button" className="ed-terug" onClick={onTerug}><Icoon naam="chevronlinks" maat={24} />Terug</button><span className="vul" /></header><main className="ed-romp"><div className="ed-skelet" style={{ height: 220 }} /></main></div>;
  const st = vbStatus(t); const dl = deadlineVan(f, t); const stp = Array.isArray(t.stappen) ? t.stappen : []; const bl = Array.isArray(t.bijlagen) ? t.bijlagen : [];
  const links = info.match(LINK_RE) || []; const wie = wieNamen(t, f);
  const stapToe = () => { const v = stap.trim(); if (!v) return; onZet(t, { stappen: [...stp, { id: nieuwId(), t: v, klaar: false }] }); setStap(''); };
  return (
    <div className="ed">
      <header className="ed-balk"><button type="button" className="ed-terug" onClick={onTerug}><Icoon naam="chevronlinks" maat={24} />Terug</button><span className="vul" /></header>
      <main className="ed-romp" ref={rompRef}>
        <div className="ed-datum">Voorbereiding{t.soort ? ` · ${t.soort}` : ''}</div>
        <h1 className="ed-h1 kl" style={{ overflowWrap: 'anywhere' }}>{t.titel}</h1>
        <section className="ed-kaart dun">
          <dl style={{ margin: 0 }}>
            <div className="ed-kv"><dt>Deadline</dt><dd className={dl?.over != null && dl.over < 0 && st !== 'klaar' ? 'ed-vb-rood' : ''}>{dl?.d ? `${korteDatum(dl.d)}${st !== 'klaar' ? ` · ${overTekst(dl.over)}` : ''}` : 'Geen deadline'}</dd></div>
            <div className="ed-kv"><dt>Wie</dt><dd>{wie.length ? wie.join(', ') : 'Nog niemand'}</dd></div>
            {st === 'wacht' && <div className="ed-kv"><dt>Wacht op</dt><dd>{t.wacht_op || 'Extern'}{t.wacht_sinds ? ` · ${sindsTekst(t.wacht_sinds)}` : ''}</dd></div>}
          </dl>
        </section>
        <div className="ed-segment ed-vb-status" role="group" aria-label="Status">
          {VB_STATUS.map(([k, n]) => <button key={k} type="button" className={st === k ? 'aan' : ''} aria-pressed={st === k} disabled={!mag} onClick={() => onZet(t, statusPatch(t, k))}>{k === 'wacht' ? 'Wacht' : n}</button>)}
        </div>
        <h2 className="ed-h2">Info</h2>
        <section className="ed-kaart">
          {mag ? <textarea className="ed-vb-info" value={info} rows={Math.min(8, Math.max(3, info.split('\n').length + 1))} placeholder="Notities, afspraken, links…" onChange={(e) => setInfo(e.target.value)} onBlur={() => { if (info !== (t.info || '')) onZet(t, { info: info.trim() || null }); }} />
            : <p style={{ margin: 0, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{(t.info || 'Geen info.').replace(LINK_RE, linkNaam)}</p>}
          {links.length > 0 && <div className="ed-vb-links">{links.map((u, i) => <a key={i} href={u} target="_blank" rel="noreferrer">{linkNaam(u)}</a>)}</div>}
        </section>
        <h2 className="ed-h2">Stappen{stp.length ? ` · ${stp.filter((x) => x.klaar).length}/${stp.length}` : ''}</h2>
        <section className="ed-kaart dun">
          {stp.map((x) => (
            <div key={x.id} className={`ed-todo${x.klaar ? ' klaar' : ''}`}>
              <button type="button" className={`ed-rond${x.klaar ? ' aan' : ''}`} aria-pressed={!!x.klaar} aria-label={`Stap ${x.t}`} disabled={!mag} onClick={() => onZet(t, { stappen: stp.map((y) => (y.id === x.id ? { ...y, klaar: !y.klaar } : y)) })}>{x.klaar && <Icoon naam="vink" maat={18} />}</button>
              <span className="ed-todo-open" style={{ cursor: 'default' }}><span className="t"><b style={{ fontWeight: 500 }}>{x.t}</b></span></span>
            </div>
          ))}
          {mag && <div className="ed-vb-stap"><input value={stap} onChange={(e) => setStap(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && stapToe()} placeholder="+ Stap toevoegen" aria-label="Nieuwe stap" />{stap.trim() && <button type="button" className="ed-knop" onClick={stapToe}>Toevoegen</button>}</div>}
          {!mag && !stp.length && <p className="ed-stil" style={{ margin: 0 }}>Geen stappen.</p>}
        </section>
        {bl.length > 0 && <>
          <h2 className="ed-h2">Bijlagen</h2>
          <section className="ed-kaart dun ed-vb-links kol">{bl.map((b) => <a key={b.pad} href={publiekeUrl(b.pad)} target="_blank" rel="noreferrer"><Icoon naam="document" maat={16} />{b.naam}</a>)}</section>
        </>}
      </main>
      {mag && <div className="ed-onder">
        {st === 'klaar'
          ? <button type="button" className="ed-knop groen" onClick={() => onZet(t, statusPatch(t, 'open'))}><Icoon naam="vink" maat={20} />Klaar · terug openzetten</button>
          : <button type="button" className="ed-knop oranje" onClick={() => onZet(t, statusPatch(t, 'klaar'))}><Icoon naam="vink" maat={20} />Afvinken</button>}
      </div>}
    </div>
  );
}

// Lijst + detail. sub = 'vb:<id>' opent een taak.
export default function VoorbereidingMob({ planId, f, profiel, sub, onSub, onTerug, segment }) {
  const [lijst, setLijst] = useState(null); const [fout, setFout] = useState('');
  const [toon, setToonSt] = useState(() => { try { return localStorage.getItem('fm-mob-vb-toon') || 'mij'; } catch { return 'mij'; } });
  const setToon = (x) => { setToonSt(x); try { localStorage.setItem('fm-mob-vb-toon', x); } catch { /* */ } };
  const openId = sub?.startsWith('vb:') ? sub.slice(3) : null;
  const rompRef = useScrollGeheugen(planId && !openId ? `vb|${planId}|${toon}` : null, lijst !== null && !openId);
  const mag = magSchrijven(profiel);
  useEffect(() => { if (!planId) return; setLijst(null); laadVoorbereiding(planId).then(setLijst, (e) => { setFout(foutTekst(e)); setLijst([]); }); }, [planId]);
  const mijn = useMemo(() => new Set((f?.d.personen || []).filter((p) => p.user_id && p.user_id === profiel?.id).map((p) => p.id)), [f, profiel]);
  const zet = async (t, patch) => {
    const oud = lijst; setLijst((l) => l.map((x) => (x.id === t.id ? { ...x, ...patch } : x)));
    const r = await maps().from('taken').update(patch).eq('id', t.id);
    if (r.error) { setLijst(oud); setFout(foutTekst(r.error)); }
  };
  if (openId) return <VbScherm t={(lijst || []).find((x) => x.id === openId) || null} f={f} mag={mag} onTerug={onTerug} onZet={zet} />;
  const open = (lijst || []).filter((t) => vbStatus(t) !== 'klaar');
  const voorMij = open.filter((t) => wieIds(t).some((id) => mijn.has(id)));
  const getoond = toon === 'mij' ? voorMij : toon === 'team' ? open : (lijst || []).filter((t) => vbStatus(t) === 'klaar');
  const sorteer = (a, b) => (deadlineVan(f, a)?.over ?? 1e6) - (deadlineVan(f, b)?.over ?? 1e6) || a.titel.localeCompare(b.titel, 'nl');
  const groepen = toon === 'klaar' ? [{ k: 'klaar', naam: 'Klaar', rijen: [...getoond].sort(sorteer) }] : VB_VAKKEN.map(([k, naam]) => ({ k, naam, rijen: getoond.filter((t) => f && vbVak(f, t) === k).sort(sorteer) })).filter((g) => g.rijen.length);
  return (
    <div className="ed">
      <main className="ed-romp" ref={rompRef}>
        {segment}
        <div className="ed-segment" role="group" aria-label="Welke taken">
          {[['mij', `Voor mij · ${voorMij.length}`], ['team', `Alles open · ${open.length}`], ['klaar', 'Klaar']].map(([k, n]) => <button key={k} type="button" className={toon === k ? 'aan' : ''} aria-pressed={toon === k} onClick={() => setToon(k)}>{n}</button>)}
        </div>
        {fout && <div className="ed-melding" role="status" onClick={() => setFout('')}>{fout}</div>}
        {lijst === null && <><div className="ed-skelet" /><div className="ed-skelet" /></>}
        {lijst && !getoond.length && <p className="ed-leeg">{toon === 'mij' ? 'Niets voor jou. Bekijk ook wat er open staat.' : toon === 'team' ? 'Niets meer open in de voorbereiding.' : 'Nog niets afgevinkt.'}</p>}
        {groepen.map((g) => <div key={g.k}>
          <h2 className={`ed-h2${g.k === 'laat' ? ' ed-vb-rood' : ''}`}>{g.naam} <span className="ed-stil">{g.rijen.length}</span></h2>
          <section className="ed-kaart dun">{g.rijen.map((t) => <VbRij key={t.id} t={t} f={f} mag={mag} onZet={zet} onOpen={(x) => onSub?.(`vb:${x.id}`)} />)}</section>
        </div>)}
      </main>
    </div>
  );
}
