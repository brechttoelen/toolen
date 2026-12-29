'use client';

// Het menu onder de rechtermuisknop (of een lange druk op de gsm) van de drukkaart.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

export default function Snelmenu({ menu, onSluit, onDoe, onStijl, onWijs, onInfo = null }) {
  const el = useRef(null); const [plek, setPlek] = useState(null); const [d, ...rest] = menu.doelen; const ook = rest.filter((x, i) => (x.weg || x.stand) && x.naam !== d.naam && rest.findIndex((y) => y.naam === x.naam) === i).slice(0, 4);
  useLayoutEffect(() => { const r = el.current.getBoundingClientRect(); setPlek({ left: Math.max(8, Math.min(menu.x, window.innerWidth - r.width - 8)), top: Math.max(8, Math.min(menu.y, window.innerHeight - r.height - 8)) }); }, [menu]);
  const zichtbaar = !!plek; useEffect(() => { if (zichtbaar) el.current?.querySelector('button')?.focus({ preventScroll: true }); }, [zichtbaar, menu]);
  useEffect(() => { const weg = (e) => { if (!el.current?.contains(e.target)) onSluit(); }; const toets = (e) => { if (e.key === 'Escape') { e.stopPropagation(); onSluit(); } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const l = [...el.current.querySelectorAll('button')]; const i = l.indexOf(document.activeElement); l[(i + (e.key === 'ArrowDown' ? 1 : l.length - 1)) % l.length]?.focus(); } }; window.addEventListener('pointerdown', weg, true); window.addEventListener('wheel', weg, true); window.addEventListener('keydown', toets, true); return () => { window.removeEventListener('pointerdown', weg, true); window.removeEventListener('wheel', weg, true); window.removeEventListener('keydown', toets, true); }; }, [onSluit]);
  return <div ref={el} className="ek-snelmenu" role="menu" aria-label={d.naam} style={plek || { left: menu.x, top: menu.y, visibility: 'hidden' }} onContextMenu={(e) => e.preventDefault()}>
    <header><strong>{d.naam}</strong>{d.sub && d.sub !== d.naam && <small>{d.sub}</small>}</header>
    {(d.weg || d.stand) && <button type="button" role="menuitem" className="weg" onClick={() => onDoe(d, d.weg)}>Weghalen</button>}
    {d.alles && <button type="button" role="menuitem" onClick={() => onDoe(d, d.alles, true)}>{d.alles.tekst}</button>}
    {d.info && onInfo && <button type="button" role="menuitem" onClick={() => onInfo(d.info)}>Info voor bezoekers</button>}
    {d.extra && <button type="button" role="menuitem" onClick={() => onDoe(d, d.extra)}>{d.extra.tekst}</button>}
    {(d.regel || d.los || d.gebied || d.gebouw || d.expo || d.wandel || d.parcours) && <button type="button" role="menuitem" onClick={() => onStijl(d)}>Aanpassen</button>}
    {ook.length > 0 && <><h5>Ook hier</h5>{ook.map((x) => <button key={x.sleutel} type="button" role="menuitem" onMouseEnter={() => onWijs(x)} onMouseLeave={() => onWijs(d)} onFocus={() => onWijs(x)} onBlur={() => onWijs(d)} onClick={() => onDoe(x, x.weg)}><span>{x.naam}</span><small>Weghalen</small></button>)}</>}
  </div>;
}
