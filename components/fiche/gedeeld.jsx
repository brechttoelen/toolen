'use client';

// Kleine bouwstenen van de fiche.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { wedstrijd, datumVan, vanDatum, isoDag, label as dagLabel } from './dagen';

export const STATUS_TAAK = [['open', 'Open'], ['bevestigd', 'Bevestigd'], ['klaar', 'Klaar']];
export const statusKlas = (s) => ({ klaar: 'ok', bevestigd: 'blauw', op_site: 'ok', terug: 'ok', gepakt: 'blauw', gefactureerd: 'ok', afgesloten: 'ok', bevestigd_lev: 'blauw', offerte: 'blauw', betaald: 'ok', goedgekeurd: 'ok', betwist: 'let-op', afgewezen: 'let-op' }[s] || '');

// Status als keuzelijst in een tabel.
export function StatusKeuze({ waarde, opties, onChange, label, uit = false }) {
  return (
    <span className="pf-status">
      <select className={statusKlas(waarde)} value={waarde || ''} onChange={(e) => onChange(e.target.value)} aria-label={label} disabled={uit}>
        {opties.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
      </select>
      <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 3.5l3 3 3-3" stroke="currentColor" strokeWidth="1.5" fill="none" /></svg>
    </span>
  );
}

// Tekstveld dat pas bewaart bij verlaten of Enter (geen schrijfactie per toets).
export function Bewaarveld({ waarde, onBewaar, klasse = 'pf-cel breed', placeholder = '', label, uit = false, type = 'text', style }) {
  const [v, setV] = useState(waarde ?? '');
  const vorige = useRef(waarde ?? '');
  useEffect(() => { setV(waarde ?? ''); vorige.current = waarde ?? ''; }, [waarde]);
  const bewaar = () => { if (String(v) !== String(vorige.current)) { vorige.current = v; onBewaar(v); } };
  return (
    <input className={klasse} type={type} value={v} placeholder={placeholder} aria-label={label} disabled={uit} style={style}
      onChange={(e) => setV(e.target.value)} onBlur={bewaar}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { setV(vorige.current); e.currentTarget.blur(); } }} />
  );
}

export function Bewaartekst({ waarde, onBewaar, placeholder = '', label, uit = false, rijen = 3 }) {
  const [v, setV] = useState(waarde ?? '');
  useEffect(() => { setV(waarde ?? ''); }, [waarde]);
  return <textarea className="t-veld" style={{ width: '100%', boxSizing: 'border-box', minHeight: rijen * 22, padding: 8, resize: 'vertical' }} value={v} placeholder={placeholder} aria-label={label} disabled={uit}
    onChange={(e) => setV(e.target.value)} onBlur={() => { if ((waarde ?? '') !== v) onBewaar(v); }} />;
}

