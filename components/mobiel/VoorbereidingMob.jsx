'use client';

// Voorbereiding op de gsm (in de tab To-do): wat vóór de opbouw geregeld moet zijn, per deadline.
// Alles wat op het web kan: titel, deadline, wie, thema, status, wacht op, info, stappen, bijlagen,
// nieuwe taak en verwijderen. Aanpassen kan wie mag bewerken.
import { useEffect, useMemo, useRef, useState } from 'react';
import { maps, sb, BUCKET, foutTekst, publiekeUrl, magSchrijven } from '../maps/db';
import { bevestig } from '../maps/dialoog';
import { wedstrijd, vanDatum, isoDag } from '../fiche/dagen';
import { Icoon } from '../maps/iconen';
import { VB_STATUS, VB_VELDEN, VB_VAKKEN, vbVak, vbStatus, vbThemas, deadlineVan, overTekst, sindsTekst, linkNaam, LINK_RE, statusPatch } from '../fiche/vbkern';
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

// Wie verantwoordelijk is: de eerste op de taak zelf, de andere in team (rol verantwoordelijk). Zoals op het web.
function verantw(t) {
  const l = [];
  if (t.wie_persoon_id || t.wie_persoon_tekst) l.push({ p: t.wie_persoon_id || null, n: t.wie_persoon_id ? null : t.wie_persoon_tekst, eerste: true });
  teamVan(t).forEach((x, i) => { if (x.rol === 'verantwoordelijk') l.push({ p: x.p || null, n: x.p ? null : x.n, i }); });
  return l;
}
function wieErbij(t, pid) {
  if (!t.wie_persoon_id && !t.wie_persoon_tekst) return { wie_persoon_id: pid, wie_persoon_tekst: null };
  if (verantw(t).some((x) => x.p === pid)) return null;
  return { team: [...teamVan(t), { p: pid, n: null, rol: 'verantwoordelijk', aantal: null }] };
}
function wieWeg(t, x) {
  const lijst = teamVan(t);
  if (!x.eerste) return { team: lijst.filter((_, j) => j !== x.i) };
  const i = lijst.findIndex((y) => y.rol === 'verantwoordelijk');
  if (i < 0) return { wie_persoon_id: null, wie_persoon_tekst: null };
  const vlg = lijst[i];
  return { wie_persoon_id: vlg.p || null, wie_persoon_tekst: vlg.p ? null : vlg.n, team: lijst.filter((_, j) => j !== i) };
}

// Tekstveld dat bewaart bij verlaten (titel, wacht op, stap).
function Bewaar({ waarde, onBewaar, verplicht, ...rest }) {
  const [v, setV] = useState(waarde || '');
  useEffect(() => { setV(waarde || ''); }, [waarde]);
  return <input {...rest} value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
    onBlur={() => { const n = v.trim(); if (verplicht && !n) { setV(waarde || ''); return; } if (n !== (waarde || '')) onBewaar(n || null); }} />;
}

