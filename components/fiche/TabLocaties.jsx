'use client';

// Locaties in de fiche: gebouwen, zalen en centra met hun openingsuren per dag en wat er die dag gepland is.
// Een locatie kan bestaan zonder kaart of binnenplan (die komen later). De openingsuren zijn een programmapunt
// in de planning ("Media Centre open"): je past ze hier of in de planning aan, het is dezelfde rij (locaties.js).
import { useMemo, useState } from 'react';
import { opId } from './data';
import { Bewaarveld, Bewaartekst, TabNotities } from './gedeeld';
import TaakPaneel from './TaakPaneel';
import { bevestig } from '../maps/dialoog';
import { maakXlsx, bewaarBestand } from '../maps/tabelExport';
import { dagLijst, dagNaam, canoniek, sleutel, leesUur, uurKort } from './dagen';
import { wieKort } from './team';
import { lijstVan, locaties, functieVan, plekIndex, plekVanTaak, urenTaak, urenOp, buitenUren, isoVan } from './locaties';

const nieuwId = () => (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2));
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const BRON = { plan: 'Binnenplan', kaart: 'Op de kaart', los: 'Nog te tekenen' };
const uurTekst = (o) => (o ? (o.van || o.tot ? `${o.van || '?'} – ${o.tot || '?'}` : 'Open') : 'Dicht');

