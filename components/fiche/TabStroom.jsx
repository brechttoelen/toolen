'use client';

// Tab Stroom: de stroomnoden voor de leverancier. Een lijst van stroompunten (buiten en binnenlocaties), elk met
// zijn oplossing, draaitijd, verbruikers en materiaal; en algemene gegevens (permanentie, los materiaal).
// Zelfde opbouw en stijl als Locaties: een lijst, en per stroompunt een eigen blad.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useUrlStaat } from '../urlStaat';
import { Bewaarveld, Bewaartekst, DagKiezer } from './gedeeld';
import { bevestig } from '../maps/dialoog';
import { dagNaam, datumVan, vanDatum, leesUur, wedstrijd } from './dagen';
import { locaties } from './locaties';
import { stroomVan } from '../maps/stroom';
import { SOORTEN, STATUS, ONDERDELEN, nieuwId, vrijeCode, lijnMinuten, totaalUren, urenTekst, periodes, kopieVolgendeDag, samenstellingTekst, kwTotaal, kvaNodig, materiaalVoorstel } from './stroomnoden';

const getalTekst = (n) => (n == null || n === '' ? '' : Number(n).toLocaleString('nl-BE'));
const leesGetal = (v) => { const t = String(v ?? '').trim().replace(',', '.'); if (t === '') return null; const n = Number(t); return Number.isFinite(n) && n >= 0 ? n : undefined; };

// Dagen van een plan: het dagnummer van een lijn, en de dag erna.
function dagHulp(plan) {
  const dagNr = (l) => { const d = datumVan(plan, l.anker, l.dag); return d ? Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5) : (l.anker === 'einde' ? 1000 : 0) + (Number(l.dag) || 0); };
  const volgende = (l) => {
    const d = datumVan(plan, l.anker, l.dag);
    if (!d) return { anker: l.anker === 'einde' ? 'einde' : 'start', dag: (Number(l.dag) || 0) + 1 };
    return vanDatum(plan, new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1));
  };
  return { dagNr, volgende };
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

