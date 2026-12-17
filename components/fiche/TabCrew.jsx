'use client';

// Tab Crew: de stewardposten van het plan als overzicht per zone, taak of dag, met per dag de tijdvakken en hun
// bezetting uit Crewdesk. Een rij klapt open: de luchtfoto met de post, en rechts de post bewerken (zoals in de
// werkplek Crew van de kaart). Verplaatsen gebeurt op de kaart; inplannen in Crewdesk.
import { Fragment, useEffect, useMemo, useState } from 'react';
import { Icoon } from '../maps/iconen';
import RijKaart from './RijKaart';
import { Paneel } from './gedeeld';
import { CrewDetail } from '../maps/CrewPaneel';
import { vraagTekst, bevestig } from '../maps/dialoog';
import { externVan, partijLijst, partijTotalen, rollenVan, briefingPosten, crewOnderdeel, crewLinks, maakCrewLink, deelUrl, EXTERN_KLEUREN, EXTERN_ICOON } from '../maps/crewExtern';
import { maps, foutTekst } from '../maps/db';
import { CREW_MAP, CREW_KLEUREN, CREWDESK_URL, crewInst, crewZones, dagLabel, dagSoort, isAlgemeen, isPost, slotStand, wasTekst, zonderUren, urenTekst } from '../maps/crew';

const FASEN = [['alle', 'Alles'], ['opbouw', 'Opbouw'], ['wedstrijd', 'Wedstrijd'], ['afbouw', 'Afbouw']];
const INDELING = [['zone', 'Per zone'], ['taak', 'Per taak'], ['dag', 'Per dag']];
const INDELING_PARTIJ = [['zone', 'Per zone'], ['taak', 'Per rol'], ['dag', 'Per dag']];

const kleurVan = (b, n) => (b >= n && n ? { tekst: '#067647', vlak: '#E7F6EE' } : b > 0 ? { tekst: '#9A5B00', vlak: '#FFF4E0' } : { tekst: '#B42318', vlak: '#FDECEC' });
const uren = (s) => urenTekst(s, true);

function Slotje() {
  return <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" role="img" aria-label="verzonden"><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>;
}

function SlotChip({ it, s, partij = null }) {
  const st = slotStand(it, s.id);
  const n = Number(s.aantal) || 0; const b = Number(st?.bezet) || 0;
  // Post van een externe partij: geen stand uit Crewdesk, enkel het aantal plaatsen in de kleur van de partij.
  if (externVan(it)) {
    const k = partij?.kleur || '#B54708';
    return (
      <div title={partij ? `${partij.naam}${externVan(it).rol ? ` · ${externVan(it).rol}` : ''}` : 'Externe partij'} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '4px 8px', background: `${k}1A`, boxShadow: `inset 3px 0 0 ${k}`, fontSize: 12.5 }}>
        <span style={{ fontVariantNumeric: 'tabular-nums', color: zonderUren(s) ? '#9A5B00' : undefined }}>{zonderUren(s) ? 'Uren nog aan te vullen' : uren(s)}</span>
        <b style={{ color: k, fontVariantNumeric: 'tabular-nums' }}>{n}</b>
      </div>
    );
  }
  if (st?.gewijzigd_na_verzenden) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2, padding: '4px 8px', background: '#FFF4E0', boxShadow: 'inset 0 0 0 1.5px #C77700', fontSize: 12.5 }}>
        <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 5, fontVariantNumeric: 'tabular-nums' }}><span style={{ color: '#9A5B00' }}><Slotje /></span>{uren(s)}</span>
          <b style={{ color: '#9A5B00', fontVariantNumeric: 'tabular-nums' }}>{b}/{n}</b>
        </span>
        <span style={{ fontSize: 11.5, color: '#9A5B00' }}>
          {[st.was ? `was ${wasTekst(st.was)}` : 'gewijzigd na verzenden', st.opnieuw ? `${st.opnieuw} ${st.opnieuw === 1 ? 'moet' : 'moeten'} opnieuw bevestigen` : null].filter(Boolean).join(' · ')}
        </span>
      </div>
    );
  }
  if (!st && zonderUren(s)) {
    return (
      <div title="Uren nog aan te vullen: komt in Crewdesk zodra ze er zijn" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '4px 8px', background: '#FFF4E0', boxShadow: 'inset 0 0 0 1px #E8B86A', fontSize: 12.5, color: '#9A5B00' }}>
        <span>Uren nog aan te vullen</span><b style={{ fontVariantNumeric: 'tabular-nums' }}>{n}</b>
      </div>
    );
  }
  const k = st ? kleurVan(b, n) : { tekst: 'var(--t-tekst-2)', vlak: 'var(--t-vlak-2)' };
  return (
    <div title={st ? undefined : 'Nog niet in Crewdesk'} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '4px 8px', background: k.vlak, fontSize: 12.5 }}>
      <span style={{ display: 'flex', alignItems: 'center', gap: 5, fontVariantNumeric: 'tabular-nums' }}>{st?.verzonden && <span style={{ color: 'var(--t-tekst-2)' }}><Slotje /></span>}{uren(s)}</span>
      <b style={{ color: k.tekst, fontVariantNumeric: 'tabular-nums' }}>{st ? `${b}/${n}` : n}</b>
    </div>
  );
}

function telSlots(it, slots) {
  let b = 0; let n = 0;
  for (const s of slots) { n += Number(s.aantal) || 0; b += Number(slotStand(it, s.id)?.bezet) || 0; }
  return { b, n };
}

