'use client';

// Locaties in de fiche, per gebouw: wanneer jullie het hebben (beschikbaarheid, uit de planning), wanneer het open is
// (openingsuren, een programmapunt in de planning), welke ruimtes welke functie hebben, wie het aanspreekpunt is,
// welk materiaal het huis heeft en wat er gepland is. Drie schermen: Gebouwen, Tijdlijn en één gebouw.
// Rekenwerk en opslag: locaties.js.
import { useEffect, useMemo, useState } from 'react';
import { opId } from './data';
import { Bewaarveld, TabNotities, Keuze } from './gedeeld';
import TaakPaneel from './TaakPaneel';
import { bevestig, vraagTekst } from '../maps/dialoog';
import { maakXlsx, bewaarBestand } from '../maps/tabelExport';
import { maps } from '../maps/db';
import { zitMeubel } from '../maps/meubel';
import { dagLijst, dagNaam, canoniek, sleutel, leesUur, uurKort, datumVan, wedstrijd } from './dagen';
import { lijstVan, locaties, functieVan, plekIndex, plekVanTaak, urenTaak, urenOp, beschikbaarheidVan, isBeschikbaarheid, samenOpen, groepeerUren, spanTekst, leesSpan, voorstellen } from './locaties';

const nieuwId = () => (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2));
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const BRON = { plan: 'Binnenplan', kaart: 'Op de kaart', los: 'Nog te tekenen' };
const ROLLEN = ['Aanspreekpunt', 'Technieker', 'Zaalverantwoordelijke', 'Veiligheid'];
const kortDag = (plan, c) => dagNaam(plan, c.anker, c.dag).split(' ')[0];
const tijd = (plan, c) => { const d = datumVan(plan, c.anker, c.dag); return d ? d.getTime() : (c.anker === 'einde' ? 1e6 : 0) + c.dag; };
// Contactpersonen van een gebouw: [{ p: persoon-id, rol }] (vroeger rollen: { persoon-id: rol }).
const contactenVan = (l) => (Array.isArray(l?.contacten) ? l.contacten : Object.entries(l?.rollen || {}).map(([p, rol]) => ({ p, rol })));
const urenTekst = (o) => (o ? (o.van || o.tot ? `${o.van || ''}–${o.tot || ''}` : 'Open') : '');