// Verbruikers die op de kaart staan, met hun aansluiting en vermogen.
function kaartVerbruikers(items, elementenMap) {
  return (items || []).filter((it) => !it.vast).map((it) => {
    const el = elementenMap.get(it.element_id);
    const s = stroomVan(it, el);
    if (s.rol !== 'verbruiker' || s.autonoom) return null;
    const aans = s.aansluitingen;
    const kw = aans ? aans.reduce((t, a) => t + (Number(a.kw) || 0), 0) : Number(s.kw) || 0;
    const tel = new Map();
    for (const a of aans || []) { const k = `${a.ampere || '?'} A ${a.fase === '3F' ? '3F' : 'mono'}`; tel.set(k, (tel.get(k) || 0) + 1); }
    const tekst = aans ? [...tel].map(([k, n]) => `${n} × ${k}`).join(', ') : s.ampere ? `1 × ${s.ampere} A ${s.fase === '3F' ? '3F' : 'mono'}` : '';
    const gevoed = !!s.voeding || (aans || []).some((a) => a.voeding);
    return { id: it.id, item: it, naam: it.naam || el?.naam || 'Verbruiker', tekst, kw, punt: it.velden?.stroom?.stroompunt || null, gevoed, binnen: !!it.velden?.binnen };
  }).filter(Boolean).sort((a, b) => a.naam.localeCompare(b.naam, 'nl', { numeric: true }));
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

// Lijnen met datum, start en einde (draaitijd, permanentie): zelf toe te voegen, één per dag of per blok.
function Lijnen({ plan, lijnen, wijzig, uit, titel, leeg = '–' }) {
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
  return (
    <section className="pf-lcblok">
      <h3>{titel}{totaal > 0 && <small>{urenTekst(totaal)}</small>}
        {!uit && <span className="acties">{lijnen.length > 0 && <button type="button" className="pf-link" onClick={() => wijzig((ls) => { const k = kopieVolgendeDag(ls, volgende); return k ? [...ls, k] : ls; })}>Kopieer naar de volgende dag</button>}<button type="button" className="pf-link" onClick={erbij}>+ Lijn</button></span>}
      </h3>
      {lijnen.length > 0 && <div className="pf-lct st-lijn kop"><span>Datum</span><span className="c">Start</span><span className="c">Einde</span><span>Duur</span><span /></div>}
      {lijnen.map((l) => (
        <div key={l.id} className="pf-lct st-lijn">
          <DagKiezer plan={plan} anker={l.anker} dag={l.dag} uit={uit} metLabel={!wedstrijd(plan)} label="Datum" onChange={(v) => v && zet(l.id, { anker: v.anker, dag: v.dag })} />
          {uur(l, 'van', 'Start')}{uur(l, 'tot', 'Einde')}
          <span className="gr u">{urenTekst(lijnMinuten(l) / 60)}</span>
          <span>{!uit && <button type="button" className="t-knop klein stil" onClick={() => wijzig((ls) => ls.filter((x) => x.id !== l.id))}>Weg</button>}</span>
        </div>
      ))}
      {!lijnen.length && <div className="pf-lct leeg">{leeg}</div>}
    </section>
  );
}

// Lijst met naam en aantal (materiaal), optioneel met "waarvoor".
function Materiaal({ titel, lijst, wijzig, uit, waarvoor = false, acties = null }) {
  const [vers, setVers] = useState(null); // de lijn die net toegevoegd werd: daar staat de cursor
  const zet = (id, patch) => wijzig((ls) => ls.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  const klas = waarvoor ? 'st-matw' : 'st-mat';
  return (
    <section className="pf-lcblok">
      <h3>{titel}{!uit && <span className="acties">{acties}<button type="button" className="pf-link" onClick={() => { const id = nieuwId(); setVers(id); wijzig((ls) => [...ls, { id, naam: '', aantal: 1 }]); }}>+ Lijn</button></span>}</h3>
      {lijst.length > 0 && <div className={`pf-lct ${klas} kop`}><span>Materiaal</span><span className="r">Aantal</span>{waarvoor && <span>Waarvoor</span>}<span /></div>}
      {lijst.map((m) => (
        <div key={m.id} className={`pf-lct ${klas}`}>
          <Bewaarveld klasse="pf-mobveld" waarde={m.naam || ''} uit={uit} label="Materiaal" placeholder="bv. Kabel 16 A, 25 m" selecteer={m.id === vers} onBewaar={(v) => zet(m.id, { naam: v.trim() })} />
          <Bewaarveld klasse="pf-mobveld r" waarde={getalTekst(m.aantal)} uit={uit} label="Aantal" onBewaar={(v) => { const n = leesGetal(v); if (n !== undefined) zet(m.id, { aantal: n }); }} />
          {waarvoor && <Bewaarveld klasse="pf-mobveld" waarde={m.waarvoor || ''} uit={uit} label="Waarvoor" placeholder="–" onBewaar={(v) => zet(m.id, { waarvoor: v.trim() })} />}
          <span>{!uit && <button type="button" className="t-knop klein stil" onClick={() => wijzig((ls) => ls.filter((x) => x.id !== m.id))}>Weg</button>}</span>
        </div>
      ))}
      {!lijst.length && <div className="pf-lct leeg">–</div>}
    </section>
  );
}

export default function TabStroom({ f }) {
  const s = f.schrijven;
  const plan = f.plan;
  const [scherm, setScherm] = useUrlStaat('punt', 'lijst');
  const elementenMap = useMemo(() => new Map((f.elementen || []).map((e) => [e.id, e])), [f.elementen]);
  const punten = useMemo(() => [...(f.d.stroompunten || [])].sort((a, b) => (a.volgorde - b.volgorde) || String(a.created_at).localeCompare(String(b.created_at))), [f.d.stroompunten]);
  const kaartV = useMemo(() => kaartVerbruikers(f.items, elementenMap), [f.items, elementenMap]);
  const locs = useMemo(() => locaties(plan, f.items), [plan, f.items]);
  const plekken = useMemo(() => { const m = new Map(); for (const l of locs) { m.set(l.key, l.naam); for (const r of l.ruimtes) m.set(r.key, `${l.naam} · ${r.naam}`); } return m; }, [locs]);
  const { dagNr, volgende } = dagHulp(plan);
  const vanPunt = (p) => [...kaartV.filter((v) => v.punt === p.id), ...(p.verbruikers || [])];
  const draaitijd = (p) => { const ps = periodes(p.draaitijd || [], dagNr); return ps.length ? `${periodeTekst(plan, ps[0], volgende)}${ps.length > 1 ? ` · +${ps.length - 1}` : ''}` : ''; };

  const nieuw = async () => {
    const r = await f.voegToe('stroompunten', { naam: 'Nieuw stroompunt', code: vrijeCode(punten), volgorde: punten.length ? Math.max(...punten.map((p) => p.volgorde)) + 1 : 0 });
    if (r) setScherm(r.id);
  };

  const gekozen = punten.find((p) => p.id === scherm);
  if (gekozen) return <Punt f={f} p={gekozen} kaartV={kaartV} locs={locs} plekken={plekken} terug={() => setScherm('lijst')} />;

  const buiten = punten.filter((p) => !p.locatie);
  const binnen = punten.filter((p) => p.locatie);
  const los = kaartV.filter((v) => !v.punt && !v.gevoed);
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
        <span className={p.status === 'concept' ? 'gr' : ''}>{STATUS.find(([k]) => k === p.status)?.[1]}</span>
      </button>
    );
  };
  const alg = scherm === 'algemeen';
  const toonLos = scherm === 'los' && los.length > 0;
  const actief = alg ? 'algemeen' : toonLos ? 'los' : 'lijst';
  // Zelfde naam en aansluiting samen op één lijn: één keuze koppelt ze allemaal.
  const losGroepen = [...los.reduce((m, v) => { const k = `${v.naam}|${v.tekst}`; const g = m.get(k) || { k, naam: v.naam, tekst: v.tekst, kw: 0, lijst: [] }; g.kw += v.kw; g.lijst.push(v); return m.set(k, g); }, new Map()).values()];
  const koppelGroep = async (g, puntId) => { for (const v of g.lijst) await koppel(f, v.item, puntId); };

  return (
    <div className="pf-romp pf-lc pf-st">
      <div className="pf-rij pf-lckop">
        <span className="pf-stil">{punten.length} {punten.length === 1 ? 'stroompunt' : 'stroompunten'}{kva > 0 ? ` · ${getalTekst(kva)} kVA aan eigen opwekking` : ''}</span>
        <div className="pf-vul" />
        {s && actief === 'lijst' && <button className="t-knop hoofd" onClick={nieuw}>Stroompunt toevoegen</button>}
        <div className="pf-mobwissel">
          {[['lijst', 'Stroompunten'], los.length > 0 && ['los', `Niet gekoppeld · ${los.length}`], ['algemeen', 'Algemeen']].filter(Boolean).map(([k, n]) => <button key={k} className={actief === k ? 'aan' : ''} aria-pressed={actief === k} onClick={() => setScherm(k)}>{n}</button>)}
        </div>
      </div>

      {alg ? <Algemeen f={f} /> : toonLos ? (
        <section className="pf-lcblok">
          <h3>Niet gekoppeld<small>Verbruikers op de kaart zonder stroompunt</small></h3>
          <div className="pf-lct st-los kop"><span>Verbruiker</span><span className="r">Aantal</span><span>Aansluiting</span><span className="r">Vermogen</span><span>Stroompunt</span></div>
          {losGroepen.map((g) => (
            <div key={g.k} className="pf-lct st-los">
              <b>{g.naam}</b><span className="r u">{g.lijst.length}</span><span className="u">{g.tekst || <i>–</i>}</span><span className="r u">{g.kw ? `${getalTekst(Number(g.kw.toFixed(1)))} kW` : <i>–</i>}</span>
              <select className="pf-mobveld" value="" disabled={!s || !punten.length} aria-label={`Stroompunt voor ${g.naam}`} onChange={(e) => e.target.value && koppelGroep(g, e.target.value)}>
                <option value="">{punten.length ? 'Kies een stroompunt' : 'Nog geen stroompunten'}</option>{punten.map((p) => <option key={p.id} value={p.id}>{p.code} · {p.naam}</option>)}
              </select>
            </div>
          ))}
        </section>
      ) : <>
        {!punten.length && <div className="pf-leeg" style={{ padding: 24 }}>Nog geen stroompunten.</div>}
        {punten.length > 0 && (
          <div className="pf-lclijst">
            <div className="pf-lct st-pt kop"><span /><span>Stroompunt</span><span>Oplossing</span><span>Inschatting</span><span>Draaitijd</span><span>Uren</span><span>Verbruikers</span><span>Status</span></div>
            {binnen.length > 0 && buiten.length > 0 && <div className="pf-lct st-groep">Buiten</div>}
            {buiten.map(rij)}
            {binnen.length > 0 && <div className="pf-lct st-groep">Binnenlocaties</div>}
            {binnen.map(rij)}
          </div>
        )}
      </>}
    </div>
  );
}

