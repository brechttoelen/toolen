'use client';

// Van instellingen naar tekening, voor de drie schermen van de eventkaart.
import { useEffect, useMemo, useRef, useState } from 'react';
import { bladProjectie, bboxVan } from './projectie';
import { haalBronnen } from './bron';
import { haalRaster } from './raster';
import { maakScene } from './scene';
import { laadLettertypen, sleutelVan, zetEigenLettertypen } from './lettertype';
import { BASIS_ICONEN } from './basisiconen';
import { rekenOndergrond } from './reken';

let werker = null; let teller = 0; const wacht = new Map();
function reken(a) {
  if (werker === null) { try { werker = new Worker(new URL('./werker.js', import.meta.url), { type: 'module' }); werker.onmessage = (e) => { const w = wacht.get(e.data.nr); wacht.delete(e.data.nr); if (!w) return; if (e.data.fout) w.nee(new Error(e.data.fout)); else w.ja(e.data.uit); }; werker.onerror = () => { werker = false; for (const w of wacht.values()) { try { w.ja(rekenOndergrond(w.a)); } catch (f) { w.nee(f); } } wacht.clear(); }; } catch { werker = false; } }
  if (!werker) return new Promise((ok) => setTimeout(ok, 0)).then(() => rekenOndergrond(a));
  return new Promise((ja, nee) => { teller += 1; wacht.set(teller, { ja, nee, a }); werker.postMessage({ nr: teller, ...a }); });
}

export function iconenKaart(eigen) { const m = new Map(BASIS_ICONEN.map((i) => [`basis-${i.sleutel}`, { ...i, sleutel: `basis-${i.sleutel}`, basis: true }])); for (const e of eigen || []) if (e.soort === 'icoon' && Array.isArray(e.gegevens?.vormen)) m.set(e.sleutel, { id: e.id, sleutel: e.sleutel, naam: e.naam, categorie: e.categorie, kleur: e.kleur, teken: e.teken, vormen: e.gegevens.vormen, woord: e.gegevens.woord || null }); return m; }
export function registreerLettertypen(eigen) { zetEigenLettertypen((eigen || []).filter((e) => e.soort === 'lettertype' && /^data:/.test(e.gegevens?.url || '')).map((e) => ({ id: e.sleutel, naam: e.naam, url: e.gegevens.url }))); }