export function TabLocaties({ f, start = 'lijst' }) {
  const s = f.schrijven;
  const [scherm, setScherm] = useState(start); // 'lijst' | 'tijdlijn' | locatie-id
  const [taakOpen, setTaakOpen] = useState(null);
  const lijst = lijstVan(f.plan);
  const locs = useMemo(() => locaties(f.plan, f.items), [f.plan, f.items]);
  const idx = useMemo(() => plekIndex(locs), [locs]);
  const taken = f.d.taken || [];
  const tdagen = f.d.taak_dagen || [];
  const kop = f.d.taak_koppelingen || [];

  // Alles wat in de planning op een plek staat (ook beschikbaarheid), per locatie: [{ t, c, van, tot, plek, tijd }]
  const perLoc = useMemo(() => {
    const m = new Map(locs.map((l) => [l.id, []])); const tm = opId(taken);
    for (const d of tdagen) {
      const t = tm.get(d.taak_id); if (!t || t.voorbereiding || t.openingsuren) continue;
      const p = plekVanTaak(t, idx, kop); if (!p) continue;
      const c = canoniek(f.plan, d.anker, d.dag);
      m.get(p.loc.id)?.push({ t, c, van: uurKort(d.uur_van), tot: uurKort(d.uur_tot || t.periode?.tot_uur), plek: p, ms: tijd(f.plan, c) });
    }
    for (const l of m.values()) l.sort((a, b) => a.ms - b.ms || (a.van || '99').localeCompare(b.van || '99'));
    return m;
  }, [locs, taken, tdagen, idx, kop, f.plan]);
  const uren = (key, c) => urenOp(f.plan, urenTaak(taken, key), tdagen, c.anker, c.dag);

  // Dagen met openingsuren (en de wedstrijddagen met de dag ervoor).
  const urenDagen = useMemo(() => {
    const keys = new Set(locs.flatMap((l) => [l.key, ...l.ruimtes.map((r) => r.key)]));
    const gebruikt = [{ anker: 'start', dag: -1 }];
    for (const d of tdagen) { const t = taken.find((x) => x.id === d.taak_id); if (t?.openingsuren && keys.has(t.locatie)) gebruikt.push(d); }
    return dagLijst(f.plan, gebruikt);
  }, [locs, tdagen, taken, f.plan]);
  const openOp = (l, c) => samenOpen([uren(l.key, c), ...l.ruimtes.map((r) => uren(r.key, c))]);

  // ---- Bewaren ----
  const inst = () => f.plan.instellingen || {};
  const zetLijst = (nieuw, extra = {}) => f.planWijzig({ instellingen: { ...inst(), locaties: nieuw, ...extra } });
  const zetLoc = (id, patch) => zetLijst(lijst.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  const voegLocToe = async (naam, taakIds = []) => {
    const n = String(naam || '').trim(); if (!n) return null;
    const it = f.items.find((i) => i.naam && norm(i.naam) === norm(n) && i.velden?.binnenplan) || f.items.find((i) => i.naam && norm(i.naam) === norm(n) && !i.velden?.ruimte);
    const id = nieuwId();
    await zetLijst([...lijst, { id, naam: n, item_id: it?.id || null, ruimtes: [] }]);
    if (taakIds.length) await f.wijzig('taken', taakIds, { locatie: `loc:${id}` });
    return id;
  };
  const nieuwGebouw = async () => { const n = await vraagTekst('Naam van het gebouw', '', { titel: 'Gebouw toevoegen', ok: 'Toevoegen' }); const id = await voegLocToe(n); if (id) setScherm(id); };
  const genegeerd = Array.isArray(inst().locaties_genegeerd) ? inst().locaties_genegeerd : [];
  const voorst = useMemo(() => voorstellen(taken, idx, kop, genegeerd), [taken, idx, kop, genegeerd]);
  const negeer = (naam) => f.planWijzig({ instellingen: { ...inst(), locaties_genegeerd: [...genegeerd, naam] } });

  // Openingsuren: het programmapunt "<naam> open" met één dag per open dag.
  const zetUren = async (key, nm, c, span) => {
    const o = uren(key, c);
    if (!span.van && !span.tot) { if (o) await f.wis('taak_dagen', o.id); return; }
    const t = urenTaak(taken, key) || await f.voegToe('taken', { titel: `${nm} open`, soort: 'Programma', status: 'bevestigd', waar_tekst: nm, locatie: key, openingsuren: true });
    if (!t) return;
    const rij = { uur_van: span.van || null, uur_tot: span.tot || null };
    if (o) await f.wijzig('taak_dagen', o.id, rij);
    else await f.voegToe('taak_dagen', { taak_id: t.id, anker: c.anker, dag: c.dag, status: 'bevestigd', ...rij });
  };
  const nieuweTaak = async (key, nm) => {
    const t = await f.voegToe('taken', { titel: 'Nieuwe taak', locatie: key, waar_tekst: nm }); if (!t) return;
    await f.voegToe('taak_dagen', { taak_id: t.id, anker: 'start', dag: 0 });
    setTaakOpen({ id: t.id, nieuw: true });
  };

  const excel = async () => {
    const kol = ['Gebouw', 'Ruimte', 'Functie', ...urenDagen.map((d) => dagNaam(f.plan, d.anker, d.dag)), 'Aanspreekpunt', 'Technieker'];
    const pm = opId(f.d.personen || []);
    const rol = (l, r) => contactenVan(l).filter((c) => c.rol === r).map((c) => pm.get(c.p)?.naam).filter(Boolean).join(', ');
    const rijen = locs.flatMap((l) => [
      [l.naam, '', l.soort || '', ...urenDagen.map((d) => urenTekst(uren(l.key, d))), rol(l, 'Aanspreekpunt'), rol(l, 'Technieker')],
      ...l.ruimtes.filter((r) => functieVan(r)).map((r) => ['', r.naam, functieVan(r), ...urenDagen.map((d) => urenTekst(uren(r.key, d))), '', '']),
    ]);
    bewaarBestand(await maakXlsx([{ naam: 'Locaties', rijen: [kol, ...rijen] }]), `locaties ${f.plan.naam}.xlsx`);
  };

  const gekozen = locs.find((l) => l.id === scherm);
  const paneel = taakOpen && <TaakPaneel key={taakOpen.id} f={f} taakId={taakOpen.id} nieuw={!!taakOpen.nieuw} instelOpen={!!taakOpen.nieuw} onSluit={() => setTaakOpen(null)} />;
  if (gekozen) return <><Gebouw f={f} l={gekozen} ruw={lijst.find((x) => x.id === gekozen.id)} lijst={lijst} items={perLoc.get(gekozen.id) || []} uren={uren} zetUren={zetUren} zetLoc={zetLoc} zetLijst={zetLijst} terug={() => setScherm('lijst')} openTaak={(id) => setTaakOpen({ id })} nieuweTaak={nieuweTaak} />{paneel}</>;

  const vandaag = Date.now() - 864e5;
  return (
    <div className="pf-romp pf-lc">
      <div className="pf-rij pf-lckop">
        <span className="pf-stil">{locs.length} {locs.length === 1 ? 'gebouw' : 'gebouwen'}</span>
        <div className="pf-vul" />
        <button className="t-knop" onClick={excel} disabled={!locs.length}>Excel voor de gemeente</button>
        {s && <Voorstellen lijst={voorst} onToe={async (v) => { const id = await voegLocToe(v.naam, v.taken.map((t) => t.id)); if (id) setScherm(id); }} onNegeer={(v) => negeer(v.naam)} />}
        {s && <button className="t-knop hoofd" onClick={nieuwGebouw}>Gebouw toevoegen</button>}
        <div className="pf-mobwissel">
          {[['lijst', 'Gebouwen'], ['tijdlijn', 'Tijdlijn']].map(([k, n]) => <button key={k} className={scherm === k ? 'aan' : ''} aria-pressed={scherm === k} onClick={() => setScherm(k)}>{n}</button>)}
        </div>
      </div>
      {!locs.length && <div className="pf-leeg" style={{ padding: 24 }}>Nog geen gebouwen.</div>}
      {locs.length > 0 && scherm === 'lijst' && (
        <div className="pf-lclijst">
          <div className="pf-lcrij kop"><span>Gebouw</span><span>Beschikbaar</span><span>Open</span><span>Ruimtes met een functie</span><span>Volgende in de planning</span></div>
          {locs.map((l) => {
            const it = perLoc.get(l.id) || [];
            const b = beschikbaarheidVan(l, it).find((g) => !g.wat);
            const open = groepeerUren(urenDagen.map((c) => ({ kort: kortDag(f.plan, c), o: openOp(l, c) })));
            const metF = l.ruimtes.filter((r) => functieVan(r));
            const zonder = l.ruimtes.length - metF.length;
            const taken2 = it.filter((x) => !isBeschikbaarheid(x.t));
            const volgende = it.find((x) => x.ms >= vandaag) || it[0] || null;
            const moment = (m) => (m ? `${dagNaam(f.plan, m.c.anker, m.c.dag)}${m.uur ? ` ${m.uur}` : ''}` : '');
            return (
              <button key={l.id} type="button" className={`pf-lcrij${l.status === 'tbc' ? ' tbc' : ''}`} onClick={() => setScherm(l.id)}>
                <span className="gb"><b>{l.naam}</b>{l.soort && <small>{l.soort}</small>}<em className={`pf-lcbron ${l.bron}`}>{BRON[l.bron]}{l.status === 'tbc' ? ' · TBC' : ''}</em></span>
                <span className="tx">{b ? (b.start && b.eind ? `${moment(b.start)}\ntot ${moment(b.eind)}` : b.start ? `Vanaf ${moment(b.start)}` : `Tot ${moment(b.eind)}`) : <i>–</i>}</span>
                <span className="tx">{open.length ? open.map((g) => <span key={g.dagen} className="ur"><span>{g.dagen}</span>{g.uren}</span>) : <i>Geen openingsuren</i>}</span>
                <span className="rm">
                  {metF.slice(0, 3).map((r) => <span key={r.key}><span>{r.naam}</span><b>{functieVan(r)}</b></span>)}
                  <small>{[metF.length > 3 ? `+ ${metF.length - 3} met functie` : '', zonder ? `${zonder} zonder functie` : '', !l.ruimtes.length ? 'Nog geen ruimtes' : ''].filter(Boolean).join(' · ')}</small>
                </span>
                <span className="vg">{volgende ? <><b>{dagNaam(f.plan, volgende.c.anker, volgende.c.dag)}{volgende.van ? ` ${volgende.van}` : ''}</b><span>{volgende.t.titel}</span></> : <i>Niets gepland</i>}<small>{taken2.length} {taken2.length === 1 ? 'taak' : 'taken'}</small></span>
              </button>
            );
          })}
        </div>
      )}
      {locs.length > 0 && scherm === 'tijdlijn' && <Tijdlijn f={f} locs={locs} perLoc={perLoc} uren={uren} openOp={openOp} onGebouw={setScherm} openTaak={(id) => setTaakOpen({ id })} />}
      {paneel}
      <TabNotities f={f} tab="locaties" />
    </div>
  );
}

function Voorstellen({ lijst, onToe, onNegeer }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return undefined;
    const weg = (e) => { if (!e.target.closest?.('.pf-lcvoorstel')) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', weg); window.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', weg); window.removeEventListener('keydown', esc); };
  }, [open]);
  if (!lijst.length) return null;
  return (
    <span className="pf-lcvoorstel">
      <button className="t-knop" aria-expanded={open} onClick={() => setOpen(!open)}>Voorstellen uit de planning · {lijst.length}</button>
      {open && (
        <div className="pop" role="dialog" aria-label="Voorstellen uit de planning">
          {lijst.map((v) => (
            <div key={v.naam} className="rij">
              <span><b>{v.naam}</b><small>{v.taken.length} {v.taken.length === 1 ? 'taak' : 'taken'} · {v.taken.slice(0, 2).map((t) => t.titel).join(', ')}</small></span>
              <button className="t-knop klein" onClick={() => { setOpen(false); onToe(v); }}>Toevoegen</button>
              <button className="t-knop klein stil" onClick={() => onNegeer(v)}>Negeren</button>
            </div>
          ))}
        </div>
      )}
    </span>
  );
}

