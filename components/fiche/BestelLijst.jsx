'use client';

// Bestelling van een leverancier als één lijst regels (ontwerp 12 en 13). Elke regel: wat, aantal, leverpunt (of nog
// niet vast), levering, ophaling en opmerking. Groeperen op soort, leverpunt of levermoment toont dezelfde rijen anders;
// in elke groepering pas je dezelfde velden aan. Splitsen zet een deel van een regel naar een ander leverpunt of
// moment. Een klik op een L-vak opent de plek (waar lossen, contact, uitzetten, foto).
import { vanTot, minVoor } from '../maps/vanTot';
import { useEffect, useMemo, useState } from 'react';
import { herkomstVan } from '../maps/stijl';
import { publiekeUrl } from '../maps/db';
import { leverLijst, leverLabel, leverTitel, plekkenVan, plekVan, wijzigLeverpunt, wanneerTekst, ophaalTekst, LEVER_KLEUR } from '../maps/leverpunten';
import NieuwLeverpunt from './NieuwLeverpunt';
import OpenRegel from './OpenRegel';
import { Icoon } from '../maps/iconen';
import { leverNaarPlanning } from '../maps/leverPlanning';
import { materiaalRegels, verplaats, zetRegel, wisRegel, nieuweRegel, naarNieuwLeverpunt } from './materiaal';
import { lijstRijen } from './lijstPdf';

