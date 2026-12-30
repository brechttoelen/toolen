'use client';

// Verschillende kaarten na elkaar buiten beeld tekenen en samen als zip bewaren.
import { useEffect, useRef, useState } from 'react';
import { sceneVan, useOndergrond } from './motor';
import { zipBestand } from './uitvoer';

// taak: { id, naam, inst, maak(scene, stap) → { naam, blob } }
function Tekenaar({ taak, alles, setBezig, onKlaar, onFout }) {
  const grond = useOndergrond(taak.inst); const gedaan = useRef(false);
  useEffect(() => { if (gedaan.current || (!grond.vers && !grond.fout)) return; if (grond.fout) { gedaan.current = true; onFout(new Error(`${taak.naam}: ${grond.fout}`)); return; } if (!grond.og) return; gedaan.current = true; (async () => { try { onKlaar(await taak.maak(await sceneVan(taak.inst, grond, alles), (t) => setBezig(`${taak.naam}: ${t} tekenen`))); } catch (e) { onFout(e); } })(); }, [grond]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
export function useRij({ alles, setBezig, setFout }) {
  const [rij, setRij] = useState([]); const klaar = useRef([]); const zip = useRef(''); const stop = () => { setRij([]); setBezig(''); };
  const start = (taken, naam) => { if (!taken.length) return; setFout(''); klaar.current = []; zip.current = naam; setBezig(`${taken[0].naam} tekenen`); setRij(taken); };
  const volgende = async (f) => { klaar.current.push(f); if (rij.length > 1) { setBezig(`${rij[1].naam} tekenen`); setRij(rij.slice(1)); return; } try { setBezig('Bestand maken'); await zipBestand(klaar.current, zip.current); } catch (e) { setFout(e?.message || String(e)); } stop(); };
  return { start, tekenaar: rij[0] ? <Tekenaar key={rij[0].id} taak={rij[0]} alles={alles} setBezig={setBezig} onKlaar={volgende} onFout={(e) => { setFout(e?.message || String(e)); stop(); }} /> : null };
}