export function Paneel({ titel, sub, onSluit, children, voet, naast = false, knoppen = null }) {
  useEffect(() => { const k = (e) => { if (e.key === 'Escape') onSluit(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onSluit]);
  return (
    <div className={`pf-achter ${naast ? 'naast' : ''}`} onClick={(e) => { if (e.target === e.currentTarget) onSluit(); }}>
      <aside className="pf-paneel" role="dialog" aria-label={titel}>
        <div className="pf-paneelkop">
          <div style={{ flex: 1, minWidth: 0 }}>{sub && <div className="pf-stil pf-klein">{sub}</div>}<h2>{titel}</h2></div>
          {knoppen}
          <button className="pf-sluit" onClick={onSluit} aria-label="Sluiten">✕</button>
        </div>
        <div className="pf-paneelromp">{children}</div>
        {voet && <div className="pf-paneelvoet">{voet}</div>}
      </aside>
    </div>
  );
}

export function Cijfer({ n, tekst, klasse = '' }) {
  return <div className="pf-kaart"><div className="pf-cijfer"><b className={klasse}>{n}</b><span>{tekst}</span></div></div>;
}

export function Zoek({ waarde, onChange, placeholder }) {
  return (
    <label className="pf-zoek">
      <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="5" stroke="#4A5A75" strokeWidth="1.6" fill="none" /><path d="M11 11l3.5 3.5" stroke="#4A5A75" strokeWidth="1.6" /></svg>
      <input value={waarde} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
    </label>
  );
}

export function Seg({ waarde, opties, onChange, label }) {
  return <div className="pf-seg" role="tablist" aria-label={label}>{opties.map(([k, n]) => <button key={k} role="tab" aria-selected={waarde === k} className={waarde === k ? 'aan' : ''} onClick={() => onChange(k)}>{n}</button>)}</div>;
}

export function Chips({ waarde, opties, onChange }) {
  return <div className="pf-chiprij">{opties.map(([k, n]) => <button key={k} className={`pf-chip ${waarde === k ? 'aan' : ''}`} aria-pressed={waarde === k} onClick={() => onChange(k)}>{n}</button>)}</div>;
}

// Eén keuzeveld voor de hele fiche: typen om te zoeken, pijltjes en Enter om te kiezen.
//   opties: [{ id, naam, sub?, groep? }]. Met `vrij` mag je ook iets typen dat niet in de lijst staat (onVrij).
//   Zonder `waarde` en met `tekst` toont het veld die vrije tekst.
export function Keuze({ waarde, opties, onChange, leeg = 'Geen', label, uit = false, placeholder = 'Kies of typ…', vrij = false, tekst = '', onVrij, wisbaar = true, klasse = 't-veld', style, nieuw = '', bevestig = false }) {
  const gekozen = opties.find((o) => o.id === waarde) || null;
  const toon = gekozen ? gekozen.naam : (tekst || '');
  const [q, setQ] = useState(null);          // null = niet aan het typen
  const [open, setOpen] = useState(false);
  const [i, setI] = useState(0);
  const [vak, setVak] = useState(null);
  const ref = useRef(null);
  const zoek = (q || '').trim().toLowerCase();
  const lijst = (zoek ? opties.filter((o) => `${o.naam} ${o.sub || ''} ${o.groep || ''}`.toLowerCase().includes(zoek)) : opties).slice(0, 60);
  const metLeeg = wisbaar && !zoek && (waarde || tekst);
  const plaats = () => { const r = ref.current?.getBoundingClientRect(); if (r) setVak({ left: r.left, top: r.bottom + 4, width: Math.max(r.width, 220), max: Math.max(160, window.innerHeight - r.bottom - 16) }); };
  const doeOpen = () => { if (uit) return; plaats(); setOpen(true); setI(0); };
  const sluit = () => { setOpen(false); setQ(null); };
  useEffect(() => {
    if (!open) return undefined;
    const schuif = (e) => { if (e.target instanceof Element && e.target.closest('.pf-keuzelijst')) return; plaats(); };
    window.addEventListener('scroll', schuif, true); window.addEventListener('resize', plaats);
    return () => { window.removeEventListener('scroll', schuif, true); window.removeEventListener('resize', plaats); };
  }, [open]);
  // Kiezen uit de lijst haalt de focus weg; dat mag de half getypte tekst niet als nieuwe naam bewaren
  // (zo ontstonden leveranciers als "d" en "d&" bij het zoeken naar D&D).
  const kiest = useRef(false);
  const zonderBewaren = () => { kiest.current = true; sluit(); ref.current?.blur(); kiest.current = false; };
  // bevestig: een nieuwe naam ontstaat enkel met Enter of de regel "toevoegen" onderaan, nooit door weg te klikken.
  const nieuweTekst = bevestig && vrij && (q || '').trim() && !opties.some((o) => o.naam.toLowerCase() === (q || '').trim().toLowerCase()) ? q.trim() : '';
  const maakNieuw = () => { const t = nieuweTekst; zonderBewaren(); if (t) onVrij?.(t); };
  const kies = (o) => { zonderBewaren(); if (o) { if (o.id !== waarde) onChange(o.id); } else if (waarde || tekst) { if (waarde) onChange(null); if (vrij && tekst) onVrij?.(''); } };
  const verlaat = () => {
    if (kiest.current) return;
    if (q == null) return sluit();
    const t = q.trim();
    const exact = t && opties.find((o) => o.naam.toLowerCase() === t.toLowerCase());
    sluit();
    if (exact) { if (exact.id !== waarde) onChange(exact.id); } else if (vrij && t !== toon) { if (bevestig && t) return; if (waarde) onChange(null); onVrij?.(t); } else if (!t && (waarde || tekst)) kies(null);
  };
  const toets = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); if (!open) doeOpen(); else setI((x) => Math.min(lijst.length - 1, x + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setI((x) => Math.max(0, x - 1)); }
    else if (e.key === 'Enter') { if (open && lijst[i] && (zoek || !vrij)) { e.preventDefault(); kies(lijst[i]); } else if (nieuweTekst) { e.preventDefault(); maakNieuw(); } else e.currentTarget.blur(); }
    else if (e.key === 'Escape') { if (open) { e.stopPropagation(); sluit(); e.currentTarget.blur(); } }
  };
  let vorigeGroep = null;
  return (
    <span className="pf-keuze" style={style}>
      <input ref={ref} className={klasse} role="combobox" aria-expanded={open} aria-autocomplete="list" aria-label={label} disabled={uit} autoComplete="off"
        value={q ?? toon} placeholder={uit ? '' : (leeg && !vrij ? leeg : placeholder)}
        onFocus={(e) => { e.target.select(); doeOpen(); }} onClick={() => !open && doeOpen()}
        onChange={(e) => { setQ(e.target.value); setI(0); if (!open) doeOpen(); }} onBlur={verlaat} onKeyDown={toets} />
      <svg className="pijl" width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 3.5l3 3 3-3" stroke="currentColor" strokeWidth="1.5" fill="none" /></svg>
      {open && vak && (
        <div className="pf-keuzelijst" role="listbox" style={{ left: vak.left, top: vak.top, width: vak.width, maxHeight: Math.min(320, vak.max) }} onMouseDown={(e) => e.preventDefault()}>
          {metLeeg && <button type="button" className="leeg" onClick={() => kies(null)}>{leeg || 'Leegmaken'}</button>}
          {lijst.map((o, n) => {
            const kop = o.groep && o.groep !== vorigeGroep ? o.groep : null; vorigeGroep = o.groep || null;
            return [
              kop && <div key={`g${kop}`} className="kop">{kop}</div>,
              <button type="button" key={o.id} role="option" aria-selected={o.id === waarde} className={`${n === i ? 'actief' : ''} ${o.id === waarde ? 'gekozen' : ''}`} onMouseEnter={() => setI(n)} onClick={() => kies(o)}>
                <span>{o.naam}</span>{o.sub && <small>{o.sub}</small>}
              </button>,
            ];
          })}
          {/* nieuw (bv. "Nieuwe soort"): een knop om wat je typte als nieuwe keuze toe te voegen. */}
          {nieuw && vrij && zoek && !opties.some((o) => o.naam.toLowerCase() === zoek)
            ? <button type="button" className="nieuw" onClick={() => { const t = q.trim(); zonderBewaren(); if (waarde) onChange(null); onVrij?.(t); }}>+ {nieuw} “{q.trim()}”</button>
            : nieuw && vrij && !zoek ? <div className="niets">Typ een naam om een {nieuw.toLowerCase()} te maken</div> : <>
              {!lijst.length && <div className="niets">{vrij && zoek ? `Enter: “${q.trim()}” als vrije tekst` : 'Niets gevonden'}</div>}
              {vrij && zoek && lijst.length > 0 && !lijst.some((o) => o.naam.toLowerCase() === zoek) && <div className="niets">Tab: “{q.trim()}” als vrije tekst</div>}
            </>}
        </div>
      )}
    </span>
  );
}
// Keuze uit een lijst (personen, leveranciers, items): zelfde veld, met zoeken.
export function Kiezer({ waarde, opties, onChange, placeholder = 'Kies of typ…', leeg = 'Niemand', label, uit = false }) {
  return <Keuze waarde={waarde} opties={opties} onChange={onChange} placeholder={placeholder} leeg={leeg} label={label} uit={uit} style={{ width: '100%' }} />;
}

// Eén dagkiezer voor de hele fiche: een vrije datum (bewaard tegenover de wedstrijddag, zodat ze meeschuift
// naar een volgende editie). Zonder wedstrijddag: het aantal dagen voor (-) of na (+) de wedstrijd.
// min: vroegste kiesbare dag ({ anker, dag }), bv. de dag na de eerste dag van een periode.
export function DagKiezer({ plan, anker, dag, onChange, label = 'Dag', uit = false, leeg = false, metLabel = true, style, min = null }) {
  const heeft = dag != null && dag !== '';
  if (wedstrijd(plan)) {
    const d = heeft ? datumVan(plan, anker, dag) : null;
    return (
      <span className="pf-dag" style={style}>
        <input className="t-veld" type="date" value={d ? isoDag(d) : ''} disabled={uit} aria-label={label} min={min ? isoDag(datumVan(plan, min.anker, min.dag)) : undefined}
          onChange={(e) => { if (e.target.value && min && e.target.value < isoDag(datumVan(plan, min.anker, min.dag))) return; if (e.target.value) onChange(vanDatum(plan, e.target.value)); else if (leeg) onChange(null); }} />
      </span>
    );
  }
  return (
    <span className="pf-dag" style={style}>
      <input className="t-veld" type="number" step="1" value={heeft ? (anker === 'einde' ? dag : dag) : ''} disabled={uit} aria-label={`${label}: dagen voor (-) of na (+) de wedstrijd`} placeholder="-2"
        onChange={(e) => { if (e.target.value === '') { if (leeg) onChange(null); return; } onChange({ anker: anker === 'einde' ? 'einde' : 'start', dag: Number(e.target.value) || 0 }); }} />
      {metLabel && <span className="lab">{heeft ? dagLabel(plan, anker, dag) : 'dagen tegenover de wedstrijd'}</span>}
    </span>
  );
}

// Notities van één tab, onderaan die tab.
export function TabNotities({ f, tab }) {
  const lijst = (f.d.notities || []).filter((n) => n.tab === tab);
  const [tekst, setTekst] = useState('');
  if (!lijst.length && !f.schrijven) return null;
  const toe = async () => { const t = tekst.trim(); if (!t) return; await f.voegToe('notities', { tekst: t, tab, auteur_naam: f.profiel?.display_name || null }); setTekst(''); };
  return (
    <section className="pf-kaart">
      <div className="pf-kaartkop"><h2>Notities bij deze tab</h2></div>
      {lijst.map((n) => (
        <div key={n.id} className={`pf-rij pf-not ${n.klaar ? 'klaar' : ''}`} style={{ alignItems: 'flex-start', flexWrap: 'nowrap' }}>
          <input type="checkbox" checked={n.klaar} disabled={!f.schrijven} onChange={() => f.wijzig('notities', n.id, { klaar: !n.klaar, klaar_op: n.klaar ? null : new Date().toISOString() })} aria-label="Afvinken" style={{ marginTop: 3 }} />
          <span style={{ flex: 1 }}><span className="tekst" style={{ whiteSpace: 'pre-wrap' }}>{n.tekst}</span><small className="pf-stil pf-klein" style={{ display: 'block' }}>{[n.auteur_naam, new Date(n.created_at).toLocaleDateString('nl-BE')].filter(Boolean).join(' · ')}</small></span>
        </div>
      ))}
      {f.schrijven && <div className="pf-rij"><input className="t-veld" style={{ flex: 1 }} value={tekst} placeholder="Notitie toevoegen" onChange={(e) => setTekst(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && toe()} aria-label="Nieuwe notitie" /><button className="t-knop" onClick={toe}>Toevoegen</button></div>}
    </section>
  );
}

// Het scherm vult de rest van het venster; de tabel scrolt binnenin (planning, leveranciers).
export function useVolHoogte(ref, aan = true) {
  const [h, setH] = useState(null);
  useLayoutEffect(() => {
    if (!aan) return undefined;
    const meet = () => { if (ref.current) setH(Math.max(360, window.innerHeight - ref.current.getBoundingClientRect().top)); };
    meet(); window.addEventListener('resize', meet); return () => window.removeEventListener('resize', meet);
  }, [aan, ref]);
  return aan ? h : null;
}

// Knop met een klein paneel eronder (Filter, + Leverancier …); sluit bij klikken ernaast of Escape.
export function KnopPaneel({ label, aan = false, hoofd = false, rechts = false, breed = 300, children }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const weg = (e) => { if (ref.current && !ref.current.contains(e.target) && !e.target.closest?.('.pf-keuzelijst')) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', weg); window.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', weg); window.removeEventListener('keydown', esc); };
  }, [open]);
  return (
    <span className="pf-filterwrap" ref={ref}>
      <button className={`t-knop ${hoofd ? 'hoofd' : ''} ${aan ? 'aan' : ''}`} aria-expanded={open} onClick={() => setOpen(!open)}>{label}</button>
      {open && <div className="pf-filterpop" role="dialog" aria-label={typeof label === 'string' ? label : undefined} style={{ width: breed, ...(rechts ? { left: 'auto', right: 0 } : {}) }}>{typeof children === 'function' ? children(() => setOpen(false)) : children}</div>}
    </span>
  );
}


