'use client';

// Toevoegen uit het plan: eerst een soort kiezen, dan licht enkel die soort op. De kaart zelf blijft zichtbaar.
import { useEffect, useMemo, useState } from 'react';
import { Segment } from './velden';
import { itemNaam } from './uitplan';
import { tekstIn } from './instellingen';
import { planVormen, raakPlan } from './planvormen';
import { soortenLijst, pasKeuzeToe, bestaandeRegel, zoekPlat, isTechniek } from './plansoorten';

const ORANJE = '#d94f00'; const NAVY = '#022056';
const pad = (l, dicht) => l.map((c, i) => `${i ? 'L' : 'M'}${c[0].toFixed(2)} ${c[1].toFixed(2)}`).join('') + (dicht ? 'Z' : '');
// Waar komt het bolletje van een vorm? Bij een lijn in het midden van de lijn zelf.
export const ankerVan = (v) => (v.p[0] ? v.p[0] : v.v[0] ? [(v.k[0] + v.k[2]) / 2, (v.k[1] + v.k[3]) / 2] : v.l[0] ? v.l[0][Math.floor(v.l[0].length / 2)] : null);

export function useToevoegen({ actief, d, regels, op, parcours, proj, blad, zetRegels, maakRegel, onKlaar, onStijl, stapTerug }) {
  const [soortId, setSoortId] = useState(null); const [gekozen, setGekozen] = useState(() => new Set()); const [wijze, setWijze] = useState('alle'); const [zoek, setZoek] = useState(''); const [toon, setToon] = useState('nieuw'); const [tech, setTech] = useState(false); const [ver, setVer] = useState(false); const [melding, setMelding] = useState(null); const [hier, setHier] = useState(null); const [apart, setApart] = useState(false);
  useEffect(() => { if (!actief) { setSoortId(null); setZoek(''); setMelding(null); setHier(null); } const t = setTimeout(() => blad.current?.pas(), 60); return () => clearTimeout(t); }, [actief, blad]);
  const vast = useMemo(() => new Set(parcours), [parcours]); const soorten = useMemo(() => (actief ? soortenLijst(d.items, d.lagen, d.elementenMap, op, vast) : []), [actief, d, op, vast]); const soort = soorten.find((s) => s.sleutel === soortId) || null;
  const vormen = useMemo(() => (actief && proj ? planVormen(d.items.filter((i) => !vast.has(i.id)), proj, '') : []), [actief, proj, d.items, vast]); const mijn = useMemo(() => { if (!soort) return []; const ids = new Set(soort.items.map((i) => i.id)); return vormen.filter((v) => ids.has(v.it.id)); }, [soort, vormen]); const naam = (it) => itemNaam(it, d.elementenMap.get(it.element_id));
  const buiten = useMemo(() => { const ids = new Set(vormen.map((v) => v.it.id)); return new Set(soorten.filter((s) => !s.items.some((i) => ids.has(i.id))).map((s) => s.sleutel)); }, [soorten, vormen]);
  const sluit = () => { setSoortId(null); setTimeout(() => blad.current?.pas(), 60); };
  const open = (s, enkel = null) => {
    const al = s.items.filter((i) => op.has(i.id)).map((i) => i.id); setSoortId(s.sleutel); setApart(false); setMelding(null); setHier(null); setWijze(enkel ? 'zelf' : 'alle'); setGekozen(new Set(enkel ? [...al, enkel] : s.items.map((i) => i.id)));
    const V = vormen.filter((v) => (enkel ? v.it.id === enkel : s.items.some((i) => i.id === v.it.id))); if (V.length) setTimeout(() => blad.current?.toonVak([Math.max(0, Math.min(...V.map((v) => v.k[0]))), Math.max(0, Math.min(...V.map((v) => v.k[1]))), Math.min(proj.b, Math.max(...V.map((v) => v.k[2]))), Math.min(proj.h, Math.max(...V.map((v) => v.k[3])))], { max: enkel ? 6 : 3 }), 60);
  };
  const isTech = (it) => isTechniek(d.elementenMap.get(it.element_id), d.lagen.find((l) => l.id === it.laag_id));
  const wissel = (id) => setGekozen((g) => { const n = new Set(g); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const tik = (p) => {
    const z = blad.current.z();
    if (soort) { let b = null; for (const v of mijn) { const a = ankerVan(v); const x = a ? Math.hypot(a[0] - p[0], a[1] - p[1]) * z : 99; if (x < 22 && (!b || x < b.x)) b = { x, id: v.it.id }; } const id = b?.id || raakPlan(mijn, p, z)[0]?.id; if (id) wissel(id); return; }
    setMelding(null); setHier(raakPlan(vormen, p, z).sort((a, b) => Number(isTech(a)) - Number(isTech(b))));
  };
  const erbij = soort ? soort.items.filter((i) => gekozen.has(i.id) && !op.has(i.id)).length : 0; const eraf = soort ? soort.items.filter((i) => !gekozen.has(i.id) && op.has(i.id)).length : 0;
  const zet = () => { const u = pasKeuzeToe({ regels, items: d.items, op, soort, gekozen, volg: wijze === 'alle', maak: maakRegel, apart }); zetRegels(u.regels); sluit(); setZoek(''); setMelding({ tekst: `${soort.naam}: ${[u.erbij && `${u.erbij} op de kaart`, u.eraf && `${u.eraf} weggehaald`].filter(Boolean).join(', ')}`, regel: u.regels.some((r) => r.id === u.nieuw) ? u.nieuw : null }); };
  const bij = soort ? bestaandeRegel(regels, d.items, soort) : null; const terug = () => { stapTerug(); setMelding(null); };

  const laag = (z) => { if (!proj) return null; const veel = mijn.length > 45; return <g><rect width={proj.b} height={proj.h} fill="#fff" fillOpacity={soort ? 0.5 : 0} pointerEvents="none" />{mijn.map((v) => { const aan = gekozen.has(v.it.id); const al = op.has(v.it.id); const k = aan ? (al ? NAVY : ORANJE) : '#fff'; const rand = aan ? '#fff' : NAVY; const a = ankerVan(v); const r = (veel ? 7 : 12) / z; return <g key={v.it.id}>{v.v.map((x, i) => <path key={`v${i}`} d={x.map((q) => pad(q, true)).join('')} fill={k} fillOpacity={aan ? 0.45 : 0.6} stroke={aan ? k : NAVY} strokeWidth={1.4 / z} fillRule="evenodd" />)}{v.l.map((x, i) => <g key={`l${i}`}><path d={pad(x)} fill="none" stroke="#fff" strokeWidth={6 / z} strokeLinecap="round" /><path d={pad(x)} fill="none" stroke={aan ? k : '#8a97ab'} strokeWidth={3.4 / z} strokeLinecap="round" /></g>)}{a && <><circle cx={a[0]} cy={a[1]} r={r} fill={k} stroke={rand} strokeWidth={2 / z} />{!veel && <path d={aan ? `M${a[0] - 5 / z} ${a[1]}l${3.6 / z} ${3.8 / z}l${6.4 / z} ${-7.4 / z}` : `M${a[0] - 5 / z} ${a[1]}h${10 / z}M${a[0]} ${a[1] - 5 / z}v${10 / z}`} fill="none" stroke={rand} strokeWidth={2.2 / z} strokeLinecap="round" strokeLinejoin="round" />}</>}</g>; })}</g>; };

  const q = zoekPlat(zoek).trim(); const past = (s) => !q || zoekPlat(s.naam).includes(q); const nogNiet = (s) => toon === 'alles' || s.al < s.items.length; const zicht = soorten.filter((s) => past(s) && nogNiet(s)); const gewoon = zicht.filter((s) => !s.techniek && !buiten.has(s.sleutel)); const weg = zicht.filter((s) => !s.techniek && buiten.has(s.sleutel)); const techniek = zicht.filter((s) => s.techniek); const getekend = gewoon.filter((s) => s.laag); const materiaal = gewoon.filter((s) => !s.laag);
  const losse = q.length > 1 ? d.items.filter((i) => !vast.has(i.id) && String(i.naam || '').trim() && zoekPlat(i.naam).includes(q) && (toon === 'alles' || !op.has(i.id)) && soorten.some((s) => s.items.includes(i))).slice(0, 20) : [];
  const Rij = ({ s }) => <button type="button" className="ek-soort" onClick={() => open(s)}><span>{s.naam}</span><small>{toon === 'alles' ? (s.al === s.items.length ? 'Op de kaart' : s.al ? `${s.al} van ${s.items.length}` : s.items.length) : s.items.length - s.al}</small></button>; const LosRij = ({ it }) => { const s = soorten.find((x) => x.items.includes(it)); return s ? <button type="button" className="ek-soort" onClick={() => open(s, op.has(it.id) ? null : it.id)}><span>{naam(it)}<em>{s.naam}</em></span>{op.has(it.id) && <small>Op de kaart</small>}</button> : null; };
  const inBeeld = mijn.length; const n = soort ? soort.items.length : 0;
  const paneel = (
    <aside className="ek-paneel ek-toevoeg fm-lijf">
      {soort ? <div className="ek-keuzevoet los"><header><div><strong>{soort.naam}</strong><span>{n} in het plan{inBeeld < n ? `, ${inBeeld} op dit blad` : ''}{soort.al ? `. ${soort.al} ${soort.al === 1 ? 'staat' : 'staan'} al op de kaart` : ''}</span></div><button type="button" className="fm-knop" onClick={sluit}>Lijst</button></header>
        <Segment label="Welke" waarde={wijze} opties={[['alle', 'Allemaal'], ['zelf', 'Zelf aantikken']]} onZet={(v) => { setWijze(v); setGekozen(new Set(soort.items.filter((i) => v === 'alle' || op.has(i.id)).map((i) => i.id))); }} />
        <p>{wijze === 'alle' ? 'Tik er op de kaart een aan om hem weg te laten.' : 'Tik op de kaart aan wat je wil.'}</p>
        {bij && erbij > 0 && <Segment label="Bij welke regel" waarde={apart ? 'nieuw' : 'bij'} opties={[['bij', `Bij "${tekstIn(bij.naam)}"`], ['nieuw', 'Aparte regel']]} onZet={(v) => setApart(v === 'nieuw')} />}
        <button type="button" className="fm-knop zwart groot" disabled={!erbij && !eraf} onClick={zet}>{erbij && eraf ? `${erbij} erbij, ${eraf} weg` : erbij ? `${erbij} op de kaart zetten` : eraf ? `${eraf} van de kaart halen` : gekozen.size ? 'Staat al op de kaart' : 'Tik eerst iets aan'}</button></div>
        : <><div className="ek-toevoeg-kop"><input type="search" className="ek-zoek" placeholder="Zoek in het plan" aria-label="Zoek in het plan" value={zoek} onChange={(e) => { setZoek(e.target.value); setHier(null); }} /><Segment label="Toon" waarde={toon} opties={[['nieuw', 'Nog niet op de kaart'], ['alles', 'Alles']]} onZet={setToon} /></div>
          <div className="ek-soortlijst">
            {hier && <><h5>Op deze plek<button type="button" className="ek-inlink" onClick={() => setHier(null)}>Sluiten</button></h5>{hier.map((it) => <LosRij key={it.id} it={it} />)}{!hier.length && <p>Hier staat niets uit het plan.</p>}</>}
            {materiaal.length > 0 && <h5>Materiaal</h5>}{materiaal.map((s) => <Rij key={s.sleutel} s={s} />)}{getekend.length > 0 && <h5>Zones, punten en lijnen, per laag</h5>}{getekend.map((s) => <Rij key={s.sleutel} s={s} />)}
            {losse.length > 0 && <><h5>Op naam</h5>{losse.map((it) => <LosRij key={it.id} it={it} />)}</>}
            {techniek.length > 0 && <>{!q && <button type="button" className="ek-soort tech" aria-expanded={tech} onClick={() => setTech(!tech)}><span>Techniek: stroom, IT, vloeren, rijplaten</span><small>{tech ? 'Verbergen' : 'Tonen'}</small></button>}{(tech || q) && techniek.map((s) => <Rij key={s.sleutel} s={s} />)}</>}
            {weg.length > 0 && <>{!q && <button type="button" className="ek-soort tech" aria-expanded={ver} onClick={() => setVer(!ver)}><span>Buiten dit blad</span><small>{ver ? 'Verbergen' : `Tonen (${weg.length})`}</small></button>}{(ver || q) && weg.map((s) => <Rij key={s.sleutel} s={s} />)}</>}
            {!zicht.length && !losse.length && <p>{q ? 'Niets gevonden. Probeer een ander woord.' : 'Alles uit het plan staat al op de kaart.'}</p>}
          </div></>}
    </aside>
  );
  const balk = <div className="ek-balk ek-modus"><strong>Toevoegen uit het plan</strong><span className="ek-ruimte" /><button type="button" className="fm-knop" onClick={onKlaar}>Klaar</button></div>;
  const toast = melding && <div className="ek-melding" role="status"><span>{melding.tekst}</span>{melding.regel && <button type="button" onClick={() => onStijl(melding.regel)}>Stijl kiezen</button>}<button type="button" onClick={terug}>Ongedaan maken</button></div>;
  return { tik, laag, paneel, balk, toast, soort, sluitSoort: () => { if (soort) { sluit(); return true; } return false; } };
}
