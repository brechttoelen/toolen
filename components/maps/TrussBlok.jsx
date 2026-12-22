'use client';

import FicheKnop from './FicheKnop';
import { Icoon } from './iconen';
// In het zijpaneel van een truss-lijn: voorbeeld en de knop naar de trussbouwer.
import { useEffect, useMemo, useState } from 'react';
import TrussStudio, { TrussZicht, doekVlak, zetTrussType } from './TrussStudio';
import TrussTeken from './TrussTeken';
import { vanPunten } from './WandStudio';
import { isTrussBouw, trussTypeVoor } from './trussbouw';
import { isRaster, rasterUitOud, ruimOp } from './trussraster';
import { Groot3D } from './drie3d';
import { neemBouwer } from './bouwerSignaal';
import { VORMEN, VORM_STD, rasterVanVorm, rasterBewaren, vormBuiten } from './trussvorm';

const getal = (v) => Number(v).toLocaleString('nl-BE', { maximumFractionDigits: 2 });

// Vaste vorm met maten, rechtstreeks in het paneel (zoals een stelling). Vrij = de trussbouwer.
function TrussVorm({ it, el, schrijven, zet, onVrij }) {
  const t = it.velden?.truss; const gebouwd = isTrussBouw(it); const nu = t?.vorm || null;
  const [v, setV] = useState(nu || VORM_STD);
  useEffect(() => { if (nu) setV(nu); }, [it.id, JSON.stringify(nu)]); // eslint-disable-line react-hooks/exhaustive-deps
  const B = trussTypeVoor(el, t || {}).B;
  const pas = (v2) => {
    if (!schrijven) return;
    if (gebouwd && !nu && !window.confirm('Deze truss is vrij gebouwd. Vervangen door deze vorm?')) return;
    const zelfde = nu && nu.s === v2.s;
    const { t: nt, pts } = rasterBewaren(it, el, rasterVanVorm(v2), { doeken: zelfde ? undefined : [], extra: { vorm: v2 } });
    zet(nt, pts);
  };
  const kies = (s) => { const v2 = { ...v, s }; setV(v2); pas(v2); };
  const veld = (label, k, min = 0.5, stap = 0.5) => (
    <label>{label}
      <input type="number" min={min} step={stap} value={v[k]} disabled={!schrijven}
        onChange={(e) => setV((x) => ({ ...x, [k]: e.target.value }))}
        onBlur={(e) => { const w = Math.max(min, stap === 1 ? Math.round(Number(e.target.value) || min) : Math.round((Number(e.target.value) || min) * 2) / 2); const v2 = { ...v, [k]: w }; setV(v2); if (!nu || Number(nu[k]) !== w) pas(v2); }}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />{stap === 1 ? '' : ' m'}
    </label>
  );
  const actief = nu?.s || (gebouwd ? 'vrij' : null);
  const bm = actief && actief !== 'vrij' ? vormBuiten(v, B) : null;
  return (
    <div className="fm-trussvorm">
      <div className="fm-segment" role="group" aria-label="Vorm">
        {VORMEN.map(([k, n, uitleg]) => <button key={k} type="button" title={uitleg} disabled={!schrijven} className={actief === k ? 'aan' : ''} onClick={() => kies(k)}>{n}</button>)}
        <button type="button" title="Vrij bouwen in de trussbouwer" className={actief === 'vrij' ? 'aan' : ''} onClick={onVrij}>Vrij</button>
      </div>
      {actief && actief !== 'vrij' && (
        <>
          <div className="fm-ws-maat">
            {v.s !== 'toren' && veld(v.s === 'kubus' ? 'Breedte' : 'Overspanning', 'W')}
            {veld('Hoogte', 'H')}
            {v.s === 'kubus' && veld('Diepte', 'D')}
            {v.s === 'wand' && veld('Vakken', 'n', 1, 1)}
          </div>
          <span className="fm-sub">Maten = lengte truss; met de blokken ({Math.round(B * 100)} cm) wordt dat buiten {getal(bm[0])} × {getal(bm[1])} × {getal(bm[2])} m{gebouwd ? ` · ${t.stukken.length} stukken` : ''}.</span>
        </>
      )}
      {!actief && <span className="fm-sub">Kies een vorm, of bouw vrij in 3D.</span>}
    </div>
  );
}

