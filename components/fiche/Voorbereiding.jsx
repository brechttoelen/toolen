'use client';

// Voorbereiding van de planning: wat vóór de opbouw geregeld moet zijn (vergunningen, brieven, bestellingen).
// Zonder dag, met een deadline. Per thema, per persoon van het team, met deelstappen, "wacht op extern" en bijlagen.
//   thema       = taken.soort (lijst in plannen.instellingen.voorbereiding_themas)
//   status      = open (te doen) | bezig | wacht (op extern) | klaar
//   stappen     = [{ id, t, klaar }]
//   wacht_op / wacht_sinds, bijlagen = [{ pad, naam, grootte, op }]
//   herinneringen: plannen.instellingen.voorbereiding_herinneren (mail, zie /api/platform/voorbereiding)
import { useEffect, useMemo, useRef, useState } from 'react';
import { datumVan, wedstrijd } from './dagen';
import { Keuze, Zoek, Seg, StatusKeuze, Bewaarveld, Paneel } from './gedeeld';
import { opId } from './data';
import { wieVan, teamVan, inTeam } from './team';
import { Icoon } from '../maps/iconen';
import { maps, sb, BUCKET, publiekeUrl } from '../maps/db';
import { bevestig } from '../maps/dialoog';

export const VB_STATUS = [['open', 'Te doen'], ['bezig', 'Bezig'], ['wacht', 'Wacht op extern'], ['klaar', 'Klaar']];
export const VB_THEMAS_STD = ['Vergunningen', 'Bestellingen', 'Accreditatie', 'Communicatie', 'Mobiliteit', 'Veiligheid', 'Verzekeringen'];
export const vbThemas = (f) => (Array.isArray(f.plan?.instellingen?.voorbereiding_themas) ? f.plan.instellingen.voorbereiding_themas : VB_THEMAS_STD);
const nieuwId = () => Math.random().toString(36).slice(2, 9);
const DAG = 86400000;
const nul = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const korteDatum = (d) => d.toLocaleDateString('nl-BE', { weekday: 'short', day: 'numeric', month: 'short' });
const linkNaam = (u) => { try { const x = new URL(u); const bestand = decodeURIComponent(x.pathname.split('/').filter(Boolean).pop() || ''); return `${x.hostname.replace(/^www\./, '')}${bestand ? ` · ${bestand}` : ''}`; } catch { return u; } };
const stStatus = (t) => (t.status === 'bevestigd' ? 'bezig' : t.status || 'open');

// Deadline als datum en aantal dagen vanaf vandaag (negatief = te laat).
export function deadlineVan(f, t) {
  if (t.deadline_dag == null || !t.deadline_anker) return null;
  const d = datumVan(f.plan, t.deadline_anker, t.deadline_dag); if (!d) return { d: null, over: null };
  return { d, over: Math.round((nul(d) - nul(new Date())) / DAG) };
}
const overTekst = (o) => (o == null ? '' : o === 0 ? 'vandaag' : o === 1 ? 'morgen' : o > 0 ? `over ${o} dagen` : o === -1 ? '1 dag te laat' : `${-o} dagen te laat`);
const sindsTekst = (s) => { if (!s) return ''; const n = Math.round((nul(new Date()) - nul(s)) / DAG); return n <= 0 ? 'sinds vandaag' : n === 1 ? 'sinds gisteren' : `sinds ${n} dagen`; };

// Verantwoordelijken van een taak als [{ k, naam }] (k = persoon-id of 'n:naam').
function verantw(t, persMap) {
  const l = [];
  if (t.wie_persoon_id) l.push({ k: t.wie_persoon_id, naam: persMap.get(t.wie_persoon_id)?.naam || '?' });
  else if (t.wie_persoon_tekst) l.push({ k: `n:${t.wie_persoon_tekst}`, naam: t.wie_persoon_tekst });
  for (const x of teamVan(t)) if (x.rol === 'verantwoordelijk') l.push(x.p ? { k: x.p, naam: persMap.get(x.p)?.naam || '?' } : { k: `n:${x.n}`, naam: x.n });
  return l;
}

