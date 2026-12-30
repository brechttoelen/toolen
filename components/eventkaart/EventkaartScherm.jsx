'use client';

// Event- en bezoekerskaart van één plan: drukkaarten, wandelwegen, standhouders en de digitale kaarten.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { laadPlanData } from '../maps/planLaden';
import { wieBenIk, magSchrijven, foutTekst } from '../maps/db';
import { AppDialogen, bevestig, vraagTekst } from '../maps/dialoog';
import { hoofdParcours } from '../maps/parcoursrol';
import { planStart } from '../maps/merk';
import { haalKaart, lijstKaarten, maakKaart, bewaarKaart, wisKaart, lijstBezoekers, bewaarBezoekers, lijstPublicaties, haalWegen, maakWegen, bewaarWegen, haalMeldingen, haalEigenIconen, haalExpo, maakExpo, bewaarExpo, lijstStanden, bewaarStand } from './opslag';
import { metStandaard } from './instellingen';
import { passend } from './projectie';
import { iconenKaart, registreerLettertypen } from './motor';
import { bruikbaar, metBogen } from './uitplan';
import Drukkaart from './Drukkaart';
import Wandelwegen from './Wandelwegen';
import Bezoekers from './Bezoekers';
import Standhouders from './Standhouders';
import { drieweg } from './samenvoegen';
import { isVersie, maakAnders, metAnders, volledig } from './versie';
import '../maps/maps.css';
import './eventkaart.css';

const puntenVan = (g) => { const uit = []; const l = (c) => (typeof c[0] === 'number' ? uit.push(c.slice(0, 2)) : c.forEach(l)); if (g?.coordinates) l(g.coordinates); return uit; };
// Bewaart vanzelf, één voor één, telkens de laatste stand. Bij een botsing met een collega stopt het bewaren tot je kiest.
// Elke rij heeft haar eigen wachtrij, zodat wisselen tussen kaarten nooit iets in de verkeerde kaart bewaart.
// Met `haal` en `samen` voegt een botsing zichzelf samen: niemand verliest werk. samen(id, velden) geeft de nieuwe stand aan het scherm.
const drieweg3 = (k, q, basis, mijn, ander) => drieweg(basis, mijn, ander);
export function useBewaren(rij, zetRij, bewaar, { haal = null, samen = null, meng = drieweg3 } = {}) {
  const [status, setStatus] = useState(''); const rijen = useRef(new Map()); const id = rij?.id || null;
  const van = useCallback((k) => { if (!rijen.current.has(k)) rijen.current.set(k, { rij: null, bezig: false, wacht: null, t: null, vast: false }); return rijen.current.get(k); }, []);
  if (rij) { const s = van(rij.id); if (!s.rij || rij.rev > s.rij.rev) s.rij = rij; }
  const doe = useCallback(async (k) => {
    const s = van(k); if (s.bezig || !s.wacht || s.vast || !s.rij) return; const v = s.wacht; s.wacht = null; s.bezig = true; setStatus('Bewaren…');
    try { const n = await bewaar(s.rij, v); s.rij = n; s.pogingen = 0; zetRij(n, s.wacht); setStatus('Bewaard'); }
    catch (e) { s.wacht = { ...v, ...(s.wacht || {}) };
      if (e?.botsing && haal && (s.pogingen = (s.pogingen || 0) + 1) < 6) { const n = await haal(k).catch(() => null); if (n && n.rev !== s.rij.rev) { const oud = s.rij; const w = {}; for (const [q, x] of Object.entries(s.wacht)) w[q] = meng(k, q, oud[q], x, n[q]); s.rij = n; s.wacht = w; samen?.(k, w, n); setStatus('Samengevoegd met een andere wijziging'); s.bezig = false; clearTimeout(s.t); s.t = setTimeout(() => doe(k), 50); return; } }
      if (e?.botsing) { s.vast = true; setStatus('botsing'); } else { setStatus(`Niet bewaard: ${foutTekst(e)}`); clearTimeout(s.t); s.t = setTimeout(() => doe(k), 6000); s.bezig = false; return; } }
    s.bezig = false; if (s.wacht && !s.vast) { clearTimeout(s.t); s.t = setTimeout(() => doe(k), 600); }
  }, [bewaar, zetRij, van, haal, samen, meng]);
  // Een andere rij van dezelfde tabel bewaren dan de geopende, elk in haar eigen wachtrij.
  const zetVoor = useCallback((r, velden) => { const s = van(r.id); if (!s.rij || r.rev > s.rij.rev) s.rij = r; s.wacht = { ...(s.wacht || {}), ...velden }; if (!s.vast) setStatus('Bewaren…'); clearTimeout(s.t); s.t = setTimeout(() => doe(r.id), 700); }, [doe, van]);
  const zet = useCallback((velden) => { const s = id && van(id); if (s?.rij) zetVoor(s.rij, velden); }, [id, van, zetVoor]);
  const alles = useCallback(() => { for (const k of rijen.current.keys()) doe(k); }, [doe]);
  // Alles wegschrijven en wachten tot het klaar is (vóór publiceren of het adres wijzigen).
  const nu = useCallback(async () => { if (!id) return; const s = van(id); for (let i = 0; i < 80 && (s.bezig || s.wacht); i++) { if (s.vast) throw Object.assign(new Error('Een collega heeft dit intussen gewijzigd.'), { botsing: true }); if (!s.bezig) { clearTimeout(s.t); await doe(id); } else await new Promise((ok) => setTimeout(ok, 100)); } if (s.wacht) throw new Error('De laatste wijzigingen zijn nog niet bewaard. Controleer je netwerk.'); return s.rij; }, [id, doe, van]);
  useEffect(() => { const w = (e) => { if ([...rijen.current.values()].some((s) => s.wacht || s.bezig)) { e.preventDefault(); e.returnValue = ''; } }; const weg = () => { if (document.visibilityState === 'hidden') alles(); }; window.addEventListener('beforeunload', w); document.addEventListener('visibilitychange', weg); return () => { window.removeEventListener('beforeunload', w); document.removeEventListener('visibilitychange', weg); alles(); }; }, [alles]);
  return { zet, zetVoor, status, nu, reset: () => { rijen.current.clear(); setStatus(''); } };
}