const G = '#5B6472'; const L = '#E4E7EC'; const LET = '#B54708';
const klein = (s) => String(s || '').trim().toLowerCase();
const veld = { height: 30, border: '1px solid #C4CAD4', padding: '0 7px', font: 'inherit', background: '#fff', width: '100%', boxSizing: 'border-box', minWidth: 0 };
const knop = { height: 32, padding: '0 12px', border: '1px solid #C4CAD4', background: '#fff', font: 'inherit', fontWeight: 600, cursor: 'pointer', color: '#101828', display: 'inline-flex', alignItems: 'center', whiteSpace: 'nowrap', textDecoration: 'none' };
const zwart = { ...knop, background: '#101828', color: '#fff', borderColor: '#101828' };
const link = { border: 0, background: 'none', font: 'inherit', fontWeight: 600, color: '#0B5FD0', cursor: 'pointer', padding: 0, whiteSpace: 'nowrap' };
const lab = { display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: G, minWidth: 0 };
const KOL = 'minmax(0, 2fr) 84px minmax(0, 1.6fr) 132px 132px minmax(0, 1.5fr) 74px';
const vak = (vol = false) => ({ width: 30, height: 30, flex: 'none', border: `2px solid ${LEVER_KLEUR}`, color: vol ? '#fff' : LEVER_KLEUR, background: vol ? '#101828' : '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 12, boxSizing: 'border-box', cursor: 'pointer', padding: 0, font: 'inherit' });
const dagTekst = (d) => { if (!d) return ''; const x = new Date(`${d}T12:00:00`); return Number.isNaN(x.getTime()) ? d : new Intl.DateTimeFormat('nl-BE', { weekday: 'short', day: 'numeric', month: 'short' }).format(x).replace(/\./g, ''); };
const GROEP_SLEUTEL = 'pf-lijst-groep';

// Een veld dat bewaart bij het verlaten (of Enter).
function Vak({ waarde, onZet, type = 'text', uit = false, placeholder = '', label, rechts = false, stijl = {}, min }) {
  return <input aria-label={label} type={type} min={min} disabled={uit} placeholder={placeholder} defaultValue={waarde ?? ''} key={`${label}${waarde ?? ''}`} style={{ ...veld, ...(rechts ? { textAlign: 'right', fontWeight: 700 } : {}), ...stijl }}
    onBlur={(e) => { const v = e.target.value.trim(); if (v !== String(waarde ?? '')) onZet(v); }} onKeyDown={(e) => { if (e.key === 'Enter') e.target.blur(); }} />;
}

export default function BestelLijst({ f, lev, sl = null }) {
  const s = f.schrijven;
  const [groep, setGroepSt] = useState(() => { try { return localStorage.getItem(GROEP_SLEUTEL) || 'soort'; } catch { return 'soort'; } });
  const setGroep = (g) => { setGroepSt(g); try { localStorage.setItem(GROEP_SLEUTEL, g); } catch { /* geen opslag */ } };
  const [filter, setFilter] = useState('alles');
  const [plekOpen, setPlekOpen] = useState(null);
  const [split, setSplit] = useState(null); // { id, n, plek, dag, ophaal }
  const [nieuw, setNieuw] = useState(null); // { wat, aantal, plek, dag, ophaal, opmerking }
  const [bezig, setBezig] = useState(false);
  const [uit, setUit] = useState(null); // id van de regel die openstaat (plekken, kaartje, inplannen)
  const [nieuwLp, setNieuwLp] = useState(null); // id van de regel waaronder het vak Nieuw leverpunt openstaat

  const b = useMemo(() => {
    const elementenMap = new Map((f.elementen || []).map((e) => [e.id, e]));
    const lagenMap = new Map((f.lagen || []).map((l) => [l.id, l]));
    const std = f.plan?.instellingen?.leveranciers || null;
    const herkomst = (i) => herkomstVan(i, elementenMap.get(i.element_id), std);
    return { elementenMap, lagenMap, herkomst };
  }, [f.elementen, f.lagen, f.plan?.instellingen?.leveranciers]);
  const bestel = useMemo(() => (sl?.id ? (f.d?.bestelregels || []).filter((r) => r.site_leverancier_id === sl.id) : []), [f.d?.bestelregels, sl?.id]);
  const regels = useMemo(() => materiaalRegels({ plan: f.plan, leverancier: lev.naam, items: f.items || [], ...b, bestelregels: bestel, leveringen: f.d?.leveringen || [] }), [f.plan, f.items, b, lev.naam, bestel, f.d?.leveringen]);
  // De deellink van de leverfiche toont deze lijst: de laatste stand bewaren bij de leverancier van deze site.
  // Vergelijken met gesorteerde sleutels: de databank (jsonb) bewaart de sleutels in een andere volgorde.
  const vast = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((y) => [y, x[y]])) : x));
  const rijenTekst = useMemo(() => vast(lijstRijen(regels)), [regels]);
  useEffect(() => {
    if (!s || !sl?.id || rijenTekst === vast(sl.lijst ?? null)) return undefined;
    const t = setTimeout(() => { f.wijzig?.('site_leveranciers', sl.id, { lijst: JSON.parse(rijenTekst), lijst_op: new Date().toISOString() }); }, 1200);
    return () => clearTimeout(t);
  }, [rijenTekst, sl?.id, s]); // eslint-disable-line react-hooks/exhaustive-deps
  const alle = leverLijst(f.plan);
  const plekken = plekkenVan(alle);
  const plekNaam = (p) => `${leverLabel(p)} · ${p.naam || leverTitel(p)}`;

  // Wijzigingen bewaren: leverpunten en reserveringen op het plan, daarna de geraakte leveringen naar de planning en
  // de bestelling; leveringen die leeg vielen verdwijnen ook uit de planning.
  const bewaar = async (u) => {
    if (bezig || !u) return; setBezig(true);
    try {
      const inst = { ...(f.plan.instellingen || {}), leverpunten: u.lijst, reserveringen: u.res };
      await f.planWijzig({ instellingen: inst });
      let lijst = u.lijst;
      const ids = new Set((f.items || []).map((i) => i.id));
      for (const id of u.geraakt || []) {
        const lp = lijst.find((l) => l.id === id); if (!lp) continue;
        const p2 = await leverNaarPlanning({ ...f.plan, instellingen: { ...inst, leverpunten: lijst } }, lp, ids);
        lijst = wijzigLeverpunt(lijst, id, p2);
      }
      if ((u.geraakt || []).length) await f.planWijzig({ instellingen: { ...inst, leverpunten: lijst } });
      for (const l of u.weg || []) {
        const rijen = [l.levering_id, l.ophaling_id].filter(Boolean); if (rijen.length) await f.wis('leveringen', rijen);
        const regelsWeg = (Array.isArray(l.extra_regels) ? l.extra_regels : []).filter(Boolean); if (regelsWeg.length) await f.wis('bestelregels', regelsWeg);
      }
      for (const t of ['leveringen', 'bestelregels', 'site_leveranciers']) await f.ververs?.(t, 'plan_id', f.plan.id);
    } catch (e) { f.meld?.(`Niet bewaard: ${e?.message || e}`); }
    setBezig(false);
  };
  const staat = () => ({ lijst: leverLijst(f.plan), res: Array.isArray(f.plan?.instellingen?.reserveringen) ? f.plan.instellingen.reserveringen : [], leverancier: lev.naam });
  // Een losse bestelregel (uit de oude bestelling): aantal en opmerking op de regel zelf; naar een leverpunt wordt ze
  // iets dat met die levering meegeleverd wordt, en de bestelregel verdwijnt.
  const zet = (r, patch) => {
    if (r.bestel) { const p = {}; if ('aantal' in patch) p.aantal = patch.aantal; if ('opmerking' in patch) p.opmerking = patch.opmerking || null; return Object.keys(p).length ? f.wijzig('bestelregels', r.bestel.id, p) : null; }
    return bewaar(zetRegel(staat(), r, patch));
  };
  const naarPlek = async (r, plek) => {
    if (plek === '__nieuw') { setSplit(null); setNieuwLp(r.id); return; }
    if (r.bestel) { if (!plek) return; await bewaar(nieuweRegel(staat(), { wat: r.wat, aantal: r.aantal, plek, dag: r.dag, ophaal: r.ophaal, opmerking: r.opmerking })); await f.wis('bestelregels', r.bestel.id); return; }
    bewaar(verplaats(staat(), r, { plek: plek || null, dag: r.dag, ophaal: r.ophaal }));
  };
  // Nieuw leverpunt vanuit de lijst: punt maken met de velden, daarna de gekozen regels erheen (zoals het menu Leverpunt).
  const kandidatenVan = (r) => [r, ...regels.filter((x) => x.id !== r.id && !x.lp && !x.bestel && (x.dag || '') === (r.dag || ''))];
  const maakNieuw = async ({ punt, velden, regels: rs }) => {
    const st = naarNieuwLeverpunt(staat(), punt, velden, rs);
    await bewaar(st);
    for (const x of rs) if (x.bestel) await f.wis('bestelregels', x.bestel.id);
    setNieuwLp(null);
  };
  const wis = (r) => (r.bestel ? f.wis('bestelregels', r.bestel.id) : bewaar(wisRegel(staat(), r)));
  const doeSplit = () => {
    const r = regels.find((x) => x.id === split.id); if (!r) return;
    const n = Math.round(Number(split.n) || 0); if (n < 1 || n > r.aantal) { f.meld?.(`Kies een aantal van 1 tot ${r.aantal}.`); return; }
    bewaar(verplaats(staat(), r, { plek: split.plek || null, dag: split.dag, ophaal: split.ophaal, n })).then(() => setSplit(null));
  };
  const plekZet = (plek, patch) => { const eerste = alle.find((l) => plekVan(l) === plek); if (eerste) bewaar({ lijst: wijzigLeverpunt(leverLijst(f.plan), eerste.id, patch), res: staat().res, geraakt: [], weg: [] }); };
  const levZet = (lp, patch) => bewaar({ lijst: wijzigLeverpunt(leverLijst(f.plan), lp.id, patch), res: staat().res, geraakt: [], weg: [] });

  const getoond = regels.filter((r) => (filter === 'vrij' ? !r.lp && !r.gepland : filter === 'kaart' ? r.kaart : filter === 'los' ? !r.kaart : true));
  const nVrij = regels.filter((r) => !r.lp && !r.gepland).length; const nKaart = regels.filter((r) => r.kaart).length;
  const stuksVrij = regels.filter((r) => !r.lp && !r.gepland).reduce((t, r) => t + r.aantal, 0);
  const opDag = (a, c) => String(a.dag || '9999').localeCompare(String(c.dag || '9999')) || (a.lp?.nr || 999) - (c.lp?.nr || 999);

  const rij = (r) => {
    const splitOpen = split?.id === r.id; const open = splitOpen || nieuwLp === r.id; const vrij = !r.lp && !r.gepland;
    return (
      <div key={r.id}>
        <div style={{ display: 'grid', gridTemplateColumns: KOL, gap: 8, padding: '7px 14px', borderTop: '1px solid #EEF0F3', alignItems: 'center', background: open ? '#F5F8FF' : undefined, boxShadow: open ? 'inset 3px 0 0 #101828' : undefined }}>
          <div style={{ minWidth: 0, display: 'flex', gap: 6, alignItems: 'flex-start' }}>
            {vrij && r.kaart && (r.ids || []).length > 0 && <button type="button" aria-expanded={uit === r.id} aria-label={`${r.wat}: plekken tonen`} onClick={() => setUit(uit === r.id ? null : r.id)}
              style={{ border: 0, background: 'none', padding: '2px 0 0', cursor: 'pointer', color: '#101828', flex: 'none', display: 'inline-flex', transform: `rotate(${uit === r.id ? -90 : 180}deg)` }}><Icoon naam="chevronlinks" maat={16} /></button>}
          <div style={{ minWidth: 0, flex: 1 }}>
            <span style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={r.wat}>{r.wat}</span>
            <span style={{ color: r.res ? LET : G, fontSize: 12 }}>{r.bestel ? ['Uit de bestelling', r.locatie].filter(Boolean).join(' · ') : r.res ? `Reservering van ${r.gereserveerd.toLocaleString('nl-BE')}${r.verdeeld ? `, ${r.verdeeld.toLocaleString('nl-BE')} al over leverpunten verdeeld` : ''}` : r.kaart ? `Op de kaart${r.moment ? ` · ${r.moment}` : `${vrij && (r.ids || []).length > 1 ? ` · ${r.ids.length} plekken` : ''}${r.lagen.length ? ` · ${r.lagen.join(', ')}` : ''}`}` : 'Niet op de kaart'}</span>
          </div>
          </div>
          {r.kaart ? <span style={{ ...veld, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', fontWeight: 700, background: '#F7F8FA' }} title="Volgt de kaart">{r.aantal.toLocaleString('nl-BE')}{r.eenheid === 'm' ? ' m' : ''}</span>
            : <Vak label={`Aantal ${r.wat}`} rechts waarde={String(r.aantal)} uit={!s || bezig} onZet={(v) => zet(r, { aantal: Math.max(0, Math.round(Number(v.replace(',', '.')) || 0)) })} />}
          <select aria-label={`Leverpunt ${r.wat}`} disabled={!s || bezig} value={r.lp ? plekVan(r.lp) : ''} onChange={(e) => naarPlek(r, e.target.value)}
            style={{ ...veld, ...(vrij ? { borderColor: '#F0B429', background: '#FFFAEB', color: LET, fontWeight: 600 } : {}) }}>
            <option value="">{nieuwLp === r.id ? 'Nieuw leverpunt' : r.gepland ? 'Op de plek' : 'Nog niet vast'}</option>
            {plekken.map((p) => <option key={p.id} value={p.id}>{plekNaam(p)}</option>)}
            {!r.lp && <option value="__nieuw"><Icoon naam="plus" maat={14} /> Nieuw leverpunt</option>}
          </select>
          <Vak label={`Levering ${r.wat}`} type="date" waarde={r.dag} uit={!s || bezig || (r.kaart && !r.lp) || !!r.bestel} onZet={(v) => { const x = vanTot(r.dag, r.ophaal, 'van', v); zet(r, { dag: x.van || '', ...(x.tot !== (r.ophaal || null) ? { ophaal: x.tot || '' } : {}) }); }} />
          <Vak label={`Ophaling ${r.wat}`} type="date" min={minVoor(r.dag)} waarde={r.ophaal} uit={!s || bezig || (r.kaart && !r.lp) || !!r.bestel} onZet={(v) => { const x = vanTot(r.dag, r.ophaal, 'tot', v); zet(r, { ophaal: x.tot || '', ...(x.van !== (r.dag || null) ? { dag: x.van || '' } : {}) }); }} />
          <Vak label={`Opmerking ${r.wat}`} waarde={r.opmerking} placeholder="Opmerking" uit={!s || bezig || (r.kaart && !r.lp)} onZet={(v) => zet(r, { opmerking: v })} />
          <span style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', alignItems: 'center' }}>
            {s && !r.kaart && !r.bestel && <button type="button" style={link} onClick={() => { setNieuwLp(null); setSplit(splitOpen ? null : { id: r.id, n: String(Math.max(1, Math.floor(r.aantal / 2))), plek: '', dag: r.dag, ophaal: r.ophaal }); }}>Splitsen</button>}
            {s && !r.kaart && <button type="button" aria-label={`${r.wat} weghalen`} title="Weghalen" disabled={bezig} onClick={() => wis(r)} style={{ ...link, color: G, fontWeight: 400 }}><Icoon naam="sluit" maat={14} /></button>}
          </span>
        </div>
        {uit === r.id && <OpenRegel f={f} lev={lev} sl={sl} r={r} elementenMap={b.elementenMap} lagenMap={b.lagenMap} />}
        {splitOpen && (
          <div style={{ display: 'grid', gridTemplateColumns: '90px minmax(0, 1.4fr) 150px 150px auto', gap: 10, padding: '10px 14px 12px', alignItems: 'end', background: '#F5F8FF', borderTop: '1px solid #EEF0F3' }}>
            <label style={lab}>Aantal<input style={{ ...veld, textAlign: 'right' }} inputMode="numeric" value={split.n} autoFocus onChange={(e) => setSplit({ ...split, n: e.target.value })} /></label>
            <label style={lab}>Naar leverpunt<select style={veld} value={split.plek} onChange={(e) => setSplit({ ...split, plek: e.target.value })}><option value="">Nog niet vast</option>{plekken.map((p) => <option key={p.id} value={p.id}>{plekNaam(p)}</option>)}</select></label>
            <label style={lab}>Levering<input style={veld} type="date" value={split.dag} onChange={(e) => setSplit({ ...split, dag: e.target.value })} /></label>
            <label style={lab}>Ophaling<input style={veld} type="date" value={split.ophaal} onChange={(e) => setSplit({ ...split, ophaal: e.target.value })} /></label>
            <span style={{ display: 'flex', gap: 8 }}><button type="button" style={zwart} disabled={bezig} onClick={doeSplit}>Splitsen</button><button type="button" style={knop} onClick={() => setSplit(null)}>Annuleren</button></span>
            <span style={{ gridColumn: '1 / -1', color: G }}>{(() => { const n = Math.round(Number(split.n) || 0); const p = plekken.find((x) => x.id === split.plek); return n > 0 && n <= r.aantal ? `Daarna: ${n.toLocaleString('nl-BE')} naar ${p ? leverLabel(p) : 'nog niet vast'}, ${(r.aantal - n).toLocaleString('nl-BE')} blijven ${r.lp ? `bij ${leverLabel(r.lp)}` : 'nog niet vast'}.` : `Kies een aantal van 1 tot ${r.aantal.toLocaleString('nl-BE')}.`; })()}</span>
          </div>
        )}
        {nieuwLp === r.id && (
          <NieuwLeverpunt plan={f.plan} items={f.items || []} lagen={f.lagen || []} elementen={f.elementen || []} regel={r} kandidaten={kandidatenVan(r)}
            nr={alle.reduce((m, l) => Math.max(m, Number(l.nr) || 0), 0) + 1} bestaand={plekken} bezig={bezig} onMaak={maakNieuw} onAnnuleer={() => setNieuwLp(null)} />
        )}
      </div>
    );
  };
  const blok = (sleutel, kop, rijen, { geel = false } = {}) => (
    <div key={sleutel} style={{ background: '#fff', border: `1px solid ${geel ? '#F0B429' : L}` }}>{kop}{rijen.map(rij)}</div>
  );
  const kopSimpel = (titel, sub, tel, links = null) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 14px', flexWrap: 'wrap' }}>{links}<div style={{ flex: 1, minWidth: 0 }}><b style={{ fontSize: 14 }}>{titel}</b>{sub && <span style={{ color: G, marginLeft: 10 }}>{sub}</span>}</div>{tel != null && <b>{tel}</b>}</div>
  );
  // Op de plek geleverd (rijplaten, tenten): geen leverpunt, wel een moment in de planning. Per rit een blok.
  const ritten = () => {
    const m = new Map(); for (const r of getoond.filter((x) => !x.lp && x.gepland)) { if (!m.has(r.rit)) m.set(r.rit, []); m.get(r.rit).push(r); }
    return [...m.values()].map((rs) => ({ dag: rs[0].dag || '', el: blok(`r${rs[0].rit}`, kopSimpel(rs[0].dag ? `Leveren ${dagTekst(rs[0].dag)}` : 'Nog geen leverdag', ['Op de plek', rs[0].moment, rs[0].ophaal && rs.every((x) => x.ophaal === rs[0].ophaal) ? `ophalen ${dagTekst(rs[0].ophaal)}` : ''].filter(Boolean).join(' · '), rs.reduce((t, x) => t + x.aantal, 0).toLocaleString('nl-BE')), rs) }));
  };
  const opPlekBlok = () => { const rs = getoond.filter((r) => !r.lp && r.gepland); return rs.length ? blok('opplek', kopSimpel('Op de plek', null, null), [...rs].sort(opDag)) : null; };
  const vrijBlok = (rijen) => (rijen.length ? blok('vrij', kopSimpel('Nog niet vast', 'Gereserveerd of op de kaart, nog zonder leverpunt', null), rijen, { geel: true }) : null);

  let groepen;
  if (groep === 'soort') {
    const m = new Map(); for (const r of getoond) { const k = klein(r.soort); if (!m.has(k)) m.set(k, []); m.get(k).push(r); }
    groepen = [...m.values()].sort((a, c) => a[0].soort.localeCompare(c[0].soort, 'nl')).map((rs) => {
      const res = (Array.isArray(f.plan?.instellingen?.reserveringen) ? f.plan.instellingen.reserveringen : []).filter((x) => klein(x.leverancier) === klein(lev.naam) && klein(x.naam) === klein(rs[0].soort));
      const opKaart = regels.geplaatst?.[klein(rs[0].soort)] || 0;
      const sub = res.length ? `gereserveerd ${res.reduce((t, x) => t + (Number(x.aantal) || 0), 0).toLocaleString('nl-BE')} · ${opKaart.toLocaleString('nl-BE')} geplaatst op de kaart${res[0].van || res[0].tot ? ` · ${dagTekst(res[0].van) || '…'} tot ${dagTekst(res[0].tot) || '…'}` : ''}` : rs.every((x) => x.kaart) ? 'op de kaart' : rs.every((x) => !x.kaart) ? 'niet op de kaart' : '';
      return blok(`s${rs[0].soort}`, kopSimpel(rs[0].soort, sub, rs.reduce((t, x) => t + x.aantal, 0).toLocaleString('nl-BE')), [...rs].sort(opDag));
    });
  } else if (groep === 'leverpunt') {
    groepen = [...plekken.map((p) => {
      const rs = getoond.filter((r) => r.lp && plekVan(r.lp) === p.id); if (!rs.length) return null;
      return blok(`p${p.id}`, kopSimpel(p.naam || leverTitel(p), `${rs.length} ${rs.length === 1 ? 'regel' : 'regels'}`, null, <button type="button" style={vak(plekOpen === p.id)} aria-label={`${leverTitel(p)} aanpassen`} onClick={() => setPlekOpen(plekOpen === p.id ? null : p.id)}>{leverLabel(p)}</button>), [...rs].sort(opDag));
    }).filter(Boolean), opPlekBlok(), vrijBlok(getoond.filter((r) => !r.lp && !r.gepland))];
  } else if (groep === 'moment') {
    const lps = [...new Map(getoond.filter((r) => r.lp).map((r) => [r.lp.id, alle.find((l) => l.id === r.lp.id) || r.lp])).values()].sort(opDag);
    groepen = [...[...lps.map((lp) => {
      const rs = getoond.filter((r) => r.lp?.id === lp.id);
      const kop = (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '11px 14px' }}>
            <button type="button" style={vak(plekOpen === plekVan(lp))} aria-label={`${leverTitel(lp)} aanpassen`} onClick={() => setPlekOpen(plekOpen === plekVan(lp) ? null : plekVan(lp))}>{leverLabel(lp)}</button>
            <div style={{ flex: 1, minWidth: 0 }}><b style={{ display: 'block', fontSize: 14 }}>{wanneerTekst(lp) ? `Leveren ${wanneerTekst(lp)}` : <span style={{ color: LET }}>Nog geen leverdag</span>}</b>
              <span style={{ color: G }}>{[`${leverLabel(lp)} · ${lp.naam || leverTitel(lp)}`, ophaalTekst(lp) ? `ophalen ${ophaalTekst(lp)}` : 'nog geen ophaaldag'].join(' · ')}</span>
              {lp.plan_stand && <span style={{ display: 'block', color: LET, fontSize: 12 }}>{lp.plan_stand}</span>}</div>
          </div>
          <div style={{ margin: '0 14px 10px', display: 'grid', gridTemplateColumns: '140px minmax(0, 1fr)', gap: 8, alignItems: 'center' }}>
            <span style={{ color: G, fontSize: 12, fontWeight: 600 }}>Opmerking levering</span>
            <Vak label={`Opmerking levering ${leverLabel(lp)}`} waarde={lp.opmerking || ''} placeholder="Bv. lossen voor 10 uur, wie opent" uit={!s || bezig} onZet={(v) => levZet(lp, { opmerking: v })} />
          </div>
        </>
      );
      return { dag: lp.dag || '', el: blok(`m${lp.id}`, kop, rs) };
    }), ...ritten()].sort((a, c) => String(a.dag || '9999').localeCompare(String(c.dag || '9999'))).map((x) => x.el), vrijBlok(getoond.filter((r) => !r.lp && !r.gepland))];
  } else groepen = [blok('alles', null, [...getoond].sort((a, c) => a.soort.localeCompare(c.soort, 'nl') || opDag(a, c)))];

  const po = plekOpen ? plekken.find((p) => p.id === plekOpen) : null;
  const seg = (opties, waarde, zetW, label) => (
    <div role="group" aria-label={label} style={{ display: 'inline-flex', border: '1px solid #C4CAD4' }}>
      {opties.map(([k, n]) => <button key={k} type="button" aria-pressed={waarde === k} onClick={() => zetW(k)} style={{ height: 32, padding: '0 12px', border: 0, borderLeft: k === opties[0][0] ? 0 : '1px solid #C4CAD4', font: 'inherit', fontWeight: 600, cursor: 'pointer', background: waarde === k ? '#101828' : '#fff', color: waarde === k ? '#fff' : '#101828' }}>{n}</button>)}
    </div>
  );
  return (
    <div style={{ display: 'flex', gap: 18, alignItems: 'flex-start', fontSize: 13, color: '#101828' }}>
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <span style={{ color: G, flex: 1 }}>{regels.length} {regels.length === 1 ? 'regel' : 'regels'}{stuksVrij ? ` · ${stuksVrij.toLocaleString('nl-BE')} stuks nog zonder leverpunt` : ''}</span>
          <span style={{ color: G, fontWeight: 600 }}>Groeperen op</span>
          {seg([['soort', 'Soort'], ['leverpunt', 'Leverpunt'], ['moment', 'Levermoment'], ['geen', 'Geen']], groep, setGroep, 'Groeperen op')}
          {s && <button type="button" style={zwart} onClick={() => setNieuw(nieuw ? null : { wat: '', aantal: '1', plek: '', dag: '', ophaal: '', opmerking: '' })}>Regel toevoegen</button>}
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {seg([['alles', 'Alles'], ['vrij', `Nog niet vast · ${nVrij}`], ['kaart', `Op de kaart · ${nKaart}`], ['los', `Niet op de kaart · ${regels.length - nKaart}`]], filter, setFilter, 'Filter')}
        </div>
        {nieuw && (
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.6fr) 80px minmax(0, 1.4fr) 140px 140px minmax(0, 1.2fr) auto', gap: 10, padding: '12px 14px', alignItems: 'end', background: '#fff', border: `1px solid ${L}` }}>
            <label style={lab}>Wat<input style={veld} autoFocus value={nieuw.wat} onChange={(e) => setNieuw({ ...nieuw, wat: e.target.value })} placeholder="bv. klapstoelen" list="pf-lijst-soorten" /></label>
            <label style={lab}>Aantal<input style={{ ...veld, textAlign: 'right' }} inputMode="numeric" value={nieuw.aantal} onChange={(e) => setNieuw({ ...nieuw, aantal: e.target.value })} /></label>
            <label style={lab}>Leverpunt<select style={veld} value={nieuw.plek} onChange={(e) => setNieuw({ ...nieuw, plek: e.target.value })}><option value="">Nog niet vast</option>{plekken.map((p) => <option key={p.id} value={p.id}>{plekNaam(p)}</option>)}</select></label>
            <label style={lab}>Levering<input style={veld} type="date" value={nieuw.dag} onChange={(e) => setNieuw({ ...nieuw, dag: e.target.value })} /></label>
            <label style={lab}>Ophaling<input style={veld} type="date" value={nieuw.ophaal} onChange={(e) => setNieuw({ ...nieuw, ophaal: e.target.value })} /></label>
            <label style={lab}>Opmerking<input style={veld} value={nieuw.opmerking} onChange={(e) => setNieuw({ ...nieuw, opmerking: e.target.value })} /></label>
            <span style={{ display: 'flex', gap: 8 }}><button type="button" style={zwart} disabled={bezig || !nieuw.wat.trim()} onClick={() => bewaar(nieuweRegel(staat(), { ...nieuw, plek: nieuw.plek || null })).then(() => setNieuw(null))}>Toevoegen</button><button type="button" style={knop} onClick={() => setNieuw(null)}>Annuleren</button></span>
            <datalist id="pf-lijst-soorten">{[...new Set(regels.map((r) => r.soort))].map((n) => <option key={n} value={n} />)}</datalist>
          </div>
        )}
        <div style={{ display: 'grid', gridTemplateColumns: KOL, gap: 8, padding: '0 15px', fontSize: 11.5, fontWeight: 600, color: G }}><span>Wat</span><span style={{ textAlign: 'right' }}>Aantal</span><span>Leverpunt</span><span>Levering</span><span>Ophaling</span><span>Opmerking</span><span /></div>
        {groepen}
        {!regels.length && <div style={{ color: G }}>Nog niets van {lev.naam}. Teken het op de kaart, of voeg een regel toe.</div>}
      </div>
      {po && (
        <aside aria-label={leverTitel(po)} style={{ width: 300, flex: 'none', background: '#fff', border: `1px solid ${L}`, position: 'sticky', top: 12 }}>
          <div style={{ padding: '12px 14px', borderBottom: `1px solid ${L}`, display: 'flex', gap: 10, alignItems: 'center' }}>
            <span style={{ ...vak(true), cursor: 'default' }}>{leverLabel(po)}</span>
            <div style={{ flex: 1, minWidth: 0 }}><b style={{ display: 'block' }}>{leverTitel(po)}</b><span style={{ color: G }}>{po.leveringen.length} {po.leveringen.length === 1 ? 'levering' : 'leveringen'} op deze plek</span></div>
            <button type="button" aria-label="Sluiten" onClick={() => setPlekOpen(null)} style={{ ...link, color: G, fontWeight: 400, fontSize: 18 }}><Icoon naam="sluit" maat={14} /></button>
          </div>
          <div style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <label style={lab}>Waar lossen<Vak label="Waar lossen" waarde={po.naam} uit={!s || bezig} onZet={(v) => plekZet(po.id, { naam: v })} /></label>
            <label style={lab}>Contact ter plaatse<Vak label="Contact ter plaatse" waarde={po.contact} uit={!s || bezig} onZet={(v) => plekZet(po.id, { contact: v })} /></label>
            <label style={lab}>Telefoon<Vak label="Telefoon" type="tel" waarde={po.tel} uit={!s || bezig} onZet={(v) => plekZet(po.id, { tel: v })} /></label>
            <label style={lab}>Uitzetten door<Vak label="Uitzetten door" waarde={po.uitzetten} uit={!s || bezig} onZet={(v) => plekZet(po.id, { uitzetten: v })} /></label>
            {po.foto ? <img src={publiekeUrl(po.foto)} alt={`Foto van ${leverTitel(po)}`} style={{ width: '100%', maxHeight: 180, objectFit: 'contain', background: '#F1F3F6', border: `1px solid ${L}` }} />
              : <div style={{ height: 70, background: '#F1F3F6', border: `1px solid ${L}`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: G }}>Nog geen foto van de plek</div>}
            <a style={knop} href={`/maps/${f.plan.id}`}>Foto en plaats op de kaart</a>
            <span style={{ color: G, fontSize: 12 }}>Geldt voor alle leveringen op deze plek, ook die van andere leveranciers.</span>
          </div>
        </aside>
      )}
    </div>
  );
}
