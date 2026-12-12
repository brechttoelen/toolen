'use client';

import { Icoon } from './iconen';
// Centrale paneelstijl: de bouwstenen voor elk rechterpaneel (en elk ander paneel in de app).
// Opbouw: kop (Paneel.jsx) → samenvatting → tabbladen → lijf met witte secties (Blok) op een grijze achtergrond.
// Regels (zie ook docs/PANEELSTIJL.md):
// - Toggle (Schakelaar): zet één ding aan of uit met meteen effect. Vinkjes: kiezen uit een lijst wat erbij hoort.
// - Segment: één keuze uit 2 tot 4. Keuzelijst: één uit 5 of meer. Dagen: DagKnoppen, nooit vinkjes.
// - Eén hoofdknop per sectie over de volle breedte; andere knoppen vullen samen de breedte (Knoppen).
// - Uitleg staat achter een i (Info), nooit als lopende tekst in het paneel.
// - Lijsten om te lezen: Rij (label links, waarde rechts en vet). Klikbare rijen krijgen een pijltje.
// - Verwijderen: rode tekstknop onderaan (Gevaar), of in het ⋯-menu.
import { useEffect, useRef, useState } from 'react';

export function Schakelaar({ label, sub = null, aan, uit = false, onWissel, titel }) {
  return (
    <button type="button" role="switch" aria-checked={!!aan} className="fm-schakel" disabled={uit} title={titel} onClick={() => onWissel(!aan)}>
      <span className="tekst">{label}{sub != null && sub !== '' && <small>{sub}</small>}</span>
      <span className="pil" aria-hidden="true"><span className="bol" /></span>
    </button>
  );
}