// Kleuren voor de soorten in de planning: goed van elkaar te onderscheiden, ook als streep.
export const SOORT_KLEUREN = [['#378ADD', 'Blauw'], ['#185FA5', 'Donkerblauw'], ['#22A3C0', 'Cyaan'], ['#1D9E75', 'Teal'], ['#639922', 'Groen'], ['#2F6B2A', 'Donkergroen'], ['#C9A700', 'Geel'], ['#BA7517', 'Oker'], ['#E8862A', 'Oranje'], ['#D85A30', 'Koraal'], ['#E24B4A', 'Rood'], ['#A32D2D', 'Bordeaux'], ['#D4537E', 'Roze'], ['#B04BC9', 'Magenta'], ['#7F77DD', 'Paars'], ['#4B3FA8', 'Indigo'], ['#8A6A4B', 'Bruin'], ['#888780', 'Grijs'], ['#3D4451', 'Antraciet']];
// Kleur per soort, compact: één bolletje per soort; klik erop om de stalen te tonen.
export function SoortKleuren({ soorten, kleur, onKies, uit = false }) {
  const [open, setOpen] = useState(null);
  return (
    <div className="pf-soortkleuren">
      {soorten.map((x) => {
        const k = kleur(x);
        return <div key={x}>
          <button type="button" className="pf-soortkleur-rij" disabled={uit} aria-expanded={open === x} onClick={() => setOpen(open === x ? null : x)}>
            <span className={`pf-soortkleur-bol ${k ? '' : 'geen'}`} style={k ? { background: k } : undefined} />
            <span>{x}</span>
            <span className="pf-stil pf-klein">{k ? (SOORT_KLEUREN.find(([c]) => c.toLowerCase() === String(k).toLowerCase())?.[1] || 'eigen kleur') : 'geen'}</span>
          </button>
          {open === x && <KleurStalen waarde={k} uit={uit} label={`Kleur voor ${x}`} onKies={(c, blijf) => { onKies(x, c); if (!blijf) setOpen(null); }} />}
        </div>;
      })}
    </div>
  );
}
// Iconen per soort (lijnstijl, 24 px raster). De naam wordt bewaard bij de soort.
export const SOORT_ICONEN = {
  vrachtwagen: 'M3 7h10v9H3z M13 10h4l3 3v3h-7z M7 18.5a1.5 1.5 0 1 0 0-3a1.5 1.5 0 0 0 0 3z M17 18.5a1.5 1.5 0 1 0 0-3a1.5 1.5 0 0 0 0 3z',
  camera: 'M4 8h3l1.5-2h7L17 8h3v10H4z M12 16a3 3 0 1 0 0-6a3 3 0 0 0 0 6z',
  hek: 'M4 6v13 M9 6v13 M15 6v13 M20 6v13 M3 9h18 M3 16h18',
  vlag: 'M5 21V4 M5 5h12l-2.5 3.5L17 12H5',
  info: 'M12 21a9 9 0 1 0 0-18a9 9 0 0 0 0 18z M12 11v6 M12 7.5v.5',
  moersleutel: 'M14.5 6.5a4 4 0 0 0 5 5L11 20a2.1 2.1 0 0 1-3-3l8.5-8.5z M17 4l-2.5 2.5',
  steiger: 'M5 21V3 M19 21V3 M5 7h14 M5 13h14 M5 19h14 M5 13l14-6 M5 19l14-6',
  tent: 'M3 19L12 5l9 14z M12 5v14 M9 19l3-5l3 5',
  bliksem: 'M13 3L5 13h6l-1 8l8-10h-6z',
  fiets: 'M6 19a3.5 3.5 0 1 0 0-7a3.5 3.5 0 0 0 0 7z M18 19a3.5 3.5 0 1 0 0-7a3.5 3.5 0 0 0 0 7z M6 15.5l4-7h5l3 7 M10 8.5l2.5 7 M9 6h3',
  kegel: 'M10 4h4l4 14H6z M8.3 10h7.4 M7 14.5h10 M4 20h16',
  mensen: 'M9 11a3 3 0 1 0 0-6a3 3 0 0 0 0 6z M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6 M17 11a2.5 2.5 0 1 0 0-5 M17 14c2.5 0 4.5 2 4.5 5',
  vink: 'M4 12.5l5 5L20 6.5',
  klok: 'M12 21a9 9 0 1 0 0-18a9 9 0 0 0 0 18z M12 7v5l3.5 2',
};
export function SoortIcoon({ naam, kleur, maat = 16 }) {
  const d = SOORT_ICONEN[naam]; if (!d) return null;
  return <svg className="pf-soorticoon" width={maat} height={maat} viewBox="0 0 24 24" fill="none" stroke={kleur || 'currentColor'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
}
// Pop-up: per soort kleur, weergave (streepje, volle rij of beide), icoon, tonen of verbergen, volgorde en naam.
export function SoortInstel({ soorten, inst, vol, verborgen, vast = [], uit = false, sub = '', onKleur, onZet, onVerberg, onVolgorde, onHernoem, onSluit }) {
  useEffect(() => { const k = (e) => { if (e.key === 'Escape') onSluit(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onSluit]);
  const [open, setOpen] = useState(null);
  return (
    <div className="pf-pop-achter" onClick={(e) => { if (e.target === e.currentTarget) onSluit(); }}>
      <div className="pf-pop" role="dialog" aria-label="Soorten instellen">
        <div className="pf-popkop"><div style={{ flex: 1 }}><h2>Soorten instellen</h2><div className="pf-stil pf-klein">Kleur, weergave, icoon, volgorde en naam. {sub}</div></div><button className="pf-sluit" onClick={onSluit} aria-label="Sluiten">✕</button></div>
        <div className="pf-poplijf">
          {soorten.map((x, n) => { const e = inst(x); const k = e.kleur || null; const v = vol(x); const weg = verborgen.has(x); const isVast = vast.includes(x); return (
            <div key={x} className={`pf-soortinstel ${weg ? 'weg' : ''}`}>
              <div className="kop">
                <span className="volg"><button type="button" disabled={uit || n === 0} onClick={() => onVolgorde(x, -1)} aria-label={`${x} hoger`} title="Hoger">▲</button><button type="button" disabled={uit || n === soorten.length - 1} onClick={() => onVolgorde(x, 1)} aria-label={`${x} lager`} title="Lager">▼</button></span>
                <div className="voorbeeld" style={k ? { background: v ? `color-mix(in srgb, ${k} 16%, #fff)` : undefined, boxShadow: v === true ? undefined : `inset 5px 0 0 ${k}` } : undefined}>
                  <SoortIcoon naam={e.icoon} kleur={k || undefined} />
                  {isVast || uit ? <b>{x}</b> : <Bewaarveld klasse="naam" waarde={x} label={`Naam van de soort ${x}`} onBewaar={(nw) => nw.trim() && nw.trim() !== x && onHernoem(x, nw.trim())} />}
                </div>
                <button type="button" className={`oog ${weg ? 'uit' : ''}`} aria-pressed={!weg} onClick={() => onVerberg(x)} title={weg ? 'Verborgen in de planning op dit toestel: klik om te tonen' : 'Zichtbaar in de planning: klik om te verbergen'}>{weg ? 'Verborgen' : 'Zichtbaar'}</button>
                <button type="button" className="t-knop klein" aria-expanded={open === x} onClick={() => setOpen(open === x ? null : x)}>{open === x ? 'Sluiten' : 'Aanpassen'}</button>
              </div>
              {open === x && <div className="detail">
                <span className="t-label">Kleur</span><KleurStalen waarde={k} uit={uit} label={`Kleur voor ${x}`} onKies={(c) => onKleur(x, c, v)} />
                <span className="t-label">Weergave</span>
                <span className="pf-segment" role="radiogroup" aria-label={`Weergave voor ${x}`}>
                  <button type="button" role="radio" aria-checked={!v} className={!v ? 'aan' : ''} disabled={uit || !k} onClick={() => onKleur(x, k, false)}>Streepje</button>
                  <button type="button" role="radio" aria-checked={v === true} className={v === true ? 'aan' : ''} disabled={uit || !k} onClick={() => onKleur(x, k, true)}>Volle rij</button>
                  <button type="button" role="radio" aria-checked={v === 'beide'} className={v === 'beide' ? 'aan' : ''} disabled={uit || !k} onClick={() => onKleur(x, k, 'beide')}>Beide</button>
                </span>
                <span className="t-label">Icoon</span>
                <span className="pf-icoonkeuze" role="radiogroup" aria-label={`Icoon voor ${x}`}>
                  <button type="button" role="radio" aria-checked={!e.icoon} className={!e.icoon ? 'aan' : ''} disabled={uit} onClick={() => onZet(x, { icoon: null })} title="Geen icoon">–</button>
                  {Object.keys(SOORT_ICONEN).map((ic) => <button key={ic} type="button" role="radio" aria-checked={e.icoon === ic} className={e.icoon === ic ? 'aan' : ''} disabled={uit} onClick={() => onZet(x, { icoon: ic })} title={ic} aria-label={ic}><SoortIcoon naam={ic} maat={18} /></button>)}
                </span>
              </div>}
            </div>
          ); })}
        </div>
        <div className="pf-popvoet"><span className="pf-stil pf-klein" style={{ flex: 1 }}>Een naam wijzigen past alle taken van die soort aan. Bestaat de nieuwe naam al, dan vallen de twee soorten samen.</span><button className="t-knop hoofd" onClick={onSluit}>Klaar</button></div>
      </div>
    </div>
  );
}
export function KleurStalen({ waarde, onKies, uit = false, label = 'Kleur' }) {
  const eigen = !!waarde && !SOORT_KLEUREN.some(([c]) => c.toLowerCase() === String(waarde).toLowerCase());
  const [proef, setProef] = useState(null);
  // Het echte 'change' van de browser komt pas als de kleurkiezer sluit (React's onChange komt bij elke beweging).
  const kleurRef = useRef(null); const kiesRef = useRef(onKies); kiesRef.current = onKies;
  useEffect(() => {
    const el = kleurRef.current; if (!el) return undefined;
    const klaar = () => { kiesRef.current(el.value, true); setProef(null); };
    el.addEventListener('change', klaar);
    return () => el.removeEventListener('change', klaar);
  }, []);
  return (
    <span className="pf-stalen" role="radiogroup" aria-label={label}>
      <button type="button" role="radio" aria-checked={!waarde} className={`geen ${!waarde ? 'aan' : ''}`} disabled={uit} onClick={() => onKies(null)} aria-label="Geen kleur" title="Geen kleur" />
      {SOORT_KLEUREN.map(([k, n]) => <button key={k} type="button" role="radio" aria-checked={waarde === k} className={waarde === k ? 'aan' : ''} style={{ background: k }} disabled={uit} onClick={() => onKies(k)} aria-label={n} title={n} />)}
      {/* Eigen kleur: elke tint, via de kleurkiezer van de browser. */}
      <label className={`eigen ${eigen || proef ? 'aan' : ''}`} title="Eigen kleur kiezen" style={proef || eigen ? { background: proef || waarde } : undefined}>
        {/* Pas bewaren als de kleurkiezer sluit: tijdens het slepen verandert de kleur tientallen keren. */}
        <input type="color" value={proef || (/^#[0-9a-f]{6}$/i.test(waarde || '') ? waarde : '#378ADD')} disabled={uit} aria-label={`${label}: eigen kleur`} ref={kleurRef} onChange={(e) => setProef(e.target.value)} />
      </label>
    </span>
  );
}
