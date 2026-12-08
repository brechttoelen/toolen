'use client';

// Tab Stroom: de stroomnoden voor de leverancier. Een lijst van stroompunten (buiten en binnenlocaties), elk met
// zijn oplossing, draaitijd, verbruikers en materiaal; en algemene gegevens (permanentie, los materiaal).
// Een stroompunt kan aan een bron op de kaart hangen (generator, generatorplek, vaste aansluiting): wat die bron
// daar voedt, staat dan vanzelf bij het stroompunt. Het kan ook eerst zonder kaart bestaan en later geplaatst worden.
// Zelfde opbouw en stijl als Locaties: een lijst, en per stroompunt een eigen blad.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useUrlStaat } from '../urlStaat';
import { Bewaarveld, Bewaartekst, DagKiezer, Paneel } from './gedeeld';
import { useExportVraag } from './exportVraag';
import { bevestig } from '../maps/dialoog';
import { dagNaam, datumVan, vanDatum, leesUur, uurKort, wedstrijd, datumTekst, label as dagLabel } from './dagen';
import { locaties } from './locaties';
import RijKaart from './RijKaart';
import { stroomVan, doorlusGroepen } from '../maps/stroom';
import { laadVasteAansluitingen, vastVoorPlan, isStroomVa, alsStroomItem, isVaId, vaUuid, uitgangenTekst, BEHEERDERS } from '../maps/vasteAansluitingen';
import * as geo from '../maps/geo';
import { SOORTEN, STATUS, ONDERDELEN, naamVan, nieuwId, vrijeCode, lijnMinuten, totaalUren, urenTekst, periodes, kopieVolgendeDag, samenstellingTekst, kwTotaal, kvaNodig, materiaalVoorstel, vervangPeriode, versieVerschil, uurVan } from './stroomnoden';

const getalTekst = (n) => (n == null || n === '' ? '' : Number(n).toLocaleString('nl-BE'));
const leesGetal = (v) => { const t = String(v ?? '').trim().replace(',', '.'); if (t === '') return null; const n = Number(t); return Number.isFinite(n) && n >= 0 ? n : undefined; };
const maal = (t) => String(t || '').trim().replace(/(\d)\s*[xX*]\s*(?=\d)/g, '$1 × ');
// Hybride: een vaste aansluiting met een generator erbij heeft er twee; de vaste aansluiting is dan de hoofdbron.
const vaRef = (p) => (p.vast_id ? `va:${p.vast_id}` : null);
const refVan = (p) => (p.soort === 'vast' ? vaRef(p) || p.item_id || null : p.item_id || vaRef(p));
const refsVan = (p) => [vaRef(p), p.item_id || null].filter(Boolean);
// Wat het register over een vaste aansluiting weet: welke stopcontacten er zijn, hoeveel ze aankan, wie ze beheert.
const vastFeiten = (va) => (!va ? [] : [
  ['Beschikbaar', [uitgangenTekst(va), va.max_ampere ? `maximaal ${getalTekst(va.max_ampere)} A` : '', va.kva ? `${getalTekst(va.kva)} kVA` : ''].filter(Boolean).join(' · ')],
  ['Adres', [va.adres, va.gemeente].filter(Boolean).join(', ')],
  ['Beheerder', naamVan(BEHEERDERS, va.beheerder)],
  ['Sleutel', va.sleutel || ''], ['Contact', va.contact || ''], ['Opmerking uit het register', va.opmerking || ''],
].filter(([, v]) => v));

// Dagen van een plan: het dagnummer van een lijn, de dag erna, en terug van een dagnummer naar een dag.
function dagHulp(plan) {
  const nr = (d) => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
  const dagNr = (l) => { const d = datumVan(plan, l.anker, l.dag); return d ? nr(d) : (l.anker === 'einde' ? 1000 : 0) + (Number(l.dag) || 0); };
  const volgende = (l) => {
    const d = datumVan(plan, l.anker, l.dag);
    if (!d) return { anker: l.anker === 'einde' ? 'einde' : 'start', dag: (Number(l.dag) || 0) + 1 };
    return vanDatum(plan, new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1));
  };
  const naamVanNr = (n) => { if (!wedstrijd(plan)) return dagLabel(plan, n >= 1000 ? 'einde' : 'start', n >= 1000 ? n - 1000 : n); const u = new Date(n * 864e5); return datumTekst(new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate())); };
  const dagVanNr = (n) => { if (!wedstrijd(plan)) return n >= 1000 ? { anker: 'einde', dag: n - 1000 } : { anker: 'start', dag: n }; const u = new Date(n * 864e5); return vanDatum(plan, new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate())); };
  return { dagNr, volgende, naamVanNr, dagVanNr };
}
// Een periode als tekst: "do 28 jan 12:00 tot zo 31 jan 22:00"; op één dag: "do 28 jan 12:00 tot 22:00".
function periodeTekst(plan, p, volgende) {
  const a = p.van.lijn; const b = p.tot.lijn;
  const over = lijnMinuten(b) > 0 && String(b.tot) <= String(b.van);
  const eindDag = over && b.tot !== '00:00' ? volgende(b) : b;
  const eindUur = over && b.tot === '00:00' ? '24:00' : b.tot;
  const dagA = dagNaam(plan, a.anker, a.dag); const dagB = dagNaam(plan, eindDag.anker, eindDag.dag);
  return dagA === dagB ? `${dagA} ${a.van} tot ${eindUur}` : `${dagA} ${a.van} tot ${dagB} ${eindUur}`;
}

// Wat er op de kaart aan stroom staat: de bronnen (generator, generatorplek, vaste aansluiting) en de verbruikers,
// elk met de bron die hem voedt (via kasten heen).
function kaartBeeld(items, elementenMap, vast) {
  const alle = [...vast.map(alsStroomItem), ...(items || []).filter((it) => !it.vast)];
  const sm = new Map(alle.map((it) => [it.id, stroomVan(it, elementenMap.get(it.element_id))]));
  const wortel = (id) => {
    let x = id;
    for (let i = 0; i < 20; i++) {
      const s = sm.get(x); if (!s) return null;
      if (s.rol === 'bron') return x;
      const v = s.voeding || (s.aansluitingen || []).find((a) => a.voeding)?.voeding; if (!v) return null;
      x = String(v).split('#')[0];
    }
    return null;
  };
  // Doorgeluste units (bv. composttoiletten): enkel de kop van elke groep is een verbruiker, voor de hele groep.
  const lussen = doorlusGroepen((items || []).filter((it) => !it.vast), elementenMap);
  const itemVan = new Map(alle.map((it) => [it.id, it]));
  const bronnen = []; const verbruikers = [];
  for (const it of alle) {
    const s = sm.get(it.id); const el = elementenMap.get(it.element_id);
    const pos = it.geometrie && !it.velden?.binnen ? geo.middelpunt(it.geometrie) : null;
    if (s.rol === 'bron') {
      const va = it.vast && isVaId(it.id) ? it.vast : null;
      bronnen.push({ ref: it.id, item: va ? null : it, va, naam: it.naam || el?.naam || 'Bron', pos, kva: s.kva, plek: s.plek,
        tekst: va ? `Vaste aansluiting${va.max_ampere ? `, ${va.max_ampere} A` : ''}` : s.plek ? 'Generatorplek' : `Generator${s.kva ? `, ${getalTekst(s.kva)} kVA` : ''}` });
    // Met eigen generator (lichtmast): hoeft geen stroom, maar staat wel in de lijst zodra hij aan een stroompunt hangt.
    } else if (s.rol === 'verbruiker' && (!s.autonoom || it.velden?.stroom?.stroompunt)) {
      const lus = lussen.get(it.id); if (lus && lus.kop !== it.id) continue;
      const nLus = lus ? lus.groep.length : 1;
      const aans = s.aansluitingen;
      const kwVan = (x) => (x?.aansluitingen ? x.aansluitingen.reduce((t, a) => t + (Number(a.kw) || 0), 0) : Number(x?.kw) || 0);
      const kw = lus ? lus.groep.reduce((t, id) => t + kwVan(sm.get(id)), 0) : kwVan(s);
      // Een groep draagt de naam die je een van de units gaf (bv. Productiecontainers).
      const naamIt = it.naam ? it : (lus ? lus.groep.map((id) => itemVan.get(id)).find((x) => x?.naam) : null) || it;
      const tel = new Map();
      for (const a of aans || []) { const k = `${a.ampere || '?'} A ${a.fase === '3F' ? '3F' : 'mono'}`; tel.set(k, (tel.get(k) || 0) + 1); }
      const tekst = aans ? [...tel].map(([k, n]) => `${n} × ${k}`).join(', ') : s.ampere ? `1 × ${s.ampere} A ${s.fase === '3F' ? '3F' : 'mono'}` : '';
      verbruikers.push({ id: it.id, item: it, groepIds: lus ? lus.groep : [it.id], naamItem: naamIt, elNaam: el?.naam || 'Verbruiker', lusTekst: nLus > 1 ? `${nLus} units doorgelust` : '', partij: it.velden?.stroom?.partij || null, naam: `${naamIt.naam || el?.naam || 'Verbruiker'}${nLus > 1 ? ` · ${nLus} units doorgelust` : ''}`, wat: naamIt.naam && el?.naam && el.naam !== naamIt.naam ? el.naam : '', tekst, kw, expliciet: it.velden?.stroom?.stroompunt || null, wortel: wortel(it.id), binnen: !!it.velden?.binnen, host: it.velden?.binnen?.host || null, pos, uren: Array.isArray(it.velden?.stroom?.uren) ? it.velden.stroom.uren : null });
    }
  }
  const opNaam = (a, b) => a.naam.localeCompare(b.naam, 'nl', { numeric: true });
  // Wat op een binnenplan getekend staat en stroom verdeelt (stekkerdozen, kasten): per gebouw, per ruimte en per
  // naam geteld. De ruimte is het kleinste ruimtevlak van dezelfde verdieping waar het midden van het item in ligt.
  const middenVan = (l) => { if (Array.isArray(l?.midden)) return l.midden; const uit = []; const loop = (c) => { if (typeof c?.[0] === 'number') uit.push(c); else for (const x of c || []) loop(x); }; loop(l?.geometrie?.coordinates); return uit.length ? [uit.reduce((t, c) => t + c[0], 0) / uit.length, uit.reduce((t, c) => t + c[1], 0) / uit.length] : null; };
  const inRing = (p, r) => { let binnen2 = false; for (let a = 0, b = r.length - 1; a < r.length; b = a++) { const [xa, ya] = r[a]; const [xb, yb] = r[b]; if ((ya > p[1]) !== (yb > p[1]) && p[0] < ((xb - xa) * (p[1] - ya)) / (yb - ya) + xa) binnen2 = !binnen2; } return binnen2; };
  const oppRing = (r) => Math.abs(r.reduce((t, c, q) => { const d = r[(q + 1) % r.length]; return t + c[0] * d[1] - d[0] * c[1]; }, 0)) / 2;
  const ruimtes = alle.filter((it) => it.velden?.ruimte && it.velden?.binnen?.host && it.velden.binnen.lokaal?.geometrie?.type === 'Polygon' && it.naam)
    .map((it) => ({ host: it.velden.binnen.host, verd: it.velden.binnen.verd || 'g', naam: it.naam, ring: it.velden.binnen.lokaal.geometrie.coordinates[0] })).map((r) => ({ ...r, opp: oppRing(r.ring) })).sort((a, b) => a.opp - b.opp);
  const binnen = new Map();
  for (const it of alle) {
    const h = it.velden?.binnen?.host; if (!h || sm.get(it.id)?.rol !== 'kast') continue;
    const naam = it.naam || elementenMap.get(it.element_id)?.naam || 'Kast'; const m = binnen.get(h) || new Map();
    const mp = middenVan(it.velden.binnen.lokaal); const verd = it.velden.binnen.verd || 'g';
    const ruimte = (mp && ruimtes.find((r) => r.host === h && r.verd === verd && inRing(mp, r.ring))?.naam) || '';
    const k = `${ruimte}|${naam}`; const rij = m.get(k) || { ruimte, naam, aantal: 0 }; rij.aantal += 1; m.set(k, rij); binnen.set(h, m);
  }
  return { bronnen: bronnen.sort(opNaam), verbruikers: verbruikers.sort(opNaam), binnen };
}