export function Rij({ label, sub = null, waarde = null, onKlik = null, titel, kind = null }) {
  const inhoud = (
    <>
      <span className="l">{label}{sub != null && sub !== '' && <small> · {sub}</small>}</span>
      {waarde != null && waarde !== '' && <b className="w">{waarde}</b>}
      {kind}
      {onKlik && <svg className="pijl" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M4.5 3 L7.5 6 L4.5 9" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>}
    </>
  );
  return onKlik
    ? <button type="button" className="fm-rij" title={titel} onClick={onKlik}>{inhoud}</button>
    : <div className="fm-rij" title={titel}>{inhoud}</div>;
}

export function Knoppen({ children }) {
  return <div className="fm-knoprij">{children}</div>;
}

export function Gevaar({ children, onKlik, uit = false }) {
  return <div className="fm-gevaar"><button type="button" disabled={uit} onClick={onKlik}>{children}</button></div>;
}

export function Lijf({ children }) {
  return <div className="fm-lijf">{children}</div>;
}

// Samenvatting bovenaan: één groot getal of maat met een regel eronder, optioneel een kleurlijn (zones) en tegels.
export function Samenvatting({ groot, klein = null, kleur = null, children = null }) {
  if (!groot && !klein && !children) return null;
  return (
    <div className="fm-kern">
      <div className={kleur ? 'lijn' : undefined} style={kleur ? { borderLeftColor: kleur } : undefined}>
        {groot && <div className="groot">{groot}</div>}
        {klein && <div className="klein">{klein}</div>}
      </div>
      {children}
    </div>
  );
}

// Dagen kiezen. Tot zeven dagen: één knop per dag (dag + datum), vier per rij, meerdere aan.
// Meer dagen: een maandraster (ma–zo) met snelkeuze per soort dag.
// dagen: [{ id, naam, datum? ('YYYY-MM-DD'), soort? ('opbouw'|'event'|'afbouw') }]; aan: [ids] (leeg = alle dagen).
const KORT = ['Zo', 'Ma', 'Di', 'Wo', 'Do', 'Vr', 'Za'];
const MAAND = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
function datumVan(s) { const d = s ? new Date(`${s}T12:00:00`) : null; return d && !Number.isNaN(d.getTime()) ? d : null; }
export function DagKnoppen({ dagen, aan = [], uit = false, onZet, alleLeeg = true }) {
  const set = new Set(aan || []);
  const isAan = (id) => (alleLeeg && !set.size) || set.has(id);
  const wissel = (id) => {
    const nu = new Set(alleLeeg && !set.size ? dagen.map((d) => d.id) : set);
    if (nu.has(id)) nu.delete(id); else nu.add(id);
    onZet(alleLeeg && nu.size === dagen.length ? [] : [...nu]);
  };
  if (dagen.length <= 7) {
    return (
      <div className="fm-dagknoppen" role="group" aria-label="Dagen" style={{ gridTemplateColumns: `repeat(${Math.min(4, Math.max(dagen.length, 1))}, minmax(0, 1fr))` }}>
        {dagen.map((d) => { const dt = datumVan(d.datum); return (
          <button key={d.id} type="button" aria-pressed={isAan(d.id)} className={isAan(d.id) ? 'aan' : ''} disabled={uit} onClick={() => wissel(d.id)}>
            <b>{dt ? KORT[dt.getDay()] : d.naam}</b>{dt ? <small>{dt.getDate()} {MAAND[dt.getMonth()]}</small> : null}
          </button>
        ); })}
      </div>
    );
  }
  const metDatum = dagen.filter((d) => datumVan(d.datum));
  const soorten = [...new Set(dagen.map((d) => d.soort).filter(Boolean))];
  const kies = (soort) => onZet(soort ? dagen.filter((d) => d.soort === soort).map((d) => d.id) : []);
  const eerste = metDatum.length ? datumVan(metDatum[0].datum) : null;
  const leeg = eerste ? (eerste.getDay() + 6) % 7 : 0;
  return (
    <div className="fm-dagraster">
      {soorten.length > 0 && (
        <div className="fm-segment" role="group" aria-label="Snelkeuze">
          <button type="button" className={!set.size ? 'aan' : ''} disabled={uit} onClick={() => kies(null)}>Alles</button>
          {soorten.map((s) => <button key={s} type="button" disabled={uit} className={set.size && dagen.filter((d) => d.soort === s).every((d) => set.has(d.id)) && set.size === dagen.filter((d) => d.soort === s).length ? 'aan' : ''} onClick={() => kies(s)}>{s[0].toUpperCase() + s.slice(1)}</button>)}
        </div>
      )}
      <div className="raster">
        {['Ma', 'Di', 'Wo', 'Do', 'Vr', 'Za', 'Zo'].map((k) => <span key={k} className="kop">{k}</span>)}
        {Array.from({ length: leeg }, (_, i) => <span key={`l${i}`} />)}
        {metDatum.map((d) => (
          <button key={d.id} type="button" aria-pressed={isAan(d.id)} className={`${isAan(d.id) ? 'aan' : ''} ${d.soort || ''}`} disabled={uit} title={d.naam} onClick={() => wissel(d.id)}>{datumVan(d.datum).getDate()}</button>
        ))}
      </div>
    </div>
  );
}

// Draaien: schijf om te slepen, getal om te typen, − en + per 1° (Shift: 15°), en richten op een lijn op de kaart.
function norm(h) { const r = Math.round(((((Number(h) || 0) % 360) + 360) % 360) * 10) / 10; return r >= 360 ? 0 : r; }
export function DraaiVeld({ label = 'Draaiing (°)', waarde, uit = false, onZet, onRicht = null }) {
  const [w, setW] = useState(String(norm(waarde)).replace('.', ','));
  const schijf = useRef(null);
  useEffect(() => { setW(String(norm(waarde)).replace('.', ',')); }, [waarde]);
  const zet = (v) => { const n = norm(v); if (n !== norm(waarde)) onZet(n); };
  const sleep = (e) => {
    if (uit) return;
    e.preventDefault();
    const r = schijf.current.getBoundingClientRect();
    const cx = r.left + r.width / 2; const cy = r.top + r.height / 2;
    const hoek = (ev) => { const a = (Math.atan2(ev.clientX - cx, cy - ev.clientY) * 180) / Math.PI; return ev.shiftKey ? a : Math.round(a / 5) * 5; };
    const beweeg = (ev) => zet(hoek(ev));
    const los = () => { window.removeEventListener('pointermove', beweeg); window.removeEventListener('pointerup', los); };
    window.addEventListener('pointermove', beweeg); window.addEventListener('pointerup', los);
    beweeg(e);
  };
  const a = (norm(waarde) * Math.PI) / 180;
  return (
    <div className="fm-draaiveld">
      <span className="fm-veldlabel">{label}</span>
      <div className="rij">
        <span ref={schijf} className="schijf" role="slider" aria-label="Draaischijf" aria-valuemin={0} aria-valuemax={359} aria-valuenow={norm(waarde)} tabIndex={uit ? -1 : 0} onPointerDown={sleep}
          onKeyDown={(e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); zet(norm(waarde) + (e.shiftKey ? 15 : 1)); } if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); zet(norm(waarde) - (e.shiftKey ? 15 : 1)); } }}>
          <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true"><circle cx="15" cy="15" r="13" fill="#fff" stroke="currentColor" strokeOpacity=".35" /><path d="M15 3 V6" stroke="currentColor" strokeOpacity=".5" /><line x1="15" y1="15" x2={15 + 10 * Math.sin(a)} y2={15 - 10 * Math.cos(a)} stroke="currentColor" strokeWidth="2" /><circle cx={15 + 10 * Math.sin(a)} cy={15 - 10 * Math.cos(a)} r="3" fill="currentColor" /></svg>
        </span>
        <input type="text" inputMode="decimal" aria-label={label} disabled={uit} value={w} onChange={(e) => setW(e.target.value)}
          onBlur={() => { const v = Number(String(w).replace(',', '.').replace('°', '')); if (Number.isFinite(v)) zet(v); else setW(String(norm(waarde)).replace('.', ',')); }}
          onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); zet(norm(waarde) + (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 15 : 1)); } }} />
        <button type="button" className="fm-knop" disabled={uit} aria-label="1 graad linksom" title="1° linksom (Shift: 15°)" onClick={(e) => zet(norm(waarde) - (e.shiftKey ? 15 : 1))}><Icoon naam="min" maat={14} /></button>
        <button type="button" className="fm-knop" disabled={uit} aria-label="1 graad rechtsom" title="1° rechtsom (Shift: 15°)" onClick={(e) => zet(norm(waarde) + (e.shiftKey ? 15 : 1))}><Icoon naam="plus" maat={14} /></button>
      </div>
      {onRicht && (
        <Knoppen>
          <button type="button" className="fm-knop" disabled={uit} title="Klik daarna een weg, gevel, hek of rand van een ander item" onClick={() => onRicht('langs')}>Richten op lijn</button>
          <button type="button" className="fm-knop" disabled={uit} title="Klik daarna een lijn: het item komt haaks daarop" onClick={() => onRicht('haaks')}>Haaks op lijn</button>
        </Knoppen>
      )}
    </div>
  );
}

