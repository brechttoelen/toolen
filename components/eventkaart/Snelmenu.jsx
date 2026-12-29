'use client';

// Het menu onder de rechtermuisknop (of een lange druk op de gsm) van de drukkaart.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { KANTEN, breuken, kantVan } from './naamstijl';

export default function Snelmenu({ menu, onSluit, onDoe, onStijl, onWijs, onInfo = null, onNaam = null, onBol = null, onBolWeg = null, onPuntWeg = null }) {
  const el = useRef(null); const [plek, setPlek] = useState(null); const [d, ...rest] = menu.doelen; const ook = rest.filter((x, i) => (x.weg || x.stand) && x.naam !== d.naam && rest.findIndex((y) => y.naam === x.naam) === i).slice(0, 4);
  useLayoutEffect(() => { const r = el.current.getBoundingClientRect(); setPlek({ left: Math.max(8, Math.min(menu.x, window.innerWidth - r.width - 8)), top: Math.max(8, Math.min(menu.y, window.innerHeight - r.height - 8)) }); }, [menu]);
  const zichtbaar = !!plek; useEffect(() => { if (zichtbaar) el.current?.querySelector('button')?.focus({ preventScroll: true }); }, [zichtbaar, menu]);
  useEffect(() => { const weg = (e) => { if (!el.current?.contains(e.target)) onSluit(); }; const toets = (e) => { if (e.key === 'Escape') { e.stopPropagation(); onSluit(); } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const l = [...el.current.querySelectorAll('button')]; const i = l.indexOf(document.activeElement); l[(i + (e.key === 'ArrowDown' ? 1 : l.length - 1)) % l.length]?.focus(); } }; window.addEventListener('pointerdown', weg, true); window.addEventListener('wheel', weg, true); window.addEventListener('keydown', toets, true); return () => { window.removeEventListener('pointerdown', weg, true); window.removeEventListener('wheel', weg, true); window.removeEventListener('keydown', toets, true); }; }, [onSluit]);
  return <div ref={el} className="ek-snelmenu" role="menu" aria-label={d.naam} style={plek || { left: menu.x, top: menu.y, visibility: 'hidden' }} onContextMenu={(e) => e.preventDefault()}>
    <header><strong>{d.naam}</strong>{d.sub && d.sub !== d.naam && <small>{d.sub}</small>}</header>
    {menu.punt && <button type="button" role="menuitem" className="weg" onClick={() => onPuntWeg(menu.punt)}>Dit punt weghalen</button>}
    {menu.wijzer?.bol && <button type="button" role="menuitem" className="weg" onClick={() => onBolWeg(menu.wijzer.plek, menu.wijzer.i)}>Dit bolletje weghalen</button>}
    {menu.wijzer && <button type="button" role="menuitem" onClick={() => onBol(menu.wijzer.plek)}>Extra aanwijsbolletje</button>}
    {(d.weg || d.stand) && <button type="button" role="menuitem" className="weg" onClick={() => onDoe(d, d.weg)}>{menu.wijzer?.bol ? 'Icoon weghalen' : 'Weghalen'}</button>}
    {d.alles && <button type="button" role="menuitem" onClick={() => onDoe(d, d.alles, true)}>{d.alles.tekst}</button>}
    {d.info && onInfo && <button type="button" role="menuitem" onClick={() => onInfo(d.info)}>Info voor bezoekers</button>}
    {d.extra && <button type="button" role="menuitem" onClick={() => onDoe(d, d.extra)}>{d.extra.tekst}</button>}
    {(d.meer || []).map((x) => <button key={x.tekst} type="button" role="menuitem" onClick={() => onDoe(d, x)}>{x.tekst}</button>)}
    {menu.np && onNaam && (!menu.np.plek.plaatje || breuken(menu.np.plek.naamtekst).length > 0) && <><h5>Naam bij het icoon</h5>{!menu.np.plek.plaatje && <div className="ek-snelkant" role="group" aria-label="Kant van de naam">{KANTEN.map(([k, t]) => <button key={k} type="button" role="menuitemradio" aria-checked={kantVan(menu.np.stijl) === k} className={kantVan(menu.np.stijl) === k ? 'aan' : ''} onClick={() => onNaam(menu.np.plek, { kant: k })}>{t}</button>)}</div>}{breuken(menu.np.plek.naamtekst).length > 0 && <button type="button" role="menuitem" onClick={() => onNaam(menu.np.plek, { breek: menu.np.stijl?.breek ? null : { auto: true } })}>{menu.np.stijl?.breek ? 'Naam op één regel' : 'Naam op twee regels'}</button>}</>}
    {(d.regel || d.los || d.gebied || d.gebouw || d.expo || d.wandel || d.parcours || d.tekening) && <button type="button" role="menuitem" onClick={() => onStijl(d)}>Aanpassen</button>}
    {ook.length > 0 && <><h5>Ook hier</h5>{ook.map((x) => <button key={x.sleutel} type="button" role="menuitem" onMouseEnter={() => onWijs(x)} onMouseLeave={() => onWijs(d)} onFocus={() => onWijs(x)} onBlur={() => onWijs(d)} onClick={() => onDoe(x, x.weg)}><span>{x.naam}</span><small>Weghalen</small></button>)}</>}
  </div>;
}
