'use client';

import FicheKnop from './FicheKnop';
import { Icoon } from './iconen';
// In het zijpaneel van een stellinglijn: 3D-voorbeeld en de knop naar de stellingbouwer.
import { heeftModule, nietInPakket } from './merk';
import { useEffect, useMemo, useState } from 'react';
import StellingStudio, { StellingDrie } from './StellingStudio';
import { isStellingBouw, stellingDoorgangen, functieNaam } from './stellingbouw';
import { stellingStuklijst as stellingTelling } from './stelling/scene';
import { neemBouwer } from './bouwerSignaal';
import { Groot3D } from './drie3d';
import { StellingPlannen } from './stellingplannen';
import { metDek } from './drie3d';
import { dekControles, dekLast } from './stellingdek';

const f2 = (v) => Number(v).toLocaleString('nl-BE', { maximumFractionDigits: 2 });
// Vrije breedte × hoogte per doorgang (voor de brandweer), niet permanent op het plan maar hier en in de deellink.
export function DoorgangLijst({ st, titel = 'Doorgangen (vrije breedte × hoogte)', kort = false }) {
  const l = stellingDoorgangen(st); if (!l.length) return null;
  if (kort) {
    // Popup: één regel met de krapste maten, de lijst open je zelf.
    const B = Math.min(...l.map((d) => d.B)); const H = Math.min(...l.map((d) => d.H));
    return (
      <details className="fm-dgkort">
        <summary><span>{l.length} {l.length === 1 ? 'doorgang' : 'doorgangen'}</span><small>smalste {f2(B)} m · laagste {f2(H)} m</small></summary>
        <div className="fm-dglijst">{l.map((d) => <div key={d.nr} className={d.fout ? 'fout' : ''}>{d.nr}{d.functie ? ` · ${functieNaam(d.functie)}` : ''}<strong>{f2(d.B)} × {f2(d.H)} m</strong></div>)}</div>
      </details>
    );
  }
  return (
    <div className="fm-dglijst">
      <div className="fm-kop">{titel}</div>
      {l.map((d) => <div key={d.nr} className={d.fout ? 'fout' : ''}>Doorgang {d.nr}{d.functie ? ` · ${functieNaam(d.functie)}` : ''}: <strong>{f2(d.B)} × {f2(d.H)} m</strong>{d.fout ? ` · ${d.fout}` : ''}</div>)}
    </div>
  );
}

export function StellingBlok({ it, el, schrijven, onZet, doeken = [], items = null, elementenMap = null, dek = null, plan = null }) {
  const doekMap = useMemo(() => new Map(doeken.map((d) => [d.id, d])), [doeken]);
  const alles = useMemo(() => new Map([...(elementenMap || new Map()), ...doekMap]), [elementenMap, doekMap]);
  const opDekSt = useMemo(() => (items ? metDek(it, items, alles) : it.velden?.stelling), [it, items, alles]);
  const controles = useMemo(() => (items && isStellingBouw(it) ? dekControles(it, items, alles) : []), [it, items, alles]);
  const last = useMemo(() => (items && isStellingBouw(it) ? dekLast(it, items, alles) : null), [it, items, alles]);
  const [open, setOpen] = useState(false); const [kijk, setKijk] = useState(false);
  useEffect(() => { if (neemBouwer(it.id) && heeftModule('stelling')) setOpen(true); }, [it.id]);
  const gebouwd = isStellingBouw(it);
  const n = gebouwd ? Object.keys(it.velden.stelling.vakken).length : 0;
  return (
    <div className="fm-truss-blok fm-sectie">
      {gebouwd && <button type="button" className="fm-wand-mini" onClick={() => heeftModule('stelling') && setOpen(true)} title="Stellingbouwer openen"><StellingDrie st={opDekSt} doekMap={alles} mini /></button>}
      {!heeftModule('stelling') ? <p className="fm-sub" style={{ margin: '6px 0' }}>{nietInPakket('stelling')}</p> : <button className="fm-knop zwart" onClick={() => setOpen(true)}>{gebouwd ? (schrijven ? 'Openen in stellingbouwer' : 'Bekijken in stellingbouwer') : 'Stelling bouwen in 3D (brug, podium, tribune)'}</button>}
      {gebouwd && <button className="fm-knop" onClick={() => setKijk(true)}><Icoon naam="scherm" maat={14} /> In 3D bekijken</button>}
      {gebouwd && <FicheKnop item={it} items={items || undefined} elementenMap={alles} plan={plan} klein={false} />}
      {gebouwd && last && last.kg > 0 && <span className="fm-sub">Op het dek: ± {last.kg} kg, gemiddeld {last.perM2} kg/m² (max. {last.max} kg/m²{last.eigen ? '' : ', standaard'})</span>}
      {controles.length > 0 && <div className="fm-dglijst">{controles.map((c, k) => <div key={k} className="fout">{c.tekst}</div>)}</div>}
      {kijk && <Groot3D it={it} el={el} schrijven={schrijven} items={items} elementenMap={alles} onSluit={() => setKijk(false)} />}
      {gebouwd && <DoorgangLijst st={it.velden.stelling} />}
      {gebouwd && it.id && <StellingPlannen planId={it.plan_id} itemId={it.id} schrijven={schrijven} />}
      {gebouwd && <span className="fm-sub">{n} vakken · {stellingTelling(it.velden.stelling).reduce((a, x) => a + x.aantal, 0)} onderdelen. De getekende lijn is het ankerpunt.</span>}
      {open && <StellingStudio it={it} el={el} doeken={doeken} schrijven={schrijven} dek={gebouwd ? dek : null} dekFouten={controles} dekLast={last} onZet={(stelling, extra) => onZet(stelling, extra)} onSluit={() => setOpen(false)} />}
    </div>
  );
}