// Chips: een korte lijst opties waarvan er meerdere aan kunnen (bv. begin en einde, fasen). Aan = donker.
export function Chips({ opties, uit = false, onWissel, label }) {
  return (
    <div className="fm-chips" role="group" aria-label={label}>
      {opties.map((o) => (
        <button key={o.k} type="button" aria-pressed={!!o.aan} className={`fm-chipknop${o.aan ? ' aan' : ''}${o.deels ? ' deels' : ''}`} disabled={uit} title={o.titel} onClick={() => onWissel(o.k, !o.aan)}>
          {o.naam}{o.aantal != null && o.aantal !== '' && <b>{o.aantal}</b>}
        </button>
      ))}
    </div>
  );
}

// Selecteerbare lijstregel: de hele regel klikt aan of uit (vinkteken links). Met kinderen klapt een eigen menu open.
export function KiesRij({ label, sub = null, aan, aantal = null, uit = false, onWissel, open = false, onOpen = null, children = null }) {
  return (
    <>
      <div className={`fm-kiesregel${aan ? ' aan' : ''}`}>
        <button type="button" role="checkbox" aria-checked={!!aan} className="kies" disabled={uit} onClick={() => onWissel(!aan)}>
          <span className="l">{label}{sub != null && sub !== '' && <small> · {sub}</small>}</span>
          {aantal != null && aantal !== '' && <b className="w">{aantal}</b>}
          <span className="vink" aria-hidden="true">{aan && <svg width="14" height="14" viewBox="0 0 12 12"><path d="M2.3 6.2 L5 8.8 L9.7 3.4" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg>}</span>
        </button>
        {aan && onOpen && <button type="button" className={`fm-tbpijl${open ? ' open' : ''}`} aria-expanded={open} aria-label={`${label} instellen`} onClick={() => onOpen(!open)} />}
      </div>
      {aan && open && children && <div className="fm-kiesdetail">{children}</div>}
    </>
  );
}
