'use client';

// Kopknoppen die elke bouwer deelt: Documenten (alle PDF's op één plek) en Meer (sneltoetsen).
// Zo staan dezelfde dingen in elke bouwer op dezelfde plek, met dezelfde woorden.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

function KopMenu({ titel, breed = 250, children }) {
  const [open, setOpen] = useState(false); const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const weg = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); } };
    window.addEventListener('pointerdown', weg, true); window.addEventListener('keydown', esc, true);
    return () => { window.removeEventListener('pointerdown', weg, true); window.removeEventListener('keydown', esc, true); };
  }, [open]);
  return (
    <span className="fm-bw-kopmenu" ref={ref}>
      <button type="button" className={`fm-knop klein${open ? ' aan' : ''}`} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((x) => !x)}>{titel}<svg width="10" height="10" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 6l4.5 4.5L12.5 6" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg></button>
      {open && <div className="fm-menu" role="menu" style={{ right: 0, top: 32, minWidth: breed }}>{typeof children === 'function' ? children(() => setOpen(false)) : children}</div>}
    </span>
  );
}

// documenten: [{ naam, sub, bezig, uit, onKlik }]
export function Documenten({ documenten = [] }) {
  const lijst = documenten.filter(Boolean); if (!lijst.length) return null;
  const bezig = lijst.some((d) => d.bezig);
  return (
    <KopMenu titel={bezig ? 'PDF maken…' : 'Documenten'} breed={280}>
      {(sluit) => lijst.map((d) => (
        <button key={d.naam} type="button" role="menuitem" className="fm-bw-doc" disabled={d.uit || d.bezig} onClick={() => { sluit(); d.onKlik(); }}>
          <span><b>{d.bezig ? 'PDF maken…' : d.naam}</b>{d.sub && <small>{d.sub}</small>}</span>
        </button>
      ))}
    </KopMenu>
  );
}

// toetsen: [[toets, wat]]
export function Meer({ toetsen = [], children = null }) {
  if (!toetsen.length && !children) return null;
  return (
    <KopMenu titel="Meer" breed={300}>
      {(sluit) => (
        <>
          {typeof children === 'function' ? children(sluit) : children}
          {toetsen.length > 0 && <div className="fm-bw-toetsen"><b>Sneltoetsen</b>{toetsen.map(([k, w]) => <div key={k}><kbd>{k}</kbd><span>{w}</span></div>)}</div>}
        </>
      )}
    </KopMenu>
  );
}

// ---- Maten in meter of millimeter: één keuze voor alle bouwers, bewaard in de browser ----
const EENHEID_SLEUTEL = 'fm-bouwer-eenheid'; const luisteraars = new Set();
const leesEenheid = () => { try { return window.localStorage.getItem(EENHEID_SLEUTEL) === 'mm' ? 'mm' : 'm'; } catch { return 'm'; } };
export const zetEenheid = (e) => { try { window.localStorage.setItem(EENHEID_SLEUTEL, e === 'mm' ? 'mm' : 'm'); } catch { /* geen opslag: geldt tot je de pagina sluit */ } for (const f of luisteraars) f(); };
export function useEenheid() { return useSyncExternalStore((f) => { luisteraars.add(f); return () => luisteraars.delete(f); }, leesEenheid, () => 'm'); }
// maat(1.036, 'm') → "1,04 m" · maat(1.036, 'mm') → "1036 mm". los = zonder de eenheid erachter.
export function maat(v, eenheid = 'm', los = false) {
  const n = Number(v) || 0;
  const t = eenheid === 'mm' ? Math.round(n * 1000).toLocaleString('nl-BE', { useGrouping: false }) : n.toLocaleString('nl-BE', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  return los ? t : `${t} ${eenheid}`;
}
export function EenheidKeuze() {
  const e = useEenheid();
  return <div className="fm-bw-eenheid"><b>Maten in</b><div className="fm-segment" role="group" aria-label="Maten in">{[['m', 'Meter'], ['mm', 'Millimeter']].map(([k, n]) => <button key={k} type="button" className={e === k ? 'aan' : ''} onClick={() => zetEenheid(k)}>{n}</button>)}</div></div>;
}