// begin: beginstand (indeling, fase, open rij), voor de tests.
export default function TabCrew({ f, begin = {} }) {
  const { plan } = f;
  const inst = crewInst(plan);
  const [indeling, setIndeling] = useState(begin.indeling || 'zone');
  const [fase, setFase] = useState(begin.fase || 'alle');
  const [tekort, setTekort] = useState(!!begin.tekort);
  const [dag, setDag] = useState(begin.dag || '');
  const [zoek, setZoek] = useState('');
  const [open, setOpen] = useState(begin.open || null);

  const zones = useMemo(() => crewZones(f.lagen), [f.lagen]);
  const zoneVan = useMemo(() => new Map(zones.map((z) => [z.id, z])), [zones]);
  const eigen = useMemo(() => f.items.filter((i) => !i.vast && isPost(i)), [f.items]);
  // Shiften die rechtstreeks in Crewdesk gemaakt zijn (bv. side events): alleen bekijken. Per naam en locatie één rij,
  // als een post zonder plek; de stand komt mee zodat ze er net zo uitzien.
  const extern = useMemo(() => externeRijen(inst, eigen), [inst, eigen]);
  const allePosten = useMemo(() => [...eigen, ...extern], [eigen, extern]);
  const openIt = open ? allePosten.find((x) => x.id === open) || null : null;

  // Externe partijen (leveranciers van de site die een post bemannen): elk een eigen tab in hun kleur.
  const siteLev = f.d?.site_leveranciers; const orgLev = f.d?.leveranciers;
  const partijen = useMemo(() => partijLijst(siteLev, orgLev), [siteLev, orgLev]);
  const partijVan = useMemo(() => new Map(partijen.map((p) => [p.id, p])), [partijen]);
  const totPartij = useMemo(() => partijTotalen(eigen), [eigen]);
  const partijTabs = [...partijen.filter((p) => totPartij.has(p.id)), ...[...totPartij.keys()].filter((id) => !partijVan.has(id)).map((id) => ({ id, naam: 'Onbekende partij', kleur: '#98A2B3', onbekend: true }))];
  const [tab, setTab] = useState(begin.tab || 'crewdesk');
  const tabPartij = tab !== 'crewdesk' ? partijTabs.find((p) => p.id === tab) || null : null;
  const [kleurOpen, setKleurOpen] = useState(false);
  const rollen = useMemo(() => rollenVan(eigen), [eigen]);
  const posten = tabPartij ? eigen.filter((it) => externVan(it)?.sl === tabPartij.id) : allePosten.filter((it) => !externVan(it));
  const partijVanIt = (it) => { const e = externVan(it); return e ? partijVan.get(e.sl) || null : null; };
  const labelVan = (it) => (externVan(it) ? externVan(it).rol || 'Geen rol' : it.velden.post.taak || 'Geen taak');

  const inFase = (d) => fase === 'alle' || (dagSoort(plan, d) || 'wedstrijd') === fase;
  // Alle dagen met tijdvakken (binnen de fase), voor de dagkeuze; een gekozen dag buiten de fase telt niet.
  const dagKeuzes = [...new Set(posten.flatMap((it) => (it.velden.post.slots || []).map((s) => s.dag)).filter((d) => d && inFase(d)))].sort();
  const gekozenDag = dag && dagKeuzes.includes(dag) ? dag : '';
  const pastFase = (d) => inFase(d) && (!gekozenDag || d === gekozenDag);
  // Per post de tijdvakken binnen de gekozen fase; zoeken op post, taak en zone.
  const q = zoek.trim().toLowerCase();
  const rijen = posten.map((it) => {
    const slots = (it.velden.post.slots || []).filter((s) => s.dag && pastFase(s.dag)).sort((a, b) => `${a.dag}${a.van}`.localeCompare(`${b.dag}${b.van}`));
    return { it, slots, zone: zoneVan.get(it.laag_id) || null, ...telSlots(it, slots) };
  }).filter((r) => ((fase === 'alle' && !gekozenDag) || r.slots.length || (!gekozenDag && !(r.it.velden.post.slots || []).length))
    && (!tekort || tabPartij || r.b < r.n)
    && (!q || [r.it.naam, r.it.velden.post.taak, externVan(r.it)?.rol, r.zone?.naam].some((x) => (x || '').toLowerCase().includes(q))));
  const dagen = [...new Set(rijen.flatMap((r) => r.slots.map((s) => s.dag)))].sort();
  const fasenMet = new Set(posten.flatMap((it) => (it.velden.post.slots || []).map((s) => dagSoort(plan, s.dag) || 'wedstrijd')));

  // Kerncijfers over de gekozen fase (niet beperkt door zoeken of tekorten, zodat ze het geheel tonen).
  const alleSlots = posten.flatMap((it) => (it.velden.post.slots || []).filter((s) => s.dag && pastFase(s.dag)).map((s) => ({ it, s })));
  const totN = alleSlots.reduce((t, x) => t + (Number(x.s.aantal) || 0), 0);
  const totB = alleSlots.reduce((t, x) => t + (Number(slotStand(x.it, x.s.id)?.bezet) || 0), 0);
  const verzonden = alleSlots.filter((x) => slotStand(x.it, x.s.id)?.verzonden).length;
  const gewijzigd = alleSlots.filter((x) => slotStand(x.it, x.s.id)?.gewijzigd_na_verzenden).length;

  // Groepen volgens de indeling.
  const groepen = (() => {
    const m = new Map();
    const voeg = (k, naam, kleur, r) => { if (!m.has(k)) m.set(k, { k, naam, kleur, rijen: [] }); m.get(k).rijen.push(r); };
    for (const r of rijen) {
      if (indeling === 'taak') voeg(`t:${labelVan(r.it).toLowerCase()}`, labelVan(r.it), null, r);
      else if (r.it.extern) voeg('crewdesk', 'Uit Crewdesk · zonder post', '#16A34A', r);
      else voeg(r.zone ? `z:${r.zone.id}` : 'z:', r.zone?.naam || 'Buiten een zone', r.zone?.kleur || null, r);
    }
    // Zones zonder posten ook tonen (zonder filters), zodat een nieuwe zone meteen zichtbaar is.
    if (indeling === 'zone' && !tabPartij && fase === 'alle' && !gekozenDag && !q && !tekort) for (const z of zones) if (!m.has(`z:${z.id}`)) m.set(`z:${z.id}`, { k: `z:${z.id}`, naam: z.naam, kleur: z.kleur, rijen: [], zoneId: z.id });
    const lijst = [...m.values()];
    if (indeling === 'taak') lijst.sort((a, b) => a.naam.localeCompare(b.naam, 'nl'));
    else lijst.sort((a, b) => (VOORAAN[a.k] ?? 9) - (VOORAAN[b.k] ?? 9) || (zones.findIndex((z) => `z:${z.id}` === a.k) + 1 || 999) - (zones.findIndex((z) => `z:${z.id}` === b.k) + 1 || 999));
    for (const g of lijst) g.rijen.sort((a, b) => (a.it.naam || '').localeCompare(b.it.naam || '', 'nl', { numeric: true }));
    return lijst;
  })();

  const exporteer = () => {
    const kop = tabPartij ? ['Partij', 'Zone', 'Post', 'Rol', 'Dag', 'Van', 'Tot', 'Aantal', 'Instructie'] : ['Zone', 'Post', 'Taak', 'Dag', 'Van', 'Tot', 'Nodig', 'Ingepland', 'Verzonden', 'Gewijzigd na verzenden', 'Instructie'];
    const regels = [kop];
    if (tabPartij) for (const r of rijen) for (const s of r.slots) regels.push([tabPartij.naam, r.zone?.naam || '', r.it.naam || '', externVan(r.it)?.rol || '', s.dag, s.van || '', s.tot || '', String(s.aantal || ''), r.it.velden.post.instructie || '']);
    else for (const r of rijen) for (const s of r.slots) {
      const st = slotStand(r.it, s.id);
      regels.push([r.zone?.naam || '', r.it.naam || '', r.it.velden.post.taak || '', s.dag, s.van || '', s.tot || '', String(s.aantal || ''), st ? String(st.bezet || 0) : '', st?.verzonden ? 'ja' : '', st?.gewijzigd_na_verzenden ? `ja${st.was ? `, was ${st.was}` : ''}` : '', r.it.velden.post.instructie || '']);
    }
    const csv = regels.map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8' }));
    a.download = `crew-${(plan.naam || 'plan').replace(/[^a-z0-9]+/gi, '-').toLowerCase()}${tabPartij ? `-${tabPartij.naam.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}` : ''}.csv`;
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  // Een wijziging vanuit de fiche: enkel de post (taak, instructie, tijdvakken), de naam of de zone.
  // velden.crewdesk schrijft enkel Crewdesk: die sturen we nooit terug.
  const wijzigPost = (id, patch) => {
    const p = {};
    if ('naam' in patch) p.naam = patch.naam;
    if ('laag_id' in patch) p.laag_id = patch.laag_id;
    if (patch.velden?.post) p.velden = { post: patch.velden.post };
    // Naar een externe partij: de stand van Crewdesk hoort niet meer bij de post (enkel wissen, nooit schrijven).
    if (patch.velden && patch.velden.crewdesk === null) p.velden = { ...(p.velden || {}), crewdesk: null };
    if (patch.stijl) p.stijl = patch.stijl;
    if (Object.keys(p).length) f.postWijzig(id, p);
  };

  // Partij: een leverancier van de organisatie op deze site; bestaat ze nog niet, dan komt ze erbij.
  const nieuwePartij = async (naam) => {
    const n = String(naam || '').trim(); if (!n) return null;
    let lev = (orgLev || []).find((l) => (l.naam || '').trim().toLowerCase() === n.toLowerCase());
    if (!lev) lev = await f.voegToe('leveranciers', { naam: n, organisatie_id: plan.organisatie_id });
    if (!lev) return null;
    let sl = (siteLev || []).find((x) => x.leverancier_id === lev.id);
    if (!sl) sl = await f.voegToe('site_leveranciers', { leverancier_id: lev.id });
    return sl?.id || null;
  };
  const partijKeuze = { lijst: partijen, nieuw: nieuwePartij, zetKleur: (id, kleur) => f.wijzig('site_leveranciers', id, { crew_kleur: kleur }) };
  // Andere kleur: op de partij en op al haar posten (kaart en deellinks tekenen de kleur van de post).
  const zetKleur = async (p, kleur) => {
    setKleurOpen(false);
    if (!(await f.wijzig('site_leveranciers', p.id, { crew_kleur: kleur }))) return;
    for (const it of eigen) if (externVan(it)?.sl === p.id && it.stijl?.kleur !== kleur) f.postWijzig(it.id, { stijl: { kleur } });
  };
  // Deellink per partij met het onderdeel Crew (zoals Constructies voor een leverancier). Bij de eerste keer gemaakt;
  // de link staat daarna ook bij Delen, waar je er andere onderdelen bij kunt zetten.
  const [links, setLinks] = useState(() => new Map());
  const [pdfBezig, setPdfBezig] = useState('');
  useEffect(() => { let weg = false; crewLinks(plan.id).then((m) => { if (!weg) setLinks(m); }, () => {}); return () => { weg = true; }; }, [plan.id]);
  const linkVoor = async (p) => {
    let l = links.get(p.id); if (l) return l;
    try { l = await maakCrewLink(plan.id, p); } catch (e) { f.meld(e.message || String(e)); return null; }
    setLinks((m) => new Map(m).set(p.id, l));
    return l;
  };
  const deellink = async (p, actie) => {
    if (actie === 'open') { const w = window.open('', '_blank'); const l = await linkVoor(p); if (l && w) w.location.href = deelUrl(l); else w?.close(); return; }
    const l = await linkVoor(p); if (!l) return;
    try { await navigator.clipboard.writeText(deelUrl(l)); f.meld(`Deellink voor ${p.naam} gekopieerd.`); } catch { f.meld(deelUrl(l)); }
  };
  const zetUit = async (p) => {
    const l = links.get(p.id); if (!l) return;
    if (!(await bevestig(`De deellink van ${p.naam} werkt dan niet meer. Een nieuwe maak je met "Deellink kopiëren".`, { titel: 'Deellink uitzetten', ok: 'Uitzetten', gevaar: true }))) return;
    const r = await maps().from('deel_links').update({ ingetrokken_op: new Date().toISOString() }).eq('id', l.id);
    if (r.error) { f.meld(foutTekst(r.error)); return; }
    setLinks((m) => { const n = new Map(m); n.delete(p.id); return n; }); f.meld('De deellink staat uit.');
  };
  const pdf = async (p) => {
    if (pdfBezig) return; setPdfBezig('PDF maken');
    try {
      const { crewPdf } = await import('../maps/crewPdf');
      // Extra lagen zoals in de deellink van de partij (gekozen bij Delen), zonder notities.
      const extra = new Set(crewOnderdeel(links.get(p.id), p.id)?.extra_laag_ids || []);
      const extraItems = extra.size ? f.items.filter((i) => extra.has(i.laag_id) && !i.verborgen && i.geometrie && !i.velden?.binnen && !i.velden?.post) : [];
      await crewPdf({ plan, partij: { naam: p.naam, kleur: p.kleur }, event: inst.event_naam || plan.editie_naam, posten: briefingPosten(eigen, f.lagen, p.id),
        items: extraItems, lagen: f.lagen.filter((l) => extra.has(l.id)), elementen: f.elementen || [] }, { dag: gekozenDag || '', voortgang: (x) => setPdfBezig(`PDF maken · ${x}`) });
    } catch (e) { f.meld(`De PDF lukte niet: ${e?.message || e}`); } finally { setPdfBezig(''); }
  };

  // Algemene post: shiften zonder plek op de kaart (bv. Algemeen, Op- en afbouw). Crewdesk maakt er gewone shiften van,
  // zonder kaartpunt; de zone bepaalt de locatie in Crewdesk.
  const nieuwAlgemeen = async (zoneId = null) => {
    const naam = await vraagTekst('Naam, bv. Algemeen of Op- en afbouw', 'Algemeen', { titel: 'Shiften zonder plek op de kaart', ok: 'Maken' });
    if (!naam || !naam.trim()) return;
    const it = await f.postMaak({
      naam: naam.trim(), laag_id: (typeof zoneId === 'string' && zoneId) || zones[0]?.id || null,
      geometrie: { type: 'Point', coordinates: Array.isArray(plan.centrum) ? plan.centrum : [4.4, 50.9] },
      stijl: tabPartij && !tabPartij.onbekend ? { icoon: EXTERN_ICOON, kleur: tabPartij.kleur, label: true } : { icoon: 'f-persoon', label: true },
      velden: { post: { algemeen: true, taak_id: null, taak: null, slots: [], ...(tabPartij && !tabPartij.onbekend ? { extern: { sl: tabPartij.id, rol: rollen[0] || null, stijl_was: { kleur: '#0E7490', icoon: 'f-persoon' } } } : {}) } },
    });
    // Meteen zichtbaar en open: filters weg, rechts het paneel om dagen, uren en aantallen in te vullen.
    if (it) { setIndeling((x) => (x === 'dag' ? 'zone' : x)); setFase('alle'); setDag(''); setZoek(''); setTekort(false); setOpen(it.id); }
  };
  // Nieuwe zone (laag in de map Crew), zoals op de kaart; in Crewdesk wordt het een locatie van het event.
  const nieuweZone = async () => {
    const n = await vraagTekst('Naam van de nieuwe zone', `Zone ${zones.length + 1}`, { titel: 'Nieuwe zone', ok: 'Maken' });
    if (!n || !n.trim()) return;
    const l = await f.laagMaak({ naam: n.trim(), map: CREW_MAP, kleur: CREW_KLEUREN[zones.length % CREW_KLEUREN.length], volgorde: (f.lagen || []).length });
    if (l) { setIndeling('zone'); setFase('alle'); setDag(''); setZoek(''); setTekort(false); }
  };
  const zoneKnop = f.schrijven && <button type="button" className="t-knop" onClick={nieuweZone} title="Een zone (locatie in Crewdesk) voor posten op de kaart of algemene posten">+ Zone</button>;
  const algemeenKnop = f.schrijven && <button type="button" className="t-knop" onClick={() => nieuwAlgemeen()} title="Shiften zonder plek op de kaart, bv. Algemeen of Op- en afbouw">+ Algemene post</button>;

  if (!allePosten.length) {
    return (
      <div className="pf-romp">
        <div className="pf-kaart" style={{ maxWidth: 640 }}>
          <div className="pf-kaartkop"><h2>Nog geen crewposten</h2></div>
          <p className="pf-stil" style={{ margin: 0 }}>Zet crewposten op de kaart in de werkplek Crew: kies een zone, zet een post en vul de tijdvakken in. Ze verschijnen hier per zone en per dag, met de bezetting uit Crewdesk.</p>
          <p className="pf-stil" style={{ margin: 0 }}>Shiften zonder plek op de kaart, zoals Algemeen of Op- en afbouw, maak je hier met een algemene post.</p>
          <div style={{ display: 'flex', gap: 8 }}><a className="t-knop" href={`/maps/${plan.id}`} style={{ textDecoration: 'none' }}>Naar de kaart</a>{algemeenKnop}</div>
        </div>
      </div>
    );
  }

  const kolommen = 3 + dagen.length;
  const seg = (lijst, waarde, zet, label, uit = () => false) => (
    <div className="pf-seg" role="group" aria-label={label}>
      {lijst.map(([k, n]) => <button key={k} type="button" className={waarde === k ? 'aan' : ''} aria-pressed={waarde === k} disabled={uit(k)} onClick={() => zet(k)}>{n}</button>)}
    </div>
  );

  const totPlaatsen = totN;
  return (
    <div className="pf-romp">
      {partijTabs.length > 0 && (
        <div className="pf-crewtabs" role="tablist" aria-label="Wie bemant de posten">
          {[{ id: 'crewdesk', naam: 'Crewdesk', kleur: null }, ...partijTabs].map((p) => {
            const aan = (tabPartij?.id || 'crewdesk') === p.id;
            const n = p.id === 'crewdesk' ? allePosten.filter((it) => !externVan(it)).length : totPartij.get(p.id)?.posten || 0;
            return (
              <button key={p.id} type="button" role="tab" aria-selected={aan} className={aan ? 'aan' : ''} style={aan && p.kleur ? { borderBottomColor: p.kleur } : undefined}
                onClick={() => { setTab(p.id); setOpen(null); setKleurOpen(false); }}>
                {p.kleur && <span aria-hidden className="pf-crewtabkleur" style={{ background: p.kleur }} />}{p.naam}<small>{n}</small>
              </button>
            );
          })}
        </div>
      )}
      {tabPartij && (
        <div className="pf-crewpartij">
          <div className="pf-rij" style={{ gap: 10, alignItems: 'center' }}>
            <button type="button" className="pf-crewkleur" style={{ background: tabPartij.kleur }} disabled={!f.schrijven || tabPartij.onbekend} aria-expanded={kleurOpen} aria-label={`Kleur van ${tabPartij.naam} kiezen`} title="Kleur kiezen" onClick={() => setKleurOpen((v) => !v)} />
            <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
              <b style={{ fontSize: 16 }}>{tabPartij.naam}</b>
              <span className="pf-stil" style={{ fontSize: 12.5 }}>{tabPartij.onbekend ? 'Deze partij staat niet meer bij de leveranciers van de site. Kies op de posten een andere partij.' : `Leverancier van de site · ${totPartij.get(tabPartij.id)?.posten || 0} posten · ${totPartij.get(tabPartij.id)?.plaatsen || 0} plaatsen${totPartij.get(tabPartij.id)?.rollen?.size ? ` · ${[...totPartij.get(tabPartij.id).rollen].join(', ')}` : ''}`}</span>
            </div>
            <span style={{ flex: 1 }} />
            {!tabPartij.onbekend && (
              <>
                {f.schrijven && links.get(tabPartij.id) && <button type="button" className="t-knop stil" onClick={() => zetUit(tabPartij)}>Deellink uitzetten</button>}
                {(f.schrijven || links.get(tabPartij.id)) && <button type="button" className="t-knop" onClick={() => deellink(tabPartij, 'open')}>Deellink openen</button>}
                {(f.schrijven || links.get(tabPartij.id)) && <button type="button" className="t-knop" onClick={() => deellink(tabPartij, 'kopieer')}>Deellink kopiëren</button>}
                <button type="button" className="t-knop hoofd" disabled={!!pdfBezig} onClick={() => pdf(tabPartij)}>{pdfBezig || 'PDF'}</button>
              </>
            )}
          </div>
          {kleurOpen && (
            <div className="pf-rij" role="group" aria-label="Kleur" style={{ gap: 6 }}>
              {EXTERN_KLEUREN.map((k) => <button key={k} type="button" className="pf-crewkleur klein" style={{ background: k, outline: k.toLowerCase() === String(tabPartij.kleur).toLowerCase() ? '2px solid #101828' : undefined }} aria-label={`Kleur ${k}`} onClick={() => zetKleur(tabPartij, k)} />)}
            </div>
          )}
        </div>
      )}
      <div className="pf-crewbalk">
        <div className="pf-rij" style={{ gap: 10 }}>
          {seg(tabPartij ? INDELING_PARTIJ : INDELING, indeling, setIndeling, 'Indeling')}
          <span style={{ flex: 1 }} />
          {!tabPartij && zoneKnop}
          {algemeenKnop}
          <button type="button" className="t-knop" onClick={exporteer}>{tabPartij ? 'CSV' : 'Exporteren'}</button>
          {!tabPartij && inst.event_id && <a className="t-knop hoofd" href={`${CREWDESK_URL}/admin/events/${inst.event_id}/planning`} target="_blank" rel="noreferrer" style={{ textDecoration: 'none' }}>Openen in Crewdesk</a>}
        </div>
        <div className="pf-rij pf-crewfilters" style={{ gap: 10 }}>
        {seg(FASEN, fase, setFase, 'Dagen', (k) => k !== 'alle' && !fasenMet.has(k))}
        {dagKeuzes.length > 0 && (() => {
          const i = dagKeuzes.indexOf(gekozenDag);
          return (
            <span className="pf-crewdagkeuze" role="group" aria-label="Dag">
              <button type="button" className="t-knop" aria-label="Vorige dag" title="Vorige dag" disabled={!gekozenDag || i <= 0} onClick={() => setDag(dagKeuzes[i - 1])}><Icoon naam="chevronlinks" maat={14} /></button>
              <select className="t-veld" value={gekozenDag} onChange={(e) => setDag(e.target.value)} aria-label="Dag">
                <option value="">Alle dagen</option>
                {['opbouw', 'wedstrijd', 'afbouw'].map((fz) => { const l = dagKeuzes.filter((d) => (dagSoort(plan, d) || 'wedstrijd') === fz); return l.length ? <optgroup key={fz} label={fz[0].toUpperCase() + fz.slice(1)}>{l.map((d) => <option key={d} value={d}>{dagLabel(d)}</option>)}</optgroup> : null; })}
              </select>
              <button type="button" className="t-knop" aria-label="Volgende dag" title="Volgende dag" disabled={i >= dagKeuzes.length - 1} onClick={() => setDag(dagKeuzes[i + 1])}><Icoon naam="chevronrechts" maat={14} /></button>
            </span>
          );
        })()}
        {!tabPartij && <button type="button" className={`pf-chip ${tekort ? 'aan' : ''}`} aria-pressed={tekort} onClick={() => setTekort((v) => !v)}>Enkel tekorten</button>}
        <label className="pf-zoek" style={{ flex: '1 1 220px', maxWidth: 380 }}><Icoon naam="zoek" maat={14} /><input value={zoek} onChange={(e) => setZoek(e.target.value)} placeholder={tabPartij ? 'Zoek een post, rol of zone' : 'Zoek een post, taak of zone'} aria-label="Zoeken" style={{ border: 0, outline: 0, font: 'inherit', flex: 1, minWidth: 0, background: 'transparent' }} /></label>
        </div>
      </div>

      {tabPartij ? (
        <div className="pf-raster vier" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))' }}>
          <div className="pf-kaart"><div className="pf-cijfer"><b>{posten.length}</b><span>posten van {tabPartij.naam}</span></div></div>
          <div className="pf-kaart"><div className="pf-cijfer"><b>{alleSlots.length}</b><span>tijdvakken{fase !== 'alle' ? ` · ${FASEN.find((x) => x[0] === fase)[1].toLowerCase()}` : ''}</span></div></div>
          <div className="pf-kaart"><div className="pf-cijfer"><b style={{ color: tabPartij.kleur }}>{totPlaatsen}</b><span>plaatsen te leveren door de partij</span></div></div>
        </div>
      ) : (
      <div className="pf-raster vier" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))' }}>
        <div className="pf-kaart"><div className="pf-cijfer"><b>{posten.length - extern.length}</b><span>posten in {zones.length} {zones.length === 1 ? 'zone' : 'zones'}{extern.length ? ` · ${extern.length} uit Crewdesk` : ''}{totPartij.size ? ` · ${eigen.length - (posten.length - extern.length)} extern` : ''}</span></div></div>
        <div className="pf-kaart"><div className="pf-cijfer"><b>{alleSlots.length}</b><span>tijdvakken, één shift per tijdvak</span></div></div>
        <div className="pf-kaart"><div className="pf-cijfer"><b>{totB}/{totN}</b><span>vrijwilligers ingepland{fase !== 'alle' ? ` · ${FASEN.find((x) => x[0] === fase)[1].toLowerCase()}` : ''}</span></div></div>
        <div className="pf-kaart"><div className="pf-cijfer"><b style={{ color: totN - totB > 0 ? 'var(--t-fout)' : 'var(--t-ok)' }}>{Math.max(0, totN - totB)}</b><span>plaatsen nog open</span></div></div>
        <div className="pf-kaart"><div className="pf-cijfer"><b style={{ color: gewijzigd ? 'var(--t-let-op)' : undefined }}>{verzonden} van {alleSlots.length}</b><span>{gewijzigd ? `verzonden · ${gewijzigd} gewijzigd na verzenden` : 'tijdvakken verzonden naar de vrijwilligers'}</span></div></div>
      </div>
      )}

      {tabPartij ? (
        <div className="pf-stil" style={{ fontSize: 12.5 }}>Deze posten gaan niet naar Crewdesk. De partij ziet haar posten, uren, rollen en instructies via de deellink of de PDF{gekozenDag ? ` (de PDF enkel voor ${dagLabel(gekozenDag)})` : ''}.</div>
      ) : (
      <div className="pf-stil" style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5 }}>
        <span style={{ width: 8, height: 8, borderRadius: 4, background: inst.event_naam ? 'var(--t-ok)' : 'var(--t-rand-2)', flex: 'none' }} />
        {inst.event_naam
          ? <span>Gekoppeld aan Crewdesk: {inst.event_naam}{inst.gesynct_op ? ` · bijgewerkt ${new Date(inst.gesynct_op).toLocaleString('nl-BE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : ''} · namen staan in Crewdesk</span>
          : <span>Nog niet gekoppeld aan Crewdesk. Koppel het plan op de kaartpagina van het event in Crewdesk; dan worden de tijdvakken shifts.</span>}
      </div>
      )}

      {!rijen.length && !(indeling === 'zone' && groepen.length) ? (
        <div className="pf-kaart"><span className="pf-stil">Geen posten {tekort ? 'met een tekort ' : ''}{q ? `voor "${zoek.trim()}" ` : ''}{fase !== 'alle' ? `op de ${FASEN.find((x) => x[0] === fase)[1].toLowerCase()}dagen` : ''}.</span></div>
      ) : indeling === 'dag' ? (
        <PerDag f={f} rijen={rijen} dagen={dagen} open={open} setOpen={setOpen} zones={zones} wijzigPost={wijzigPost} partij={tabPartij} labelVan={labelVan} partijVanIt={partijVanIt} />
      ) : (
        <div className="pf-tabvak pf-crewtabel">
          <table className="pf-tabel" style={{ minWidth: 380 + dagen.length * 170 }}>
            <thead>
              <tr>
                <th className="vast1" style={{ width: 34 }} aria-label="Openklappen" />
                <th className="vast2">Post</th>
                {dagen.map((d) => <th key={d} style={{ minWidth: 150 }}>{dagLabel(d)}{dagSoort(plan, d) && dagSoort(plan, d) !== 'wedstrijd' ? <span className="pf-stil" style={{ fontWeight: 400 }}> · {dagSoort(plan, d)}</span> : null}</th>)}
                <th className="getal">Totaal</th>
              </tr>
            </thead>
            <tbody>
              {groepen.map((g) => {
                const t = g.rijen.reduce((a, r) => ({ b: a.b + r.b, n: a.n + r.n }), { b: 0, n: 0 });
                return (
                  <Fragment key={g.k}>
                    <tr className="groep">
                      <td colSpan={kolommen}>
                        <span className="vastlabel" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                          {g.kleur && <span style={{ width: 10, height: 10, background: g.kleur }} />}
                          <span style={{ color: 'var(--t-tekst)' }}>{g.naam}</span>
                          <span>{g.rijen.length} {g.rijen.length === 1 ? 'post' : 'posten'} · {tabPartij ? <span>{t.n} plaatsen</span> : <span style={{ color: kleurVan(t.b, t.n).tekst }}>{t.b}/{t.n} vrijwilligers</span>}</span>
                        </span>
                      </td>
                    </tr>
                    {!g.rijen.length && (
                      <tr><td colSpan={kolommen}><span className="vastlabel pf-stil" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, paddingLeft: 40 }}>
                        Nog geen posten. Zet er een op de kaart in de werkplek Crew{f.schrijven && g.zoneId ? <>, of <button type="button" className="pf-link" onClick={() => nieuwAlgemeen(g.zoneId)}>maak hier een algemene post</button></> : ''}.
                      </span></td></tr>
                    )}
                    {g.rijen.map((r) => {
                      const isOpen = open === r.it.id;
                      const k = kleurVan(r.b, r.n);
                      return (
                        <Fragment key={r.it.id}>
                          <tr className={isOpen ? 'gekozen' : ''}>
                            <td className="pf-pijlcel vast1">
                              <button type="button" className="pf-pijl" aria-expanded={isOpen} aria-label={`${isOpen ? 'Sluiten' : 'Openen'}: ${r.it.naam || 'post'}`} title="Toon op de luchtfoto en bewerk" onClick={() => setOpen(isOpen ? null : r.it.id)}>
                                <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M4 2l4 4-4 4" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
                              </button>
                            </td>
                            <td className="vast2">
                              <button type="button" className="pf-rijknop" onClick={() => setOpen(isOpen ? null : r.it.id)}>{r.it.naam || 'Post zonder naam'}</button>
                              <small>{isAlgemeen(r.it) && <span className="pf-crewlabel">zonder plek</span>}{labelVan(r.it)}{indeling === 'taak' && r.zone ? ` · ${r.zone.naam}` : ''}</small>
                            </td>
                            {dagen.map((d) => {
                              const op = r.slots.filter((s) => s.dag === d);
                              return <td key={d}>{op.length ? <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>{op.map((s) => <SlotChip key={s.id} it={r.it} s={s} partij={partijVanIt(r.it)} />)}</div> : <span className="pf-stil">–</span>}</td>;
                            })}
                            <td className="getal" style={{ fontWeight: 700, color: tabPartij ? tabPartij.kleur : r.n ? k.tekst : 'var(--t-tekst-2)' }}>{r.n ? (tabPartij ? r.n : `${r.b}/${r.n}`) : '–'}</td>
                          </tr>
                        </Fragment>
                      );
                    })}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {!tabPartij && <div className="pf-rij pf-stil" style={{ fontSize: 12.5, gap: 16 }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><span style={{ width: 12, height: 12, background: '#E7F6EE' }} />volzet</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><span style={{ width: 12, height: 12, background: '#FFF4E0' }} />deels ingepland</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><span style={{ width: 12, height: 12, borderRadius: 3, background: '#FDECEC' }} />nog niemand</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Slotje />verzonden: dag, uren en aantal liggen vast</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><span style={{ width: 12, height: 12, borderRadius: 3, background: '#FFF4E0', boxShadow: 'inset 0 0 0 1.5px #C77700' }} />gewijzigd na verzenden</span>
        <span>(+1) = loopt door tot de volgende dag</span>
      </div>}
      {openIt && <PostPaneel key={openIt.id} f={f} it={openIt} zones={zones} wijzigPost={wijzigPost} partijen={partijKeuze} rollen={rollen} onSluit={() => setOpen(null)} />}
    </div>
  );
}

// Per dag: een blok per dag met de posten die dan een tijdvak hebben.
function PerDag({ f, rijen, dagen, open, setOpen, zones, wijzigPost, partij = null, labelVan, partijVanIt }) { // eslint-disable-line no-unused-vars
  return (
    <div className="pf-tabvak" style={{ maxHeight: 'none' }}>
      <table className="pf-tabel" style={{ minWidth: 760 }}>
        <thead>
          <tr>
            <th style={{ width: 34 }} aria-label="Openklappen" />
            <th>Post</th>
            <th>Zone</th>
            <th>Tijdvakken</th>
            <th className="getal">Bezet</th>
          </tr>
        </thead>
        <tbody>
          {dagen.map((d) => {
            const lijst = rijen.map((r) => ({ ...r, op: r.slots.filter((s) => s.dag === d) })).filter((r) => r.op.length)
              .sort((a, b) => (a.op[0].van || '').localeCompare(b.op[0].van || '') || (a.it.naam || '').localeCompare(b.it.naam || '', 'nl', { numeric: true }));
            const t = lijst.reduce((a, r) => { const x = telSlots(r.it, r.op); return { b: a.b + x.b, n: a.n + x.n }; }, { b: 0, n: 0 });
            return (
              <Fragment key={d}>
                <tr className="groep"><td colSpan={5}><span style={{ color: 'var(--t-tekst)' }}>{dagLabel(d)}</span> · {lijst.length} {lijst.length === 1 ? 'post' : 'posten'} · {partij ? <span>{t.n} plaatsen</span> : <span style={{ color: kleurVan(t.b, t.n).tekst }}>{t.b}/{t.n} vrijwilligers</span>}</td></tr>
                {lijst.map((r) => {
                  const sleutel = `${d}:${r.it.id}`; const isOpen = open === r.it.id;
                  const x = telSlots(r.it, r.op);
                  return (
                    <Fragment key={sleutel}>
                      <tr className={isOpen ? 'gekozen' : ''}>
                        <td className="pf-pijlcel"><button type="button" className="pf-pijl" aria-expanded={isOpen} aria-label={`${isOpen ? 'Sluiten' : 'Openen'}: ${r.it.naam || 'post'}`} onClick={() => setOpen(isOpen ? null : r.it.id)}><svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M4 2l4 4-4 4" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg></button></td>
                        <td><button type="button" className="pf-rijknop" onClick={() => setOpen(isOpen ? null : r.it.id)}>{r.it.naam || 'Post zonder naam'}</button><small>{labelVan(r.it)}</small></td>
                        <td>{isAlgemeen(r.it) && <small style={{ display: 'block' }}>Algemeen, zonder plek</small>}{r.it.extern && <small style={{ display: 'block' }}>Uit Crewdesk{r.it.locatie ? ` · ${r.it.locatie}` : ''}</small>}{r.zone ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><span style={{ width: 10, height: 10, borderRadius: 2, background: r.zone.kleur }} />{r.zone.naam}</span> : <span className="pf-stil">Buiten een zone</span>}</td>
                        <td><div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>{r.op.map((s) => <div key={s.id} style={{ minWidth: 150 }}><SlotChip it={r.it} s={s} partij={partijVanIt(r.it)} /></div>)}</div></td>
                        <td className="getal" style={{ fontWeight: 700, color: partij ? partij.kleur : kleurVan(x.b, x.n).tekst }}>{partij ? x.n : `${x.b}/${x.n}`}</td>
                      </tr>
                    </Fragment>
                  );
                })}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// Open rij: links de luchtfoto met de post (de rest van het plan dun), rechts de post bewerken.
// Rechterpaneel (zoals een taak in de planning): een post bewerken, een algemene post aanvullen of een shift uit Crewdesk bekijken.
function PostPaneel({ f, it, zones, wijzigPost, onSluit, partijen = null, rollen = undefined }) {
  const schrijven = f.schrijven && !it.vergrendeld && !it.extern;
  const ev = crewInst(f.plan).event_id;
  const wis = async () => {
    const bezet = Object.values(it.velden?.crewdesk?.slots || {}).reduce((t, x) => t + (Number(x?.bezet) || 0), 0);
    if (externVan(it) ? !(await bevestig(`${it.naam || 'Deze post'} verwijderen?`, { titel: 'Algemene post verwijderen', ok: 'Verwijderen', gevaar: true })) : !(await bevestig(`${it.naam || 'Deze post'} verwijderen?${bezet ? ` Er staan ${bezet} vrijwilligers op ingepland: Crewdesk behoudt die shiften en zet er een vlag op.` : ' De shiften in Crewdesk verdwijnen mee.'}`, { titel: 'Algemene post verwijderen', ok: 'Verwijderen', gevaar: true }))) return;
    if (await f.postWis(it.id)) onSluit();
  };
  const sub = it.extern ? `Uit Crewdesk${it.locatie ? ` · ${it.locatie}` : ''}` : isAlgemeen(it) ? 'Algemene post · zonder plek op de kaart' : 'Post op de kaart';
  const voet = (
    <>
      {schrijven && isAlgemeen(it) && <button type="button" className="t-knop" style={{ color: '#B42318' }} onClick={wis}>Verwijderen</button>}
      {it.extern && ev && <a className="t-knop" href={`${CREWDESK_URL}/admin/events/${ev}/planning`} target="_blank" rel="noreferrer" style={{ textDecoration: 'none' }}>Openen in Crewdesk</a>}
      <span style={{ flex: 1 }} />
      <button type="button" className="t-knop hoofd" onClick={onSluit}>Klaar</button>
    </>
  );
  return (
    <Paneel naast titel={it.naam || 'Post zonder naam'} sub={sub} onSluit={onSluit} voet={voet}>
      {it.extern ? <ExternInhoud f={f} it={it} /> : (
        <div className="pf-crewpaneel">
          {isAlgemeen(it)
            ? <p className="pf-stil" style={{ margin: 0 }}>{externVan(it) ? 'Post zonder plek op de kaart. Vul hieronder de dagen, uren en aantallen in: ze komen in de deellink en de PDF van de partij.' : 'Shiften zonder plek op de kaart. Vul hieronder de dagen, uren en aantallen in: Crewdesk maakt er gewone shiften van op de locatie van de zone.'}</p>
            : (
              <div className="pf-crewpaneel-kaart">
                <div className="pf-crewpaneel-luchtfoto"><RijKaart plan={f.plan} items={f.items} lagen={f.lagen} elementen={f.elementen} ids={[it.id]} zonderLijst /></div>
                <a className="t-knop klein" href={`/maps/${f.plan.id}?item=${it.id}`} style={{ textDecoration: 'none', alignSelf: 'flex-start' }}>Verplaatsen op de kaart</a>
              </div>
            )}
          <div className="pf-crewpaneel-detail">
            <CrewDetail plan={f.plan} item={it} schrijven={schrijven} zones={zones} scrollNaar={false} partijen={partijen} rollen={rollen}
              onWijzigItem={(id, patch) => wijzigPost(id, isAlgemeen(it) && patch.velden?.post ? { ...patch, velden: { ...patch.velden, post: { ...patch.velden.post, algemeen: true } } } : patch)} />
          </div>
        </div>
      )}
    </Paneel>
  );
}

const VOORAAN = { algemeen: 0, crewdesk: 1 };

// Shiften uit Crewdesk zonder post in Toolen (geen algemene post, geen kaartpost): per naam en locatie één rij.
export function externeRijen(inst, eigen) {
  const lijst = Array.isArray(inst?.shiften) ? inst.shiften : [];
  if (!lijst.length) return [];
  const inPost = new Set(eigen.flatMap((it) => Object.values(it.velden?.crewdesk?.slots || {}).map((x) => x?.shift_id)).filter(Boolean));
  const taakNaam = new Map((inst.taken || []).map((t) => [t.id, t.naam]));
  const per = new Map();
  for (const sh of lijst) {
    if (!sh || sh.post || inPost.has(sh.id) || !sh.dag) continue;
    const naam = sh.naam || taakNaam.get(sh.taak_id) || 'Shift';
    const k = `${naam}|${sh.locatie || ''}`;
    if (!per.has(k)) per.set(k, { id: `cd:${k}`, naam, extern: true, locatie: sh.locatie || null, laag_id: null, velden: { post: { taak: taakNaam.get(sh.taak_id) || null, slots: [] }, crewdesk: { slots: {} } } });
    const it = per.get(k);
    it.velden.post.slots.push({ id: sh.id, dag: sh.dag, van: sh.van, tot: sh.tot, aantal: Number(sh.nodig) || 0 });
    it.velden.crewdesk.slots[sh.id] = { shift_id: sh.id, bezet: Number(sh.bezet) || 0, nodig: Number(sh.nodig) || 0, namen: Array.isArray(sh.mensen) ? sh.mensen : [] };
  }
  return [...per.values()].sort((a, b) => a.naam.localeCompare(b.naam, 'nl', { numeric: true }));
}

// Shiften uit Crewdesk: enkel bekijken, aanpassen gebeurt in Crewdesk.
function ExternInhoud({ f, it }) {
  const ev = crewInst(f.plan).event_id;
  const slots = [...it.velden.post.slots].sort((a, b) => `${a.dag}${a.van}`.localeCompare(`${b.dag}${b.van}`));
  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      <p className="pf-stil" style={{ margin: '0 0 8px' }}>Gemaakt in Crewdesk: aanpassen gebeurt daar.</p>
      {slots.map((s) => {
        const st = it.velden.crewdesk.slots[s.id];
        const namen = (st?.namen || []).filter((x) => x.s !== 'geweigerd');
        return (
          <div key={s.id} style={{ display: 'flex', flexDirection: 'column', gap: 3, padding: '9px 0', borderTop: '1px solid var(--t-rand)' }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
              <b style={{ fontWeight: 600 }}>{dagLabel(s.dag)}</b>
              <span style={{ fontVariantNumeric: 'tabular-nums' }}>{uren(s)} · {st?.bezet || 0}/{s.aantal}</span>
              <span style={{ flex: 1 }} />
              {ev && <a className="pf-link" href={`${CREWDESK_URL}/admin/events/${ev}/shifts/${s.id}`} target="_blank" rel="noreferrer">Openen</a>}
            </div>
            <span className="pf-stil">{namen.length ? namen.map((x) => (x.s === 'groep' ? `${x.n} (${x.aantal})` : x.n)).join(', ') : 'Nog niemand ingepland'}</span>
          </div>
        );
      })}
    </div>
  );
}
