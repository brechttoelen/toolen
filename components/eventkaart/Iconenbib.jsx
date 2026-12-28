'use client';

// Iconenbibliotheek: kiezen, zoeken, eigen iconen inlezen (SVG, AI, PDF, JSON) en beheren.
import { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { icoonVormen } from './icoon';
import { vormSvg } from './uitvoer';
import { leesIconen } from './importeren';
import { bewaarIconen, wijzigIcoon, wisIcoon } from './opslag';
import { slugVan } from './slug';
import { bevestig, vraagTekst } from '../maps/dialoog';
import { foutTekst } from '../maps/db';
import { Schakelaar } from '../maps/paneelstijl';

export function IcoonBeeld({ icoon, kleur, teken, maat = 28, vorm = 'rond' }) {
  const html = useMemo(() => (icoon ? icoonVormen(icoon.vormen, 5, 5, 9.6, { kleur: kleur || icoon.kleur || '#124c8c', teken: teken || icoon.teken || '#ffffff', achter: vorm, ring: 0 }).map(vormSvg).join('') : ''), [icoon, kleur, teken, vorm]);
  return <svg width={maat} height={maat} viewBox="0 0 10 10" aria-hidden="true" style={{ flex: 'none' }} dangerouslySetInnerHTML={{ __html: html }} />;
}
export default function Iconenbib({ iconen, orgId, schrijven, onSluit, onKies = null, onEigen, gekozen = null }) {
  const [zoek, setZoek] = useState(''); const [bron, setBron] = useState('alle'); const [bezig, setBezig] = useState(''); const [fout, setFout] = useState(''); const [eigenKleur, setEigenKleur] = useState(false); const inv = useRef(null);
  const groepen = useMemo(() => { const m = new Map(); const z = zoek.trim().toLowerCase(); for (const i of iconen.values()) { if (z && !`${i.naam} ${i.categorie}`.toLowerCase().includes(z)) continue; if (bron === 'eigen' ? i.basis : bron === 'basis' ? !i.basis : false) continue; const c = `${i.basis ? '' : 'Eigen · '}${i.categorie}`; if (!m.has(c)) m.set(c, []); m.get(c).push(i); } return [...m.entries()].sort((a, b) => Number(b[0].startsWith('Eigen')) - Number(a[0].startsWith('Eigen')) || a[0].localeCompare(b[0])); }, [iconen, zoek, bron]);
  const eigen = [...iconen.values()].filter((i) => !i.basis).length;
  const lees = async (files) => {
    setFout(''); const l = []; const mis = []; for (const f of files) { setBezig(`${f.name} lezen…`); try { if (f.size > 40e6) throw new Error(`${f.name} is te groot (meer dan 40 MB).`); l.push(...await leesIconen(f, { eigenKleuren: eigenKleur })); } catch (e) { mis.push(e?.message || String(e)); } }
    if (l.length) { setBezig(`${l.length} ${l.length === 1 ? 'icoon' : 'iconen'} bewaren…`); const bezet = new Set(); for (const x of l) { let s = x.sleutel; for (let n = 2; bezet.has(s); n++) s = `${x.sleutel.slice(0, 54)}-${n}`; bezet.add(s); x.sleutel = s; } const dubbel = l.filter((x) => iconen.has(x.sleutel)); if (dubbel.length && !await bevestig(`${dubbel.length} ${dubbel.length === 1 ? 'icoon bestaat' : 'iconen bestaan'} al met dezelfde naam. Vervangen? Kaarten die ze gebruiken, krijgen de nieuwe tekening.`, { ok: 'Vervangen' })) { setBezig(''); return; } try { onEigen(await bewaarIconen(orgId, l.map(({ vormen, ...x }) => ({ ...x, gegevens: { vormen } })))); setBron('eigen'); } catch (e) { mis.push(foutTekst(e)); } }
    setBezig(''); setFout(mis.join(' '));
  };
  const hernoem = async (i) => { const n = await vraagTekst('Naam van het icoon', i.naam); if (!n?.trim()) return; const c = await vraagTekst('Categorie', i.categorie); if (c == null) return; try { onEigen([await wijzigIcoon(i.id, { naam: n.trim().slice(0, 80), categorie: c.trim().slice(0, 40) || 'Eigen' })]); } catch (e) { setFout(foutTekst(e)); } };
  const weg = async (i) => { if (!await bevestig(`"${i.naam}" verwijderen? Op kaarten die het gebruiken, valt het icoon weg.`, { ok: 'Verwijderen', gevaar: true })) return; try { await wisIcoon(i.id); onEigen([], i.sleutel); } catch (e) { setFout(foutTekst(e)); } };
  return createPortal((
    <div className="fm ek-bib-achter" onMouseDown={(e) => { if (e.target === e.currentTarget) onSluit(); }} onKeyDown={(e) => { if (e.key === 'Escape') onSluit(); }}>
      <section className="ek-bib" role="dialog" aria-modal="true" aria-label="Iconenbibliotheek">
        <header><strong>Iconenbibliotheek</strong><input autoFocus type="search" placeholder="Zoeken" aria-label="Icoon zoeken" value={zoek} onChange={(e) => setZoek(e.target.value)} />
          <div className="fm-segment">{[['alle', 'Alle'], ['eigen', `Eigen (${eigen})`], ['basis', 'Basis']].map(([id, n]) => <button key={id} type="button" className={bron === id ? 'aan' : ''} onClick={() => setBron(id)}>{n}</button>)}</div>
          <button type="button" className="fm-knop" onClick={onSluit}>Sluiten</button></header>
        <div className="ek-bib-lijst">
          {groepen.map(([c, l]) => <div key={c}><h4>{c}</h4><div className="ek-bib-raster">{l.map((i) => <div key={i.sleutel} className={`ek-bib-icoon${gekozen === i.sleutel ? ' aan' : ''}`}><button type="button" onClick={() => (onKies ? onKies(i) : i.basis || !schrijven ? null : hernoem(i))} title={i.naam}><IcoonBeeld icoon={i} maat={44} /><span>{i.naam}</span></button>{!i.basis && schrijven && !onKies && <button type="button" className="weg" onClick={() => weg(i)}>Verwijderen</button>}</div>)}</div></div>)}
          {!groepen.length && <p className="fm-sub">{bron === 'eigen' && !zoek ? 'Nog geen eigen iconen.' : 'Geen icoon gevonden.'}</p>}
        </div>
        {schrijven && <footer><input ref={inv} type="file" multiple accept=".svg,.ai,.pdf,.json" hidden onChange={(e) => { const f = [...e.target.files]; e.target.value = ''; lees(f); }} /><button type="button" className="fm-knop zwart" disabled={!!bezig} onClick={() => inv.current.click()}>{bezig || 'Iconen toevoegen (SVG, AI, PDF of set)'}</button><Schakelaar label="Eigen kleuren behouden" titel="Uit: het icoon krijgt op de kaart de kleur die je kiest. Aan: de kleuren uit het bestand blijven." aan={eigenKleur} onWissel={setEigenKleur} />{fout && <p className="ek-fout">{fout}</p>}</footer>}
      </section>
    </div>), document.body);
}
export { slugVan };