const bewaard = new Map(); // de laatste paar ondergronden, zodat wisselen tussen tabs niets kost
export function bladVan(inst, extra = 0) { return inst?.uitsnede ? { ...inst.uitsnede, papier: inst.papier, afloop: extra || Number(inst.papier.afloop) || 0 } : null; }
export function useOndergrond(inst, extra = 0) {
  const blad = useMemo(() => bladVan(inst, extra), [inst.uitsnede, inst.papier, extra]); // eslint-disable-line react-hooks/exhaustive-deps
  const metBomen = (inst.bomen?.zones || []).some((z) => z.wijze === 'gemeten'); const metRaster = metBomen || inst.ondergrond.zee === 'peil' || (inst.ondergrond.hoogtes && inst.toon.gebouwen);
  const sleutel = blad ? JSON.stringify([blad, inst.ondergrond, metRaster]) : ''; const [st, zet] = useState({ sleutel: '', og: null, bomen: [], bezig: '', fout: '', meldingen: [] }); const [poging, setPoging] = useState(0);
  useEffect(() => {
    if (!blad) return undefined; const klaar = bewaard.get(sleutel); if (klaar) { zet({ ...klaar, sleutel, blad, bezig: '', fout: '' }); return undefined; }
    const stop = new AbortController(); const t = setTimeout(async () => {
      try {
        zet((s) => ({ ...s, bezig: 'Kaartgegevens ophalen', fout: '' })); const proj = bladProjectie(blad); const bbox = bboxVan(proj, 30);
        const [bronnen, raster] = await Promise.all([haalBronnen(bbox, { bron: inst.ondergrond.bron, signal: stop.signal, stap: (x) => { if (!stop.signal.aborted) zet((s) => ({ ...s, bezig: x })); } }), metRaster ? haalRaster(bbox, { signal: stop.signal }) : null]); if (stop.signal.aborted) return;
        zet((s) => ({ ...s, bezig: 'Kaart tekenen' })); const { meldingen, ...b } = bronnen; const uit = await reken({ bronnen: b, raster, blad, opties: inst.ondergrond, bomen: !!raster }); if (stop.signal.aborted) return;
        const m = [...meldingen]; if (metRaster && !raster) m.push('Er zijn hier geen hoogtegegevens: gebouwen krijgen een vaste hoogte, bomen meten en zeepeil werken niet.');
        const r = { og: uit.og, bomen: uit.bomen, meldingen: m }; bewaard.set(sleutel, r); if (bewaard.size > 5) bewaard.delete(bewaard.keys().next().value); zet({ ...r, sleutel, blad, bezig: '', fout: '' });
      } catch (e) { if (!stop.signal.aborted) zet((s) => ({ ...s, bezig: '', fout: e?.message || String(e) })); }
    }, 250);
    return () => { clearTimeout(t); stop.abort(); };
  }, [sleutel, poging]); // eslint-disable-line react-hooks/exhaustive-deps
  return { ...st, vers: st.sleutel === sleutel, opnieuw: () => setPoging((n) => n + 1) };
}
const nodig = (inst) => { const s = [500, 600, 700].map((g) => sleutelVan('montserrat', g)); s.push(sleutelVan('montserrat', Number(inst.iconen.labelGewicht)), sleutelVan(inst.straten.familie, Number(inst.straten.gewicht))); if (inst.titel.aan) s.push(sleutelVan(inst.titel.familie, 700)); for (const x of inst.los) if (x.soort === 'tekst') s.push(sleutelVan(x.familie || 'montserrat', Number(x.gewicht) || 600, !!x.cursief)); return [...new Set(s)]; };
// De tekening zelf. Snelle wijzigingen na elkaar worden samengenomen.
export function useScene(inst, grond, gegevens, { extra = 0, voor = 'druk', taal = null } = {}) {
  const [scene, setScene] = useState(null); const [fout, setFout] = useState(''); const lettersKlaar = useRef(''); const heb = useRef(false);
  useEffect(() => {
    if (!inst.uitsnede) return undefined; let weg = false; if (heb.current && !grond.vers && !grond.fout) return undefined; // de vorige tekening blijft staan tot de nieuwe ondergrond er is
    const t = setTimeout(async () => {
      try {
        const n = nodig(inst); if (lettersKlaar.current !== n.join()) { await laadLettertypen(n).catch(() => laadLettertypen(['montserrat-600'])); lettersKlaar.current = n.join(); } if (weg) return;
        const proj = bladProjectie(bladVan(inst, extra)); // Bij een nieuwe uitsnede hoort de oude ondergrond nog bij het vorige middelpunt: dan even zonder.
        const s = maakScene(inst, { proj, og: grond.vers ? grond.og : null, bomen: grond.vers ? grond.bomen : [], voor, taal, ...gegevens }); s.proj = proj; if (!weg) { heb.current = true; setScene(s); setFout(''); }
      } catch (e) { if (!weg) setFout(e?.message || String(e)); }
    }, 60);
    return () => { weg = true; clearTimeout(t); };
  }, [inst, grond.og, grond.vers, grond.fout, grond.bomen, gegevens, extra, voor, taal]);
  return { scene, fout };
}
// Eén tekening buiten het scherm om, bijvoorbeeld om alle versies na elkaar te exporteren.
export async function sceneVan(inst, grond, gegevens, { voor = 'druk' } = {}) { await laadLettertypen(nodig(inst)).catch(() => laadLettertypen(['montserrat-600'])); return maakScene(inst, { proj: bladProjectie(bladVan(inst)), og: grond.og, bomen: grond.bomen, voor, taal: null, ...gegevens }); }
