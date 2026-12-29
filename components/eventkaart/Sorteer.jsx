'use client';

// Een lijst op volgorde zetten door te slepen. Met het toetsenbord: pijltjes op de greep.
import { useEffect, useRef, useState } from 'react';

export default function Sorteer({ rijen, onZet, uit = false, label = 'Volgorde' }) {
  const lijst = useRef(null); const st = useRef(null); const [s, setS] = useState(null); const focus = useRef(null);
  useEffect(() => () => cancelAnimationFrame(st.current?.raf), []);
  useEffect(() => { if (focus.current) { lijst.current?.querySelector(`[data-greep="${CSS.escape(focus.current)}"]`)?.focus(); focus.current = null; } }, [rijen]);
  const verzet = (van, naar) => { if (van === naar || naar < 0 || naar >= rijen.length) return; const l = rijen.map((r) => r.id); l.splice(naar, 0, ...l.splice(van, 1)); onZet(l); };
  const reken = () => { const q = st.current; const dy = q.y - q.y0 + (q.paneel?.scrollTop || 0) - q.s0; const naar = Math.max(0, Math.min(rijen.length - 1, q.van + Math.round(dy / q.h))); q.naar = naar; setS({ van: q.van, naar, dy, h: q.h }); };
  // Aan de rand van het paneel schuift de lijst mee.
  const rol = () => { const q = st.current; if (!q) return; const r = q.paneel?.getBoundingClientRect(); if (r) { const v = q.y < r.top + 50 ? -9 : q.y > r.bottom - 50 ? 9 : 0; if (v) { q.paneel.scrollTop += v; reken(); } } q.raf = requestAnimationFrame(rol); };
  const neer = (e, i) => { if (uit || e.button !== 0) return; e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); const R = lijst.current.children; const h = R.length > 1 ? R[1].getBoundingClientRect().top - R[0].getBoundingClientRect().top : 40; const paneel = lijst.current.closest('.ek-paneel'); st.current = { van: i, naar: i, y0: e.clientY, y: e.clientY, h, paneel, s0: paneel?.scrollTop || 0 }; setS({ van: i, naar: i, dy: 0, h }); st.current.raf = requestAnimationFrame(rol); };
  const beweeg = (e) => { if (!st.current) return; st.current.y = e.clientY; reken(); };
  const los = (e) => { const q = st.current; if (!q) return; cancelAnimationFrame(q.raf); st.current = null; setS(null); if (e.type === 'pointerup') verzet(q.van, q.naar); };
  const plek = (i) => { if (!s) return undefined; if (i === s.van) return { transform: `translateY(${s.dy}px)`, zIndex: 2, transition: 'none' }; const v = i > s.van && i <= s.naar ? -s.h : i < s.van && i >= s.naar ? s.h : 0; return { transform: v ? `translateY(${v}px)` : undefined }; };
  return <div ref={lijst} className={`ek-sorteer${s ? ' bezig' : ''}`} role="list" aria-label={label}>{rijen.map((r, i) => <div key={r.id} role="listitem" className={s?.van === i ? 'sleept' : ''} style={plek(i)} onPointerDown={(e) => neer(e, i)} onPointerMove={beweeg} onPointerUp={los} onPointerCancel={los}>
    <button type="button" data-greep={r.id} disabled={uit} aria-label={`${r.naam} verplaatsen, plaats ${i + 1} van ${rijen.length}. Gebruik pijl omhoog of omlaag.`} onKeyDown={(e) => { const d = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0; if (d) { e.preventDefault(); focus.current = r.id; verzet(i, i + d); } }}><svg viewBox="0 0 10 16" width="10" height="16" aria-hidden="true">{[3, 8, 13].flatMap((y) => [2.5, 7.5].map((x) => <circle key={`${x}${y}`} cx={x} cy={y} r="1.3" fill="currentColor" />))}</svg></button>{r.beeld}<span>{r.naam}</span></div>)}</div>;
}