export function useVoorbereiding({ f, actief, onOpen, onNieuw }) {
  const lijst = useMemo(() => (f.d.taken || []).filter((t) => t.voorbereiding), [f.d.taken]);
  const persMap = useMemo(() => opId(f.d.personen || []), [f.d.personen]);
  const themas = vbThemas(f);
  const [zoek, setZoek] = useState('');
  const [groep, setGroep] = useState(() => { try { return localStorage.getItem('pf-vb-groep') || 'deadline'; } catch { return 'deadline'; } });
  useEffect(() => { try { localStorage.setItem('pf-vb-groep', groep); } catch {} }, [groep]);
  const [wie, setWie] = useState(null); // persoon-id | 'ik' | 'niemand' | null
  const [themaWeg, setThemaWeg] = useState(new Set());
  const [enkelWacht, setEnkelWacht] = useState(false);
  const [klaarOpen, setKlaarOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false); const filterRef = useRef(null);
  const [meerOpen, setMeerOpen] = useState(false); const meerRef = useRef(null);
  const [themaPop, setThemaPop] = useState(false); const [overPop, setOverPop] = useState(false);
  useEffect(() => {
    if (!filterOpen && !meerOpen) return undefined;
    const weg = (e) => { if (filterRef.current?.contains(e.target) || meerRef.current?.contains(e.target)) return; setFilterOpen(false); setMeerOpen(false); };
    document.addEventListener('mousedown', weg); return () => document.removeEventListener('mousedown', weg);
  }, [filterOpen, meerOpen]);

  const ikId = useMemo(() => (f.d.personen || []).find((p) => p.user_id && p.user_id === f.profiel?.id)?.id || null, [f.d.personen, f.profiel]);
  const teamIds = useMemo(() => new Set((f.d.site_rollen || []).map((r) => r.persoon_id)), [f.d.site_rollen]);
  const wieOpties = useMemo(() => {
    const ids = new Set([...teamIds]); for (const t of lijst) for (const v of verantw(t, persMap)) if (!String(v.k).startsWith('n:')) ids.add(v.k);
    return [
      ...(ikId ? [{ id: 'ik', naam: 'Mijn taken' }] : []),
      ...[...ids].map((id) => persMap.get(id)).filter(Boolean).sort((a, b) => a.naam.localeCompare(b.naam, 'nl')).map((p) => ({ id: p.id, naam: p.naam, groep: 'Team' })),
      { id: 'niemand', naam: 'Nog niemand toegewezen' },
    ];
  }, [teamIds, lijst, persMap, ikId]);

  const q = zoek.trim().toLowerCase();
  const wieId = wie === 'ik' ? ikId : wie;
  const zichtbaar = lijst.filter((t) => {
    if (q && !`${t.titel} ${t.info || ''} ${t.soort || ''} ${t.wacht_op || ''} ${verantw(t, persMap).map((v) => v.naam).join(' ')}`.toLowerCase().includes(q)) return false;
    if (wie === 'niemand' ? verantw(t, persMap).length > 0 : wieId && !inTeam(t, wieId)) return false;
    if (themaWeg.has(t.soort || '')) return false;
    if (enkelWacht && stStatus(t) !== 'wacht') return false;
    return true;
  });
  const open = zichtbaar.filter((t) => stStatus(t) !== 'klaar'); const klaar = zichtbaar.filter((t) => stStatus(t) === 'klaar');

  // Groepen
  const groepen = (() => {
    if (groep === 'thema') {
      const namen = [...themas, ...new Set(open.map((t) => t.soort).filter((x) => x && !themas.includes(x)))];
      return [...namen.map((n) => ({ k: n, naam: n, rijen: open.filter((t) => t.soort === n) })), { k: '-', naam: 'Zonder thema', rijen: open.filter((t) => !t.soort) }].filter((g) => g.rijen.length);
    }
    if (groep === 'wie') {
      const m = new Map();
      for (const t of open) { const v = verantw(t, persMap); for (const x of v.length ? v : [{ k: '-', naam: 'Nog niemand' }]) { const g = m.get(x.k) || { k: x.k, naam: x.naam, rijen: [] }; g.rijen.push(t); m.set(x.k, g); } }
      return [...m.values()].sort((a, b) => (a.k === '-') - (b.k === '-') || a.naam.localeCompare(b.naam, 'nl'));
    }
    const nu = nul(new Date()); const zondag = (7 - nu.getDay()) % 7; // dagen tot zondag
    const vak = (t) => { const dl = deadlineVan(f, t); if (!dl || dl.over == null) return 'geen'; if (dl.over < 0) return 'laat'; if (dl.over <= zondag) return 'week'; if (dl.over <= zondag + 7) return 'volgend'; return 'later'; };
    const namen = [['laat', 'Te laat'], ['week', 'Deze week'], ['volgend', 'Volgende week'], ['later', 'Later'], ['geen', 'Zonder deadline']];
    return namen.map(([k, naam]) => ({ k, naam, rijen: open.filter((t) => vak(t) === k) })).filter((g) => g.rijen.length);
  })();
  const sorteer = (a, b) => { const da = deadlineVan(f, a)?.over; const db2 = deadlineVan(f, b)?.over; return (da ?? 1e6) - (db2 ?? 1e6) || a.titel.localeCompare(b.titel, 'nl'); };
  groepen.forEach((g) => g.rijen.sort(sorteer)); klaar.sort(sorteer);
  const volg = [...groepen.flatMap((g) => g.rijen.map((t) => t.id)), ...(klaarOpen ? klaar.map((t) => t.id) : [])];

  const w = wedstrijd(f.plan); const tot = w ? Math.round((nul(w.van) - nul(new Date())) / DAG) : null;
  const aftel = tot == null ? '' : tot < 0 ? 'Wedstrijd voorbij' : tot === 0 ? 'Wedstrijd vandaag' : tot < 14 ? `Nog ${tot} dagen` : `Nog ${Math.floor(tot / 7)} weken`;
  const nLaat = lijst.filter((t) => stStatus(t) !== 'klaar' && (deadlineVan(f, t)?.over ?? 0) < 0).length;
  const nFilters = themaWeg.size + (enkelWacht ? 1 : 0);
  const herinneren = !!f.plan?.instellingen?.voorbereiding_herinneren;

  const nieuw = async () => {
    const thema = themas.filter((x) => !themaWeg.has(x)).length === 1 ? themas.find((x) => !themaWeg.has(x)) : null;
    const pid = wieId && wieId !== 'niemand' ? wieId : null;
    const t = await f.voegToe('taken', { titel: 'Nieuwe taak', voorbereiding: true, soort: thema, wie_persoon_id: pid });
    if (t) onNieuw(Array.isArray(t) ? t[0]?.id : t.id);
  };
  const zetStatus = (t, s) => f.wijzig('taken', t.id, { status: s, ...(s === 'wacht' && stStatus(t) !== 'wacht' ? { wacht_sinds: new Date().toISOString().slice(0, 10) } : {}), ...(s !== 'wacht' ? { wacht_sinds: null } : {}) });

  const knoppen = actief ? <>
    <Zoek waarde={zoek} onChange={setZoek} placeholder="Zoek taak, thema of wie" />
    <Keuze waarde={wie} opties={wieOpties} label="Voor wie" leeg="Iedereen" placeholder="Iedereen" klasse="t-veld pf-wiekeuze" style={{ width: 170 }} onChange={(v) => setWie(v || null)} />
    <span className="pf-filterwrap" ref={filterRef}>
      <button className={`t-knop ${nFilters ? 'aan' : ''}`} aria-expanded={filterOpen} onClick={() => setFilterOpen(!filterOpen)}>Filter{nFilters ? ` · ${nFilters}` : ''}</button>
      {filterOpen && <div className="pf-filterpop" role="dialog" aria-label="Filter" style={{ width: 300 }}>
        <span className="t-label">Thema</span>
        <div className="pf-ooglijst">
          {[...themas, ''].map((x) => { const weg = themaWeg.has(x); return (
            <div key={x || '-'} className={weg ? 'weg' : ''}>
              <button type="button" className="oog" aria-pressed={!weg} aria-label={weg ? 'Tonen' : 'Verbergen'} onClick={() => { const n = new Set(themaWeg); if (weg) n.delete(x); else n.add(x); setThemaWeg(n); }}><Icoon naam={weg ? 'oogdicht' : 'oog'} maat={18} /></button>
              <button type="button" className="naam" title="Enkel dit thema" onClick={() => setThemaWeg(new Set([...themas, ''].filter((y) => y !== x)))}><span>{x || 'Zonder thema'}</span></button>
            </div>
          ); })}
        </div>
        <label className="pf-rij" style={{ gap: 8 }}><input type="checkbox" checked={enkelWacht} onChange={() => setEnkelWacht(!enkelWacht)} /> Enkel wat wacht op extern</label>
        {f.schrijven && <button className="t-knop klein" style={{ marginTop: 6 }} onClick={() => { setFilterOpen(false); setThemaPop(true); }}>Thema's instellen…</button>}
      </div>}
    </span>
    <Seg waarde={groep} onChange={setGroep} label="Groeperen" opties={[['deadline', 'Deadline'], ['thema', 'Thema'], ['wie', 'Wie']]} />
    {aftel && <span className="pf-stil pf-klein pf-aftel">{aftel}{nLaat ? <b> · {nLaat} te laat</b> : null}</span>}
    <div className="pf-vul" />
    <span className="pf-levmenu pf-meermenu" ref={meerRef}>
      <button className={`t-knop ${meerOpen ? 'aan' : ''}`} aria-expanded={meerOpen} aria-label="Meer" title="Meer" onClick={() => setMeerOpen(!meerOpen)}>⋯</button>
      {meerOpen && <div className="pf-levpop pf-meerpop" role="menu">
        {f.schrijven && <button role="menuitem" onClick={() => { setMeerOpen(false); setOverPop(true); }}>Overnemen uit een andere editie…</button>}
        {f.schrijven && <button role="menuitem" onClick={() => { setMeerOpen(false); setThemaPop(true); }}>Thema's instellen…</button>}
        {f.schrijven && <button role="menuitem" onClick={async () => { setMeerOpen(false); await f.planWijzig({ instellingen: { ...(f.plan.instellingen || {}), voorbereiding_herinneren: !herinneren } }); f.meld(herinneren ? 'Herinneringen uit.' : 'Herinneringen aan: wie verantwoordelijk is krijgt een mail 3 dagen voor de deadline, en op maandag wat te laat is.'); }}>{herinneren ? 'Herinneringen per mail uitzetten' : 'Herinneringen per mail aanzetten'}</button>}
        <span className="pf-stil pf-klein" style={{ padding: '4px 10px' }}>{lijst.length} taken · {lijst.filter((t) => stStatus(t) !== 'klaar').length} open{herinneren ? ' · herinneringen aan' : ''}</span>
      </div>}
    </span>
    {f.schrijven && <button className="t-knop hoofd" onClick={nieuw}>+ Taak</button>}
  </> : null;

  const rij = (t) => {
    const dl = deadlineVan(f, t); const st = stStatus(t); const stp = Array.isArray(t.stappen) ? t.stappen : []; const nb = Array.isArray(t.bijlagen) ? t.bijlagen.length : 0;
    const wv = wieVan(t, persMap); const wieT = [...wv.ver, ...(wv.mee.length ? [`+${wv.mee.length}`] : [])].join(', ');
    return (
      <tr key={t.id} className={`pf-vbrij ${st === 'klaar' ? 'klaar' : ''}`}>
        <td className="vink"><input type="checkbox" checked={st === 'klaar'} disabled={!f.schrijven} onChange={() => zetStatus(t, st === 'klaar' ? 'open' : 'klaar')} aria-label="Afvinken" /></td>
        <td className="wat">
          <button className="pf-rijknop wat" onClick={() => onOpen(t.id)}>{t.titel}</button>
          <span className="meta">
            {stp.length > 0 && <span className={stp.every((x) => x.klaar) ? 'ok' : ''}><Icoon naam="vink" maat={12} />{stp.filter((x) => x.klaar).length}/{stp.length}</span>}
            {st === 'wacht' && <span className="wacht">Wacht op {t.wacht_op || 'extern'}{t.wacht_sinds ? ` · ${sindsTekst(t.wacht_sinds)}` : ''}</span>}
            {nb > 0 && <span><Icoon naam="document" maat={12} />{nb}</span>}
            {t.info && <span className="info">{t.info.replace(/https?:\/\/[^\s<>"]+/g, linkNaam)}</span>}
          </span>
        </td>
        <td className="thema">{t.soort || <span className="pf-stil">–</span>}</td>
        <td className={`dl ${dl?.over != null && dl.over < 0 && st !== 'klaar' ? 'laat' : dl?.over != null && dl.over <= 3 && st !== 'klaar' ? 'kort' : ''}`}>
          {dl?.d ? <><b>{korteDatum(dl.d)}</b>{st !== 'klaar' && <small>{overTekst(dl.over)}</small>}</> : <span className="pf-stil">Geen deadline</span>}
        </td>
        <td className={wieT ? 'wie' : 'wie pf-let'}>{wieT || 'Niemand'}</td>
        <td className="st"><StatusKeuze waarde={st} opties={VB_STATUS} label={`Status van ${t.titel}`} uit={!f.schrijven} onChange={(v) => zetStatus(t, v)} /></td>
      </tr>
    );
  };

  const inhoud = actief ? <>
    {(q || wie || nFilters > 0) && <div className="pf-chiprij">
      {q && <button className="pf-chip aan" onClick={() => setZoek('')}>“{zoek.trim()}” ✕</button>}
      {wie && <button className="pf-chip aan" onClick={() => setWie(null)}>{wieOpties.find((o) => o.id === wie)?.naam} ✕</button>}
      {themaWeg.size > 0 && <button className="pf-chip aan" onClick={() => setThemaWeg(new Set())}>{themaWeg.size} {themaWeg.size === 1 ? 'thema' : "thema's"} verborgen ✕</button>}
      {enkelWacht && <button className="pf-chip aan" onClick={() => setEnkelWacht(false)}>Wacht op extern ✕</button>}
    </div>}
    <div className="pf-tabvak pf-vbvak"><table className="pf-tabel pf-vbtabel">
      <colgroup><col style={{ width: 40 }} /><col /><col style={{ width: 130 }} /><col style={{ width: 140 }} /><col style={{ width: 150 }} /><col style={{ width: 150 }} /></colgroup>
      <tbody>
        {!lijst.length && <tr><td colSpan={6} className="pf-leeg">Nog geen voorbereidende taken{f.schrijven ? '. Maak er een met + Taak, of neem ze over uit een andere editie (menu ⋯).' : '.'}</td></tr>}
        {lijst.length > 0 && !open.length && !klaar.length && <tr><td colSpan={6} className="pf-leeg">Niets gevonden met deze filter.</td></tr>}
        {groepen.map((g) => [
          <tr key={`g${g.k}`} className={`groep pf-vbgroep ${g.k === 'laat' ? 'laat' : ''}`}><td colSpan={6}><b>{g.naam}</b><span>{g.rijen.length}</span></td></tr>,
          ...g.rijen.map(rij),
        ])}
        {klaar.length > 0 && <tr className="groep pf-vbgroep klaar"><td colSpan={6}><button className="pf-link" onClick={() => setKlaarOpen(!klaarOpen)}><b>Klaar</b><span>{klaar.length}</span><span>{klaarOpen ? 'verbergen' : 'tonen'}</span></button></td></tr>}
        {klaarOpen && klaar.map(rij)}
      </tbody>
    </table></div>
    {themaPop && <ThemaInstel f={f} themas={themas} onSluit={() => setThemaPop(false)} />}
    {overPop && <Overnemen f={f} onSluit={() => setOverPop(false)} />}
  </> : null;

  return { knoppen, inhoud, volg };
}

// Thema's: toevoegen, hernoemen (ook op de taken), volgorde, weg.
function ThemaInstel({ f, themas, onSluit }) {
  const [nieuw, setNieuw] = useState('');
  const zet = (l) => f.planWijzig({ instellingen: { ...(f.plan.instellingen || {}), voorbereiding_themas: l } });
  const aantal = (x) => (f.d.taken || []).filter((t) => t.voorbereiding && t.soort === x).length;
  const hernoem = async (x, n) => {
    n = n.trim(); if (!n || n === x || themas.includes(n)) return;
    await zet(themas.map((y) => (y === x ? n : y)));
    for (const t of (f.d.taken || []).filter((t) => t.voorbereiding && t.soort === x)) await f.wijzig('taken', t.id, { soort: n });
  };
  const weg = async (x) => {
    const n = aantal(x);
    if (n && !(await bevestig(`Thema "${x}" verwijderen? ${n} ${n === 1 ? 'taak blijft' : 'taken blijven'} staan, zonder thema.`, { ok: 'Verwijderen', gevaar: true }))) return;
    await zet(themas.filter((y) => y !== x));
    for (const t of (f.d.taken || []).filter((t) => t.voorbereiding && t.soort === x)) await f.wijzig('taken', t.id, { soort: null });
  };
  const schuif = (i, d) => { const j = i + d; if (j < 0 || j >= themas.length) return; const l = [...themas]; [l[i], l[j]] = [l[j], l[i]]; zet(l); };
  const toe = () => { const n = nieuw.trim(); if (!n || themas.includes(n)) return; zet([...themas, n]); setNieuw(''); };
  return (
    <Paneel naast titel="Thema's" sub="Voorbereiding" onSluit={onSluit} voet={<><span style={{ flex: 1 }} /><button className="t-knop hoofd" onClick={onSluit}>Klaar</button></>}>
      <div className="pf-blok">
        <div className="pf-themalijst">
          {themas.map((x, i) => (
            <div key={x} className="rij">
              <Bewaarveld klasse="t-veld" waarde={x} label={`Thema ${x}`} onBewaar={(v) => hernoem(x, v)} />
              <small>{aantal(x) || ''}</small>
              <button className="t-knop klein stil" disabled={!i} onClick={() => schuif(i, -1)} aria-label="Hoger">↑</button>
              <button className="t-knop klein stil" disabled={i === themas.length - 1} onClick={() => schuif(i, 1)} aria-label="Lager">↓</button>
              <button className="t-knop klein stil" onClick={() => weg(x)} aria-label="Verwijderen">✕</button>
            </div>
          ))}
        </div>
        <div className="pf-rij" style={{ gap: 6, marginTop: 10 }}><input className="t-veld" style={{ flex: 1 }} value={nieuw} onChange={(e) => setNieuw(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && toe()} placeholder="Nieuw thema" aria-label="Nieuw thema" /><button className="t-knop" onClick={toe}>Toevoegen</button></div>
      </div>
    </Paneel>
  );
}

// De voorbereiding van een andere editie of site overnemen. Deadlines blijven relatief (bv. 12 weken voor de start).
function Overnemen({ f, onSluit }) {
  const [st, setSt] = useState({ laden: true, plannen: [], fout: '' });
  const [kies, setKies] = useState(null); const [bezig, setBezig] = useState(false);
  useEffect(() => { (async () => {
    const [p, t] = await Promise.all([
      maps().from('plannen').select('id, naam, editie_naam, wedstrijd_van').is('verwijderd_op', null).neq('id', f.plan.id).order('wedstrijd_van', { ascending: false }),
      maps().from('taken').select('plan_id').eq('voorbereiding', true).neq('plan_id', f.plan.id),
    ]);
    if (p.error || t.error) { setSt({ laden: false, plannen: [], fout: (p.error || t.error).message }); return; }
    const n = new Map(); for (const x of t.data || []) n.set(x.plan_id, (n.get(x.plan_id) || 0) + 1);
    const plannen = (p.data || []).filter((x) => n.get(x.id)).map((x) => ({ ...x, n: n.get(x.id) }));
    setSt({ laden: false, plannen, fout: '' }); if (f.plan.vorig_plan_id && plannen.some((x) => x.id === f.plan.vorig_plan_id)) setKies(f.plan.vorig_plan_id);
  })(); }, [f.plan.id, f.plan.vorig_plan_id]);
  const neem = async () => {
    if (!kies) return; setBezig(true);
    const r = await maps().from('taken').select('*').eq('plan_id', kies).eq('voorbereiding', true);
    if (r.error) { setBezig(false); f.meld(r.error.message); return; }
    const al = new Set((f.d.taken || []).filter((t) => t.voorbereiding).map((t) => t.titel.trim().toLowerCase()));
    const team = new Set((f.d.personen || []).map((p) => p.id));
    const rijen = (r.data || []).filter((t) => !al.has(t.titel.trim().toLowerCase())).map((t) => ({
      titel: t.titel, info: t.info, soort: t.soort, voorbereiding: true, status: 'open', deadline_anker: t.deadline_anker, deadline_dag: t.deadline_dag,
      wie_persoon_id: t.wie_persoon_id && team.has(t.wie_persoon_id) ? t.wie_persoon_id : null, wie_persoon_tekst: t.wie_persoon_id && !team.has(t.wie_persoon_id) ? null : t.wie_persoon_tekst,
      team: teamVan(t).filter((x) => !x.p || team.has(x.p)), wie_tekst: t.wie_tekst,
      stappen: (Array.isArray(t.stappen) ? t.stappen : []).map((x) => ({ ...x, klaar: false })),
    }));
    const nieuweThemas = [...new Set(rijen.map((x) => x.soort).filter((x) => x && !vbThemas(f).includes(x)))];
    if (nieuweThemas.length) await f.planWijzig({ instellingen: { ...(f.plan.instellingen || {}), voorbereiding_themas: [...vbThemas(f), ...nieuweThemas] } });
    if (rijen.length) await f.voegToe('taken', rijen);
    setBezig(false); f.meld(`${rijen.length} ${rijen.length === 1 ? 'taak' : 'taken'} overgenomen${(r.data || []).length > rijen.length ? `; ${(r.data || []).length - rijen.length} stonden er al` : ''}.`); onSluit();
  };
  return (
    <Paneel naast titel="Overnemen" sub="Voorbereiding uit een andere editie of site" onSluit={onSluit}
      voet={<><span style={{ flex: 1 }} /><button className="t-knop" onClick={onSluit}>Annuleren</button><button className="t-knop hoofd" disabled={!kies || bezig} onClick={neem}>{bezig ? 'Overnemen…' : 'Overnemen'}</button></>}>
      <div className="pf-blok">
        <p className="pf-stil pf-klein" style={{ margin: '0 0 10px' }}>Taken, thema's, deelstappen en wie komen mee; alles staat weer op te doen. Deadlines blijven relatief tot de wedstrijd. Taken met dezelfde naam worden overgeslagen.</p>
        {st.laden ? <span className="pf-stil">Laden…</span> : st.fout ? <div className="t-melding let-op">{st.fout}</div> : !st.plannen.length ? <span className="pf-stil">Geen andere site met voorbereidende taken.</span> : (
          <div className="pf-overlijst">{st.plannen.map((p) => (
            <label key={p.id} className={kies === p.id ? 'aan' : ''}><input type="radio" name="vb-over" checked={kies === p.id} onChange={() => setKies(p.id)} />
              <span><b>{p.editie_naam || p.naam}</b><small>{[p.naam !== p.editie_naam ? p.naam : null, p.wedstrijd_van ? new Date(p.wedstrijd_van).toLocaleDateString('nl-BE', { day: 'numeric', month: 'short', year: 'numeric' }) : null, `${p.n} taken`].filter(Boolean).join(' · ')}</small></span>
            </label>
          ))}</div>
        )}
      </div>
    </Paneel>
  );
}

// In het taakpaneel van een voorbereidende taak: status, thema, wacht op, deelstappen en bijlagen.
export function VoorbereidingBlokken({ f, t, w }) {
  const s = f.schrijven; const st = stStatus(t); const stp = Array.isArray(t.stappen) ? t.stappen : []; const bl = Array.isArray(t.bijlagen) ? t.bijlagen : [];
  const themas = vbThemas(f);
  const [nieuweStap, setNieuweStap] = useState(''); const [laden, setLaden] = useState(false); const bestandRef = useRef(null);
  const zetStatus = (v) => w({ status: v, ...(v === 'wacht' && st !== 'wacht' ? { wacht_sinds: new Date().toISOString().slice(0, 10) } : {}), ...(v !== 'wacht' ? { wacht_sinds: null } : {}) });
  const kiesThema = async (v) => { const n = (v || '').trim() || null; if (n && !themas.includes(n)) await f.planWijzig({ instellingen: { ...(f.plan.instellingen || {}), voorbereiding_themas: [...themas, n] } }); w({ soort: n }); };
  const stappen = (l) => w({ stappen: l });
  const stapToe = () => { const v = nieuweStap.trim(); if (!v) return; stappen([...stp, { id: nieuwId(), t: v, klaar: false }]); setNieuweStap(''); };
  const firmas = (f.d.leveranciers || []).map((l) => ({ id: l.naam, naam: l.naam, groep: 'Firma' }));
  const opladen = async (lijst) => {
    if (!lijst?.length) return; setLaden(true);
    try {
      const nieuw = [];
      for (const b of lijst) {
        const ext = (b.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '');
        const pad = `${f.plan.id}/voorbereiding/${t.id}/${Date.now()}-${nieuwId()}.${ext}`;
        const { error } = await sb().storage.from(BUCKET).upload(pad, b, { contentType: b.type || undefined });
        if (error) throw error;
        nieuw.push({ pad, naam: b.name, grootte: b.size, op: new Date().toISOString() });
      }
      await w({ bijlagen: [...bl, ...nieuw] });
    } catch (e) { f.meld(`Opladen mislukt: ${e?.message || e}`); } finally { setLaden(false); if (bestandRef.current) bestandRef.current.value = ''; }
  };
  const url = (pad) => publiekeUrl(pad);
  const bijlageWeg = async (b) => {
    if (!(await bevestig(`Bijlage "${b.naam}" verwijderen?`, { ok: 'Verwijderen', gevaar: true }))) return;
    await w({ bijlagen: bl.filter((x) => x.pad !== b.pad) }); sb().storage.from(BUCKET).remove([b.pad]);
  };
  return <>
    <div className="pf-blok"><b>Info</b><InfoVeld waarde={t.info || ''} uit={!s} onBewaar={(v) => w({ info: v.trim() || null })} /></div>
    <div className="pf-blok">
      <div className="pf-velden">
        <label><span className="t-label">Status</span>
          <select className="t-veld" value={st} disabled={!s} onChange={(e) => zetStatus(e.target.value)} aria-label="Status">{VB_STATUS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label><span className="t-label">Thema</span><Keuze waarde={themas.includes(t.soort) ? t.soort : null} tekst={t.soort || ''} opties={themas.map((x) => ({ id: x, naam: x }))} vrij nieuw="Nieuw thema" uit={!s} label="Thema" leeg="Geen thema" placeholder="Kies of typ" onChange={kiesThema} onVrij={kiesThema} /></label>
      </div>
      {st === 'wacht' && <div className="pf-velden">
        <label><span className="t-label">Wacht op</span><Keuze waarde={null} tekst={t.wacht_op || ''} opties={firmas} vrij uit={!s} label="Wacht op" leeg="Niemand" placeholder="Firma, dienst of persoon" onChange={(v) => w({ wacht_op: v || null })} onVrij={(v) => w({ wacht_op: v.trim() || null })} /></label>
        <label><span className="t-label">Sinds</span><input className="t-veld" type="date" disabled={!s} value={t.wacht_sinds || ''} onChange={(e) => w({ wacht_sinds: e.target.value || null })} /></label>
      </div>}
    </div>
    <div className="pf-blok"><b>Stappen{stp.length ? ` · ${stp.filter((x) => x.klaar).length}/${stp.length}` : ''}</b>
      <div className="pf-stappen">
        {stp.map((x, i) => (
          <div key={x.id} className={`rij ${x.klaar ? 'klaar' : ''}`}>
            <input type="checkbox" checked={!!x.klaar} disabled={!s} onChange={() => stappen(stp.map((y) => (y.id === x.id ? { ...y, klaar: !y.klaar } : y)))} aria-label={`Stap ${x.t}`} />
            <Bewaarveld klasse="t-veld stil" waarde={x.t} uit={!s} label="Stap" onBewaar={(v) => v.trim() && stappen(stp.map((y) => (y.id === x.id ? { ...y, t: v.trim() } : y)))} />
            {s && <button className="t-knop klein stil" disabled={!i} onClick={() => { const l = [...stp]; [l[i - 1], l[i]] = [l[i], l[i - 1]]; stappen(l); }} aria-label="Hoger">↑</button>}
            {s && <button className="t-knop klein stil" onClick={() => stappen(stp.filter((y) => y.id !== x.id))} aria-label="Stap verwijderen">✕</button>}
          </div>
        ))}
        {s && <div className="rij nieuw"><input className="t-veld" value={nieuweStap} onChange={(e) => setNieuweStap(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && stapToe()} placeholder="+ Stap toevoegen, bv. aanvraag indienen" aria-label="Nieuwe stap" />{nieuweStap.trim() && <button className="t-knop klein" onClick={stapToe}>Toevoegen</button>}</div>}
      </div>
    </div>
    <div className="pf-blok">
      <div className="pf-blokkop"><b>Bijlagen{bl.length ? ` · ${bl.length}` : ''}</b>{s && <><input ref={bestandRef} type="file" multiple hidden onChange={(e) => opladen([...(e.target.files || [])])} /><button className="t-knop klein" disabled={laden} onClick={() => bestandRef.current?.click()}>{laden ? 'Opladen…' : '+ Bijlage'}</button></>}</div>
      {bl.length > 0 && <div className="pf-bijlagen">
        {bl.map((b) => (
          <div key={b.pad} className="rij"><Icoon naam="document" maat={14} /><a href={url(b.pad)} target="_blank" rel="noreferrer">{b.naam}</a><small>{b.grootte ? `${Math.max(1, Math.round(b.grootte / 1024))} kB` : ''}</small>{s && <button className="t-knop klein stil" onClick={() => bijlageWeg(b)} aria-label="Bijlage verwijderen">✕</button>}</div>
        ))}
      </div>}
    </div>
  </>;
}

// Info: meteen typen in het vak (groeit mee), bewaart bij verlaten. Links staan eronder kort en klikbaar.
function InfoVeld({ waarde, uit, onBewaar }) {
  const [v, setV] = useState(waarde); const ref = useRef(null);
  useEffect(() => { setV(waarde); }, [waarde]);
  useEffect(() => { const el = ref.current; if (el) { el.style.height = 'auto'; el.style.height = `${Math.min(260, el.scrollHeight + 2)}px`; } }, [v]);
  const links = v.match(/https?:\/\/[^\s<>"]+/g) || [];
  return <>
    <textarea ref={ref} className="t-veld pf-infoveld" value={v} rows={2} placeholder="Notities, afspraken, links…" aria-label="Info" disabled={uit}
      onChange={(e) => setV(e.target.value)} onBlur={() => { if (v !== waarde) onBewaar(v); }} />
    {links.length > 0 && <div className="pf-infolinks">{links.map((u, i) => <a key={i} href={u} target="_blank" rel="noreferrer" title={u} className="pf-infolink"><Icoon naam="document" maat={13} />{linkNaam(u)}</a>)}</div>}
  </>;
}