export function TabLocaties({ f }) {
  const s = f.schrijven;
  const [weergave, setWeergave] = useState('dag');
  const [dagK, setDagK] = useState(null);
  const [locId, setLocId] = useState(null);
  const [naam, setNaam] = useState('');
  const [alleRuimtes, setAlleRuimtes] = useState(false);
  const [taakOpen, setTaakOpen] = useState(null);
  const lijst = lijstVan(f.plan);
  const locs = useMemo(() => locaties(f.plan, f.items), [f.plan, f.items]);
  const idx = useMemo(() => plekIndex(locs), [locs]);
  const taken = f.d.taken || [];
  const tdagen = f.d.taak_dagen || [];
  const persMap = useMemo(() => opId(f.d.personen || []), [f.d.personen]);

  // Taken per plek en per dag: "<plek-sleutel>|<anker:dag>" → [{ t, van, tot }]
  const perPlek = useMemo(() => {
    const m = new Map(); const tm = opId(taken);
    for (const d of tdagen) {
      const t = tm.get(d.taak_id); if (!t || t.openingsuren || t.voorbereiding) continue;
      const p = plekVanTaak(t, idx, f.d.taak_koppelingen || []); if (!p) continue;
      const c = canoniek(f.plan, d.anker, d.dag);
      const k = `${p.ruimte ? p.ruimte.key : p.loc.key}|${sleutel(c.anker, c.dag)}`;
      if (!m.has(k)) m.set(k, []);
      m.get(k).push({ t, van: uurKort(d.uur_van), tot: uurKort(d.uur_tot || t.periode?.tot_uur) });
    }
    for (const l of m.values()) l.sort((a, b) => (a.van || '99').localeCompare(b.van || '99'));
    return m;
  }, [taken, tdagen, idx, f.d.taak_koppelingen, f.plan]);

  // Dagen: de wedstrijddagen, de dag ervoor, en elke dag met uren of taken op een locatie.
  const dagen = useMemo(() => {
    const gebruikt = [{ anker: 'start', dag: -1 }];
    const sleutels = new Set(locs.flatMap((l) => [l.key, ...l.ruimtes.map((r) => r.key)]));
    for (const d of tdagen) { const t = taken.find((x) => x.id === d.taak_id); if (t?.openingsuren && sleutels.has(t.locatie)) gebruikt.push(d); }
    for (const k of perPlek.keys()) { const [, dk] = k.split('|'); const [a, dg] = dk.split(':'); gebruikt.push({ anker: a, dag: Number(dg) }); }
    return dagLijst(f.plan, gebruikt);
  }, [locs, tdagen, taken, perPlek, f.plan]);
  const dag = dagen.find((d) => d.k === dagK) || dagen.find((d) => d.anker === 'start' && d.dag === 0) || dagen[0];

  // ---- Bewaren ----
  const zetLijst = (nieuw) => f.planWijzig({ instellingen: { ...(f.plan.instellingen || {}), locaties: nieuw } });
  const zetLoc = (id, patch) => zetLijst(lijst.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  const zetRuimte = (loc, r, patch) => {
    const ruimtes = Array.isArray(loc.ruimtes) ? loc.ruimtes : [];
    const bij = ruimtes.some((x) => x.id === r.id) ? ruimtes.map((x) => (x.id === r.id ? { ...x, ...patch } : x)) : [...ruimtes, { id: r.id, item_id: r.item_id || null, naam: '', ...patch }];
    return zetLoc(loc.id, { ruimtes: bij });
  };
  const ruimteWeg = (loc, r) => zetLoc(loc.id, { ruimtes: (loc.ruimtes || []).filter((x) => x.id !== r.id) });
  const voegToe = async () => {
    const n = naam.trim(); if (!n) return;
    const it = f.items.find((i) => i.naam && norm(i.naam) === norm(n) && i.velden?.binnenplan) || f.items.find((i) => i.naam && norm(i.naam) === norm(n));
    const id = nieuwId();
    await zetLijst([...lijst, { id, naam: n, item_id: it?.id || null, ruimtes: [] }]);
    setNaam(''); setLocId(id); setWeergave('locatie');
  };
  const locWeg = async (l) => {
    if (!(await bevestig(`Locatie "${l.naam}" verwijderen? Er verdwijnt niets van de kaart of uit de planning.`, { ok: 'Verwijderen', gevaar: true }))) return;
    await zetLijst(lijst.filter((x) => x.id !== l.id));
  };
  // Openingsuren: het programmapunt "<naam> open" met één dag per open dag.
  const uren = (key, d) => urenOp(f.plan, urenTaak(taken, key), tdagen, d.anker, d.dag);
  const zorgTaak = async (key, nm) => urenTaak(taken, key) || f.voegToe('taken', { titel: `${nm} open`, soort: 'Programma', status: 'bevestigd', waar_tekst: nm, locatie: key, openingsuren: true });
  const zetUren = async (key, nm, d, patch) => {
    const o = uren(key, d);
    const nieuw = { van: o?.van || '', tot: o?.tot || '', ...patch };
    if (!nieuw.van && !nieuw.tot && !patch.open) { if (o) await f.wis('taak_dagen', o.id); return; }
    const t = await zorgTaak(key, nm); if (!t) return;
    const rij = { uur_van: nieuw.van || null, uur_tot: nieuw.tot || null };
    if (o) await f.wijzig('taak_dagen', o.id, rij);
    else await f.voegToe('taak_dagen', { taak_id: t.id, anker: d.anker, dag: d.dag, status: 'bevestigd', ...rij });
  };
  // Een dag open zetten neemt de uren van de dichtstbijzijnde open dag over.
  const zetOpen = async (key, nm, d, aan) => {
    const o = uren(key, d);
    if (!aan) { if (o) await f.wis('taak_dagen', o.id); return; }
    const ander = dagen.map((x) => uren(key, x)).find(Boolean);
    await zetUren(key, nm, d, { open: true, van: ander?.van || '', tot: ander?.tot || '' });
  };
  const uurVeld = (key, nm, d, o, wat, plh) => (
    <Bewaarveld klasse="pf-mobveld r" waarde={o?.[wat] || ''} uit={!s} label={wat === 'van' ? 'Open van' : 'Open tot'} placeholder={plh}
      onBewaar={(v) => { const u = v.trim() ? leesUur(v) : ''; if (v.trim() && !u) return f.meld('Uur niet herkend, bv. 08:00'); zetUren(key, nm, d, { [wat]: u ? uurKort(u) : '' }); }} />
  );
  const nieuweTaak = async (key, nm, d) => {
    const t = await f.voegToe('taken', { titel: 'Nieuwe taak', locatie: key, waar_tekst: nm }); if (!t) return;
    await f.voegToe('taak_dagen', { taak_id: t.id, anker: d.anker, dag: d.dag });
    setTaakOpen({ id: t.id, nieuw: true });
  };

  const takenOp = (key, d, o) => (perPlek.get(`${key}|${d.k}`) || []).map((x) => ({ ...x, buiten: buitenUren(o, x.van, x.tot) }));
  const takenLijst = (l, leeg = 'Geen taken') => (
    <div className="pf-loctaken">
      {l.map((x) => (
        <button key={`${x.t.id}${x.van}`} type="button" className={x.buiten ? 'buiten' : ''} onClick={() => setTaakOpen({ id: x.t.id })} title="Taak openen">
          <span className="u">{x.van ? `${x.van}${x.tot ? ` – ${x.tot}` : ''}` : 'Hele dag'}</span>
          <span className="t">{x.t.titel}</span>
          {wieKort(x.t, persMap) && <span className="w">{wieKort(x.t, persMap)}</span>}
          {x.buiten && <span className="let">Buiten openingsuren</span>}
        </button>
      ))}
      {!l.length && <span className="leeg">{leeg}</span>}
    </div>
  );

  // ---- Per dag ----
  const iso = dag ? isoVan(f.plan, dag.anker, dag.dag) : null;
  const rijenDag = dag ? locs.map((l) => {
    const o = uren(l.key, dag);
    const ruimtes = l.ruimtes.map((r) => ({ r, eigen: uren(r.key, dag), functie: functieVan(r, iso), taken: takenOp(r.key, dag, uren(r.key, dag) || o) }))
      .filter((x) => alleRuimtes || x.eigen || x.functie || x.taken.length);
    return { l, o, taken: takenOp(l.key, dag, o), ruimtes };
  }) : [];
  const telDag = (d) => locs.filter((l) => uren(l.key, d)).length;
  const alleTaken = rijenDag.flatMap((x) => [...x.taken, ...x.ruimtes.flatMap((r) => r.taken)]);

  const excel = async () => {
    const kop = ['Locatie', 'Ruimte', 'Functie', ...dagen.map((d) => dagNaam(f.plan, d.anker, d.dag)), 'Technieker', 'Contact', 'Opmerking'];
    const rijen = locs.flatMap((l) => [
      [l.naam, '', l.soort || '', ...dagen.map((d) => uurTekst(uren(l.key, d))), l.technieker || '', l.contact || '', l.opmerking || ''],
      ...l.ruimtes.map((r) => ['', r.naam, functieVan(r), ...dagen.map((d) => { const e = uren(r.key, d); return e ? uurTekst(e) : ''; }), '', '', '']),
    ]);
    bewaarBestand(await maakXlsx([{ naam: 'Locaties', rijen: [kop, ...rijen] }]), `locaties ${f.plan.naam}.xlsx`);
  };

  const een = locs.find((l) => l.id === locId) || locs[0] || null;
  const ruw = een ? lijst.find((x) => x.id === een.id) : null;
  const vrijePlanRuimtes = een?.item?.velden?.binnenplan ? f.items.filter((r) => r.velden?.ruimte && r.velden?.binnen?.host === een.item.id && r.naam && !een.ruimtes.some((x) => x.item_id === r.id && !x.vanPlan)) : [];
  const kaartItems = useMemo(() => [...f.items].filter((i) => i.naam && !i.velden?.ruimte).sort((a, b) => (b.velden?.binnenplan ? 1 : 0) - (a.velden?.binnenplan ? 1 : 0) || a.naam.localeCompare(b.naam, 'nl')), [f.items]);

  return (
    <div className="pf-romp pf-loc">
      <div className="pf-rij" style={{ flexWrap: 'wrap', gap: 10 }}>
        <span className="pf-stil">{locs.length} {locs.length === 1 ? 'locatie' : 'locaties'}. Openingsuren pas je hier of in de planning aan: het is hetzelfde programmapunt.</span>
        <div className="pf-vul" />
        <button className="t-knop" onClick={excel} disabled={!locs.length}>Excel voor de gemeente</button>
        {s && <><input className="t-veld" style={{ width: 240, height: 34 }} value={naam} onChange={(e) => setNaam(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') voegToe(); }} placeholder="Nieuwe locatie, bv. Kursaal" aria-label="Nieuwe locatie" />
          <button className="t-knop hoofd" onClick={voegToe} disabled={!naam.trim()}>Locatie toevoegen</button></>}
        <div className="pf-mobwissel">
          {[['dag', 'Per dag'], ['locatie', 'Per locatie']].map(([k, n]) => <button key={k} className={weergave === k ? 'aan' : ''} aria-pressed={weergave === k} onClick={() => setWeergave(k)}>{n}</button>)}
        </div>
      </div>

      {!locs.length && <div className="pf-leeg" style={{ padding: 24 }}>Nog geen locaties. Typ hierboven een naam, bv. Thermae Palace of Accreditatiecentrum. Een gebouw met die naam op de kaart wordt meteen gekoppeld.</div>}

      {locs.length > 0 && weergave === 'dag' && dag && <>
        <div className="pf-mobdagen">
          {dagen.map((d) => <button key={d.k} className={d.k === dag.k ? 'aan' : ''} aria-pressed={d.k === dag.k} onClick={() => setDagK(d.k)}><span>{dagNaam(f.plan, d.anker, d.dag)}</span><b>{telDag(d)}</b><small>Locaties open</small></button>)}
          <div className="pf-vul" />
          <div className="tegel"><b>{alleTaken.length}</b><span>Taken op locaties</span></div>
          <div className="tegel"><b>{alleTaken.filter((x) => x.buiten).length}</b><span>Buiten openingsuren</span></div>
          <div className="tegel"><b>{locs.filter((l) => l.bron === 'los').length}</b><span>Nog te tekenen</span></div>
        </div>
        <div className="pf-mobvak">
          <div className="pf-locrooster kop"><div>Open</div><div>Locatie en ruimte</div><div>Soort of functie</div><div className="r">Van</div><div className="r">Tot</div><div>Status</div><div>Planning op deze dag</div></div>
          {rijenDag.map(({ l, o, taken: tk, ruimtes }) => (
            <div key={l.id} className={`pf-locblok${l.status === 'tbc' ? ' tbc' : ''}`}>
              <div className={`pf-locrooster rij loc${o ? '' : ' dicht'}`}>
                <div><input type="checkbox" checked={!!o} disabled={!s} aria-label={`${l.naam} open op deze dag`} onChange={(e) => zetOpen(l.key, l.naam, dag, e.target.checked)} /></div>
                <div className="naam"><button type="button" className="pf-locnaam" onClick={() => { setLocId(l.id); setWeergave('locatie'); }}>{l.naam}</button><span className={`pf-locbron ${l.bron}`}>{BRON[l.bron]}</span></div>
                <div className="tekst">{l.soort || ''}</div>
                <div>{uurVeld(l.key, l.naam, dag, o, 'van', o ? '' : 'Dicht')}</div>
                <div>{uurVeld(l.key, l.naam, dag, o, 'tot', '')}</div>
                <div><select className={`pf-mobveld${l.status === 'tbc' ? ' tbc' : ''}`} value={l.status === 'tbc' ? 'tbc' : 'ok'} disabled={!s} aria-label="Status" onChange={(e) => zetLoc(l.id, { status: e.target.value === 'tbc' ? 'tbc' : null })}><option value="ok">Bevestigd</option><option value="tbc">TBC</option></select></div>
                {takenLijst(tk, ruimtes.length ? '' : 'Geen taken')}
              </div>
              {ruimtes.map(({ r, eigen, functie, taken: rt }) => (
                <div key={r.key} className={`pf-locrooster rij ruimte${eigen || o ? '' : ' dicht'}`}>
                  <div />
                  <div className="naam inspring"><span>{r.naam}</span>{r.bron === 'plan' && <span className="pf-locbron plan">Op plan</span>}</div>
                  <div className="tekst">{functie}</div>
                  <div>{uurVeld(r.key, `${l.naam} – ${r.naam}`, dag, eigen, 'van', o?.van || (o ? '' : 'Dicht'))}</div>
                  <div>{uurVeld(r.key, `${l.naam} – ${r.naam}`, dag, eigen, 'tot', o?.tot || '')}</div>
                  <div className="tekst klein">{eigen ? 'Eigen uren' : o ? 'Volgt locatie' : ''}</div>
                  {takenLijst(rt)}
                </div>
              ))}
            </div>
          ))}
        </div>
        <label className="pf-rij" style={{ gap: 8, fontSize: 13 }}><input type="checkbox" checked={alleRuimtes} onChange={(e) => setAlleRuimtes(e.target.checked)} />Ook ruimtes zonder functie, uren of taken tonen</label>
      </>}

      {locs.length > 0 && weergave === 'locatie' && een && ruw && (
        <div className="pf-locdeel">
          <div className="pf-loclijst">
            {locs.map((l) => (
              <button key={l.id} type="button" className={l.id === een.id ? 'aan' : ''} aria-pressed={l.id === een.id} onClick={() => setLocId(l.id)}>
                <b>{l.naam}</b><small>{BRON[l.bron]}{l.ruimtes.length ? ` · ${l.ruimtes.length} ${l.ruimtes.length === 1 ? 'ruimte' : 'ruimtes'}` : ''}{l.status === 'tbc' ? ' · TBC' : ''}</small>
              </button>
            ))}
          </div>
          <div className="pf-locdetail">
            <div className="pf-rij" style={{ gap: 12 }}>
              <h2 style={{ margin: 0, fontSize: 20 }}><Bewaarveld waarde={een.naam} uit={!s} label="Naam" klasse="pf-mobveld groot vet" onBewaar={(v) => v.trim() && zetLoc(een.id, { naam: v.trim() })} /></h2>
              <span className={`pf-locbron ${een.bron}`}>{BRON[een.bron]}</span>
              <div className="pf-vul" />
              {een.item && <a className="t-knop" href={`/maps/${f.plan.id}?item=${een.item.id}`}>{een.bron === 'plan' ? 'Op de kaart en binnenplan' : 'Op de kaart'}</a>}
              {s && <button className="t-knop stil" onClick={() => locWeg(een)}>Verwijderen</button>}
            </div>
            <div className="pf-locvelden">
              <label><span>Soort</span><Bewaarveld klasse="pf-mobveld kader" waarde={een.soort || ''} uit={!s} label="Soort" placeholder="Hotel, zaal, perscentrum" onBewaar={(v) => zetLoc(een.id, { soort: v.trim() || null })} /></label>
              <label><span>Adres</span><Bewaarveld klasse="pf-mobveld kader" waarde={een.adres || ''} uit={!s} label="Adres" placeholder="Straat en nummer" onBewaar={(v) => zetLoc(een.id, { adres: v.trim() || null })} /></label>
              <label><span>Contact ter plaatse</span><Bewaarveld klasse="pf-mobveld kader" waarde={een.contact || ''} uit={!s} label="Contact ter plaatse" placeholder="Naam en telefoon" onBewaar={(v) => zetLoc(een.id, { contact: v.trim() || null })} /></label>
              <label><span>Technieker</span><Bewaarveld klasse="pf-mobveld kader" waarde={een.technieker || ''} uit={!s} label="Technieker" placeholder="Naam en telefoon" onBewaar={(v) => zetLoc(een.id, { technieker: v.trim() || null })} /></label>
              <label><span>Status</span><select className={`pf-mobveld kader${een.status === 'tbc' ? ' tbc' : ''}`} value={een.status === 'tbc' ? 'tbc' : 'ok'} disabled={!s} aria-label="Status" onChange={(e) => zetLoc(een.id, { status: e.target.value === 'tbc' ? 'tbc' : null })}><option value="ok">Bevestigd</option><option value="tbc">TBC</option></select></label>
              <label><span>Op de kaart</span><select className="pf-mobveld kader" value={een.item_id || ''} disabled={!s} aria-label="Item op de kaart" onChange={(e) => zetLoc(een.id, { item_id: e.target.value || null })}>
                <option value="">Nog niet op de kaart</option>
                {kaartItems.map((i) => <option key={i.id} value={i.id}>{i.naam}{i.velden?.binnenplan ? ' (binnenplan)' : ''}</option>)}
              </select></label>
            </div>
            <label className="pf-veld"><span className="t-label">Opmerking</span><Bewaartekst waarde={een.opmerking || ''} uit={!s} label="Opmerking" rijen={2} onBewaar={(v) => zetLoc(een.id, { opmerking: v.trim() || null })} /></label>

            <h3 className="pf-lockop">Openingsuren en planning</h3>
            <div className="pf-mobvak" style={{ maxHeight: 'none' }}>
              <div className="pf-locdagen kop"><div>Dag</div><div>Open</div><div className="r">Van</div><div className="r">Tot</div><div>Planning</div></div>
              {dagen.map((d) => {
                const o = uren(een.key, d);
                const tk = [...takenOp(een.key, d, o), ...een.ruimtes.flatMap((r) => takenOp(r.key, d, uren(r.key, d) || o).map((x) => ({ ...x, t: { ...x.t, titel: `${x.t.titel} · ${r.naam}` } })))].sort((a, b) => (a.van || '99').localeCompare(b.van || '99'));
                return (
                  <div key={d.k} className={`pf-locdagen rij${o ? '' : ' dicht'}`}>
                    <div className="tekst"><b>{dagNaam(f.plan, d.anker, d.dag)}</b></div>
                    <div><input type="checkbox" checked={!!o} disabled={!s} aria-label="Open op deze dag" onChange={(e) => zetOpen(een.key, een.naam, d, e.target.checked)} /></div>
                    <div>{uurVeld(een.key, een.naam, d, o, 'van', o ? '' : 'Dicht')}</div>
                    <div>{uurVeld(een.key, een.naam, d, o, 'tot', '')}</div>
                    <div>{takenLijst(tk, '')}{s && <button type="button" className="pf-link" onClick={() => nieuweTaak(een.key, een.naam, d)}>+ Taak op deze locatie</button>}</div>
                  </div>
                );
              })}
            </div>

            <h3 className="pf-lockop">Ruimtes <small>{een.bron === 'plan' ? 'Ruimtes en functies uit het binnenplan staan er vanzelf. Je kan er ook ruimtes zonder plan bijzetten.' : 'Nog geen binnenplan. Wat je hier typt, koppel je later aan een ruimte op het plan.'}</small></h3>
            <div className="pf-mobvak" style={{ maxHeight: 'none' }}>
              <div className="pf-locruimtes kop"><div>Ruimte</div><div>Functie</div><div>Uren</div><div>Op het binnenplan</div><div /></div>
              {een.ruimtes.map((r) => {
                const eigenDagen = dagen.filter((d) => uren(r.key, d));
                return (
                  <div key={r.key} className="pf-locruimtes rij">
                    <div>{r.vanPlan ? <span className="tekst">{r.naam}</span> : <Bewaarveld klasse="pf-mobveld vet" waarde={r.naam} uit={!s} label="Ruimte" onBewaar={(v) => v.trim() && zetRuimte(ruw, r, { naam: v.trim() })} />}</div>
                    <div><Bewaarveld klasse="pf-mobveld" waarde={r.functie || ''} uit={!s} label="Functie" placeholder={functieVan({ ...r, functie: '' }) || 'Functie'} onBewaar={(v) => zetRuimte(ruw, r, { functie: v.trim() || '' })} /></div>
                    <div className="tekst klein">{eigenDagen.length ? eigenDagen.map((d) => `${dagNaam(f.plan, d.anker, d.dag)} ${uurTekst(uren(r.key, d))}`).join(' · ') : 'Volgt de locatie'}</div>
                    <div>{r.vanPlan ? <span className="tekst klein">Ja</span> : een.bron === 'plan'
                      ? <select className="pf-mobveld" value={r.item_id || ''} disabled={!s} aria-label="Ruimte op het binnenplan" onChange={(e) => zetRuimte(ruw, r, { item_id: e.target.value || null })}><option value="">Niet gekoppeld</option>{vrijePlanRuimtes.filter((x) => x.id === r.item_id || !een.ruimtes.some((y) => y.item_id === x.id)).map((x) => <option key={x.id} value={x.id}>{x.naam}</option>)}</select>
                      : <span className="tekst klein">Nog geen plan</span>}</div>
                    <div>{s && !r.vanPlan && <button type="button" className="t-knop klein stil" aria-label={`${r.naam} weghalen`} title={r.item_id && r.id === r.item_id ? 'Eigen functie wissen' : 'Weghalen'} onClick={() => ruimteWeg(ruw, r)}>Weg</button>}</div>
                  </div>
                );
              })}
              {!een.ruimtes.length && <div className="pf-leeg" style={{ padding: 12 }}>Nog geen ruimtes.</div>}
            </div>
            {s && <button type="button" className="pf-link" style={{ alignSelf: 'flex-start' }} onClick={() => zetRuimte(ruw, { id: nieuwId() }, { naam: 'Nieuwe ruimte' })}>+ Ruimte</button>}
            <p className="pf-stil" style={{ margin: 0 }}>Uren per ruimte zet je in Per dag. Zonder eigen uren volgt een ruimte de locatie.</p>
          </div>
        </div>
      )}

      {taakOpen && <TaakPaneel key={taakOpen.id} f={f} taakId={taakOpen.id} nieuw={!!taakOpen.nieuw} instelOpen={!!taakOpen.nieuw} onSluit={() => setTaakOpen(null)} />}
      <TabNotities f={f} tab="locaties" />
    </div>
  );
}

// ---- Oude lijsten (fiche.parkings): nog getoond in Mobiliteit ----
function useLijst(f, sleutelNaam) {
  const fiche = f.plan.instellingen?.fiche || {};
  const lijst = Array.isArray(fiche[sleutelNaam]) ? fiche[sleutelNaam] : [];
  const bewaar = (nieuw) => f.planWijzig({ instellingen: { ...(f.plan.instellingen || {}), fiche: { ...fiche, [sleutelNaam]: nieuw } } });
  return { lijst, bewaar, zet: (id, patch) => bewaar(lijst.map((x) => (x.id === id ? { ...x, ...patch } : x))), weg: (id) => bewaar(lijst.filter((x) => x.id !== id)), toe: (x) => bewaar([...lijst, { id: nieuwId(), ...x }]) };
}

function ItemKiezer({ f, waarde, onChange, label }) {
  const items = [...f.items].filter((i) => i.naam).sort((a, b) => (b.vast ? 1 : 0) - (a.vast ? 1 : 0) || a.naam.localeCompare(b.naam));
  return (
    <select className="t-veld" style={{ height: 30 }} value={waarde || ''} disabled={!f.schrijven} onChange={(e) => onChange(e.target.value || null)} aria-label={label}>
      <option value="">Niet op de kaart</option>
      {items.map((i) => <option key={i.id} value={i.id}>{i.naam}{i.vast ? ' (vast item)' : ''}</option>)}
    </select>
  );
}

export function OudeParkinglijst({ f }) {
  const s = f.schrijven; const { lijst, zet, weg, toe } = useLijst(f, 'parkings');
  const items = opId(f.items);
  const gesorteerd = [...lijst].sort((a, b) => String(a.nr || '').localeCompare(String(b.nr || ''), 'nl', { numeric: true }));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="pf-tabvak">
        <table className="pf-tabel" style={{ minWidth: 900 }}>
          <thead><tr><th style={{ width: 70 }}>Nr</th><th>Voor wie</th><th>Locatie</th><th style={{ width: 180 }}>Wanneer</th><th style={{ width: 220 }}>Op de kaart</th><th style={{ width: 50 }} /></tr></thead>
          <tbody>
            {!gesorteerd.length && <tr><td colSpan={6} className="pf-leeg">Nog geen parkings.</td></tr>}
            {gesorteerd.map((p) => (
              <tr key={p.id}>
                <td><Bewaarveld klasse="pf-cel" waarde={p.nr || ''} uit={!s} label="Nummer" placeholder="P5" onBewaar={(v) => zet(p.id, { nr: v.trim() })} /></td>
                <td><Bewaarveld waarde={p.voor || ''} uit={!s} label="Voor wie" placeholder="Teams Elite Men" onBewaar={(v) => zet(p.id, { voor: v.trim() })} /></td>
                <td><Bewaarveld waarde={p.locatie || ''} uit={!s} label="Locatie" placeholder="Parking Kloosterstraat" onBewaar={(v) => zet(p.id, { locatie: v.trim() })} /></td>
                <td><Bewaarveld waarde={p.wanneer || ''} uit={!s} label="Wanneer" placeholder="Zaterdag en zondag" onBewaar={(v) => zet(p.id, { wanneer: v.trim() })} /></td>
                <td><ItemKiezer f={f} waarde={p.item_id} label="Item op de kaart" onChange={(v) => zet(p.id, { item_id: v, locatie: p.locatie || (v && items.get(v)?.naam) || '' })} /></td>
                <td>{s && <button className="t-knop klein stil" onClick={() => weg(p.id)} aria-label="Parking weg">Weg</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