// Een verbruiker van de kaart aan een stroompunt hangen (of loskoppelen met null).
function koppel(f, item, puntId) {
  const stroom = { ...(item.velden?.stroom || {}) };
  if (puntId) stroom.stroompunt = puntId; else delete stroom.stroompunt;
  return f.itemWijzig(item.id, { velden: { ...(item.velden || {}), stroom } });
}

function Punt({ f, p: bron, kaartV, locs, plekken, terug }) {
  const s = f.schrijven; const plan = f.plan;
  const [p, zet] = useNaElkaar(bron, (patch) => f.wijzig('stroompunten', bron.id, patch));
  const lijst = (k) => (fn) => zet((x) => ({ [k]: fn(x[k] || []) }));
  const [vers, setVers] = useState(null);
  const vanKaart = kaartV.filter((v) => v.punt === p.id);
  const vrij = kaartV.filter((v) => !v.punt && !v.gevoed);
  const eigen = p.verbruikers || [];
  const zetV = (id, patch) => lijst('verbruikers')((ls) => ls.map((v) => (v.id === id ? { ...v, ...patch } : v)));
  const kw = kwTotaal(vanKaart) + kwTotaal(eigen);
  const vast = p.soort === 'vast';
  const onderdelen = p.samenstelling || [];
  const zetO = (id, patch) => lijst('samenstelling')((ls) => ls.map((o) => (o.id === id ? { ...o, ...patch } : o)));
  const leveranciers = useMemo(() => [...(f.d.leveranciers || [])].filter((x) => x.actief !== false).sort((a, b) => a.naam.localeCompare(b.naam, 'nl')), [f.d.leveranciers]);
  const verwijder = async () => {
    if (!(await bevestig(`Stroompunt "${p.naam}" verwijderen? De verbruikers van de kaart blijven staan, zonder stroompunt.`, { ok: 'Verwijderen', gevaar: true }))) return;
    for (const v of vanKaart) await koppel(f, v.item, null);
    await f.wis('stroompunten', p.id); terug();
  };
  const voorstel = materiaalVoorstel(p, Number(p.kva) || kvaNodig(kw));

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
          {s && <button className="t-knop stil" onClick={verwijder}>Verwijderen</button>}
        </div>
        <div className="pf-lcfeiten">
          <label><span>Soort</span><select className="pf-mobveld" value={p.soort} disabled={!s} aria-label="Soort" onChange={(e) => zet({ soort: e.target.value })}>{SOORTEN.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
          {vast
            ? <label><span>Aansluiting</span><Bewaarveld klasse="pf-mobveld" waarde={p.aansluiting || ''} uit={!s} label="Aansluiting" placeholder="bv. CEE 63 A 3F" onBewaar={(v) => zet({ aansluiting: v.trim() || null })} /></label>
            : <label><span>Inschatting in kVA</span><Bewaarveld klasse="pf-mobveld" waarde={getalTekst(p.kva)} uit={!s} label="Inschatting in kVA" placeholder="–" onBewaar={(v) => { const n = leesGetal(v); if (n !== undefined) zet({ kva: n }); }} /></label>}
          <label><span>Gevraagd door de verbruikers</span><b className="u">{kw > 0 ? (vast ? `${getalTekst(kw)} kW` : `${getalTekst(kw)} kW · ${kvaNodig(kw)} kVA`) : <i>–</i>}</b></label>
          <label><span>Binnenlocatie</span><select className="pf-mobveld" value={p.locatie || ''} disabled={!s} aria-label="Binnenlocatie" onChange={(e) => zet({ locatie: e.target.value || null })}>
            <option value="">Geen, buiten</option>
            {p.locatie && !plekken.has(p.locatie) && <option value={p.locatie}>Locatie niet gevonden</option>}
            {locs.map((l) => [<option key={l.key} value={l.key}>{l.naam}</option>, ...l.ruimtes.map((r) => <option key={r.key} value={r.key}>{l.naam} · {r.naam}</option>)])}
          </select></label>
          <label><span>{vast ? 'Waar in het gebouw' : 'Opstelling'}</span><Bewaarveld klasse="pf-mobveld" waarde={p.waar || ''} uit={!s} label={vast ? 'Waar in het gebouw' : 'Opstelling'} placeholder="–" onBewaar={(v) => zet({ waar: v.trim() || null })} /></label>
          <label><span>Leverancier</span><select className="pf-mobveld" value={p.leverancier_id || ''} disabled={!s} aria-label="Leverancier" onChange={(e) => zet({ leverancier_id: e.target.value || null })}><option value="">–</option>{leveranciers.map((x) => <option key={x.id} value={x.id}>{x.naam}</option>)}</select></label>
        </div>
      </div>

      <div className="pf-lcgbromp">
        <div className="links">
          <Lijnen plan={plan} titel={vast ? 'Uren' : 'Draaitijd'} lijnen={p.draaitijd || []} uit={!s} wijzig={lijst('draaitijd')} />

          <section className="pf-lcblok">
            <h3>Verbruikers{s && <span className="acties">
              {vrij.length > 0 && <select className="pf-lckoppel" value="" aria-label="Verbruiker van de kaart koppelen" onChange={(e) => { const v = vrij.find((x) => x.id === e.target.value); if (v) koppel(f, v.item, p.id); }}><option value="">Van de kaart koppelen</option>{vrij.map((v) => <option key={v.id} value={v.id}>{v.naam}{v.tekst ? ` · ${v.tekst}` : ''}</option>)}</select>}
              <button type="button" className="pf-link" onClick={() => { const id = nieuwId(); setVers(id); lijst('verbruikers')((ls) => [...ls, { id, naam: '', aansluiting: '', kw: null }]); }}>+ Verbruiker</button>
            </span>}</h3>
            {(vanKaart.length > 0 || eigen.length > 0) && <div className="pf-lct st-vb kop"><span>Verbruiker</span><span>Aansluiting</span><span className="r">kW</span><span>Via</span><span /></div>}
            {vanKaart.map((v) => (
              <div key={v.id} className="pf-lct st-vb">
                <b>{v.naam}</b><span className="u">{v.tekst || <i>–</i>}</span><span className="r u">{v.kw ? getalTekst(v.kw) : <i>–</i>}</span>
                <a className="lk" href={`/maps/${plan.id}?${v.binnen ? `binnen=${v.item.velden.binnen.host}` : `item=${v.id}`}`}>{v.binnen ? 'Binnenplan' : 'Kaart'}</a>
                <span>{s && <button type="button" className="t-knop klein stil" title="Loskoppelen van dit stroompunt" onClick={() => koppel(f, v.item, null)}>Los</button>}</span>
              </div>
            ))}
            {eigen.map((v) => (
              <div key={v.id} className="pf-lct st-vb">
                <Bewaarveld klasse="pf-mobveld vet" waarde={v.naam || ''} uit={!s} label="Verbruiker" placeholder="bv. Finish truck" selecteer={v.id === vers} onBewaar={(x) => zetV(v.id, { naam: x.trim() })} />
                <Bewaarveld klasse="pf-mobveld" waarde={v.aansluiting || ''} uit={!s} label="Aansluiting" placeholder="bv. 1 × 63 A 3F" onBewaar={(x) => zetV(v.id, { aansluiting: x.trim().replace(/(\d)\s*[xX*]\s*(?=\d)/g, '$1 × ') })} />
                <Bewaarveld klasse="pf-mobveld r" waarde={getalTekst(v.kw)} uit={!s} label="Vermogen in kW" placeholder="–" onBewaar={(x) => { const n = leesGetal(x); if (n !== undefined) zetV(v.id, { kw: n }); }} />
                <span className="gr">Fiche</span>
                <span>{s && <button type="button" className="t-knop klein stil" onClick={() => lijst('verbruikers')((ls) => ls.filter((x) => x.id !== v.id))}>Weg</button>}</span>
              </div>
            ))}
            {!vanKaart.length && !eigen.length && <div className="pf-lct leeg">–</div>}
          </section>

          <Materiaal titel="Materiaal" lijst={p.materiaal || []} uit={!s} wijzig={lijst('materiaal')}
            acties={voorstel.length > 0 && <button type="button" className="pf-link" onClick={() => lijst('materiaal')((ls) => [...ls, ...voorstel])}>Voorstel toevoegen</button>} />
        </div>

        <div className="links">
          {!vast && (
            <section className="pf-lcblok">
              <h3>Samenstelling{s && <span className="acties"><button type="button" className="pf-link" onClick={() => lijst('samenstelling')((ls) => [...ls, { id: nieuwId(), soort: 'generator', waarde: '' }])}>+ Onderdeel</button></span>}</h3>
              {onderdelen.length > 0 && <div className="pf-lct st-ond kop"><span>Onderdeel</span><span>Grootte</span><span /></div>}
              {onderdelen.map((o) => (
                <div key={o.id} className="pf-lct st-ond">
                  <select className="pf-mobveld vet" value={o.soort} disabled={!s} aria-label="Onderdeel" onChange={(e) => zetO(o.id, { soort: e.target.value })}>{ONDERDELEN.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
                  <Bewaarveld klasse="pf-mobveld" waarde={o.waarde || ''} uit={!s} label="Grootte" placeholder={o.soort === 'generator' ? 'bv. 60 kVA' : o.soort === 'batterij' ? 'bv. 100 kWh' : 'bv. 1.000 l'} onBewaar={(v) => zetO(o.id, { waarde: v.trim() })} />
                  <span>{s && <button type="button" className="t-knop klein stil" onClick={() => lijst('samenstelling')((ls) => ls.filter((x) => x.id !== o.id))}>Weg</button>}</span>
                </div>
              ))}
              {!onderdelen.length && <div className="pf-lct leeg">Nog te bepalen</div>}
              <div className="pf-lct st-kies">
                <span>Bijtanken</span>
                <select className="pf-mobveld" value={p.bijtanken == null ? '' : p.bijtanken ? 'ja' : 'nee'} disabled={!s} aria-label="Bijtanken" onChange={(e) => zet({ bijtanken: e.target.value === '' ? null : e.target.value === 'ja' })}>
                  <option value="">–</option><option value="ja">Bereikbaar</option><option value="nee">Niet bereikbaar</option>
                </select>
              </div>
            </section>
          )}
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