// ---- Tijdlijn: gebouwen onder elkaar over de dagen ----
function Tijdlijn({ f, locs, perLoc, uren, openOp, onGebouw, openTaak }) {
  const [bereik, setBereik] = useState('week');
  const [open, setOpen] = useState(() => new Set());
  const w = wedstrijd(f.plan);
  const alle = useMemo(() => [...perLoc.values()].flat(), [perLoc]);
  const dagen = useMemo(() => {
    const basis = w ? [{ anker: 'start', dag: -4 }, { anker: 'einde', dag: 1 }] : [{ anker: 'start', dag: 0 }];
    return dagLijst(f.plan, bereik === 'alles' ? [...basis, ...alle.map((x) => x.c)] : basis);
  }, [f.plan, bereik, alle, w]);
  const n = dagen.length;
  const plekDag = new Map(dagen.map((d, i) => [d.k, i]));
  const pos = (c, uur) => { const i = plekDag.get(sleutel(c.anker, c.dag)); if (i == null) return null; const [h, m] = String(uur || '0:0').split(':').map(Number); return ((i * 24 + (h || 0) + (m || 0) / 60) / (n * 24)) * 100; };
  const kantPos = (c, uur, eind) => { const p = c ? pos(c, uur || (eind ? '24:00' : '0:00')) : null; if (p != null) return p; if (!c) return eind ? 100 : 0; return tijd(f.plan, c) < tijd(f.plan, dagen[0]) ? 0 : 100; };
  const balken = (key, l, c) => (key ? uren(key, c) : openOp(l, c));
  const rij = (sub, naam, extra, banden, openKey, l, taken, onNaam) => (
    <div className={`pf-lctl rij${sub ? ' sub' : ''}`} key={`${l.id}${naam}`}>
      <div className="nm">{onNaam ? <button type="button" onClick={onNaam}>{naam}</button> : <span>{naam}</span>}{extra}</div>
      <div className="spoor" style={{ backgroundSize: `${100 / n}% 100%` }}>
        {banden.map((b, i) => <div key={i} className={`band${b.tbc ? ' tbc' : ''}${b.open ? ' open' : ''}`} style={{ left: `${b.a}%`, width: `${Math.max(0.3, b.b - b.a)}%` }}><span>{b.label}</span></div>)}
        {openKey !== false && dagen.map((c) => { const o = balken(openKey, l, c); if (!o) return null; const a = pos(c, o.van || '0:00'); const b = pos(c, o.tot || '24:00'); return <div key={c.k} className="op" style={{ left: `${a}%`, width: `${Math.max(0.4, b - a)}%` }} title={spanTekst(o)}><span>{spanTekst(o)}</span></div>; })}
        {taken.map((x, i) => { const a = pos(x.c, x.van || '0:00'); if (a == null) return null; const b = x.tot ? pos(x.c, x.tot) : a + 0.4; return <button key={`${x.t.id}${i}`} type="button" className="tk" style={{ left: `${a}%`, width: `${Math.max(0.4, b - a)}%` }} title={x.t.titel} onClick={() => openTaak(x.t.id)}><span>{x.t.titel}</span></button>; })}
      </div>
    </div>
  );
  return (
    <>
      <div className="pf-rij" style={{ gap: 18, fontSize: 12 }}>
        <span className="pf-lclegende"><i className="b" />Beschikbaar</span><span className="pf-lclegende"><i className="o" />Open</span><span className="pf-lclegende"><i className="t" />Taak</span>
        <div className="pf-vul" />
        <div className="pf-mobwissel klein">{[['week', 'Wedstrijdweek'], ['alles', 'Hele periode']].map(([k, nm]) => <button key={k} className={bereik === k ? 'aan' : ''} onClick={() => setBereik(k)}>{nm}</button>)}</div>
      </div>
      <div className="pf-mobvak pf-lctlvak">
        <div className="pf-lctl kop"><div className="nm">Gebouw</div><div className="dg" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>{dagen.map((d) => { const wd = w && d.anker === 'start' && d.dag >= 0 && d.dag < w.lengte; return <div key={d.k} className={wd ? 'wd' : ''}><b>{dagNaam(f.plan, d.anker, d.dag)}</b></div>; })}</div></div>
        {locs.map((l) => {
          const it = perLoc.get(l.id) || [];
          const besch = beschikbaarheidVan(l, it);
          const bandVan = (g) => (g ? [{ a: kantPos(g.start?.c, g.start?.uur, false), b: kantPos(g.eind?.c, g.eind?.uur, true), open: !g.eind, tbc: l.status === 'tbc', label: [g.start ? `${dagNaam(f.plan, g.start.c.anker, g.start.c.dag)} ${g.start.uur || ''}` : '', g.eind ? `tot ${dagNaam(f.plan, g.eind.c.anker, g.eind.c.dag)} ${g.eind.uur || ''}` : ''].filter(Boolean).join(' ') }] : []);
          const taken = it.filter((x) => !isBeschikbaarheid(x.t));
          const subs = [...besch.filter((g) => g.wat).map((g) => ({ naam: g.wat, banden: bandVan(g), key: false, taken: [] })),
            ...l.ruimtes.filter((r) => urenTaak(f.d.taken, r.key) || taken.some((x) => x.plek.ruimte?.key === r.key)).map((r) => ({ naam: `${r.naam}${functieVan(r) ? ` · ${functieVan(r)}` : ''}`, banden: [], key: r.key, taken: taken.filter((x) => x.plek.ruimte?.key === r.key) }))];
          const isOpen = open.has(l.id);
          const wissel = () => setOpen((o) => { const x = new Set(o); if (x.has(l.id)) x.delete(l.id); else x.add(l.id); return x; });
          return [
            rij(false, l.naam, subs.length ? <button type="button" className="uit" onClick={wissel} aria-expanded={isOpen}>{isOpen ? 'Ruimtes verbergen' : `${subs.length} ${subs.length === 1 ? 'ruimte' : 'ruimtes'}`}</button> : null, bandVan(besch.find((g) => !g.wat)), null, l, isOpen ? taken.filter((x) => !x.plek.ruimte) : taken, () => onGebouw(l.id)),
            ...(isOpen ? subs.map((x) => rij(true, x.naam, null, x.banden, x.key, l, x.taken)) : []),
          ];
        })}
      </div>
    </>
  );
}