// Een truss uit de oude bouwer (losse stukken) omzetten naar lijnen, met zijn doeken. null = lukt niet.
function omzetten(it, el) {
  const t = it.velden?.truss; if (!t?.stukken?.length) return null;
  try {
    const T = trussTypeVoor(el, t); zetTrussType(T); const r = rasterUitOud(t.stukken, T.B); if (!r) return null;
    const lokaal = t.stukken.map((s) => ({ id: s.id, L: Number(s.L), a: [s.p?.[0] || 0, s.p?.[1] || 0, Number(s.z) || 0], r: ((Number(s.r) || 0) * Math.PI) / 180, op: !!s.op }));
    const dichtst = (P, v) => { let b = 0; for (let n = 1; n < P.length; n++) if (Math.abs(P[n] - v) < Math.abs(P[b] - v)) b = n; return b; };
    const dl = [];
    for (const d of t.doeken || []) {
      const V = doekVlak(d, lokaal); if (!V) continue; const as = Math.abs(V.u[0]) > 0.7 ? 'x' : 'y'; const c = as === 'x' ? 0 : 1; const p0 = V.o[c] + V.u[c] * V.s0; const p1 = V.o[c] + V.u[c] * V.s1;
      const vak = { as, vast: dichtst(r.assen[as === 'x' ? 'y' : 'x'], V.o[1 - c]), i0: dichtst(r.assen[as], Math.min(p0, p1)), i1: dichtst(r.assen[as], Math.max(p0, p1)), k: dichtst(r.assen.z, V.z1) };
      if (vak.i1 > vak.i0) dl.push({ id: d.id, vak, wijze: d.wijze === 'op' ? 'op' : 'in', zijde: d.zijde, voor: d.voor || null, achter: d.achter || null, plaatsing: d.plaatsing, start: d.start });
    }
    const klaar = ruimOp(r.R, dl, T.B); return { R: klaar.R, doeken: klaar.doeken, omgezet: true };
  } catch { return null; }
}

// onZet(truss, geometrie|null, lokaal-punten): de ankerlijn verhuist mee onder de truss.
export function TrussBlok({ it, el, schrijven, onZet, doeken = [], items = null, plan = null }) {
  const [open, setOpen] = useState(false); const [kijk, setKijk] = useState(false);
  useEffect(() => { if (neemBouwer(it.id)) setOpen(true); }, [it.id]);
  const gebouwd = isTrussBouw(it); const lijnen = isRaster(it.velden?.truss);
  // Oude truss: omzetten bij het openen (pas bewaard bij de eerste wijziging). Lukt dat niet, dan de oude bouwer.
  const start = useMemo(() => (open && gebouwd && !lijnen ? omzetten(it, el) : null), [open, it.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const zet = (t, pts) => onZet(t, pts && !it.velden?.binnen?.lokaal ? vanPunten(it, pts) : null, pts);
  return (
    <div className="fm-truss-blok fm-sectie">
      <TrussVorm it={it} el={el} schrijven={schrijven} zet={zet} onVrij={() => setOpen(true)} />
      {gebouwd && <button type="button" className="fm-wand-mini" onClick={() => setOpen(true)} title="Trussbouwer openen"><TrussZicht it={it} el={el} doeken={doeken} /></button>}
      <button className="fm-knop zwart" onClick={() => setOpen(true)}>{schrijven ? 'Openen in trussbouwer' : 'Bekijken in trussbouwer'}</button>
      {gebouwd && <button className="fm-knop" onClick={() => setKijk(true)}><Icoon naam="scherm" maat={14} /> In 3D bekijken</button>}
      {kijk && <Groot3D it={it} el={el} elementenMap={new Map(doeken.map((d) => [d.id, d]))} onSluit={() => setKijk(false)} />}
      {gebouwd && <FicheKnop item={it} items={items || undefined} elementenMap={new Map([...doeken.map((d) => [d.id, d]), ...(el ? [[el.id, el]] : [])])} plan={plan} klein={false} />}
      {gebouwd && !it.velden.truss.vorm && <span className="fm-sub">{it.velden.truss.stukken.length} stukken: de getekende lijn is enkel nog het ankerpunt.</span>}
      {open && (lijnen || !gebouwd || start
        ? <TrussTeken it={it} el={el} doeken={doeken} schrijven={schrijven} start={start} onZet={zet} onSluit={() => setOpen(false)} />
        : <TrussStudio it={it} el={el} doeken={doeken} schrijven={schrijven} onZet={zet} onSluit={() => setOpen(false)} />)}
    </div>
  );
}
