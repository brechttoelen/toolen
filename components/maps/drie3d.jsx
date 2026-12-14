'use client';

import { Icoon } from './iconen';
// 3D van een vrij gebouwde B-matrix wand of truss: klein (zweefkaartje, pop-up) en over het hele scherm.
import { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { createPortal } from 'react-dom';
import TerugKnop from './TerugKnop';
import { WandZicht } from './WandStudio';
import { TrussZicht, trussPrims, zetTrussType } from './TrussStudio';
import { dekPrims, opDek } from './stellingdek';
import { isWand, isVrij } from './framewand';
import { isTrussBouw } from './trussbouw';
import { isStellingBouw } from './stellingbouw';
import { isCameraStelling } from './tvcamera';
import { StellingDrie, zonderDoeken } from './StellingStudio';
import { StellingPlannen } from './stellingplannen';
import { RenderKnoppen } from './renders';
import { isTentBouw, tentGroep } from './tentbouw';
import { TentDrie, MELDING_TENT } from './TentStudio';
import { isContainerDeel, unitGroep, containerPrims } from './containerbouw';
import { webglKan } from './StellingStudio';
import { publiekeUrl } from './db';

const DrieGL = dynamic(() => import('./TentDrieGL'), { ssr: false, loading: () => <div className="fm-wz fm-sub" style={{ display: 'grid', placeItems: 'center' }}>3D laden…</div> });
const FotoGL = dynamic(() => import('./TentDrieGL').then((m) => m.TentFotoBeeld), { ssr: false, loading: () => null });
// Units en containers (ook schakelunits): de hele groep die tegen elkaar staat, zoals in de containerbouwer.
export const isUnit3d = (it, el) => !!it && isContainerDeel(el) && !!it.parameters?.midden;
function UnitDrie({ it, el, items = null, elementenMap, mini = false }) {
  const [gl, setGl] = useState(false); useEffect(() => { setGl(webglKan()); }, []);
  const groep = useMemo(() => unitGroep(it, el, items || [it], elementenMap || new Map()), [it, el, items, elementenMap]);
  const prims = useMemo(() => { if (!gl) return null; const dm = new Map([...(elementenMap || new Map()).values()].filter((x) => x.tekenwijze === 'doek').map((d) => [d.id, d])); return containerPrims(groep, null, { doekMap: dm, url: publiekeUrl }); }, [gl, groep, elementenMap]);
  if (!gl) return <div className={`fm-wz${mini ? ' mini' : ''} fm-sub`} style={{ display: 'grid', placeItems: 'center' }}>3D is niet beschikbaar in deze browser.</div>;
  // Klein (zweefkaartje): een foto van de 3D, geen levende 3D bij elke muisbeweging.
  if (mini) return <FotoGL prims={prims} sleutel={`unit|${groep.map((g) => `${g.it.id}:${g.it.rev || 0}`).join(',')}`} terugval={<div className="fm-wz mini fm-sub" style={{ display: 'grid', placeItems: 'center' }}>3D laden…</div>} />;
  return <DrieGL prims={prims} matenKnop />;
}

// stelling3d: een vaste stelling uit de bibliotheek (bv. een camerastelling) met een 3D-voorbeeld.
// Een tent (kader, boog, pagode, vouwtent) op het plan heeft altijd een 3D-vorm.
export const isTent3d = (it, el) => !!it && isTentBouw(el) && !!it.parameters?.midden;
export const heeft3d = (it, el) => !!it && !!el && (!!el.eigenschappen?.stelling3d || isTent3d(it, el) || isUnit3d(it, el) || (it.geometrie?.type === 'LineString' && ((isWand(el) && isVrij(it)) || isTrussBouw(it) || isStellingBouw(it))));

// Stelling met wat op het dek staat (binnenplan van de stelling): de prims gaan mee in de 3D (niet bewaard).
const dekCache = new WeakMap();
export function metDek(it, items, elementenMap) {
  const st = it?.velden?.stelling; if (!st || !items?.length || !opDek(it, items).length) return st;
  const k = `${opDek(it, items).map((x) => `${x.id}:${x.updated_at || ''}:${JSON.stringify(x.velden?.binnen?.lokaal)}:${JSON.stringify(x.velden?.wand || x.velden?.truss || '')}`).join('|')}`;
  const c = dekCache.get(st); if (c?.k === k) return c.v;
  const v = { ...st, _opDek: dekPrims(it, items, elementenMap, { trussBouw: { trussPrims, zetTrussType }, url: publiekeUrl }) };
  dekCache.set(st, { k, v }); return v;
}
const doekenVan = (elementenMap) => [...elementenMap.values()].filter((x) => x.tekenwijze === 'doek');
// Vaste stelling uit de bibliotheek; een camerastelling krijgt haar camera op het dek, gedraaid zoals de kop op het plan
// (parameters.kop_rot). Per element en draaiing onthouden, zodat de 3D niet bij elke render opnieuw bouwt.
const vast3dCache = new WeakMap();
function vast3d(it, el) {
  const st = el?.eigenschappen?.stelling3d; if (!st || !isCameraStelling(el)) return st;
  const rot = Number(it?.parameters?.kop_rot) || 0; const c = vast3dCache.get(st) || new Map();
  if (!c.has(rot)) { c.set(rot, { ...st, camera: { deel: '0', vak: Object.keys(st.vakken || {})[0] || '0,0', u: 0.5, v: 0.5, rot } }); vast3dCache.set(st, c); }
  return c.get(rot);
}

export function Mini3D({ it, el, elementenMap, items = null }) {
  if (!heeft3d(it, el)) return null;
  if (isTent3d(it, el)) return <TentDrie it={it} el={el} groep={items ? tentGroep(it, el, items, elementenMap) : null} items={items} doekMap={elementenMap} vloer={!!it.velden?.vloer} mini />;
  if (isUnit3d(it, el)) return <UnitDrie it={it} el={el} items={items} elementenMap={elementenMap} mini />;
  if (el.eigenschappen?.stelling3d && !isStellingBouw(it)) return <StellingDrie st={vast3d(it, el)} mini />;
  if (isStellingBouw(it)) return <StellingDrie st={metDek(it, items, elementenMap)} doekMap={elementenMap} mini />;
  return isTrussBouw(it) ? <TrussZicht it={it} el={el} doeken={doekenVan(elementenMap)} /> : <WandZicht it={it} el={el} elementenMap={elementenMap} />;
}

// plannen = vaste lijst plannen van de stellingbouwer (deellink); anders worden ze opgehaald.
// vast = deellink met enkel deze 3D: geen sluitknop.
export function Groot3D({ it, el, elementenMap, naam, onSluit, schrijven = false, plannen = null, items = null, vast = false }) {
  const [doekUit, setDoekUit] = useState(false);
  useEffect(() => {
    const t = (e) => { if (e.key === 'Escape' && !vast) { e.stopPropagation(); e.preventDefault(); onSluit(); } };
    window.addEventListener('keydown', t, true); return () => window.removeEventListener('keydown', t, true);
  }, [onSluit, vast]);
  if (!heeft3d(it, el) || typeof document === 'undefined') return null;
  return createPortal(
    <div className="fm fm-3d-groot" role="dialog" aria-label="3D-weergave">
      <div className="fm-3d-kop">{!vast && <TerugKnop onClick={onSluit} />}<strong>{naam || it.naam || el.naam}</strong>{(isStellingBouw(it) || el.eigenschappen?.stelling3d || isTent3d(it, el)) ? <span className="fm-sub fm-3d-indicatief" title={isTent3d(it, el) ? MELDING_TENT : 'Indicatieve 3D-weergave. Enkel de plannen van de stellingbouwer zijn bindend.'}>{isTent3d(it, el) ? MELDING_TENT : 'Indicatieve 3D. Enkel het plan van de stellingbouwer is bindend.'}</span> : <span className="fm-sub">1 vinger draaien · 2 vingers verschuiven en zoomen</span>}<span style={{ flex: 1 }} /><RenderKnoppen renders={it.velden?.renders} />{isStellingBouw(it) && it.id && <StellingPlannen planId={it.plan_id} itemId={it.id} schrijven={schrijven} compact kop vast={plannen} />}{((isStellingBouw(it) && (it.velden.stelling.doeken?.length > 0 || (it.velden.stelling.delen || []).some((d) => d.doeken?.length))) || (isTrussBouw(it) && it.velden?.truss?.doeken?.length > 0)) && <button type="button" className={`fm-knop fm-sb-oog${doekUit ? ' uit' : ''}`} aria-pressed={!doekUit} title={doekUit ? 'Doeken tonen' : 'Doeken verbergen (de constructie zien)'} onClick={() => setDoekUit((x) => !x)}><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" />{doekUit && <path d="M3 3l18 18" />}</svg>Doeken</button>}</div>
      <div className="fm-3d-zicht">{isUnit3d(it, el) ? <UnitDrie it={it} el={el} items={items} elementenMap={elementenMap} /> : isTent3d(it, el) ? <TentDrie it={it} el={el} groep={items ? tentGroep(it, el, items, elementenMap) : null} items={items} doekMap={elementenMap} vloer={!!it.velden?.vloer} matenKnop /> : el.eigenschappen?.stelling3d && !isStellingBouw(it) ? <StellingDrie st={vast3d(it, el)} /> : isStellingBouw(it) ? <StellingDrie st={doekUit ? zonderDoeken(metDek(it, items, elementenMap)) : metDek(it, items, elementenMap)} doekMap={elementenMap} /> : isTrussBouw(it) ? <TrussZicht groot it={it} el={el} doeken={doekenVan(elementenMap)} zonderDoek={doekUit} /> : <WandZicht groot it={it} el={el} elementenMap={elementenMap} />}</div>
    </div>,
    document.body,
  );
}

// Klikbaar voorbeeld dat de 3D over het hele scherm opent.
export function Knop3D({ it, el, elementenMap, onOpen, tekst = 'In 3D bekijken', items = null }) {
  if (!heeft3d(it, el)) return null;
  return (
    <button type="button" className="fm-bs-lees-3d" title="In 3D bekijken over het hele scherm" onClick={onOpen}>
      <Mini3D it={it} el={el} elementenMap={elementenMap} items={items} />
      <span className="fm-bs-lees-3d-tip"><Icoon naam="scherm" maat={14} /> {tekst}</span>
    </button>
  );
}