// ---- Eén gebouw ----
function Gebouw({ f, l, ruw, lijst, items, uren, zetUren, zetLoc, zetLijst, terug, openTaak, nieuweTaak }) {
  const s = f.schrijven;
  // Kolommen: de dag voor de wedstrijd tot de laatste wedstrijddag, elke dag met uren, en dagen die je erbij zette.
  const extra = Array.isArray(l.extra_dagen) ? l.extra_dagen : [];
  const dagen = useMemo(() => {
    const keys = new Set([l.key, ...l.ruimtes.map((r) => r.key)]);
    const ids = new Set((f.d.taken || []).filter((t) => t.openingsuren && keys.has(t.locatie)).map((t) => t.id));
    const w = wedstrijd(f.plan);
    return dagLijst(f.plan, [{ anker: 'start', dag: -1 }, ...(w ? [{ anker: 'start', dag: w.lengte - 1 }] : []), ...(f.d.taak_dagen || []).filter((d) => ids.has(d.taak_id)), ...extra]);
  }, [l, f.d.taken, f.d.taak_dagen, f.plan, extra]);
  const dagErbij = (voor) => { const d = voor ? dagen[0] : dagen[dagen.length - 1]; const c = canoniek(f.plan, d.anker, d.dag + (voor ? -1 : 1)); zetLoc(l.id, { extra_dagen: [...extra, c] }); };
  const [alleRuimtes, setAlleRuimtes] = useState(false);
  const pm = useMemo(() => opId(f.d.personen || []), [f.d.personen]);
  const levMap = useMemo(() => opId(f.d.leveranciers || []), [f.d.leveranciers]);
  const firma = levMap.get(l.firma_id) || null;
  const contacten = contactenVan(l).filter((c) => pm.get(c.p));
  const zetContacten = (lst) => zetLoc(l.id, { contacten: lst, rollen: null });
  const metRol = (r) => contacten.filter((c) => c.rol === r).map((c) => pm.get(c.p)?.naam).filter(Boolean).join(', ');
  // Kiezen uit de mensen van de uitbater eerst, daarna alle andere contacten.
  const persOpties = useMemo(() => (f.d.personen || []).filter((p) => p.actief !== false && !contacten.some((c) => c.p === p.id))
    .map((p) => ({ id: p.id, naam: p.naam, sub: p.functie || '', groep: p.leverancier_id === l.firma_id ? (firma?.naam || 'Uitbater') : (levMap.get(p.leverancier_id)?.naam || 'Andere contacten'), eerst: p.leverancier_id === l.firma_id ? 0 : 1 }))
    .sort((a, b) => a.eerst - b.eerst || a.groep.localeCompare(b.groep, 'nl') || a.naam.localeCompare(b.naam, 'nl')), [f.d.personen, contacten, l.firma_id, firma, levMap]);
  const besch = beschikbaarheidVan(l, items);
  const moment = (m) => (m ? `${dagNaam(f.plan, m.c.anker, m.c.dag)}${m.uur ? ` ${m.uur}` : ''}` : '');
  const zetRuimte = (r, patch) => {
    const rs = Array.isArray(ruw.ruimtes) ? ruw.ruimtes : [];
    return zetLoc(l.id, { ruimtes: rs.some((x) => x.id === r.id) ? rs.map((x) => (x.id === r.id ? { ...x, ...patch } : x)) : [...rs, { id: r.id, item_id: r.item_id || null, naam: '', ...patch }] });
  };
  const ruimteWeg = (r) => zetLoc(l.id, { ruimtes: (ruw.ruimtes || []).filter((x) => x.id !== r.id) });
  const verwijder = async () => { if (await bevestig(`Gebouw "${l.naam}" verwijderen? Er verdwijnt niets van de kaart of uit de planning.`, { ok: 'Verwijderen', gevaar: true })) { await zetLijst(lijst.filter((x) => x.id !== l.id)); terug(); } };

  // Ruimtes: met functie of eigen uren altijd, de rest samengeklapt.
  const heeft = (r) => functieVan(r) || urenTaak(f.d.taken, r.key);
  const zicht = l.ruimtes.filter((r) => alleRuimtes || heeft(r) || !r.vanPlan);
  const verborgen = l.ruimtes.filter((r) => !zicht.includes(r));
  const toonGebouw = !l.ruimtes.length || dagen.some((c) => uren(l.key, c));
  const plaatsenPlan = l.item?.velden?.binnenplan ? f.items.filter((r) => r.velden?.ruimte && r.velden?.binnen?.host === l.item.id && r.naam) : [];
  const cel = (key, nm, c) => {
    const o = uren(key, c);
    return (
      <Bewaarveld key={c.k} klasse={`pf-lccel${o ? ' aan' : ''}`} waarde={o ? urenTekst(o) : ''} uit={!s} label={`Open op ${dagNaam(f.plan, c.anker, c.dag)}`} placeholder="–"
        onBewaar={(v) => { const sp = leesSpan(v, leesUur); if (!sp) return f.meld('Uren niet herkend, bv. 10-19 of 08:30-12'); zetUren(key, nm, c, sp); }} />
    );
  };

  // Huismateriaal: uit de bibliotheek (binnenplan), anders hier ingevuld.
  const slug = l.item?.velden?.binnenplan?.locatie || null;
  const [huisEls, setHuisEls] = useState(null);
  useEffect(() => {
    if (!slug) { setHuisEls(null); return; }
    let weg = false;
    maps().from('bibliotheek').select('id, naam, eigenschappen').eq('eigenschappen->huis->>locatie', slug).then(({ data }) => { if (!weg) setHuisEls(data || []); });
    return () => { weg = true; };
  }, [slug]);
  const huis = useMemo(() => {
    if (!slug) return (Array.isArray(l.huis) ? l.huis : []).map((h) => ({ ...h, voorraad: Number(h.aantal) || 0, gebruikt: 0 }));
    const per = new Map();
    for (const e of huisEls || []) { const k = norm(e.naam); const g = per.get(k) || { naam: e.naam, voorraad: 0, ids: new Set() }; g.voorraad = Math.max(g.voorraad, Number(e.eigenschappen?.huis?.aantal) || 0); g.ids.add(e.id); per.set(k, g); }
    const gebruik = new Map();
    for (const it of f.items) {
      if (it.velden?.binnen?.host !== l.item.id) continue;
      if (it.element_id) gebruik.set(it.element_id, (gebruik.get(it.element_id) || 0) + Math.max(1, Number(it.parameters?.aantal) || 1));
      const sh = it.velden?.meubel?.stoel_huis; if (sh) gebruik.set(sh, (gebruik.get(sh) || 0) + zitMeubel(it.velden.meubel));
    }
    return [...per.values()].map((g) => ({ naam: g.naam, voorraad: g.voorraad, gebruikt: [...g.ids].reduce((t, id) => t + (gebruik.get(id) || 0), 0) })).sort((a, b) => b.voorraad - a.voorraad);
  }, [slug, huisEls, l.huis, l.item, f.items]);
  const zetHuis = (id, patch) => zetLoc(l.id, { huis: (ruw.huis || []).map((h) => (h.id === id ? { ...h, ...patch } : h)) });

  // Planning per dag: taken, openingsuren en beschikbaarheid.
  const regels = useMemo(() => {
    const uit = items.map((x) => ({ ...x, soort: isBeschikbaarheid(x.t) ? 'besch' : 'taak', waar: x.plek.ruimte ? x.plek.ruimte.naam : '' }));
    for (const r of [{ key: l.key, naam: '' }, ...l.ruimtes]) {
      const t = urenTaak(f.d.taken, r.key); if (!t) continue;
      for (const d of (f.d.taak_dagen || []).filter((x) => x.taak_id === t.id)) { const c = canoniek(f.plan, d.anker, d.dag); uit.push({ t, c, van: uurKort(d.uur_van), tot: uurKort(d.uur_tot), soort: 'open', waar: r.naam, ms: tijd(f.plan, c) }); }
    }
    uit.sort((a, b) => a.ms - b.ms || (a.van || '99').localeCompare(b.van || '99'));
    const g = []; for (const x of uit) { const k = sleutel(x.c.anker, x.c.dag); if (!g.length || g[g.length - 1].k !== k) g.push({ k, c: x.c, regels: [] }); g[g.length - 1].regels.push(x); }
    return g;
  }, [items, l, f.d.taken, f.d.taak_dagen, f.plan]);

  const firmaOpties = useMemo(() => [...(f.d.leveranciers || [])].filter((x) => x.actief !== false).sort((a, b) => a.naam.localeCompare(b.naam, 'nl')), [f.d.leveranciers]);
  return (
    <div className="pf-romp pf-lc pf-lcgb">
      <div className={`pf-lcgbkop${l.status === 'tbc' ? ' tbc' : ''}`}>
        <button type="button" className="pf-link" onClick={terug}>‹ Alle locaties</button>
        <div className="pf-rij" style={{ gap: 12 }}>
          <h2><Bewaarveld waarde={l.naam} uit={!s} label="Naam" klasse="pf-lcnaam" onBewaar={(v) => v.trim() && zetLoc(l.id, { naam: v.trim() })} /></h2>
          <em className={`pf-lcbron ${l.bron}`}>{BRON[l.bron]}</em>
          <select className={`pf-lcstatus${l.status === 'tbc' ? ' tbc' : ''}`} value={l.status === 'tbc' ? 'tbc' : 'ok'} disabled={!s} aria-label="Status" onChange={(e) => zetLoc(l.id, { status: e.target.value === 'tbc' ? 'tbc' : null })}><option value="ok">Bevestigd</option><option value="tbc">TBC</option></select>
          <div className="pf-vul" />
          {l.item && <a className="t-knop" href={`/maps/${f.plan.id}?item=${l.item.id}`}>Op de kaart</a>}
          {l.bron === 'plan' && <a className="t-knop hoofd" href={`/maps/${f.plan.id}?binnen=${l.item.id}`}>Binnenplan openen</a>}
          {s && <button className="t-knop stil" onClick={verwijder}>Verwijderen</button>}
        </div>
        <div className="pf-lcfeiten">
          <label><span>Soort</span><Bewaarveld klasse="pf-mobveld" waarde={l.soort || ''} uit={!s} label="Soort" placeholder="–" onBewaar={(v) => zetLoc(l.id, { soort: v.trim() || null })} /></label>
          <label><span>Adres</span><Bewaarveld klasse="pf-mobveld" waarde={l.adres || ''} uit={!s} label="Adres" placeholder="–" onBewaar={(v) => zetLoc(l.id, { adres: v.trim() || null })} /></label>
          <label><span>Uitbater</span><select className="pf-mobveld" value={l.firma_id || ''} disabled={!s} aria-label="Uitbater" onChange={(e) => zetLoc(l.id, { firma_id: e.target.value || null })}><option value="">–</option>{firmaOpties.map((x) => <option key={x.id} value={x.id}>{x.naam}</option>)}</select></label>
          <label><span>Aanspreekpunt</span><b>{metRol('Aanspreekpunt') || <i>–</i>}</b></label>
          <label><span>Technieker</span><b>{metRol('Technieker') || <i>–</i>}</b></label>
          <label><span>Op de kaart</span><select className="pf-mobveld" value={l.item_id || ''} disabled={!s} aria-label="Item op de kaart" onChange={(e) => zetLoc(l.id, { item_id: e.target.value || null })}><option value="">Nog niet op de kaart</option>{f.items.filter((i) => i.naam && !i.velden?.ruimte).sort((a, b) => (b.velden?.binnenplan ? 1 : 0) - (a.velden?.binnenplan ? 1 : 0) || a.naam.localeCompare(b.naam, 'nl')).map((i) => <option key={i.id} value={i.id}>{i.naam}{i.velden?.binnenplan ? ' (binnenplan)' : ''}</option>)}</select></label>
        </div>
      </div>
      <div className="pf-lcgbromp">
        <div className="links">
          <section className="pf-lcblok">
            <h3>Beschikbaarheid</h3>
            <div className="pf-lct besch kop"><span>Wat</span><span>Van</span><span>Tot</span></div>
            {besch.map((g) => (
              <div key={g.wat || '_'} className="pf-lct besch">
                <b>{g.wat || 'Hele gebouw'}</b>
                {g.start ? <button type="button" className="lk" onClick={() => openTaak(g.start.t.id)}>{moment(g.start)}</button> : <i>–</i>}
                {g.eind ? <button type="button" className="lk" onClick={() => openTaak(g.eind.t.id)}>{moment(g.eind)}</button> : <i>–</i>}
              </div>
            ))}
            {!besch.length && <div className="pf-lct leeg">–</div>}
          </section>

          <section className="pf-lcblok uren">
            <h3>Ruimtes en openingsuren{s && <span className="acties"><button type="button" className="pf-link" onClick={() => dagErbij(true)}>+ Dag ervoor</button><button type="button" className="pf-link" onClick={() => dagErbij(false)}>+ Dag erna</button></span>}</h3>
            <div className="pf-lct uren kop" style={{ '--d': dagen.length }}><span>Ruimte</span><span>Functie</span>{dagen.map((c) => <span key={c.k} className="c">{dagNaam(f.plan, c.anker, c.dag)}</span>)}<span /></div>
            {toonGebouw && (
              <div className="pf-lct uren" style={{ '--d': dagen.length }}>
                <b>Hele gebouw</b><span />{dagen.map((c) => cel(l.key, l.naam, c))}<span />
              </div>
            )}
            {zicht.map((r) => (
              <div key={r.key} className="pf-lct uren" style={{ '--d': dagen.length }}>
                <span className="rn">
                  {r.vanPlan ? <b>{r.naam}</b> : <Bewaarveld klasse="pf-mobveld vet" waarde={r.naam} uit={!s} label="Ruimte" onBewaar={(v) => v.trim() && zetRuimte(r, { naam: v.trim() })} />}
                  {r.vanPlan || r.item ? <small>Op het binnenplan</small> : plaatsenPlan.length && s
                    ? <select className="pf-lckoppel" value="" aria-label="Koppelen aan het binnenplan" onChange={(e) => e.target.value && zetRuimte(r, { item_id: e.target.value })}><option value="">Koppelen aan het plan</option>{plaatsenPlan.filter((x) => !l.ruimtes.some((y) => y.item_id === x.id && !y.vanPlan)).map((x) => <option key={x.id} value={x.id}>{x.naam}</option>)}</select>
                    : <small>Nog niet op het plan</small>}
                </span>
                <Bewaarveld klasse="pf-mobveld" waarde={r.functie || ''} uit={!s} label="Functie" placeholder={functieVan({ ...r, functie: '' }) || 'Functie'} onBewaar={(v) => zetRuimte(r, { functie: v.trim() })} />
                {dagen.map((c) => cel(r.key, `${l.naam} – ${r.naam}`, c))}
                <span>{s && !r.vanPlan && <button type="button" className="t-knop klein stil" aria-label={`${r.naam} weghalen`} onClick={() => ruimteWeg(r)}>Weg</button>}</span>
              </div>
            ))}
            {verborgen.length > 0 && <div className="pf-lct meer"><b>{verborgen.length} {verborgen.length === 1 ? 'ruimte' : 'ruimtes'} zonder functie</b><span>{verborgen.map((r) => r.naam).join(', ')}</span><button type="button" className="pf-link" onClick={() => setAlleRuimtes(true)}>Tonen</button></div>}
            {alleRuimtes && <div className="pf-lct meer"><span /><span /><button type="button" className="pf-link" onClick={() => setAlleRuimtes(false)}>Verbergen</button></div>}
            {s && <div className="pf-lct voet"><button type="button" className="pf-link" onClick={() => zetRuimte({ id: nieuwId() }, { naam: 'Nieuwe ruimte' })}>+ Ruimte</button></div>}
          </section>

          <section className="pf-lcblok">
            <h3>Contactpersonen</h3>
            {contacten.length > 0 && <div className="pf-lct ct kop"><span>Naam</span><span>Functie</span><span>Rol bij dit gebouw</span><span /></div>}
            {contacten.map((c, i) => { const p = pm.get(c.p); const lev = levMap.get(p.leverancier_id); return (
              <div key={c.p} className="pf-lct ct">
                <span className="rn"><b>{p.naam}</b>{lev && <small>{lev.naam}</small>}</span><span className="gr">{p.functie || '–'}</span>
                <select className={`pf-mobveld${c.rol ? ' vet' : ''}`} value={c.rol || ''} disabled={!s} aria-label={`Rol van ${p.naam}`} onChange={(e) => zetContacten(contacten.map((x, j) => (j === i ? { ...x, rol: e.target.value || null } : x)))}><option value="">–</option>{ROLLEN.map((r) => <option key={r} value={r}>{r}</option>)}</select>
                <span className="lk">{p.telefoon && <a href={`tel:${p.telefoon}`}>Bellen</a>}{p.email && <a href={`mailto:${p.email}`}>Mailen</a>}{s && <button type="button" className="t-knop klein stil" aria-label={`${p.naam} weghalen`} onClick={() => zetContacten(contacten.filter((x) => x.p !== c.p))}>Weg</button>}</span>
              </div>
            ); })}
            {!contacten.length && !s && <div className="pf-lct leeg">–</div>}
            {s && <div className="pf-lct kies">
              <Keuze waarde={null} opties={persOpties} label="Contactpersoon toevoegen" leeg="" placeholder={firma ? `+ Contactpersoon, bv. van ${firma.naam}` : '+ Contactpersoon'} wisbaar={false} onChange={(id) => id && zetContacten([...contacten, { p: id, rol: contacten.length ? null : 'Aanspreekpunt' }])} style={{ width: 320 }} />
              {firma && <button type="button" className="pf-link" onClick={async () => { const n = await vraagTekst(`Naam van de nieuwe persoon bij ${firma.naam}`, '', { titel: 'Nieuwe persoon', ok: 'Toevoegen' }); if (!n?.trim()) return; const p = await f.voegToe('personen', { naam: n.trim(), leverancier_id: firma.id, organisatie_id: f.plan.organisatie_id }); if (p) zetContacten([...contacten, { p: p.id, rol: contacten.length ? null : 'Aanspreekpunt' }]); }}>Nieuwe persoon bij {firma.naam}</button>}
            </div>}
          </section>

          <section className="pf-lcblok">
            <h3>Materiaal van het huis</h3>
            <div className="pf-lct hm kop"><span>Materiaal</span><span className="r">Voorraad</span><span className="r">{slug ? 'Op het plan' : ''}</span><span className="r">{slug ? 'Vrij' : ''}</span><span /></div>
            {huis.map((h, i) => (slug ? (
              <div key={h.naam} className="pf-lct hm">
                <span>{h.naam}</span><span className="r u">{h.voorraad}</span><span className={`r u${h.gebruikt ? '' : ' gr'}`}>{h.gebruikt || '–'}</span><b className="r u">{h.voorraad - h.gebruikt}</b>
                <span className="balk"><span style={{ width: `${h.voorraad ? Math.min(100, Math.round((h.gebruikt / h.voorraad) * 100)) : 0}%` }} /></span>
              </div>
            ) : (
              <div key={h.id || i} className="pf-lct hm">
                <Bewaarveld klasse="pf-mobveld" waarde={h.naam || ''} uit={!s} label="Materiaal" onBewaar={(v) => zetHuis(h.id, { naam: v.trim() })} />
                <Bewaarveld klasse="pf-mobveld r" waarde={String(h.aantal ?? '')} uit={!s} label="Voorraad" onBewaar={(v) => zetHuis(h.id, { aantal: Number(v) || 0 })} />
                <span /><span /><span>{s && <button type="button" className="t-knop klein stil" onClick={() => zetLoc(l.id, { huis: (ruw.huis || []).filter((x) => x.id !== h.id) })}>Weg</button>}</span>
              </div>
            )))}
            {slug && huisEls === null && <div className="pf-lct leeg">Laden…</div>}
            {!huis.length && (!slug || huisEls) && <div className="pf-lct leeg">–</div>}
            {s && !slug && <div className="pf-lct voet"><button type="button" className="pf-link" onClick={() => zetLoc(l.id, { huis: [...(ruw.huis || []), { id: nieuwId(), naam: '', aantal: 0 }] })}>+ Materiaal</button></div>}
          </section>
        </div>

        <section className="pf-lcblok rechts">
          <h3>Planning in dit gebouw{s && <button type="button" className="pf-link" onClick={() => nieuweTaak(l.key, l.naam)}>+ Taak hier</button>}</h3>
          <div className="pl">
            {regels.map((g) => (
              <div key={g.k} className="dag">
                <b>{dagNaam(f.plan, g.c.anker, g.c.dag)}</b>
                {g.regels.map((x, i) => (
                  <button key={`${x.t.id}${i}`} type="button" className={`rg ${x.soort}`} onClick={() => openTaak(x.t.id)}>
                    <span className="u">{x.van ? `${x.van}${x.tot ? `–${x.tot}` : ''}` : x.tot || ''}</span>
                    <span><span>{x.t.titel}</span>{x.waar && <small>{x.waar}</small>}</span>
                  </button>
                ))}
              </div>
            ))}
            {!regels.length && <div className="pf-lct leeg">Niets gepland.</div>}
          </div>
        </section>
      </div>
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