// Wijzigingen aan één rij na elkaar bewaren. Elke wijziging vertrekt van de laatste stand, ook als de vorige nog
// onderweg is: twee velden snel na elkaar invullen mag elkaar niet overschrijven. zet(patch) of zet((nu) => patch).
function useNaElkaar(bron, bewaar) {
  const bronRef = useRef(bron); const bewaarRef = useRef(bewaar);
  useEffect(() => { bronRef.current = bron; bewaarRef.current = bewaar; });
  const nu = useRef(null); const open = useRef(0); const rij = useRef(Promise.resolve());
  const [lokaal, setLokaal] = useState(null);
  const zet = (patch) => {
    const basis = open.current ? nu.current : bronRef.current;
    const pt = typeof patch === 'function' ? patch(basis) : patch;
    nu.current = { ...basis, ...pt }; open.current += 1; setLokaal(nu.current);
    const stand = nu.current;
    rij.current = rij.current.then(() => bewaarRef.current(pt, stand)).catch(() => {}).finally(() => { open.current -= 1; if (!open.current) setLokaal(null); });
  };
  return [lokaal ?? bron, zet];
}

// Lijnen met datum, start en einde (draaitijd, permanentie, uren van een verbruiker): zelf toe te voegen.
const weekdag = (plan, l) => { const d = datumVan(plan, l.anker, l.dag); if (!d) return ''; const t = d.toLocaleDateString('nl-BE', { weekday: 'short' }).replace('.', ''); return t.charAt(0).toUpperCase() + t.slice(1); };
// ingebed: zonder eigen blok en titel, onder een rij.
function Lijnen({ plan, lijnen, wijzig, uit, titel, leeg = '–', ingebed = false }) {
  const { volgende } = dagHulp(plan);
  const zet = (id, patch) => wijzig((ls) => ls.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  const erbij = () => wijzig((ls) => {
    const laatste = ls[ls.length - 1];
    const d = laatste ? volgende(laatste) : { anker: 'start', dag: 0 };
    return [...ls, { id: nieuwId(), anker: d.anker, dag: d.dag, van: '', tot: '' }];
  });
  const uur = (l, k, label) => (
    <Bewaarveld klasse={`pf-lccel${l[k] ? ' aan' : ''}`} waarde={l[k] || ''} uit={uit} label={label} placeholder="–"
      onBewaar={(v) => { const u = v.trim() === '' ? '' : leesUur(v); zet(l.id, { [k]: u != null ? u : l[k] || '' }); }} />
  );
  const totaal = totaalUren(lijnen);
  const acties = !uit && <>{lijnen.length > 0 && <button type="button" className="pf-link" onClick={() => wijzig((ls) => { const k = kopieVolgendeDag(ls, volgende); return k ? [...ls, k] : ls; })}>Kopieer naar de volgende dag</button>}<button type="button" className="pf-link" onClick={erbij}>+ Lijn</button></>;
  const rijen = <>
    {lijnen.length > 0 && <div className="pf-lct st-lijn kop"><span>Dag</span><span>Datum</span><span className="c">Start</span><span className="c">Einde</span><span>Duur</span><span /></div>}
    {lijnen.map((l) => (
      <div key={l.id} className="pf-lct st-lijn">
        <span className="u">{weekdag(plan, l)}</span>
        <DagKiezer plan={plan} anker={l.anker} dag={l.dag} uit={uit} metLabel={!wedstrijd(plan)} label="Datum" onChange={(v) => v && zet(l.id, { anker: v.anker, dag: v.dag })} />
        {uur(l, 'van', 'Start')}{uur(l, 'tot', 'Einde')}
        <span className="gr u">{urenTekst(lijnMinuten(l) / 60)}</span>
        <span>{!uit && <button type="button" className="t-knop klein stil" onClick={() => wijzig((ls) => ls.filter((x) => x.id !== l.id))}>Weg</button>}</span>
      </div>
    ))}
  </>;
  if (ingebed) return <div className="pf-stsub">{rijen}{!uit && <div className="pf-lct st-acties">{acties}</div>}</div>;
  return (
    <section className="pf-lcblok">
      <h3>{titel}{totaal > 0 && <small>{urenTekst(totaal)}</small>}{!uit && <span className="acties">{acties}</span>}</h3>
      {rijen}
      {!lijnen.length && <div className="pf-lct leeg">{leeg}</div>}
    </section>
  );
}

// Lijst met naam en aantal (materiaal), optioneel met "waarvoor".
function Materiaal({ titel, lijst, wijzig, uit, waarvoor = false, waarLabel = 'Waarvoor', acties = null, suggesties = [], suggestieKop = null }) {
  const [vers, setVers] = useState(null); // de lijn die net toegevoegd werd: daar staat de cursor
  const zet = (id, patch) => wijzig((ls) => ls.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  const klas = waarvoor ? 'st-matw' : 'st-mat';
  // Suggesties (bv. wat op het binnenplan getekend staat) die nog niet in de lijst staan: zelfde naam en plaats.
  const open = suggesties.filter((x) => !lijst.some((m) => (m.naam || '').trim() === x.naam && (m.waarvoor || '') === (x.waarvoor || '')));
  return (
    <section className="pf-lcblok">
      <h3>{titel}{!uit && <span className="acties">{acties}<button type="button" className="pf-link" onClick={() => { const id = nieuwId(); setVers(id); wijzig((ls) => [...ls, { id, naam: '', aantal: 1 }]); }}>+ Lijn</button></span>}</h3>
      {lijst.length > 0 && <div className={`pf-lct ${klas} kop`}><span>Materiaal</span><span className="r">Aantal</span>{waarvoor && <span>{waarLabel}</span>}<span /></div>}
      {lijst.map((m) => (
        <div key={m.id} className={`pf-lct ${klas}`}>
          <Bewaarveld klasse="pf-mobveld" waarde={m.naam || ''} uit={uit} label="Materiaal" placeholder="bv. Kabel 16 A, 25 m" selecteer={m.id === vers} onBewaar={(v) => zet(m.id, { naam: v.trim() })} />
          <Bewaarveld klasse="pf-mobveld r" waarde={getalTekst(m.aantal)} uit={uit} label="Aantal" onBewaar={(v) => { const n = leesGetal(v); if (n !== undefined) zet(m.id, { aantal: n }); }} />
          {waarvoor && <Bewaarveld klasse="pf-mobveld" waarde={m.waarvoor || ''} uit={uit} label={waarLabel} placeholder="–" onBewaar={(v) => zet(m.id, { waarvoor: v.trim() })} />}
          <span>{!uit && <button type="button" className="t-knop klein stil" onClick={() => wijzig((ls) => ls.filter((x) => x.id !== m.id))}>Weg</button>}</span>
        </div>
      ))}
      {!lijst.length && !open.length && <div className="pf-lct leeg">–</div>}
      {open.length > 0 && <div className="pf-stsub">
        <div className={`pf-lct ${klas} kop`}><span>{suggestieKop}</span><span /><span />{!uit ? <button type="button" className="pf-link" onClick={() => wijzig((ls) => [...ls, ...open.map((x) => ({ id: nieuwId(), naam: x.naam, aantal: x.aantal, waarvoor: x.waarvoor || '' }))])}>Alles erbij</button> : <span />}</div>
        {open.map((x) => (
          <div key={`${x.waarvoor}|${x.naam}`} className={`pf-lct ${klas}`}>
            <span>{x.naam}</span><span className="r u">{getalTekst(x.aantal)}</span><span className="u">{x.waarvoor || <i>–</i>}</span>
            <span>{!uit && <button type="button" className="t-knop klein stil" onClick={() => wijzig((ls) => [...ls, { id: nieuwId(), naam: x.naam, aantal: x.aantal, waarvoor: x.waarvoor || '' }])}>Erbij</button>}</span>
          </div>
        ))}
      </div>}
    </section>
  );
}

// Een verbruiker van de kaart aan een stroompunt hangen (of loskoppelen met null), en zijn eigen uren zetten.
function zetStroom(f, item, patch) {
  const stroom = { ...(item.velden?.stroom || {}) };
  for (const [k, v] of Object.entries(patch)) { if (v == null) delete stroom[k]; else stroom[k] = v; }
  return f.itemWijzig(item.id, { velden: { ...(item.velden || {}), stroom } });
}
const koppel = (f, item, puntId) => zetStroom(f, item, { stroompunt: puntId });
// Wie staat in voor de aansluiting van een verbruiker: een leverancier, of de organisator zelf ('eigen').
const EIGEN = 'eigen';
const BULK_AANSLUITING = [['16|L1', '1 × 16 A mono'], ['32|L1', '1 × 32 A mono'], ['16|3F', '1 × 16 A 3F'], ['32|3F', '1 × 32 A 3F'], ['63|3F', '1 × 63 A 3F'], ['125|3F', '1 × 125 A 3F']];
const partijNaam = (leveranciers, id) => (id === EIGEN ? 'Organisator' : (leveranciers || []).find((x) => x.id === id)?.naam || '');

export default function TabStroom({ f, naar }) {
  const s = f.schrijven;
  const plan = f.plan;
  const [scherm, setScherm] = useUrlStaat('punt', 'lijst');
  const elementenMap = useMemo(() => new Map((f.elementen || []).map((e) => [e.id, e])), [f.elementen]);
  const [vastAlle, setVastAlle] = useState([]);
  const [exportOpen, setExportOpen] = useState(false);
  const [kaartFocus, setKaartFocus] = useState(null); // het ene stuk van die groep dat op de kaart uitgelicht is
  const [kaartLos, setKaartLos] = useState(null); // de groep in Niet gekoppeld waarvan de kaart open staat
  useEffect(() => { let weg = false; laadVasteAansluitingen().then((l) => { if (!weg) setVastAlle(l); }).catch(() => {}); return () => { weg = true; }; }, []);
  const vast = useMemo(() => vastVoorPlan(vastAlle, plan, f.items).filter(isStroomVa), [vastAlle, plan, f.items]);
  const locs = useMemo(() => locaties(plan, f.items), [plan, f.items]);
  // Staat de bron van een stroompunt op een binnenplan, dan hoort het punt bij dat gebouw, ook zonder dat je het kiest.
  const punten = useMemo(() => {
    const gebouw = new Map(locs.filter((l) => l.item?.id).map((l) => [l.item.id, l.key])); const itemVan = new Map((f.items || []).map((x) => [x.id, x]));
    return [...(f.d.stroompunten || [])].sort((a, b) => (a.volgorde - b.volgorde) || String(a.created_at).localeCompare(String(b.created_at)))
      .map((p) => { const k = !p.locatie && p.item_id ? gebouw.get(itemVan.get(p.item_id)?.velden?.binnen?.host) : null; return k ? { ...p, locatie: k } : p; });
  }, [f.d.stroompunten, f.items, locs]);
  const beeld = useMemo(() => kaartBeeld(f.items, elementenMap, vast), [f.items, elementenMap, vast]);
  // Het gebouw (item met binnenplan) van een stroompunt, en wat daar aan stekkerdozen en kasten getekend staat.
  const gebouwVan = (p) => { const l = p.locatie ? locs.find((x) => x.key === p.locatie || x.ruimtes.some((r) => r.key === p.locatie)) : null; return l?.item?.id || null; };
  const ingetekend = (p) => { const h = gebouwVan(p); const m = h ? beeld.binnen.get(h) : null; return m ? [...m.values()].map((x) => ({ ...x, host: h })).sort((a, b) => (a.ruimte || '~').localeCompare(b.ruimte || '~', 'nl', { numeric: true }) || a.naam.localeCompare(b.naam, 'nl')) : []; };
  const plekken = useMemo(() => { const m = new Map(); for (const l of locs) { m.set(l.key, l.naam); for (const r of l.ruimtes) m.set(r.key, `${l.naam} · ${r.naam}`); } return m; }, [locs]);
  const { dagNr, volgende, naamVanNr, dagVanNr } = dagHulp(plan);

  // Bij welk stroompunt een verbruiker hoort: zelf gekozen, anders dat van de bron die hem op de kaart voedt.
  // Een bron hoort bij het stroompunt waarvan ze de hoofdbron is; staat ze er elders enkel bij (hybride), dan telt
  // dat pas als niemand ze als hoofdbron heeft. Zo kan één vaste aansluiting een eigen stroompunt zijn en tegelijk
  // een generator van een ander stroompunt bijspringen.
  const puntVanRef = useMemo(() => { const m = new Map(); for (const p of punten) { const r = refVan(p); if (r) m.set(r, p); } for (const p of punten) for (const r of refsVan(p)) if (!m.has(r)) m.set(r, p); return m; }, [punten]);
  // Wat op een binnenplan getekend staat, hoort vanzelf bij het stroompunt van die binnenlocatie: het punt van het
  // gebouw zelf, anders het enige punt in een ruimte van dat gebouw.
  const hostPunt = useMemo(() => {
    const m = new Map(); const perRuimte = new Map();
    for (const l of locs) { const h = l.item?.id; if (!h) continue; const p = punten.find((x) => x.locatie === l.key); if (p) m.set(h, p); const rp = punten.filter((x) => l.ruimtes.some((r) => r.key === x.locatie)); if (rp.length === 1) perRuimte.set(h, rp[0]); }
    for (const [h, p] of perRuimte) if (!m.has(h)) m.set(h, p);
    return m;
  }, [locs, punten]);
  const kaartV = useMemo(() => { const ids = new Set(punten.map((p) => p.id)); return beeld.verbruikers.map((v) => { const eigen = v.expliciet && ids.has(v.expliciet) ? v.expliciet : null; const af = puntVanRef.get(v.wortel) || (v.host ? hostPunt.get(v.host) : null) || null; return { ...v, punt: eigen || af?.id || null, viaBron: !eigen && !!af }; }); }, [beeld, punten, puntVanRef, hostPunt]);
  // Hybride: de generatoren van andere stroompunten die deze vaste aansluiting erbij hebben. Voor dit stroompunt
  // zijn dat verbruikers van de aansluiting.
  const hybridenVan = (p) => (refVan(p) && refVan(p) === vaRef(p) ? punten.filter((q) => q.id !== p.id && q.item_id && q.vast_id === p.vast_id).map((q) => ({ q, b: beeld.bronnen.find((x) => x.ref === q.item_id) })).filter((x) => x.b) : []);
  const bronVan = (p) => beeld.bronnen.find((b) => b.ref === refVan(p)) || null;
  const vanPunt = (p) => [...kaartV.filter((v) => v.punt === p.id), ...(p.verbruikers || [])];
  const periodesVan = (lijnen) => periodes(lijnen || [], dagNr).map((x) => periodeTekst(plan, x, volgende));
  // In het overzicht: van de eerste dag tot de laatste, ook als er dagen of uren tussen stilstaat.
  const draaitijd = (p) => { const ps = periodes(p.draaitijd || [], dagNr); if (!ps.length) return ''; return ps.length === 1 ? periodeTekst(plan, ps[0], volgende) : `${periodeTekst(plan, { van: ps[0].van, tot: ps[ps.length - 1].tot }, volgende)} · ${ps.length} periodes`; };
  const takenVan = (p) => (f.d.taken || []).filter((t) => t.stroompunt_id === p.id).map((t) => ({ t, d: (f.d.taak_dagen || []).find((d) => d.taak_id === t.id) || null }))
    .sort((a, b) => (a.d ? dagNr(a.d) : 1e9) - (b.d ? dagNr(b.d) : 1e9) || String(a.d?.uur_van || '').localeCompare(String(b.d?.uur_van || '')));

  const volgendeVolgorde = () => (punten.length ? Math.max(...punten.map((p) => p.volgorde)) + 1 : 0);
  const nieuw = async () => {
    const r = await f.voegToe('stroompunten', { naam: 'Nieuw stroompunt', code: vrijeCode(punten), volgorde: volgendeVolgorde() });
    if (r) setScherm(r.id);
  };
  // Een bron van de kaart wordt een stroompunt, met wat de kaart er al over weet.
  const maakVanBron = (b) => f.voegToe('stroompunten', {
    naam: b.naam, code: vrijeCode(punten), volgorde: volgendeVolgorde(), soort: b.va ? 'vast' : 'opwekking',
    ...(b.va ? { vast_id: vaUuid(b.ref), aansluiting: b.va.max_ampere ? `${b.va.max_ampere} A` : null } : { item_id: b.ref, kva: b.kva || null, samenstelling: b.plek || !b.kva ? [] : [{ id: nieuwId(), soort: 'generator', waarde: `${getalTekst(b.kva)} kVA` }] }),
  });

  // De PDF voor de leverancier (Delen en exporteren › Stroomnoden). opties: welke onderdelen, voor welke
  // leverancier, en of de wijzigingen tegenover de vorige bewaarde versie gemarkeerd worden.
  const versie = plan.instellingen?.stroomnoden?.versie || null;
  const maakPdfNu = async (o) => {
    f.meld('PDF maken…');
    try {
      const { stroomnodenPdf } = await import('./stroomnodenPdf');
      const sn = plan.instellingen?.stroomnoden || {};
      const contact = (f.d.personen || []).find((x) => x.id === sn.contact);
      const w = wedstrijd(plan);
      const kop = [
        ['Event', [f.event?.naam, plan.naam].filter(Boolean).join(' · ')], ['Locatie', plan.locatie || ''],
        ['Wedstrijd', w ? (w.lengte > 1 ? `${datumTekst(w.van)} tot ${datumTekst(w.tot, true)}` : datumTekst(w.van, true)) : ''],
        ['Contact event', contact ? [contact.naam, contact.telefoon, contact.email].filter(Boolean).join(' · ') : ''],
        ['Permanentie', periodesVan(sn.permanentie).join('\n')],
      ].filter(([, v]) => v);
      // Alles over één stroompunt, zoals het in de PDF komt.
      const volledig = punten.map((p) => {
        const vast0 = p.soort === 'vast'; const b = bronVan(p); const hyb = !!p.vast_id && !!p.item_id; const vaErbij = !vast0 && hyb ? beeld.bronnen.find((x) => x.ref === vaRef(p))?.va : null;
        const vk = kaartV.filter((v) => v.punt === p.id); const eigen = (p.verbruikers || []).filter((v) => v.naam);
        const kw = kwTotaal(vk) + kwTotaal(eigen);
        const onderdelen = (p.samenstelling || []).map((x) => `${naamVan(ONDERDELEN, x.soort)}${x.waarde ? ` ${x.waarde}` : ''}`);
        const ps = periodesVan(p.draaitijd); const u = totaalUren(p.draaitijd);
        const lev = (f.d.leveranciers || []).find((x) => x.id === p.leverancier_id);
        const planning = takenVan(p).map(({ t, d }) => `${t.titel}${d ? `: ${dagNaam(plan, d.anker, d.dag)}${d.uur_van ? ` ${uurKort(d.uur_van)}` : ''}${d.uur_tot ? ` tot ${uurKort(d.uur_tot)}` : ''}` : ''}`);
        const rijen = [
          ['Oplossing', vast0 ? [samenstellingTekst(p), ...(hyb ? onderdelen : [])].join(' + ') : [onderdelen.length ? onderdelen.join(', ') : samenstellingTekst(p), ...(vaErbij ? [`vaste aansluiting ${vaErbij.naam || ''}${vaErbij.max_ampere ? `, ${vaErbij.max_ampere} A` : ''}`.trim()] : [])].join(' + ')],
          vast0 ? ['Aansluiting', [p.aansluiting, p.waar].filter(Boolean).join(' · ')] : ['Inschatting', p.kva ? `${getalTekst(p.kva)} kVA` : ''],
          ...vastFeiten(b?.va || vaErbij).filter(([l]) => l !== 'Opmerking uit het register'),
          [vast0 ? 'Uren' : 'Draaitijd', ps.length ? `${ps.join('\n')}${u ? `\nSamen ${urenTekst(u)}` : ''}` : ''],
          ['Planning', planning.join('\n')],
          !vast0 && ['Opstelling', p.waar || ''],
          (!vast0 || hyb) && ['Bijtanken', p.bijtanken == null ? '' : p.bijtanken ? 'Bereikbaar' : 'Niet bereikbaar. Externe tank voorzien als de interne te klein is.'],
          ['Leverancier', lev?.naam || ''],
          ['Opmerking', p.opmerking || ''],
        ].filter((x) => x && x[1]);
        const verbruikers = [...vk, ...eigen].map((v, i) => ({ nr: i + 1, naam: v.wat ? `${v.naam}\n${v.wat}` : v.naam, aansluiting: v.tekst ?? v.aansluiting ?? '', kw: v.kw ? getalTekst(v.kw) : '', uren: periodesVan(v.uren).join('\n'), pos: v.pos || null, id: v.item?.id || null, partij: v.partij || null, wie: partijNaam(f.d.leveranciers, v.partij) }));
        for (const { q, b: g } of hybridenVan(p)) verbruikers.push({ nr: verbruikers.length + 1, naam: `${g.naam}\n${g.tekst}, hybride`, aansluiting: '', kw: '', uren: '', pos: g.pos || null, id: g.item?.id || null, partij: q.leverancier_id || null, wie: partijNaam(f.d.leveranciers, q.leverancier_id) });
        const materiaal = (p.materiaal || []).filter((m) => m.naam).map((m) => ({ naam: m.waarvoor ? `${m.naam} (${m.waarvoor})` : m.naam, aantal: getalTekst(m.aantal) }));
        return {
          id: p.id, binnen: !!p.locatie, leverancier_id: p.leverancier_id || null,
          code: p.code || '', naam: p.naam, sub: p.locatie ? plekken.get(p.locatie) || '' : '', rijen, verbruikers, materiaal,
          oplossing: rijen.find(([l]) => l === 'Oplossing')?.[1] || samenstellingTekst(p), netPos: !vast0 && hyb ? beeld.bronnen.find((x) => x.ref === vaRef(p))?.pos || null : null, inschatting: vast0 ? '' : p.kva ? `${getalTekst(p.kva)} kVA` : '', draaitijd: ps.join('\n'), uren: urenTekst(u),
          pos: b?.pos || null, itemIds: [b?.item?.id, p.item_id, ...verbruikers.map((v) => v.id)].filter(Boolean),
        };
      });
      // De stand van nu, om de volgende keer te tonen wat veranderde.
      const stand = Object.fromEntries(volledig.map((p) => [p.id, { naam: `${p.code} · ${p.naam}`, velden: { ...Object.fromEntries(p.rijen), Verbruikers: p.verbruikers.map((v) => [v.naam, v.aansluiting, v.kw, v.uren].join(' ')).join('\n'), Materiaal: p.materiaal.map((m) => `${m.aantal} ${m.naam}`).join('\n') } }]));
      const verschil = o.markeer && versie ? versieVerschil(versie.punten, stand) : { tags: {}, geschrapt: [] };
      // Voor één partij: haar eigen stroompunten volledig, en van de andere enkel de verbruikers die zij aansluit.
      const voorPartij = (p) => { if (!o.leverancier || p.leverancier_id === o.leverancier) return p; const vb = p.verbruikers.filter((v) => v.partij === o.leverancier).map((v, i) => ({ ...v, nr: i + 1 })); return vb.length ? { ...p, verbruikers: vb, materiaal: [], itemIds: [p.itemIds.find((id) => !p.verbruikers.some((v) => v.id === id)), ...vb.map((v) => v.id)].filter(Boolean) } : null; };
      const gekozenPunten = volledig.filter((p) => (p.binnen ? o.binnen : o.buiten)).map(voorPartij).filter(Boolean)
        .map((p) => ({ ...p, tag: verschil.tags[p.id] || '', rijen: o.planning ? p.rijen : p.rijen.filter(([l]) => l !== 'Planning'), verbruikers: o.verbruikers ? p.verbruikers : [], materiaal: o.materiaal ? p.materiaal : [] }));
      if (!gekozenPunten.length && !o.algemeen) { f.meld('Niets om te exporteren met deze keuze.'); return false; }
      const nr = (versie?.nr || 0) + (o.bewaar ? 1 : 0);
      const gegevens = {
        sub: [`${gekozenPunten.length} ${gekozenPunten.length === 1 ? 'stroompunt' : 'stroompunten'}`, nr ? `versie ${nr}` : '', o.markeer && versie ? `wijzigingen sinds ${new Date(versie.op).toLocaleDateString('nl-BE')}` : ''].filter(Boolean).join(' · '),
        kop, kaart: o.kaart, geschrapt: o.leverancier ? [] : verschil.geschrapt,
        materiaal: o.algemeen ? (sn.materiaal || []).filter((m) => m.naam).map((m) => ({ ...m, aantal: getalTekst(m.aantal) })) : [],
        punten: gekozenPunten,
      };
      const { doc, meldingen } = await stroomnodenPdf({ plan, lagen: f.lagen, items: f.items.filter((i) => !i.vast), elementenMap, gegevens, voortgang: (t) => f.meld(`PDF maken: ${t}`) });
      doc.save(`stroomnoden ${plan.naam}${nr ? ` v${nr}` : ''}.pdf`.replace(/[\\/:*?"<>|]/g, ''));
      if (o.bewaar) await f.planWijzig({ instellingen: { ...(plan.instellingen || {}), stroomnoden: { ...sn, versie: { nr, op: new Date().toISOString(), punten: stand } } } });
      f.meld(meldingen[0] || 'De PDF is gedownload.');
      return true;
    } catch (e) { f.meld(`De PDF is niet gelukt: ${e?.message || e}`); return false; }
  };
  useExportVraag({ pdf: () => setExportOpen(true) });
  const exportPaneel = exportOpen && <ExportPaneel f={f} punten={punten} partijen={[...kaartV.map((v) => v.partij), ...punten.flatMap((p) => (p.verbruikers || []).map((v) => v.partij))]} versie={versie} onMaak={maakPdfNu} onSluit={() => setExportOpen(false)} />;

  const gekozen = punten.find((p) => p.id === scherm);
  if (gekozen) return <><Punt f={f} p={gekozen} ingetekend={ingetekend(gekozen)} hybriden={hybridenVan(gekozen)} kaartV={kaartV} beeld={beeld} puntVanRef={puntVanRef} locs={locs} plekken={plekken} taken={takenVan(gekozen)} naar={naar} terug={() => setScherm('lijst')} />{exportPaneel}</>;

  const buiten = punten.filter((p) => !p.locatie);
  const binnen = punten.filter((p) => p.locatie);
  const los = kaartV.filter((v) => !v.punt);
  const bronnenLos = beeld.bronnen.filter((b) => !puntVanRef.has(b.ref) && (b.item || beeld.verbruikers.some((v) => v.wortel === b.ref)));
  const nLos = los.length + bronnenLos.length;
  const kva = punten.filter((p) => p.soort !== 'vast').reduce((t, p) => t + (Number(p.kva) || 0), 0);
  const rij = (p) => {
    const vb = vanPunt(p); const u = totaalUren(p.draaitijd);
    return (
      <button key={p.id} type="button" className="pf-lct st-pt rij" onClick={() => setScherm(p.id)}>
        <b>{p.code}</b>
        <span className="rn"><b>{p.naam || 'Zonder naam'}</b>{p.locatie && <small>{plekken.get(p.locatie) || 'Locatie niet gevonden'}</small>}</span>
        <span>{samenstellingTekst(p)}</span>
        <span className="u">{p.soort === 'vast' ? '' : p.kva ? `${getalTekst(p.kva)} kVA` : <i>–</i>}</span>
        <span className="u">{draaitijd(p) || <i>–</i>}</span>
        <span className="u gr">{urenTekst(u)}</span>
        <span className="u">{vb.length ? `${vb.length} ${vb.length === 1 ? 'verbruiker' : 'verbruikers'}` : <i>–</i>}</span>
        <span className={refVan(p) ? '' : 'gr'}>{refVan(p) ? 'Geplaatst' : 'Nog niet'}</span>
        <span className={p.status === 'concept' ? 'gr' : ''}>{naamVan(STATUS, p.status)}</span>
      </button>
    );
  };
  const actief = scherm === 'algemeen' ? 'algemeen' : scherm === 'tijdlijn' && punten.length ? 'tijdlijn' : scherm === 'los' && nLos > 0 ? 'los' : 'lijst';
  // Zelfde naam en aansluiting samen op één lijn: één keuze koppelt ze allemaal.
  const losGroepen = [...los.reduce((m, v) => { const k = `${v.naam}|${v.wat}|${v.tekst}`; const g = m.get(k) || { k, naam: v.naam, wat: v.wat, tekst: v.tekst, kw: 0, lijst: [] }; g.kw += v.kw; g.lijst.push(v); return m.set(k, g); }, new Map()).values()];
  // '~geen': dit heeft geen stroom nodig; op de kaart is het dan geen verbruiker meer.
  const koppelEen = (v, keuze) => (keuze === '~geen' ? zetStroom(f, v.item, { rol: '', stroompunt: null }) : koppel(f, v.item, keuze));
  const koppelGroep = async (g, keuze) => { for (const v of g.lijst) await koppelEen(v, keuze); };
  const puntKeuze = (label, kies) => (
    <select className="pf-mobveld" value="" disabled={!s} aria-label={label} onChange={(e) => e.target.value && kies(e.target.value)}>
      <option value="">Kies een stroompunt</option>{punten.map((p) => <option key={p.id} value={p.id}>{p.code} · {p.naam}</option>)}<option value="~geen">Geen stroom nodig</option>
    </select>
  );
  const zonderKaart = punten.filter((p) => !refVan(p));

  return (
    <div className="pf-romp pf-lc pf-st">
      <div className="pf-rij pf-lckop">
        <span className="pf-stil">{punten.length} {punten.length === 1 ? 'stroompunt' : 'stroompunten'}{kva > 0 ? ` · ${getalTekst(kva)} kVA aan eigen opwekking` : ''}</span>
        <div className="pf-vul" />
        {s && actief === 'lijst' && <button className="t-knop hoofd" onClick={nieuw}>Stroompunt toevoegen</button>}
        <div className="pf-mobwissel">
          {[['lijst', 'Stroompunten'], punten.length > 0 && ['tijdlijn', 'Tijdlijn'], nLos > 0 && ['los', `Niet gekoppeld · ${nLos}`], ['algemeen', 'Algemeen']].filter(Boolean).map(([k, n]) => <button key={k} className={actief === k ? 'aan' : ''} aria-pressed={actief === k} onClick={() => setScherm(k)}>{n}</button>)}
        </div>
      </div>

      {actief === 'algemeen' && <Algemeen f={f} />}
      {actief === 'tijdlijn' && <Tijdlijn f={f} punten={punten} kaartV={kaartV} dagNr={dagNr} dagVanNr={dagVanNr} naamVanNr={naamVanNr} onOpen={setScherm} />}
      {actief === 'los' && <>
        {bronnenLos.length > 0 && (
          <section className="pf-lcblok">
            <h3>Bronnen op de kaart<small>Generatoren, generatorplekken en vaste aansluitingen zonder stroompunt</small></h3>
            <div className="pf-lct st-bron kop"><span>Bron</span><span>Soort</span><span className="r">Voedt</span><span>Stroompunt</span></div>
            {bronnenLos.map((b) => { const n = beeld.verbruikers.filter((v) => v.wortel === b.ref).length; return (
              <div key={b.ref} className="pf-lct st-bron">
                <b>{b.naam}</b><span>{b.tekst}</span><span className="r u">{n ? `${n} ${n === 1 ? 'verbruiker' : 'verbruikers'}` : <i>–</i>}</span>
                <select className="pf-mobveld" value="" disabled={!s} aria-label={`Stroompunt voor ${b.naam}`} onChange={(e) => { const v = e.target.value; if (v === 'nieuw') maakVanBron(b); else if (v) f.wijzig('stroompunten', v, b.va ? { vast_id: vaUuid(b.ref), item_id: null } : { item_id: b.ref, vast_id: null }); }}>
                  <option value="">Kies</option><option value="nieuw">Nieuw stroompunt van deze bron</option>{zonderKaart.map((p) => <option key={p.id} value={p.id}>{p.code} · {p.naam}</option>)}
                </select>
              </div>
            ); })}
          </section>
        )}
        {losGroepen.length > 0 && (
          <section className="pf-lcblok">
            <h3>Verbruikers op de kaart<small>Zonder stroompunt en zonder bron die bij een stroompunt hoort</small></h3>
            <div className="pf-lct st-los kop"><span>Verbruiker</span><span className="r">Aantal</span><span>Aansluiting</span><span className="r">Vermogen</span><span>Stroompunt</span></div>
            {losGroepen.map((g) => [
              <div key={g.k} className="pf-lct st-los">
                <b><button type="button" className="pf-stnaam" aria-expanded={kaartLos === g.k} onClick={() => setKaartLos(kaartLos === g.k ? null : g.k)}>{g.naam}{g.wat && <span className="pf-stwat">{g.wat}</span>}</button></b><span className="r u">{g.lijst.length}</span><span className="u">{g.tekst || <i>–</i>}</span><span className="r u">{g.kw ? `${getalTekst(Number(g.kw.toFixed(1)))} kW` : <i>–</i>}</span>
                {puntKeuze(`Stroompunt voor ${g.naam}`, (k) => koppelGroep(g, k))}
              </div>,
              kaartLos === g.k && <RijKaart key={`${g.k}kaart`} plan={plan} items={f.items} lagen={f.lagen} elementen={f.elementen} ids={g.lijst.flatMap((v) => v.groepIds)} focus={g.lijst.find((v) => v.id === kaartFocus)?.groepIds || null} onSluit={() => setKaartLos(null)} />,
              kaartLos === g.k && g.lijst.length > 1 && (
                <div key={`${g.k}stuk`} className="pf-stsub">
                  {g.lijst.map((v, q) => (
                    <div key={v.id} className="pf-lct st-stuk">
                      <button type="button" className={`pf-stnaam ${kaartFocus === v.id ? 'aan' : ''}`} onClick={() => setKaartFocus(kaartFocus === v.id ? null : v.id)}>Nr {q + 1}</button>
                      {puntKeuze(`Stroompunt voor ${g.naam} nr ${q + 1}`, (k) => koppelEen(v, k))}
                    </div>
                  ))}
                </div>
              ),
            ])}
          </section>
        )}
      </>}
      {actief === 'lijst' && <>
        {!punten.length && <div className="pf-leeg" style={{ padding: 24 }}>Nog geen stroompunten.</div>}
        {punten.length > 0 && (
          <div className="pf-lclijst">
            <div className="pf-lct st-pt kop"><span /><span>Stroompunt</span><span>Oplossing</span><span>Inschatting</span><span>Draaitijd</span><span>Uren</span><span>Verbruikers</span><span>Op de kaart</span><span>Status</span></div>
            {binnen.length > 0 && buiten.length > 0 && <div className="pf-lct st-groep">Buiten</div>}
            {buiten.map(rij)}
            {binnen.length > 0 && <div className="pf-lct st-groep">Binnenlocaties</div>}
            {binnen.map(rij)}
          </div>
        )}
      </>}
      {exportPaneel}
    </div>
  );
}

// De keuzes bij de PDF voor de leverancier.
function ExportPaneel({ f, punten, partijen = [], versie, onMaak, onSluit }) {
  const [o, setO] = useState({ buiten: true, binnen: true, algemeen: true, kaart: true, verbruikers: true, materiaal: true, planning: true, leverancier: '', markeer: !!versie, bewaar: true });
  const [bezig, setBezig] = useState(false);
  const levs = useMemo(() => { const ids = new Set([...punten.map((p) => p.leverancier_id), ...partijen].filter(Boolean)); return [...(f.d.leveranciers || []).filter((x) => ids.has(x.id)).sort((a, b) => a.naam.localeCompare(b.naam, 'nl')), ...(ids.has(EIGEN) ? [{ id: EIGEN, naam: 'Organisator' }] : [])]; }, [punten, partijen, f.d.leveranciers]);
  const vink = (k, tekst, uit = false) => <label className="pf-rij" style={{ gap: 8 }}><input type="checkbox" checked={!!o[k] && !uit} disabled={uit} onChange={(e) => setO({ ...o, [k]: e.target.checked })} /> {tekst}</label>;
  const groep = (titel, inhoud) => <div className="pf-stkeuze"><b>{titel}</b>{inhoud}</div>;
  return (
    <Paneel titel="Stroomnoden voor de leverancier" sub="PDF" onSluit={onSluit}
      voet={<><button className="t-knop hoofd" disabled={bezig || !punten.length} onClick={async () => { setBezig(true); const ok = await onMaak(o); setBezig(false); if (ok) onSluit(); }}>{bezig ? 'Bezig…' : 'PDF maken'}</button><button className="t-knop" onClick={onSluit}>Annuleren</button></>}>
      {!punten.length && <div className="pf-stil">Nog geen stroompunten om te exporteren.</div>}
      {groep('Voor wie', <select className="t-veld" value={o.leverancier} aria-label="Voor wie" onChange={(e) => setO({ ...o, leverancier: e.target.value })}><option value="">Iedereen samen</option>{levs.map((x) => <option key={x.id} value={x.id}>{x.naam}</option>)}</select>)}
      {groep('Onderdelen', <>{vink('buiten', 'Stroompunten buiten')}{vink('binnen', 'Binnenlocaties')}{vink('algemeen', 'Algemeen materiaal')}</>)}
      {groep('Per stroompunt', <>{vink('kaart', 'Kaart met de verbruikers genummerd')}{vink('verbruikers', 'Verbruikers')}{vink('materiaal', 'Materiaal')}{vink('planning', 'Levering en ophalen')}</>)}
      {groep('Versie', <>
        {vink('markeer', 'Markeer wat veranderd is', !versie)}
        {vink('bewaar', `Bewaar als versie ${(versie?.nr || 0) + 1}`)}
        <span className="pf-stil pf-klein">{versie ? `Vorige versie: ${versie.nr}, ${new Date(versie.op).toLocaleDateString('nl-BE')}` : 'Nog geen vorige versie'}</span>
      </>)}
    </Paneel>
  );
}

// Tijdlijn: per stroompunt wanneer het draait; eronder de verbruikers met eigen uren. Een balk verslepen verschuift
// die periode; aan een rand trekken maakt ze langer of korter (per halfuur).
function Tijdlijn({ f, punten, kaartV, dagNr, dagVanNr, naamVanNr, onOpen }) {
  const s = f.schrijven;
  const [sleep, setSleep] = useState(null); // { id, i, start, eind } terwijl een balk versleept wordt
  const sleepRef = useRef(null);
  const rijen = punten.map((p) => ({ p, ps: periodes(p.draaitijd || [], dagNr), subs: [...kaartV.filter((v) => v.punt === p.id), ...(p.verbruikers || [])].filter((v) => v.uren?.length).map((v) => ({ v, ps: periodes(v.uren, dagNr) })) }));
  const alle = rijen.flatMap((r) => [...r.ps, ...r.subs.flatMap((x) => x.ps)]);
  if (!alle.length) return <div className="pf-leeg" style={{ padding: 24 }}>Nog geen draaitijden ingevuld.</div>;
  // Eén dag marge voor en na, zodat een balk ook naar buiten kan.
  const d0 = Math.min(...alle.map((x) => x.van.dag)) - (s ? 1 : 0); const d1 = Math.max(...alle.map((x) => (x.tot.min === 0 ? x.tot.dag - 1 : x.tot.dag))) + (s ? 1 : 0);
  const n = Math.min(31, d1 - d0 + 1);
  const lo = d0 * 1440; const hi = (d0 + n) * 1440;
  const pos = (min) => Math.max(0, Math.min(100, ((min - lo) / (n * 1440)) * 100));
  const stijl = (a, b) => ({ left: `${pos(a)}%`, width: `${Math.max(0.4, pos(b) - pos(a))}%` });
  const uurTekst = (a, b) => `${uurVan(a % 1440)} – ${b % 1440 === 0 ? '24:00' : uurVan(b % 1440)}`;
  const pak = (e, p, i, x, wijze) => {
    if (!s || e.button > 0) return;
    e.preventDefault(); e.stopPropagation();
    const breed = e.currentTarget.closest('.spoor').getBoundingClientRect().width; const minPerPx = (n * 1440) / breed; const x0 = e.clientX;
    const beweeg = (ev) => {
      const d = Math.round(((ev.clientX - x0) * minPerPx) / 30) * 30;
      let a = x.start + (wijze !== 'rechts' ? d : 0); let b = x.eind + (wijze !== 'links' ? d : 0);
      if (wijze === 'midden') { const duur = x.eind - x.start; a = Math.max(lo, Math.min(hi - duur, a)); b = a + duur; }
      else { a = Math.max(lo, Math.min(a, b - 30)); b = Math.min(hi, Math.max(b, a + 30)); }
      sleepRef.current = { id: p.id, i, start: a, eind: b }; setSleep(sleepRef.current);
    };
    const los = () => {
      window.removeEventListener('pointermove', beweeg);
      const st = sleepRef.current; sleepRef.current = null; setSleep(null);
      if (st && (st.start !== x.start || st.eind !== x.eind)) f.wijzig('stroompunten', p.id, { draaitijd: vervangPeriode(p.draaitijd, x, st.start, st.eind, dagVanNr) });
    };
    window.addEventListener('pointermove', beweeg); window.addEventListener('pointerup', los, { once: true });
  };
  return (
    <div className="pf-mobvak pf-lctlvak">
      <div className="pf-lctl kop"><div className="nm">Stroompunt</div><div className="dg" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>{Array.from({ length: n }, (_, i) => <div key={i}><b>{naamVanNr(d0 + i)}</b></div>)}</div></div>
      {rijen.map(({ p, ps, subs }) => [
        <div key={p.id} className="pf-lctl rij">
          <div className="nm"><button type="button" onClick={() => onOpen(p.id)}>{p.code} · {p.naam}</button></div>
          <div className="spoor st" style={{ backgroundSize: `${100 / n}% 100%` }}>
            {ps.map((x, i) => { const bezig = sleep && sleep.id === p.id && sleep.i === i; const a = bezig ? sleep.start : x.start; const b = bezig ? sleep.eind : x.eind; return (
              <div key={i} className={`op${s ? ' sleep' : ''}${bezig ? ' bezig' : ''}`} style={stijl(a, b)} title={uurTekst(a, b)} onPointerDown={(e) => pak(e, p, i, x, 'midden')}>
                {s && <i className="l" onPointerDown={(e) => pak(e, p, i, x, 'links')} />}<span>{uurTekst(a, b)}</span>{s && <i className="r" onPointerDown={(e) => pak(e, p, i, x, 'rechts')} />}
              </div>
            ); })}
          </div>
        </div>,
        ...subs.map(({ v, ps: vp }) => (
          <div key={`${p.id}${v.id}`} className="pf-lctl rij sub">
            <div className="nm"><span title={v.wat || undefined}>{v.naam}</span></div>
            <div className="spoor st" style={{ backgroundSize: `${100 / n}% 100%` }}>{vp.map((x, i) => <div key={i} className="band" style={stijl(x.start, x.eind)} title={uurTekst(x.start, x.eind)} />)}</div>
          </div>
        )),
      ])}
    </div>
  );
}

function Punt({ f, p: bron, ingetekend = [], hybriden = [], kaartV, beeld, puntVanRef, locs, plekken, taken, naar, terug }) {
  const s = f.schrijven; const plan = f.plan;
  const [p, zet] = useNaElkaar(bron, (patch) => f.wijzig('stroompunten', bron.id, patch));
  const lijst = (k) => (fn) => zet((x) => ({ [k]: fn(x[k] || []) }));
  const [vers, setVers] = useState(null);
  const [keuze, setKeuze] = useState(() => new Set()); // aangevinkte verbruikers, voor een wijziging in één keer
  const [kaartOpen, setKaartOpen] = useState(null); // de verbruiker waarvan de kaart open staat
  const [urenOpen, setUrenOpen] = useState(null); // de verbruiker waarvan de eigen uren open staan
  const { dagNr, volgende } = dagHulp(plan);
  const vanKaart = kaartV.filter((v) => v.punt === p.id);
  const vrij = kaartV.filter((v) => !v.punt);
  const eigen = p.verbruikers || [];
  const alleIds = [...vanKaart.map((v) => v.id), ...eigen.map((v) => v.id)];
  const nKeuze = alleIds.filter((id) => keuze.has(id)).length;
  const zetV = (id, patch) => lijst('verbruikers')((ls) => ls.map((v) => (v.id === id ? { ...v, ...patch } : v)));
  // Meerdere verbruikers tegelijk: wie aansluit, of welke aansluiting.
  const vink = (id) => s && <input type="checkbox" checked={keuze.has(id)} aria-label="Kiezen" onChange={() => setKeuze((k) => { const n = new Set(k); if (n.has(id)) n.delete(id); else n.add(id); return n; })} />;
  const inBulk = async (kaartPatch, fichePatch) => {
    for (const v of vanKaart) if (keuze.has(v.id)) await zetStroom(f, v.item, kaartPatch(v.item));
    if (eigen.some((v) => keuze.has(v.id))) lijst('verbruikers')((ls) => ls.map((v) => (keuze.has(v.id) ? { ...v, ...fichePatch } : v)));
  };
  const bulkWie = (x) => inBulk(() => ({ partij: x || null }), { partij: x || null });
  const bulkAansluiting = (k) => {
    const [a, fase] = k.split('|'); const ampere = Number(a); const tekst = `1 × ${ampere} A ${fase === '3F' ? '3F' : 'mono'}`;
    return inBulk((it) => {
      const so = it.velden?.stroom || {}; const el = (f.elementen || []).find((e) => e.id === it.element_id);
      const basis = Array.isArray(el?.eigenschappen?.aansluitingen) && el.eigenschappen.aansluitingen.length ? el.eigenschappen.aansluitingen : so.aansluitingen || [];
      return basis.length ? { aansluitingen: basis.map((_, i) => ({ ...(so.aansluitingen?.[i] || {}), ampere, fase })) } : { ampere, fase };
    }, { aansluiting: tekst });
  };
  const kw = kwTotaal(vanKaart) + kwTotaal(eigen);
  const vast = p.soort === 'vast';
  const opwek = !vast || (!!p.vast_id && !!p.item_id); // onderdelen, opstelling en bijtanken tonen
  const hybride = !!p.vast_id && !!p.item_id; // vaste aansluiting met een generator erbij
  const onderdelen = p.samenstelling || [];
  const zetO = (id, patch) => lijst('samenstelling')((ls) => ls.map((o) => (o.id === id ? { ...o, ...patch } : o)));
  const leveranciers = useMemo(() => [...(f.d.leveranciers || [])].filter((x) => x.actief !== false).sort((a, b) => a.naam.localeCompare(b.naam, 'nl')), [f.d.leveranciers]);
  const ref = refVan(p);
  // Vrij als hoofdbron: ook een bron die er bij een ander stroompunt enkel bij staat (hybride).
  const bronnen = beeld.bronnen.filter((b) => { const q = puntVanRef.get(b.ref); return b.ref === ref || !q || refVan(q) !== b.ref; });
  const generatoren = beeld.bronnen.filter((b) => b.item);
  const register = vastFeiten(beeld.bronnen.find((b) => b.ref === vaRef(p))?.va);
  // Ook een aansluiting die zelf al een stroompunt is: ze blijft dat, en springt hier bij.
  const vasten = beeld.bronnen.filter((b) => b.va);
  const nuBij = (b) => { const q = puntVanRef.get(b.ref); return q && q.id !== p.id ? ` · ook ${q.code || q.naam}` : ''; };
  const kaartItem = (id) => (f.items || []).find((x) => x.id === id) || null;
  const verwijder = async () => {
    if (!(await bevestig(`Stroompunt "${p.naam}" verwijderen? Wat op de kaart staat, blijft staan. De planningslijnen blijven in de planning.`, { ok: 'Verwijderen', gevaar: true }))) return;
    for (const v of vanKaart) if (v.expliciet === p.id) await koppel(f, v.item, null);
    await f.wis('stroompunten', p.id); terug();
  };
  const voorstel = materiaalVoorstel(p, Number(p.kva) || kvaNodig(kw));
  const urenTxt = (uren) => { const ps = periodes(uren || [], dagNr); return ps.length ? `${periodeTekst(plan, ps[0], volgende)}${ps.length > 1 ? ` · +${ps.length - 1}` : ''}` : (uren?.length ? 'Eigen uren' : 'Volgt het stroompunt'); };
  const wieKeuze = (naam, partij, kies) => (
    <select className="pf-mobveld" value={partij || ''} disabled={!s} aria-label={`Wie sluit ${naam} aan`} onChange={(e) => kies(e.target.value || null)}>
      <option value="">–</option><option value={EIGEN}>Organisator</option>{leveranciers.map((x) => <option key={x.id} value={x.id}>{x.naam}</option>)}
    </select>
  );
  const urenKnop = (id, uren) => <button type="button" className="lk" aria-expanded={urenOpen === id} onClick={() => setUrenOpen(urenOpen === id ? null : id)}>{urenTxt(uren)}</button>;

  // Levering, installatie en ophalen: gewone taken in de planning, gekoppeld aan dit stroompunt.
  const taakErbij = async (wat, soort) => {
    const t = await f.voegToe('taken', { titel: `${wat} stroom · ${p.naam}`, soort, stroompunt_id: p.id, wie_leverancier_id: p.leverancier_id || null, waar_tekst: p.naam });
    if (t) await f.voegToe('taak_dagen', { taak_id: t.id, anker: 'start', dag: 0 });
  };
  const zetDag = (d, patch) => f.wijzig('taak_dagen', d.id, patch);
  const uurCel = (d, k, label) => (
    <Bewaarveld klasse={`pf-lccel${d[k] ? ' aan' : ''}`} waarde={uurKort(d[k])} uit={!s} label={label} placeholder="–"
      onBewaar={(v) => { const u = v.trim() === '' ? null : leesUur(v); if (u !== null || v.trim() === '') zetDag(d, { [k]: u }); }} />
  );

  return (
    <div className="pf-romp pf-lc pf-lcgb pf-st">
      <div className="pf-lcgbkop">
        <button type="button" className="pf-link" onClick={terug}>‹ Alle stroompunten</button>
        <div className="pf-rij" style={{ gap: 12 }}>
          <Bewaarveld klasse="pf-lcnaam pf-stcode" waarde={p.code || ''} uit={!s} label="Letter" onBewaar={(v) => zet({ code: v.trim().toUpperCase().slice(0, 8) || null })} />
          <h2><Bewaarveld klasse="pf-lcnaam" waarde={p.naam} uit={!s} label="Naam" selecteer={p.naam === 'Nieuw stroompunt'} onBewaar={(v) => v.trim() && zet({ naam: v.trim() })} /></h2>
          <select className="pf-lcstatus" value={p.status} disabled={!s} aria-label="Status" onChange={(e) => zet({ status: e.target.value })}>{STATUS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
          <div className="pf-vul" />
          {p.item_id && <a className="t-knop" href={`/maps/${plan.id}?item=${p.item_id}`}>Op de kaart</a>}
          {!ref && <a className="t-knop" href={`/maps/${plan.id}`}>Plaats op de kaart</a>}
          {s && <button className="t-knop stil" onClick={verwijder}>Verwijderen</button>}
        </div>
        <div className="pf-lcfeiten">
          <label><span>Soort</span><select className="pf-mobveld" value={p.soort} disabled={!s} aria-label="Soort" onChange={(e) => zet({ soort: e.target.value })}>{SOORTEN.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
          {vast
            ? <label><span>Aansluiting</span><Bewaarveld klasse="pf-mobveld" waarde={p.aansluiting || ''} uit={!s} label="Aansluiting" placeholder="bv. CEE 63 A 3F" onBewaar={(v) => zet({ aansluiting: v.trim() || null })} /></label>
            : <label><span>Inschatting in kVA</span><Bewaarveld klasse="pf-mobveld" waarde={getalTekst(p.kva)} uit={!s} label="Inschatting in kVA" placeholder="–" onBewaar={(v) => { const n = leesGetal(v); if (n !== undefined) zet({ kva: n }); }} /></label>}
          <label><span>Gevraagd door de verbruikers</span><b className="u">{kw > 0 ? (vast ? `${getalTekst(kw)} kW` : `${getalTekst(kw)} kW · ${kvaNodig(kw)} kVA`) : <i>–</i>}</b></label>
          <label><span>Leverancier</span><select className="pf-mobveld" value={p.leverancier_id || ''} disabled={!s} aria-label="Leverancier" onChange={(e) => zet({ leverancier_id: e.target.value || null })}><option value="">–</option>{leveranciers.map((x) => <option key={x.id} value={x.id}>{x.naam}</option>)}</select></label>
          <label><span>Bron op de kaart</span><select className="pf-mobveld" value={ref || ''} disabled={!s} aria-label="Bron op de kaart" onChange={(e) => { const v = e.target.value; zet(!v ? { item_id: null, vast_id: null } : isVaId(v) ? { vast_id: vaUuid(v), item_id: vast ? p.item_id || null : null } : { item_id: v, vast_id: vast ? null : p.vast_id || null }); }}>
            <option value="">Nog niet geplaatst</option>
            {ref && !bronnen.some((b) => b.ref === ref) && <option value={ref}>Niet meer op de kaart</option>}
            {bronnen.map((b) => <option key={b.ref} value={b.ref}>{b.naam} · {b.tekst}</option>)}
          </select></label>
          {!vast && p.item_id && <label><span>Vaste aansluiting erbij</span><select className="pf-mobveld" value={vaRef(p) || ''} disabled={!s} aria-label="Vaste aansluiting erbij" onChange={(e) => { const v = e.target.value; zet({ vast_id: v ? vaUuid(v) : null }); const it = kaartItem(p.item_id); if (it) zetStroom(f, it, { net: v || null }); }}>
            <option value="">Geen</option>
            {p.vast_id && !vasten.some((b) => b.ref === vaRef(p)) && <option value={vaRef(p)}>Niet meer in het register</option>}
            {vasten.map((b) => <option key={b.ref} value={b.ref}>{b.naam} · {b.tekst}{nuBij(b)}</option>)}
          </select></label>}
          {vast && p.vast_id && <label><span>Generator erbij</span><select className="pf-mobveld" value={p.item_id || ''} disabled={!s} aria-label="Generator erbij" onChange={(e) => { const b = generatoren.find((x) => x.ref === e.target.value); const oud = kaartItem(p.item_id); if (oud && oud.id !== b?.ref) zetStroom(f, oud, { net: null }); if (b?.item) zetStroom(f, b.item, { net: vaRef(p) }); zet({ item_id: b ? b.ref : null, ...(b && !(p.samenstelling || []).length && b.kva ? { samenstelling: [{ id: nieuwId(), soort: 'generator', waarde: `${getalTekst(b.kva)} kVA` }] } : {}) }); }}>
            <option value="">Geen</option>
            {p.item_id && !generatoren.some((b) => b.ref === p.item_id) && <option value={p.item_id}>Niet meer op de kaart</option>}
            {generatoren.map((b) => <option key={b.ref} value={b.ref}>{b.naam} · {b.tekst}{nuBij(b)}</option>)}
          </select></label>}
          <label><span>Binnenlocatie</span><select className="pf-mobveld" value={p.locatie || ''} disabled={!s} aria-label="Binnenlocatie" onChange={(e) => zet({ locatie: e.target.value || null })}>
            <option value="">Geen, buiten</option>
            {p.locatie && !plekken.has(p.locatie) && <option value={p.locatie}>Locatie niet gevonden</option>}
            {locs.map((l) => [<option key={l.key} value={l.key}>{l.naam}</option>, ...l.ruimtes.map((r) => <option key={r.key} value={r.key}>{l.naam} · {r.naam}</option>)])}
          </select></label>
        </div>
      </div>

      <section className="pf-lcblok">
        <h3>Verbruikers{nKeuze > 0 && <span className="acties st-bulk">
          <span>{nKeuze} gekozen</span>
          <select className="pf-lckoppel" value="" aria-label="Sluit aan, voor de gekozen verbruikers" onChange={(e) => e.target.value && bulkWie(e.target.value === '~leeg' ? '' : e.target.value)}><option value="">Sluit aan</option><option value={EIGEN}>Organisator</option>{leveranciers.map((x) => <option key={x.id} value={x.id}>{x.naam}</option>)}<option value="~leeg">Niemand</option></select>
          <select className="pf-lckoppel" value="" aria-label="Aansluiting, voor de gekozen verbruikers" onChange={(e) => e.target.value && bulkAansluiting(e.target.value)}><option value="">Aansluiting</option>{BULK_AANSLUITING.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
          <button type="button" className="pf-link" onClick={() => setKeuze(new Set())}>Keuze wissen</button>
        </span>}{s && nKeuze === 0 && <span className="acties">
          {vrij.length > 0 && <select className="pf-lckoppel" value="" aria-label="Verbruiker van de kaart koppelen" onChange={(e) => { const v = vrij.find((x) => x.id === e.target.value); if (v) koppel(f, v.item, p.id); }}><option value="">Van de kaart koppelen</option>{vrij.map((v) => <option key={v.id} value={v.id}>{v.naam}{v.tekst ? ` · ${v.tekst}` : ''}</option>)}</select>}
          <button type="button" className="pf-link" onClick={() => { const id = nieuwId(); setVers(id); lijst('verbruikers')((ls) => [...ls, { id, naam: '', aansluiting: '', kw: null }]); }}>+ Verbruiker</button>
        </span>}</h3>
        {(vanKaart.length > 0 || eigen.length > 0 || hybriden.length > 0) && <div className="pf-lct st-vb kop"><span>{s && <input type="checkbox" aria-label="Alles kiezen" checked={alleIds.length > 0 && alleIds.every((id) => keuze.has(id))} onChange={(e) => setKeuze(new Set(e.target.checked ? alleIds : []))} />}</span><span>Verbruiker</span><span>Aansluiting</span><span>Sluit aan</span><span className="r">kW</span><span>Uren</span><span>Via</span><span /></div>}
        {vanKaart.map((v) => [
          <div key={v.id} className="pf-lct st-vb">
            <span>{vink(v.id)}</span>
<div className="st-nm">
              <Bewaarveld klasse="pf-mobveld vet" waarde={v.naamItem.naam || v.elNaam} uit={!s} label="Naam" onBewaar={(x) => { const n = x.trim(); f.itemWijzig(v.naamItem.id, { naam: n && n !== v.elNaam ? n : null }); }} />
              {(v.wat || v.lusTekst) && <span className="pf-stwat">{[v.wat, v.lusTekst].filter(Boolean).join(' · ')}</span>}
            </div><span className="u">{v.tekst || <i>–</i>}</span>{wieKeuze(v.naam, v.partij, (x) => zetStroom(f, v.item, { partij: x }))}<span className="r u">{v.kw ? getalTekst(v.kw) : <i>–</i>}</span>
            {urenKnop(v.id, v.uren)}
            {v.binnen || !v.pos ? <a className="lk" href={`/maps/${plan.id}?${v.binnen ? `binnen=${v.item.velden.binnen.host}` : `item=${v.id}`}`}>{v.binnen ? 'Binnenplan' : 'Kaart'}</a> : <button type="button" className="lk" aria-expanded={kaartOpen === v.id} onClick={() => setKaartOpen(kaartOpen === v.id ? null : v.id)}>Kaart</button>}
            <span>{s && !v.viaBron && <button type="button" className="t-knop klein stil" title="Loskoppelen van dit stroompunt" onClick={() => koppel(f, v.item, null)}>Los</button>}</span>
          </div>,
          urenOpen === v.id && <Lijnen key={`${v.id}u`} ingebed plan={plan} lijnen={v.uren || []} uit={!s} wijzig={(fn) => { const l = fn(v.uren || []); zetStroom(f, v.item, { uren: l.length ? l : null }); }} />,
          kaartOpen === v.id && <RijKaart key={`${v.id}k`} plan={plan} items={f.items} lagen={f.lagen} elementen={f.elementen} ids={v.groepIds} onSluit={() => setKaartOpen(null)} />,
        ])}
        {eigen.map((v) => [
          <div key={v.id} className="pf-lct st-vb">
            <span>{vink(v.id)}</span>
            <Bewaarveld klasse="pf-mobveld vet" waarde={v.naam || ''} uit={!s} label="Verbruiker" placeholder="bv. Finish truck" selecteer={v.id === vers} onBewaar={(x) => zetV(v.id, { naam: x.trim() })} />
            <Bewaarveld klasse="pf-mobveld" waarde={v.aansluiting || ''} uit={!s} label="Aansluiting" placeholder="bv. 1 × 63 A 3F" onBewaar={(x) => zetV(v.id, { aansluiting: maal(x) })} />
            {wieKeuze(v.naam || 'verbruiker', v.partij, (x) => zetV(v.id, { partij: x }))}
            <Bewaarveld klasse="pf-mobveld r" waarde={getalTekst(v.kw)} uit={!s} label="Vermogen in kW" placeholder="–" onBewaar={(x) => { const n = leesGetal(x); if (n !== undefined) zetV(v.id, { kw: n }); }} />
            {urenKnop(v.id, v.uren)}
            <span className="gr">Fiche</span>
            <span>{s && <button type="button" className="t-knop klein stil" onClick={() => lijst('verbruikers')((ls) => ls.filter((x) => x.id !== v.id))}>Weg</button>}</span>
          </div>,
          urenOpen === v.id && <Lijnen key={`${v.id}u`} ingebed plan={plan} lijnen={v.uren || []} uit={!s} wijzig={(fn) => lijst('verbruikers')((ls) => ls.map((x) => (x.id === v.id ? { ...x, uren: fn(x.uren || []) } : x)))} />,
        ])}
        {hybriden.map(({ q, b }) => (
          <div key={q.id} className="pf-lct st-vb">
            <span />
            <b>{b.naam}<span className="pf-stwat">{b.tekst}, hybride met {q.code ? `${q.code} · ` : ''}{q.naam}</span></b><span className="u"><i>–</i></span>
            <span className="u">{partijNaam(leveranciers, q.leverancier_id) || <i>–</i>}</span><span className="r u"><i>–</i></span><span />
            {b.item ? <a className="lk" href={`/maps/${plan.id}?item=${b.item.id}`}>Kaart</a> : <span />}<span />
          </div>
        ))}
        {!vanKaart.length && !eigen.length && !hybriden.length && <div className="pf-lct leeg">–</div>}
      </section>

      <Materiaal titel="Materiaal" waarvoor waarLabel="Waar" lijst={p.materiaal || []} uit={!s} wijzig={lijst('materiaal')}
        acties={voorstel.length > 0 && <button type="button" className="pf-link" onClick={() => lijst('materiaal')((ls) => [...ls, ...voorstel])}>Voorstel toevoegen</button>}
        suggesties={ingetekend.map((m) => ({ naam: m.naam, aantal: m.aantal, waarvoor: m.ruimte || '' }))}
        suggestieKop={ingetekend.length > 0 && <>Getekend op het binnenplan, nog niet in de lijst · <a href={`/maps/${plan.id}?binnen=${ingetekend[0].host}`}>Binnenplan</a></>} />

      <div className="pf-lcgbromp">
        <div className="links">
          <Lijnen plan={plan} titel={vast ? 'Uren' : 'Draaitijd'} lijnen={p.draaitijd || []} uit={!s} wijzig={lijst('draaitijd')} />

        </div>

        <div className="links">
          <section className="pf-lcblok">
            <h3>{hybride ? (vast ? 'Aansluiting en generator' : 'Samenstelling en aansluiting') : vast ? 'Aansluiting' : 'Samenstelling'}{s && opwek && <span className="acties"><button type="button" className="pf-link" onClick={() => lijst('samenstelling')((ls) => [...ls, { id: nieuwId(), soort: 'generator', waarde: '' }])}>+ Onderdeel</button></span>}</h3>
            {opwek && onderdelen.length > 0 && <div className="pf-lct st-ond kop"><span>Onderdeel</span><span>Grootte</span><span /></div>}
            {opwek && onderdelen.map((o) => (
              <div key={o.id} className="pf-lct st-ond">
                <select className="pf-mobveld vet" value={o.soort} disabled={!s} aria-label="Onderdeel" onChange={(e) => zetO(o.id, { soort: e.target.value })}>{ONDERDELEN.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
                <Bewaarveld klasse="pf-mobveld" waarde={o.waarde || ''} uit={!s} label="Grootte" placeholder={o.soort === 'generator' ? 'bv. 60 kVA' : o.soort === 'batterij' ? 'bv. 100 kWh' : 'bv. 1.000 l'} onBewaar={(v) => zetO(o.id, { waarde: v.trim() })} />
                <span>{s && <button type="button" className="t-knop klein stil" onClick={() => lijst('samenstelling')((ls) => ls.filter((x) => x.id !== o.id))}>Weg</button>}</span>
              </div>
            ))}
            {opwek && !onderdelen.length && <div className="pf-lct leeg">Nog te bepalen</div>}
            {register.map(([l, v]) => <div key={l} className="pf-lct st-kies"><span>{l}</span><b className="st-waarde">{v}</b></div>)}
            <div className="pf-lct st-kies">
              <span>{vast ? 'Waar in het gebouw' : 'Opstelling'}</span>
              <Bewaarveld klasse="pf-mobveld" waarde={p.waar || ''} uit={!s} label={vast ? 'Waar in het gebouw' : 'Opstelling'} placeholder="–" onBewaar={(v) => zet({ waar: v.trim() || null })} />
            </div>
            {opwek && (
              <div className="pf-lct st-kies">
                <span>Bijtanken</span>
                <select className="pf-mobveld" value={p.bijtanken == null ? '' : p.bijtanken ? 'ja' : 'nee'} disabled={!s} aria-label="Bijtanken" onChange={(e) => zet({ bijtanken: e.target.value === '' ? null : e.target.value === 'ja' })}>
                  <option value="">–</option><option value="ja">Bereikbaar</option><option value="nee">Niet bereikbaar</option>
                </select>
              </div>
            )}
          </section>

          <section className="pf-lcblok">
            <h3>Levering en ophalen{s && <span className="acties"><button type="button" className="pf-link" onClick={() => taakErbij('Levering', 'Levering')}>+ Levering</button><button type="button" className="pf-link" onClick={() => taakErbij('Installatie', 'Opbouw leverancier')}>+ Installatie</button><button type="button" className="pf-link" onClick={() => taakErbij('Ophalen', 'Afbouw leverancier')}>+ Ophalen</button></span>}</h3>
            {taken.length > 0 && <div className="pf-lct st-pl kop"><span>Wat</span><span>Datum</span><span className="c">Start</span><span className="c">Einde</span><span /></div>}
            {taken.map(({ t, d }) => (
              <div key={t.id} className="pf-lct st-pl">
                {naar ? <button type="button" className="lk" title="Open in de planning" onClick={() => naar('planning', { taak: t.id })}>{t.titel}</button> : <b>{t.titel}</b>}
                {d ? <DagKiezer plan={plan} anker={d.anker} dag={d.dag} uit={!s} metLabel={!wedstrijd(plan)} label="Datum" onChange={(v) => v && zetDag(d, { anker: v.anker, dag: v.dag })} /> : <i>–</i>}
                {d ? uurCel(d, 'uur_van', 'Start') : <span />}{d ? uurCel(d, 'uur_tot', 'Einde') : <span />}
                <span>{s && <button type="button" className="t-knop klein stil" onClick={async () => { if (await bevestig(`"${t.titel}" uit de planning halen?`, { ok: 'Weghalen', gevaar: true })) f.wis('taken', t.id); }}>Weg</button>}</span>
              </div>
            ))}
            {!taken.length && <div className="pf-lct leeg">–</div>}
          </section>

          <section className="pf-lcblok">
            <h3>Opmerking voor de leverancier</h3>
            <div className="pf-stvak"><Bewaartekst waarde={p.opmerking || ''} uit={!s} label="Opmerking voor de leverancier" rijen={4} onBewaar={(v) => zet({ opmerking: v.trim() || null })} /></div>
          </section>
        </div>
      </div>
    </div>
  );
}

// Algemeen: wat voor alle stroompunten samen geldt. Bewaard in de instellingen van het plan (stroomnoden).
function Algemeen({ f }) {
  const s = f.schrijven; const plan = f.plan;
  const [sn, zet] = useNaElkaar(plan.instellingen?.stroomnoden || {}, (patch, stand) => f.planWijzig({ instellingen: { ...(plan.instellingen || {}), stroomnoden: stand } }));
  const lijst = (k) => (fn) => zet((x) => ({ [k]: fn(x[k] || []) }));
  const team = useMemo(() => { const pm = new Map((f.d.personen || []).map((x) => [x.id, x])); return [...new Set((f.d.site_rollen || []).map((r) => r.persoon_id))].map((id) => pm.get(id)).filter(Boolean).sort((a, b) => a.naam.localeCompare(b.naam, 'nl')); }, [f.d.personen, f.d.site_rollen]);
  return (
    <div className="pf-lcgbromp">
      <div className="links">
        <Materiaal titel="Algemeen materiaal" lijst={sn.materiaal || []} uit={!s} waarvoor wijzig={lijst('materiaal')} />
      </div>
      <div className="links">
        <Lijnen plan={plan} titel="Permanentie" lijnen={sn.permanentie || []} uit={!s} wijzig={lijst('permanentie')} />
        <section className="pf-lcblok">
          <h3>Contact event</h3>
          <div className="pf-lct st-kies">
            <span>Wie</span>
            <select className="pf-mobveld" value={sn.contact || ''} disabled={!s} aria-label="Contact event" onChange={(e) => zet({ contact: e.target.value || null })}>
              <option value="">–</option>{team.map((x) => <option key={x.id} value={x.id}>{x.naam}</option>)}
            </select>
          </div>
        </section>
      </div>
    </div>
  );
}