export function VbScherm({ t, f, planId, mag, onTerug, onZet, onWeg }) {
  const rompRef = useScrollGeheugen(t ? `vb-scherm|${t.id}` : null, !!t);
  const [info, setInfo] = useState(t?.info || '');
  const [stap, setStap] = useState('');
  const [laden, setLaden] = useState(false); const [fout, setFout] = useState('');
  const bestandRef = useRef(null);
  useEffect(() => { setInfo(t?.info || ''); }, [t?.id, t?.info]);
  if (!t) return <div className="ed"><header className="ed-balk"><button type="button" className="ed-terug" onClick={onTerug}><Icoon naam="chevronlinks" maat={24} />Terug</button><span className="vul" /></header><main className="ed-romp"><div className="ed-skelet" style={{ height: 220 }} /></main></div>;
  const st = vbStatus(t); const dl = deadlineVan(f, t); const stp = Array.isArray(t.stappen) ? t.stappen : []; const bl = Array.isArray(t.bijlagen) ? t.bijlagen : [];
  const links = info.match(LINK_RE) || []; const wie = wieNamen(t, f);
  const stapToe = () => { const v = stap.trim(); if (!v) return; onZet(t, { stappen: [...stp, { id: nieuwId(), t: v, klaar: false }] }); setStap(''); };
  const metWedstrijd = !!(f && wedstrijd(f.plan));
  const themas = vbThemas(f); const themaOpties = t.soort && !themas.includes(t.soort) ? [...themas, t.soort] : themas;
  const naam = (id) => f?.d.personen.find((p) => p.id === id)?.naam || '?';
  const teamIds = new Set((f?.d.site_rollen || []).map((r) => r.persoon_id));
  const al = new Set(verantw(t).map((x) => x.p).filter(Boolean));
  const kiesbaar = (f?.d.personen || []).filter((p) => !al.has(p.id)).sort((a, b) => a.naam.localeCompare(b.naam, 'nl'));
  const opladen = async (lijst) => {
    if (!lijst?.length) return; setLaden(true); setFout('');
    try {
      const nieuw = [];
      for (const b of lijst) {
        const ext = (b.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '');
        const pad = `${planId}/voorbereiding/${t.id}/${Date.now()}-${nieuwId()}.${ext}`;
        const { error } = await sb().storage.from(BUCKET).upload(pad, b, { contentType: b.type || undefined });
        if (error) throw error;
        nieuw.push({ pad, naam: b.name, grootte: b.size, op: new Date().toISOString() });
      }
      await onZet(t, { bijlagen: [...bl, ...nieuw] });
    } catch (e) { setFout(`Opladen mislukt: ${foutTekst(e)}`); } finally { setLaden(false); if (bestandRef.current) bestandRef.current.value = ''; }
  };
  const bijlageWeg = async (b) => {
    if (!(await bevestig(`Bijlage "${b.naam}" verwijderen?`, { ok: 'Verwijderen', gevaar: true }))) return;
    await onZet(t, { bijlagen: bl.filter((x) => x.pad !== b.pad) }); sb().storage.from(BUCKET).remove([b.pad]);
  };
  const taakWeg = async () => { if (await bevestig(`Taak "${t.titel}" verwijderen?`, { ok: 'Verwijderen', gevaar: true })) onWeg(t); };
  return (
    <div className="ed">
      <header className="ed-balk"><button type="button" className="ed-terug" onClick={onTerug}><Icoon naam="chevronlinks" maat={24} />Terug</button><span className="vul" /></header>
      <main className="ed-romp" ref={rompRef}>
        <div className="ed-datum">Voorbereiding{t.soort ? ` · ${t.soort}` : ''}</div>
        {mag ? <Bewaar className="ed-h1 kl ed-vb-titel" waarde={t.titel} verplicht aria-label="Titel" onBewaar={(v) => onZet(t, { titel: v })} />
          : <h1 className="ed-h1 kl" style={{ overflowWrap: 'anywhere' }}>{t.titel}</h1>}
        {fout && <div className="ed-melding" role="status" onClick={() => setFout('')}>{fout}</div>}
        <section className="ed-kaart dun">
          <dl style={{ margin: 0 }}>
            <div className="ed-kv"><dt>Deadline</dt><dd className={dl?.over != null && dl.over < 0 && st !== 'klaar' ? 'ed-vb-rood' : ''}>
              {mag ? <span className="ed-vb-veld">
                {metWedstrijd
                  ? <input type="date" aria-label="Deadline" value={dl?.d ? isoDag(dl.d) : ''} onChange={(e) => { const x = e.target.value ? vanDatum(f.plan, e.target.value) : null; onZet(t, { deadline_anker: x?.anker || null, deadline_dag: x ? x.dag : null }); }} />
                  : <input type="number" inputMode="numeric" step="1" placeholder="-14" aria-label="Deadline: dagen voor (-) of na (+) de wedstrijd" value={t.deadline_dag ?? ''} onChange={(e) => onZet(t, e.target.value === '' ? { deadline_anker: null, deadline_dag: null } : { deadline_anker: t.deadline_anker || 'start', deadline_dag: Number(e.target.value) || 0 })} />}
                {dl?.d && st !== 'klaar' && <small>{overTekst(dl.over)}</small>}
              </span>
                : dl?.d ? `${korteDatum(dl.d)}${st !== 'klaar' ? ` · ${overTekst(dl.over)}` : ''}` : 'Geen deadline'}
            </dd></div>
            <div className="ed-kv"><dt>Wie</dt><dd>
              {mag ? <span className="ed-vb-wie">
                {verantw(t).map((x) => <span key={x.eerste ? 'e' : x.i} className="ed-vb-chip">{x.p ? naam(x.p) : x.n}<button type="button" aria-label={`${x.p ? naam(x.p) : x.n} weghalen`} onClick={() => onZet(t, wieWeg(t, x))}><Icoon naam="sluit" maat={14} /></button></span>)}
                <span className="ed-vb-plus">
                  <select aria-label="Iemand toevoegen" value="" onChange={(e) => { const p = wieErbij(t, e.target.value); if (p) onZet(t, p); }}>
                    <option value="" disabled>{wie.length ? '+ Iemand' : 'Kies wie'}</option>
                    {kiesbaar.some((p) => teamIds.has(p.id)) && <optgroup label="Team">{kiesbaar.filter((p) => teamIds.has(p.id)).map((p) => <option key={p.id} value={p.id}>{p.naam}</option>)}</optgroup>}
                    <optgroup label={teamIds.size ? 'Anderen' : 'Collega’s'}>{kiesbaar.filter((p) => !teamIds.has(p.id)).map((p) => <option key={p.id} value={p.id}>{p.naam}</option>)}</optgroup>
                  </select>
                  {wie.length ? '+ Iemand' : 'Kies wie'}
                </span>
              </span> : wie.length ? wie.join(', ') : 'Nog niemand'}
            </dd></div>
            <div className="ed-kv"><dt>Thema</dt><dd>
              {mag ? <span className="ed-vb-veld"><select aria-label="Thema" value={t.soort || ''} onChange={(e) => onZet(t, { soort: e.target.value || null })}>
                <option value="">Geen thema</option>{themaOpties.map((x) => <option key={x} value={x}>{x}</option>)}
              </select></span> : t.soort || 'Geen thema'}
            </dd></div>
            {st === 'wacht' && <>
              <div className="ed-kv"><dt>Wacht op</dt><dd>
                {mag ? <span className="ed-vb-veld"><Bewaar list="vb-firmas" waarde={t.wacht_op || ''} placeholder="Firma, dienst of persoon" aria-label="Wacht op" onBewaar={(v) => onZet(t, { wacht_op: v })} />
                  <datalist id="vb-firmas">{(f?.d.leveranciers || []).map((l) => <option key={l.id} value={l.naam} />)}</datalist></span>
                  : `${t.wacht_op || 'Extern'}${t.wacht_sinds ? ` · ${sindsTekst(t.wacht_sinds)}` : ''}`}
              </dd></div>
              {mag && <div className="ed-kv"><dt>Sinds</dt><dd><span className="ed-vb-veld"><input type="date" aria-label="Wacht sinds" value={t.wacht_sinds || ''} onChange={(e) => onZet(t, { wacht_sinds: e.target.value || null })} />{t.wacht_sinds && <small>{sindsTekst(t.wacht_sinds)}</small>}</span></dd></div>}
            </>}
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
              {mag ? <>
                <Bewaar className="ed-vb-staptekst" waarde={x.t} verplicht aria-label="Stap" onBewaar={(v) => onZet(t, { stappen: stp.map((y) => (y.id === x.id ? { ...y, t: v } : y)) })} />
                <button type="button" className="ed-vb-x" aria-label={`Stap ${x.t} verwijderen`} onClick={() => onZet(t, { stappen: stp.filter((y) => y.id !== x.id) })}><Icoon naam="sluit" maat={14} /></button>
              </> : <span className="ed-todo-open" style={{ cursor: 'default' }}><span className="t"><b style={{ fontWeight: 500 }}>{x.t}</b></span></span>}
            </div>
          ))}
          {mag && <div className="ed-vb-stap"><input value={stap} onChange={(e) => setStap(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && stapToe()} placeholder="+ Stap toevoegen" aria-label="Nieuwe stap" />{stap.trim() && <button type="button" className="ed-knop" onClick={stapToe}>Toevoegen</button>}</div>}
          {!mag && !stp.length && <p className="ed-stil" style={{ margin: 0 }}>Geen stappen.</p>}
        </section>
        {(bl.length > 0 || mag) && <>
          <h2 className="ed-h2">Bijlagen{bl.length ? ` · ${bl.length}` : ''}</h2>
          <section className="ed-kaart dun ed-vb-links kol">
            {bl.map((b) => <div key={b.pad} className="ed-vb-bijlage"><a href={publiekeUrl(b.pad)} target="_blank" rel="noreferrer"><Icoon naam="document" maat={16} />{b.naam}</a>{mag && <button type="button" className="ed-vb-x" aria-label={`Bijlage ${b.naam} verwijderen`} onClick={() => bijlageWeg(b)}><Icoon naam="sluit" maat={14} /></button>}</div>)}
            {mag && <><input ref={bestandRef} type="file" multiple hidden onChange={(e) => opladen([...(e.target.files || [])])} />
              <button type="button" className="ed-tekstknop" disabled={laden} onClick={() => bestandRef.current?.click()}><Icoon naam="document" maat={17} />{laden ? 'Opladen…' : 'Bijlage of foto toevoegen'}</button></>}
          </section>
        </>}
        {mag && <button type="button" className="ed-tekstknop ed-vb-rood" onClick={taakWeg}>Taak verwijderen</button>}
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
  const weg = async (t) => {
    const r = await maps().from('taken').delete().eq('id', t.id);
    if (r.error) { setFout(foutTekst(r.error)); return; }
    setLijst((l) => l.filter((x) => x.id !== t.id)); onTerug();
  };
  const ikId = [...mijn][0] || null;
  const nieuw = async () => {
    const r = await maps().from('taken').insert({ plan_id: planId, titel: 'Nieuwe taak', voorbereiding: true, wie_persoon_id: toon === 'mij' ? ikId : null }).select(VB_VELDEN).single();
    if (r.error) { setFout(foutTekst(r.error)); return; }
    setLijst((l) => [...(l || []), r.data]); onSub?.(`vb:${r.data.id}`);
  };
  if (openId) return <VbScherm t={(lijst || []).find((x) => x.id === openId) || null} f={f} planId={planId} mag={mag} onTerug={onTerug} onZet={zet} onWeg={weg} />;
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
        {lijst && !getoond.length && <p className="ed-leeg">{toon === 'mij' ? 'Niets voor jou. Bekijk ook wat er open staat voor het team.' : toon === 'team' ? 'Niets meer open in de voorbereiding.' : 'Nog niets afgevinkt.'}</p>}
        {groepen.map((g) => <div key={g.k}>
          <h2 className={`ed-h2${g.k === 'laat' ? ' ed-vb-rood' : ''}`}>{g.naam} <span className="ed-stil">{g.rijen.length}</span></h2>
          <section className="ed-kaart dun">{g.rijen.map((t) => <VbRij key={t.id} t={t} f={f} mag={mag} onZet={zet} onOpen={(x) => onSub?.(`vb:${x.id}`)} />)}</section>
        </div>)}
      </main>
      {mag && planId && <div className="ed-nieuw"><button type="button" className="veld" onClick={nieuw}><Icoon naam="plus" maat={20} />Nieuwe taak…</button></div>}
    </div>
  );
}
