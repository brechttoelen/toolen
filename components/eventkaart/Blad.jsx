'use client';

// Het blad op het scherm: de tekening als SVG, met inzoomen en verslepen, en daarboven een laag met grepen.
import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { lagenSvg } from './uitvoer';

// Legende, titel en noordpijl horen bij het blad, niet bij de kaart: die blijven staan als je de uitsnede verschuift.
const VAST = new Set(['legende', 'expolijst', 'titel', 'kader']);
const Blad = forwardRef(function Blad({ scene, rand = 0, toonAfloop = true, slepen = true, onLeeg, onBeweeg, onNeer, onDubbel, onUitsnede = null, onMenu = null, cursor = null, children, bezig = '', fout = '', onOpnieuw = null }, ref) {
  const vak = useRef(null); const [v, setV] = useState(null); const vRef = useRef(null); vRef.current = v; const wijzers = useRef(new Map()); const sleep = useRef(null); const [T, setT_] = useState(null); const tRef = useRef(null); const vast = useRef(null); const wacht = useRef(0);
  // De kaart verschuiven en inzoomen onder een vast blad: x' = x · F + D, tegenover de tekening die er nu staat.
  const setT = (t) => { tRef.current = t; setT_(t); }; const uitRef = useRef(null); uitRef.current = onUitsnede; const vast_ = () => { clearTimeout(wacht.current); if (!tRef.current || !uitRef.current) return; vast.current = tRef.current; uitRef.current(tRef.current); };
  const rek = (g, q) => { const t = tRef.current || { F: 1, D: [0, 0] }; const F = Math.max(0.1, Math.min(12, t.F * g)); const k = F / t.F; setT({ F, D: [q[0] + (t.D[0] - q[0]) * k, q[1] + (t.D[1] - q[1]) * k] }); }; const rekRef = useRef(null); rekRef.current = (g, q) => { rek(g, q); clearTimeout(wacht.current); wacht.current = setTimeout(vast_, 400); };
  // Is de nieuwe tekening klaar? Dan blijft enkel over wat je intussen verder bewoog.
  useLayoutEffect(() => { const a = vast.current; const t = tRef.current; vast.current = null; if (!t) return; if (!a || a === t) { setT(null); return; } const F = t.F / a.F; setT({ F, D: [t.D[0] - a.D[0] * F, t.D[1] - a.D[1] * F] }); }, [scene]); useEffect(() => () => clearTimeout(wacht.current), []);
  useEffect(() => { if (!onUitsnede) { clearTimeout(wacht.current); if (tRef.current && tRef.current !== vast.current) setT(null); } }, [onUitsnede]);
  const b = scene?.b || 297; const h = scene?.h || 420; const A = rand || scene?.afloop || 0; const [html, htmlVast] = useMemo(() => (scene ? [false, true].map((x) => lagenSvg({ ...scene, lagen: scene.lagen.filter((l) => VAST.has(l.id) === x) })) : ['', '']), [scene]);
  const pas = useCallback(() => { const r = vak.current?.getBoundingClientRect(); if (!r?.width) return; const z = Math.min((r.width - 48) / (b + 2 * A), (r.height - 48) / (h + 2 * A)); setV({ z, x: (r.width - b * z) / 2, y: (r.height - h * z) / 2 }); }, [b, h, A]);
  useLayoutEffect(() => { pas(); }, [pas]);
  useEffect(() => { const o = new ResizeObserver(() => { if (!vRef.current) pas(); }); if (vak.current) o.observe(vak.current); return () => o.disconnect(); }, [pas]);
  const naarMm = useCallback((e) => { const r = vak.current.getBoundingClientRect(); const q = vRef.current; return [(e.clientX - r.left - q.x) / q.z, (e.clientY - r.top - q.y) / q.z]; }, []);
  const zoom = useCallback((f, cx, cy) => setV((q) => { if (!q) return q; const r = vak.current.getBoundingClientRect(); const x = cx ?? r.width / 2; const y = cy ?? r.height / 2; const z = Math.max(0.3, Math.min(60, q.z * f)); return { z, x: x - ((x - q.x) / q.z) * z, y: y - ((y - q.y) / q.z) * z }; }), []);
  // Toon een stuk van het blad: [links, boven, rechts, onder] in mm. max: hoogstens zoveel keer groter dan het hele blad.
  const toonVak = useCallback((k, { max = 6, enkelNodig = false } = {}) => { const r = vak.current?.getBoundingClientRect(); const q = vRef.current; if (!r?.width || !q) return; const m = 46; if (enkelNodig && k[0] * q.z + q.x > m && k[2] * q.z + q.x < r.width - m && k[1] * q.z + q.y > m && k[3] * q.z + q.y < r.height - m) return; const heel = Math.min((r.width - 48) / (b + 2 * A), (r.height - 48) / (h + 2 * A)); const z = Math.max(heel, Math.min(heel * max, enkelNodig ? q.z : Infinity, (r.width - 2 * m) / Math.max(0.1, k[2] - k[0]), (r.height - 2 * m) / Math.max(0.1, k[3] - k[1]))); setV({ z, x: r.width / 2 - ((k[0] + k[2]) / 2) * z, y: r.height / 2 - ((k[1] + k[3]) / 2) * z }); }, [b, h, A]);
  useImperativeHandle(ref, () => ({ naarMm, pas, zoom, toonVak, rek: (g) => { rekRef.current(g, [b / 2, h / 2]); }, z: () => vRef.current?.z || 1, naar: ([x, y], z) => { const r = vak.current.getBoundingClientRect(); setV((q) => { const s = z || q.z; return { z: s, x: r.width / 2 - x * s, y: r.height / 2 - y * s }; }); } }), [naarMm, pas, zoom, toonVak, b, h]);
  useEffect(() => { const el = vak.current; const w = (e) => { e.preventDefault(); const r = el.getBoundingClientRect(); if (uitRef.current && !e.altKey) { if (vRef.current) rekRef.current(Math.exp(-Math.max(-80, Math.min(80, e.deltaY || e.deltaX)) * (e.ctrlKey ? 0.01 : 0.002)), naarMm(e)); return; } if (e.ctrlKey || !e.shiftKey) zoom(Math.exp(-Math.max(-80, Math.min(80, e.deltaY)) * (e.ctrlKey ? 0.01 : 0.003)), e.clientX - r.left, e.clientY - r.top); else setV((q) => ({ ...q, x: q.x - e.deltaX - e.deltaY, y: q.y })); }; el.addEventListener('wheel', w, { passive: false }); return () => el.removeEventListener('wheel', w); }, [zoom, naarMm]);
  // Rechtermuisknop, of een lange druk op een aanraakscherm.
  const lang = useRef(null); const menu = (e) => { const x = e.clientX; const y = e.clientY; onMenu?.({ clientX: x, clientY: y }, naarMm({ clientX: x, clientY: y })); };
  const neer = (e) => {
    clearTimeout(lang.current?.t); if (!v || e.button === 2) return; if (e.pointerType === 'touch' && onMenu && !wijzers.current.size) { const q = { clientX: e.clientX, clientY: e.clientY }; const l = { q }; l.t = setTimeout(() => { if (lang.current !== l || wijzers.current.size !== 1) return; l.klaar = true; sleep.current = null; navigator.vibrate?.(20); menu(q); }, 550); lang.current = l; } wijzers.current.set(e.pointerId, [e.clientX, e.clientY]); if (wijzers.current.size === 2) { sleep.current = { knijp: true }; return; }
    if (e.button === 1 || !onNeer || !onNeer(e, naarMm(e))) { sleep.current = { x: e.clientX, y: e.clientY, v0: v, t0: tRef.current, ver: false, uitsnede: !!onUitsnede && e.button === 0 && !e.altKey }; }
    vak.current.setPointerCapture?.(e.pointerId);
  };
  const beweeg = (e) => {
    const W = wijzers.current; const s = sleep.current; const l = lang.current; if (l && !l.klaar && Math.hypot(e.clientX - l.q.clientX, e.clientY - l.q.clientY) > 8) clearTimeout(l.t); if (l?.klaar) return;
    if (W.has(e.pointerId) && W.size === 2) { const [p, q] = [...W.values()]; const nu = [e.clientX, e.clientY]; const vorig = W.get(e.pointerId); const ander = vorig === p ? q : p; const r = vak.current.getBoundingClientRect(); const d0 = Math.hypot(vorig[0] - ander[0], vorig[1] - ander[1]) || 1; const d1 = Math.hypot(nu[0] - ander[0], nu[1] - ander[1]) || 1; if (uitRef.current && v) { const m = naarMm({ clientX: (nu[0] + ander[0]) / 2, clientY: (nu[1] + ander[1]) / 2 }); rek(d1 / d0, m); const t = tRef.current; setT({ F: t.F, D: [t.D[0] + (nu[0] - vorig[0]) / 2 / v.z, t.D[1] + (nu[1] - vorig[1]) / 2 / v.z] }); W.set(e.pointerId, nu); return; } zoom(d1 / d0, (nu[0] + ander[0]) / 2 - r.left, (nu[1] + ander[1]) / 2 - r.top); setV((z) => ({ ...z, x: z.x + (nu[0] - vorig[0]) / 2, y: z.y + (nu[1] - vorig[1]) / 2 })); W.set(e.pointerId, nu); return; }
    if (W.has(e.pointerId)) W.set(e.pointerId, [e.clientX, e.clientY]);
    if (s && !s.knijp) { const dx = e.clientX - s.x; const dy = e.clientY - s.y; if (!s.ver && Math.hypot(dx, dy) < 4) return; s.ver = true; if (s.uitsnede) { const t = s.t0 || { F: 1, D: [0, 0] }; clearTimeout(wacht.current); setT({ F: t.F, D: [t.D[0] + dx / s.v0.z, t.D[1] + dy / s.v0.z] }); } else if (slepen) setV({ ...s.v0, x: s.v0.x + dx, y: s.v0.y + dy }); return; }
    if (v) onBeweeg?.(e, naarMm(e));
  };
  const op = (e) => { clearTimeout(lang.current?.t); if (lang.current?.klaar) { lang.current = null; wijzers.current.delete(e.pointerId); onBeweeg?.(e, naarMm(e), true); return; } lang.current = null; if (e.button === 2) return; wijzers.current.delete(e.pointerId); const s = sleep.current; if (wijzers.current.size) return; sleep.current = null; if (s?.knijp && uitRef.current) { vast_(); return; } if (!s || s.knijp) { onBeweeg?.(e, naarMm(e), true); return; } if (s.uitsnede && s.ver) { vast_(); return; } if (!s.ver) onLeeg?.(e, naarMm(e)); };
  return (
    <div ref={vak} className="ek-vak" style={{ cursor: cursor || (onUitsnede ? 'move' : 'grab') }} onPointerDown={neer} onPointerMove={beweeg} onPointerUp={op} onContextMenu={(e) => { if (!onMenu) return; e.preventDefault(); if (e.nativeEvent.pointerType !== 'touch' && !lang.current) menu(e); }} onPointerCancel={(e) => { clearTimeout(lang.current?.t); lang.current = null; wijzers.current.delete(e.pointerId); sleep.current = null; if (tRef.current && tRef.current !== vast.current) vast_(); }} onDoubleClick={(e) => { if (v) onDubbel?.(e, naarMm(e)); }}>
      {v && scene && (
        <svg className="ek-svg" width="100%" height="100%" aria-label="Kaart">
          <g transform={`translate(${v.x} ${v.y}) scale(${v.z})`}>
            <rect x={-A} y={-A} width={b + 2 * A} height={h + 2 * A} fill="#fff" />
            <svg x={-A} y={-A} width={b + 2 * A} height={h + 2 * A} viewBox={`${-A} ${-A} ${b + 2 * A} ${h + 2 * A}`}><g transform={T ? `translate(${T.D[0]} ${T.D[1]}) scale(${T.F})` : undefined} dangerouslySetInnerHTML={{ __html: html }} /><g dangerouslySetInnerHTML={{ __html: htmlVast }} /></svg>
            {toonAfloop && A > 0 && <rect x={0} y={0} width={b} height={h} fill="none" stroke="#da3649" strokeWidth={1 / v.z} strokeDasharray={`${4 / v.z} ${3 / v.z}`} />}
            <g>{typeof children === 'function' ? children(v.z) : children}</g>
          </g>
        </svg>
      )}
      <div className="ek-zoom"><button type="button" className="fm-knop" title="Inzoomen" onPointerDown={(e) => e.stopPropagation()} onClick={() => zoom(1.3)}>+</button><button type="button" className="fm-knop" title="Uitzoomen" onPointerDown={(e) => e.stopPropagation()} onClick={() => zoom(1 / 1.3)}>−</button><button type="button" className="fm-knop" title="Hele blad tonen" onPointerDown={(e) => e.stopPropagation()} onClick={pas}>Passend</button></div>
      {(bezig || fout) && <div className={`ek-bezig${fout ? ' fout' : ''}`} role="status">{fout || `${bezig}…`}{fout && onOpnieuw && <button type="button" className="fm-knop klein" onPointerDown={(e) => e.stopPropagation()} onClick={onOpnieuw}>Opnieuw</button>}</div>}
    </div>
  );
});
export default Blad;
