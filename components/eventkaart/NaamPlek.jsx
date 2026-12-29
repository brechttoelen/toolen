'use client';

import { Keuze, Segment } from './velden';
import { KANTEN, breuken, breukVan, kantVan } from './naamstijl';

// Kant en regels van de naam bij één icoon, of bij alle iconen van een regel tegelijk.
export default function NaamPlek({ plekken, naamplek, taal, onZet }) {
  const p = plekken[0]; if (!p) return null; const np = naamplek?.[p.sleutel]; const K = new Set(plekken.map((q) => kantVan(naamplek?.[q.sleutel]))); const een = plekken.length === 1; const splits = een ? breuken(p.naamtekst) : []; const kan = plekken.some((q) => breuken(q.naamtekst).length);
  return <>{plekken.some((q) => !q.plaatje) && <><span className="ek-kopje">Kant van de naam</span><Segment label="Kant van de naam" waarde={K.size === 1 ? [...K][0] : ''} opties={KANTEN} onZet={(kant) => onZet(plekken, { kant })} /></>}
    {kan && <Keuze label="Naam op" waarde={!np?.breek ? '' : een ? String(breukVan(np, p.naamtekst, taal)) : 'auto'} opties={[['', 'Eén regel'], ...(een ? splits : [['auto', 'Twee regels']])]} onZet={(v) => onZet(plekken, { breek: !v ? null : v === 'auto' ? { auto: true } : { ...(np?.breek || { auto: true }), [taal]: Number(v) } })} />}</>;
}