export default function EventkaartScherm({ planId }) {
  const [d, setD] = useState(null); const [fout, setFout] = useState(''); const [tab, setTab] = useState('druk'); const [rijen, setRijen] = useState([]); const [kies, setKies] = useState(null); const [bezs, setBezs] = useState([]); const [kiesBez, setKiesBez] = useState(null); const [pubs, setPubs] = useState([]); const [wegenRij, setWegenRij] = useState(null); const [meldRij, setMeldRij] = useState(null); const [eigen, setEigen] = useState([]); const [profiel, setProfiel] = useState(null); const [herlaad, setHerlaad] = useState(0); const [expoRij, setExpoRij] = useState(null); const [standen, setStanden] = useState([]); const [standSel, setStandSel] = useState(null); const [infoPlek, setInfoPlek] = useState(null);
  // De rijen zoals ze in de databank staan. Een versie bewaart enkel haar verschil; `kaarten` heeft altijd de volledige instellingen.
  // Wat je wijzigt staat meteen in de rijen, nog voor het bewaard is: zo rekent een versie nooit met een oude hoofdkaart.
  const rijenRef = useRef([]); const zetRijen = useCallback((f) => { rijenRef.current = f(rijenRef.current); setRijen(rijenRef.current); }, []); const kaarten = useMemo(() => volledig(rijen), [rijen]); const bruikbareKaarten = useMemo(() => kaarten.filter((k) => !k.wees), [kaarten]);
  const hoofdVan = useCallback((id) => { const r = rijenRef.current.find((x) => x.id === id); return isVersie(r) ? rijenRef.current.find((x) => x.id === r.instellingen.volgt) || null : null; }, []);
  const laad = useCallback(async () => {
    try { const [p, plan, k, b, x, st, pb, w, m] = await Promise.all([wieBenIk(), laadPlanData(planId), lijstKaarten(planId), lijstBezoekers(planId), haalExpo(planId), lijstStanden(planId), lijstPublicaties(planId), haalWegen(planId), haalMeldingen(planId)]); setPubs(pb); setWegenRij(w); setMeldRij(m); setExpoRij(x); setStanden(st); const ic = await haalEigenIconen(plan.plan.organisatie_id); registreerLettertypen(ic); setProfiel(p); setEigen(ic); zetRijen(() => k); setBezs(b); setKiesBez((x) => (b.some((q) => q.id === x) ? x : b[0]?.id || null)); setKies((x) => (k.some((q) => q.id === x) ? x : (k.find((q) => !isVersie(q)) || k[0])?.id || null)); setD({ ...plan, items: metBogen(plan.items) }); document.title = `Eventkaart · ${plan.plan.naam}`; }
    catch (e) { setFout(foutTekst(e)); }
  }, [planId, zetRijen]);
  useEffect(() => { laad(); const t = new URLSearchParams(window.location.search).get('tab'); if (['druk', 'wegen', 'standen', 'bezoekers'].includes(t)) setTab(t); }, [laad]);
  const naarTab = (t, info = null) => { setInfoPlek(info); setTab(t); const u = new URL(window.location.href); u.searchParams.set('tab', t); window.history.replaceState(null, '', u); };
  const schrijven = magSchrijven(profiel); const kaart = kaarten.find((k) => k.id === kies) || null; const zetKaart = useCallback((n, wacht = null) => zetRijen((l) => l.map((k) => (k.id === n.id ? { ...n, ...(wacht || {}) } : k))), [zetRijen]);
  const iconen = useMemo(() => iconenKaart(eigen), [eigen]); const gegevens = useMemo(() => (d ? { items: d.items, elementen: d.elementenMap, iconen, expo: { inst: expoRij?.instellingen, rijen: standen } } : null), [d, iconen, expoRij?.instellingen, standen]);
  const bez = bezs.find((b) => b.id === kiesBez) || null; const setBez = useCallback((n) => setBezs((l) => l.map((b) => (b.id === n.id ? n : b))), []); const setPub = useCallback((n) => setPubs((l) => [...l.filter((x) => x.kaart_id !== n.kaart_id), n]), []);
  const voegBezToe = (n) => { setBezs((l) => [...l, n]); setKiesBez(n.id); }; const haalBezWeg = (id) => { const l = bezs.filter((b) => b.id !== id); setBezs(l); setPubs((q) => q.filter((x) => x.kaart_id !== id)); setKiesBez(l[0]?.id || null); };
  useEffect(() => { if (d && schrijven && tab === 'wegen' && bez && !wegenRij) maakWegen(planId).then(setWegenRij).catch((e) => setFout(foutTekst(e))); }, [d, schrijven, tab, bez, wegenRij, planId]);
  // De instellingen van de expozone bestaan pas zodra iemand ze nodig heeft.
  useEffect(() => { if (d && schrijven && tab === 'standen' && !expoRij) maakExpo(planId).then(setExpoRij).catch((e) => setFout(foutTekst(e))); }, [d, schrijven, tab, expoRij, planId]);
  const wijzigEigen = (nieuw, weg = null) => setEigen((l) => { const n = new Map(l.map((x) => [x.sleutel, x])); nieuw.forEach((x) => n.set(x.sleutel, x)); if (weg) n.delete(weg); const uit = [...n.values()]; registreerLettertypen(uit); return uit; });
  const nieuw = async (van = null) => {
    const naam = await vraagTekst('Naam van de kaart', van ? `${van.naam} (kopie)` : kaarten.length ? `Kaart ${kaarten.length + 1}` : 'Eventkaart'); if (!naam?.trim()) return;
    try {
      let inst = van?.instellingen; if (!inst) { const hp = hoofdParcours(d.items, d.lagen); const hoofd = hp?.item || null; const punten = (hoofd ? [hoofd] : d.items.filter(bruikbaar)).flatMap((i) => puntenVan(i.geometrie)); const papier = metStandaard({}).papier; const p = passend(punten.length ? punten : [d.plan.midden || [4.35, 50.85]], papier, 0, 0.12); inst = { papier, uitsnede: { centrum: p.centrum, schaal: Math.max(250, p.schaal), hoek: 0 }, parcours: { items: hoofd ? [hoofd.id] : [] }, regels: [] }; }
      const k = await maakKaart(planId, naam.trim().slice(0, 120), inst); zetRijen((l) => [...l, k]); setKies(k.id); naarTab('druk');
    } catch (e) { setFout(foutTekst(e)); }
  };
  // Een versie volgt de hoofdkaart. Vertrek je van een versie, dan neemt de nieuwe haar verschillen over.
  const nieuweVersie = async (van) => {
    const hoofd = van.hoofd || van; const naam = await vraagTekst('Naam van de versie', '', { titel: `Nieuwe versie van ${hoofd.naam}` }); if (!naam?.trim()) return;
    try { const anders = isVersie(rijenRef.current.find((x) => x.id === van.id)) ? rijenRef.current.find((x) => x.id === van.id).instellingen.anders || {} : {}; const k = await maakKaart(planId, naam.trim().slice(0, 120), { volgt: hoofd.id, anders }); zetRijen((l) => [...l, k]); setKies(k.id); naarTab('druk'); } catch (e) { setFout(foutTekst(e)); }
  };
  const losmaken = async () => { if (!kaart?.hoofd || !await bevestig(`"${kaart.naam}" losmaken? Ze blijft zoals ze nu is, maar volgt "${kaart.hoofd.naam}" niet meer.`, { ok: 'Losmaken' })) return; try { const eff = volledig(rijenRef.current).find((x) => x.id === kaart.id); const v = { instellingen: eff.instellingen }; zetKaart({ ...rijenRef.current.find((x) => x.id === kaart.id), ...v }); bewaarK.zet(v); await bewaarK.nu(); setHerlaad((n) => n + 1); } catch (e) { setFout(foutTekst(e)); } };
  // Van een icoon op de drukkaart naar de tekst, foto en uren die bezoekers erbij zien.
  const naarInfo = (i) => { if (i.stand) { setStandSel(i.stand); naarTab('standen'); return; } const b = (bez?.drukkaart_id === kaart.id && bez) || bezs.find((x) => x.drukkaart_id === kaart.id) || bezs[0]; setKiesBez(b.id); naarTab('bezoekers', i); };
  const gebruikt = bezs.filter((b) => b.drukkaart_id === kaart?.id).map((b) => b.naam);
  const versies = kaarten.filter((k) => k.hoofd && k.hoofd.id === kaart?.id); const verwijder = async () => { if (!kaart || !await bevestig(`"${kaart.naam}" verwijderen? Dit kan je niet ongedaan maken.${versies.length ? ` Haar versies blijven bestaan als losse kaarten: ${versies.map((v) => v.naam).join(', ')}.` : ''}${gebruikt.length ? ` Digitale kaarten met deze ondergrond: ${gebruikt.join(', ')}. Wat online staat, blijft staan.` : ''}`, { ok: 'Verwijderen', gevaar: true })) return; try { if (versies.length) { await bewaarK.nu(); for (const v of versies) { const ruw = rijenRef.current.find((x) => x.id === v.id); zetKaart(await bewaarKaart(ruw, { instellingen: v.instellingen })); } } await wisKaart(kaart.id); const over = rijenRef.current.filter((k) => k.id !== kaart.id); zetRijen(() => over); setKies(kaart.hoofd?.id || over[0]?.id || null); } catch (e) { setFout(foutTekst(e)); } };
  const samenRef = useRef(null); const kiesRef = useRef(null); kiesRef.current = kies;
  // Na een botsing: de samengevoegde stand in de rijen, en op het scherm als die kaart (of een versie ervan) open staat.
  const samenK = useCallback((id, w, n) => { zetRijen((l) => l.map((x) => (x.id === id ? { ...n, ...w } : x))); const open = kiesRef.current; const o = rijenRef.current.find((x) => x.id === open); if (o && (open === id ? w.instellingen : o.instellingen?.volgt === id)) samenRef.current?.(open, volledig(rijenRef.current).find((x) => x.id === open).instellingen); }, [zetRijen]);
  const mengK = useCallback((id, q, basis, mijn, ander) => { const h = q === 'instellingen' && mijn?.volgt && basis?.volgt && ander?.volgt ? hoofdVan(id) : null; if (!h) return drieweg(basis, mijn, ander); const vol = (x) => metAnders(h.instellingen, x.anders); return { volgt: h.id, anders: maakAnders(h.instellingen, drieweg(vol(basis), vol(mijn), vol(ander))) }; }, [hoofdVan]);
  const rij = rijen.find((k) => k.id === kies) || null; const bewaarK = useBewaren(rij, zetKaart, bewaarKaart, { haal: haalKaart, samen: samenK, meng: mengK }); const zetK = (velden) => { const r = rijenRef.current.find((x) => x.id === kaart.id); const h = hoofdVan(kaart.id); const v = h && velden.instellingen ? { ...velden, instellingen: { volgt: h.id, anders: maakAnders(h.instellingen, velden.instellingen) } } : velden; zetKaart({ ...r, ...v }); bewaarK.zet(v); }; const bewaarB = useBewaren(bez, setBez, bewaarBezoekers); const bewaarW = useBewaren(wegenRij, setWegenRij, bewaarWegen); const nuB = async () => { await bewaarW.nu(); await bewaarE.nu(); await bewaarS.nu(); return bewaarB.nu(); };
  // Wat je intussen verder typte, blijft staan: van de bewaarde rij nemen we enkel het versienummer over.
  const naBewaren = useCallback((n) => setStanden((l) => l.map((x) => (x.id === n.id ? { ...x, rev: n.rev, updated_at: n.updated_at } : x))), []); const naExpo = useCallback((n) => setExpoRij((x) => (x ? { ...x, rev: n.rev, updated_at: n.updated_at } : n)), []); const bewaarS = useBewaren(standen.find((x) => x.id === standSel) || null, naBewaren, bewaarStand); const bewaarE = useBewaren(expoRij, naExpo, bewaarExpo);
  const botst = async (b) => { b.reset(); setStandSel(null); await laad(); setHerlaad((n) => n + 1); };
  if (fout && !d) return <div className="fm ek-start"><p>{fout}</p><button type="button" className="fm-knop zwart" onClick={() => { setFout(''); laad(); }}>Opnieuw</button></div>;
  if (!d) return <div className="fm ek-start"><p>Kaart laden…</p></div>;
  const b = tab === 'druk' ? bewaarK : tab === 'standen' ? (standSel ? bewaarS : bewaarE) : tab === 'wegen' ? bewaarW : bewaarB; const p = { d, gegevens, iconen, schrijven, orgId: d.plan.organisatie_id, onEigen: wijzigEigen, eigen, planId };
  return (
    <div className="fm ek">
      <AppDialogen />
      <header className="ek-kop">
        <Link className="ek-terug" href={planStart(planId)} aria-label="Terug naar het plan">←</Link><div className="ek-naam"><strong>Eventkaart</strong><small>{d.plan.naam}</small></div>
        <nav className="fm-segment" aria-label="Onderdelen">{[['druk', 'Drukkaart'], ['wegen', 'Wandelwegen'], ['standen', 'Standhouders'], ['bezoekers', 'Digitale kaarten']].map(([id, n]) => <button key={id} type="button" className={tab === id ? 'aan' : ''} aria-pressed={tab === id} onClick={() => naarTab(id)}>{n}</button>)}</nav>
        {tab === 'druk' && kaarten.length > 0 && <select aria-label="Kaart" value={kies || ''} onChange={(e) => setKies(e.target.value)}>{kaarten.map((k) => <option key={k.id} value={k.id}>{k.hoofd ? '\u2003' : ''}{k.naam}</option>)}</select>}
        {tab === 'druk' && schrijven && <button type="button" className="fm-knop" onClick={() => nieuw()}>Nieuwe kaart</button>}{tab === 'druk' && schrijven && kaart && !kaart.wees && <button type="button" className="fm-knop" onClick={() => nieuweVersie(kaart)}>Nieuwe versie</button>}
        {tab === 'wegen' && bezs.length > 1 && <select aria-label="Toon de plekken van" title="Toon de plekken van" value={kiesBez || ''} onChange={(e) => setKiesBez(e.target.value)}>{bezs.map((b) => <option key={b.id} value={b.id}>{b.naam}</option>)}</select>}
        <span className="ek-status" role="status">{b.status === 'botsing' ? <>Een collega heeft dit intussen gewijzigd. <button type="button" className="fm-knop klein" onClick={() => botst(b)}>Nieuwste laden</button></> : b.status || (!schrijven ? 'Alleen lezen' : '')}</span>
      </header>
      {fout && <div className="ek-foutbalk">{fout}<button type="button" className="fm-knop klein" onClick={() => setFout('')}>Sluiten</button></div>}
      {!kaart ? <div className="ek-start"><strong>Nog geen eventkaart bij dit plan</strong><p>Maak eerst een kaart. Ze start met het parcours en een uitsnede die past; daarna kies je zelf wat erop komt.</p>{schrijven && <button type="button" className="fm-knop zwart" onClick={() => nieuw()}>Kaart maken</button>}</div>
        : tab === 'druk' && kaart.wees ? <div className="ek-start"><strong>De hoofdkaart van deze versie bestaat niet meer</strong><p>Een versie bewaart enkel wat anders is dan haar hoofdkaart. Zonder die kaart kan ze niet getekend worden.</p>{schrijven && <button type="button" className="fm-knop" onClick={verwijder}>Versie verwijderen</button>}</div>
        : tab === 'druk' ? <Drukkaart key={`${kaart.id}-${herlaad}`} kaart={kaart} zet={zetK} hoofd={kaart.hoofd || null} versies={versies} onVersie={() => nieuweVersie(kaart)} onKies={setKies} onLos={losmaken} samenRef={samenRef} wegen={wegenRij?.wegen} routes={wegenRij?.routes} onStandWeg={(id, op) => { const x = standen.find((q) => q.id === id); if (!x) return; setStanden((l) => l.map((q) => (q.id === id ? { ...q, op_druk: op } : q))); bewaarS.zetVoor(x, { op_druk: op }); }} onInfo={bezs.length ? naarInfo : null} onKopie={() => nieuw(kaart)} onWis={verwijder} {...p} />
          : tab === 'wegen' ? <Wandelwegen key={herlaad} bezs={bezs} meldRij={meldRij} setMeldRij={setMeldRij} bez={bez} wegenRij={wegenRij} voegToe={voegBezToe} zet={bewaarW.zet} kaarten={bruikbareKaarten} {...p} />
            : tab === 'standen' ? <Standhouders key={herlaad} kaart={kaart.wees ? bruikbareKaarten[0] || kaart : kaart} bez={bezs[0] || null} bezs={bezs} expoRij={expoRij} setExpoRij={setExpoRij} zetExpo={bewaarE.zet} standen={standen} setStanden={setStanden} zetStand={bewaarS.zet} zetStandVoor={bewaarS.zetVoor} wachtStand={bewaarS.nu} sel={standSel} setSel={setStandSel} naarBezoekers={() => naarTab('bezoekers')} {...p} />
            : <Bezoekers key={`${herlaad}-${kiesBez}`} infoPlek={infoPlek} bezs={bezs} bez={bez} setBez={setBez} kiesBez={setKiesBez} voegToe={voegBezToe} haalWeg={haalBezWeg} pubs={pubs} setPub={setPub} wegenRij={wegenRij} meldRij={meldRij} setMeldRij={setMeldRij} expoRij={expoRij} standen={standen} zet={bewaarB.zet} nu={nuB} kaarten={bruikbareKaarten} naarWegen={() => naarTab('wegen')} {...p} />}
    </div>
  );
}
