'use client';

// Verschillende kaarten na elkaar buiten beeld tekenen en samen als zip bewaren.
import { useEffect, useRef, useState } from 'react';
import { sceneVan, useOndergrond } from './motor';
import { bewaarBestand, zipBestand } from './uitvoer';

// taak: { id, naam, inst, maak(scene, stap) → { naam, blob } }
function Tekenaar({ taak, alles, setBezig, onKlaar, onFout }) {
  const grond = useOndergrond(taak.inst); const gedaan = useRef(false);
  useEffect(() => { if (gedaan.current || (!grond.vers && !grond.fout)) return; if (grond.fout) { gedaan.current = true; onFout(new Error(`${taak.naam}: ${grond.fout}`)); return; } if (!grond.og) return; gedaan.current = true; (async () => { let f; try { f = await taak.maak(await sceneVan(taak.inst, grond, alles), (t) => setBezig(`${taak.naam}: ${t} tekenen`)); } catch (e) { onFout(e); return; } onKlaar(f); })(); }, [grond]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
export function useRij({ alles, setBezig, setFout }) {
  const [rij, setRij] = useState([]); const [klaar, setKlaar] = useState(''); const af = useRef([]); const mis = useRef([]); const zip = useRef('');
  const start = (taken, naam) => { if (!taken.length) return; setFout(''); setKlaar(''); af.current = []; mis.current = []; zip.current = naam; setBezig(`${taken[0].naam} tekenen`); setRij(taken); };
  // Mislukt er één, dan gaan de andere gewoon door; op het einde staat erbij wat er ontbreekt.
  const volgende = async () => {
    if (rij.length > 1) { setBezig(`${rij[1].naam} tekenen`); setRij(rij.slice(1)); return; }
    const L = af.current; try { setBezig('Bestand maken'); if (L.length === 1) { bewaarBestand(L[0].blob, L[0].naam); setKlaar(`Klaar: ${L[0].naam}`); } else if (L.length) { await zipBestand(L, zip.current); setKlaar(`Klaar: ${L.length} bestanden in ${zip.current}.zip`); } } catch (e) { mis.current.push(e?.message || String(e)); }
    if (mis.current.length) setFout(mis.current.join(' ')); setRij([]); setBezig('');
  };
  return { start, klaar, tekenaar: rij[0] ? <Tekenaar key={rij[0].id} taak={rij[0]} alles={alles} setBezig={setBezig} onKlaar={(f) => { af.current.push(f); return volgende(); }} onFout={(e) => { const m = e?.message || String(e); mis.current.push(m.startsWith(rij[0].naam) ? m : `${rij[0].naam}: ${m}`); return volgende(); }} /> : null };
}
