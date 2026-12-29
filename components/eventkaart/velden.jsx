'use client';

// Kleine invoervelden voor de schermen van de eventkaart, in de centrale paneelstijl.
import { useEffect, useState } from 'react';
import { kleurHex } from './icoon';
import { TALEN } from './instellingen';

export function Getal({ label, waarde, onZet, min = -1e6, max = 1e6, stap = 1, uit = false, eenheid = '' }) {
  const toon = (v) => (v == null || Number.isNaN(Number(v)) ? '' : String(Math.round(Number(v) * 1000) / 1000).replace('.', ',')); const [t, setT] = useState(toon(waarde)); useEffect(() => { setT(toon(waarde)); }, [waarde]);
  const klaar = (tekst) => { const v = parseFloat(String(tekst).replace(',', '.')); if (Number.isNaN(v)) { setT(toon(waarde)); return; } const q = Math.max(min, Math.min(max, v)); setT(toon(q)); if (q !== Number(waarde)) onZet(q); };
  return <label className="fm-veld">{label}{eenheid && ` (${eenheid})`}<input inputMode="decimal" value={t} disabled={uit} onChange={(e) => setT(e.target.value)} onBlur={(e) => klaar(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); klaar(t); } if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); klaar((parseFloat(t.replace(',', '.')) || 0) + (e.key === 'ArrowUp' ? stap : -stap) * (e.shiftKey ? 10 : 1)); } }} /></label>;
}
// Schuif: het getal loopt mee, bewaren gebeurt één keer, bij het loslaten.
export function Schuif({ label, waarde, onZet, min = 0, max = 100, stap = 5, eenheid = '%', uit = false }) {
  const [v, setV] = useState(waarde); useEffect(() => { setV(waarde); }, [waarde]); const klaar = () => { if (Number(v) !== Number(waarde)) onZet(Number(v)); };
  return <label className="ek-schuif"><span>{label}</span><input type="range" min={min} max={max} step={stap} value={v} disabled={uit} onChange={(e) => setV(Number(e.target.value))} onPointerUp={klaar} onKeyUp={klaar} onBlur={klaar} /><output>{v} {eenheid}</output></label>;
}
export function Tekst({ label, waarde, onZet, uit = false, lang = false, plek = '' }) {
  const [t, setT] = useState(waarde || ''); useEffect(() => { setT(waarde || ''); }, [waarde]); const p = { value: t, disabled: uit, placeholder: plek, onChange: (e) => setT(e.target.value), onBlur: () => { if (t !== (waarde || '')) onZet(t); } };
  return <label className="fm-veld">{label}{lang ? <textarea rows={4} {...p} /> : <input {...p} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />}</label>;
}
// Eén veld per taal. waarde: tekst of { nl, en, fr, de }.
export function Talen({ label, waarde, onZet, talen = ['nl', 'en', 'fr'], uit = false, lang = false, plek = {} }) {
  const w = typeof waarde === 'string' ? { nl: waarde } : waarde || {};
  return <div className="ek-talen">{TALEN.filter((t) => talen.includes(t)).map((t) => <Tekst key={t} label={`${label} ${t.toUpperCase()}`} waarde={w[t] || ''} plek={plek[t] || ''} uit={uit} lang={lang} onZet={(v) => { const q = { ...w, [t]: v }; if (!v) delete q[t]; onZet(q); }} />)}</div>;
}
export function Kleur({ label, waarde, onZet, standaard = null, uit = false }) {
  const w = waarde || standaard || '#000000'; const [t, setT] = useState(w); useEffect(() => { setT(w); }, [w]); const zet = (v) => { const k = kleurHex(v); if (k && k !== 'none') onZet(k); else setT(w); };
  return <div className="ek-kleur"><input type="color" aria-label={label} value={w} disabled={uit} onChange={(e) => onZet(e.target.value)} /><span>{label}</span><input className="hex" aria-label={`${label}, kleurcode`} value={t} disabled={uit} onChange={(e) => setT(e.target.value)} onBlur={() => zet(t.startsWith('#') ? t : `#${t}`)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />{standaard && waarde && waarde !== standaard && <button type="button" className="fm-knop klein" disabled={uit} onClick={() => onZet(null)}>Terug</button>}</div>;
}
export function Keuze({ label, waarde, opties, onZet, uit = false }) { return <label className="fm-veld">{label}<select value={waarde ?? ''} disabled={uit} onChange={(e) => onZet(e.target.value)}>{opties.map((o) => (Array.isArray(o) ? <option key={o[0]} value={o[0]}>{o[1]}</option> : <option key={o} value={o}>{o}</option>))}</select></label>; }
export function Segment({ label, waarde, opties, onZet, uit = false }) { return <div className="fm-segment ek-segment" role="group" aria-label={label}>{opties.map(([id, n]) => <button key={id} type="button" disabled={uit} aria-pressed={waarde === id} className={waarde === id ? 'aan' : ''} onClick={() => onZet(id)}>{n}</button>)}</div>; }
export const Twee = ({ children }) => <div className="ek-twee">{children}</div>;
