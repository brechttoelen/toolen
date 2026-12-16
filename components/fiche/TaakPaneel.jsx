'use client';

// Een taak openen: titel, soort, wie, dagen (reeks en losse dagen, elk met uur, status en uitvoerder),
// afbraak, levering waar ze bij hoort, en waar op de kaart (item, groep, laag, laaggroep).
import { contactFirmas } from './TabContacten';
import { VoorbereidingBlokken, deadlineVan } from './Voorbereiding';
import { leveringUitTaak } from './itemPlanning';
import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Paneel, Bewaarveld, Bewaartekst, StatusKeuze, STATUS_TAAK, Kiezer, Keuze, DagKiezer, SoortIcoon } from './gedeeld';
import { dagLijst, dagNaam, canoniek, sleutel, uurKort, leesUur, wedstrijd, volgorde } from './dagen';
import { opId, soortKleur, soortInst, soortSorteer } from './data';
import { momentNaam, aantalTekst } from './bestelling';
import { machineSoorten, toewijzingen, vrijVoorTaak, soortSleutel, machineLabels } from './machines';
import RijKaart from './RijKaart';
import { Icoon } from '../maps/iconen';
import { bevestig } from '../maps/dialoog';
import { teamVan, wieVan, teamNaam, getypteNamen, onthoudNaam, uitvoerdersVan } from './team';
import { locaties as locatiesVan, plekIndex, plekNaam } from './locaties';
import { gekoppeld, zichtbareShiften, isoVan, crewVanDag } from './crewPlanning';
import { CrewMetWie } from './CrewPlanning';

export default function TaakPaneel({ f, taakId, onSluit, naast = false, vorige = null, volgende = null, instelOpen = false, nieuw = false, onLevering = null }) {
  const t = (f.d.taken || []).find((x) => x.id === taakId);
  const [wordtLev, setWordtLev] = useState(null); // soort Levering of Ophaling gekozen: wordt een echte levering
  const [levKeuzeId, setLevKeuzeId] = useState(null);
  const [extra, setExtra] = useState(null);   // 'dag' of 'reeks': het datumveld onder de knoppen
  const [extraDag, setExtraDag] = useState(null); // gekozen datum, nog niet bevestigd
  // De kaart naast de planning (iframe): aanduiden zonder de planning te verlaten. kaartOpen = de taak waarmee de
  // kaart geladen werd; wie daarna naar een andere taak bladert, stuurt de kaart een bericht in plaats van te herladen.
  const [kaartOpen, setKaartOpen] = useState(null);
  const [instel, setInstel] = useState(instelOpen); const instelRef = useRef(null); // Instellen: dicht tot je de vaste knop onderaan gebruikt
  const [hernoem, setHernoem] = useState(null); // { id: koppeling, naam }: een gekoppeld item een naam geven
  const kaartRef = useRef(null);
  const ververs = f.ververs;
  useEffect(() => {
    if (!kaartOpen) return undefined;
    const op = (e) => {
      if (e.origin !== window.location.origin || e.data?.bron !== 'toolen-kaart') return;
      if (e.data.soort === 'gekoppeld' && e.data.taak) ververs('taak_koppelingen', 'taak_id', e.data.taak);
      if (e.data.soort === 'hallo') stuurGloed();
      if (e.data.soort === 'klaar') setKaartOpen(null);
    };
    window.addEventListener('message', op); return () => window.removeEventListener('message', op);
  }, [kaartOpen, ververs]);
  // De kaart ernaast krijgt van hier welke items aan deze taak hangen (gele gloed): meteen bij elke wijziging in het
  // paneel (kruisje, zoekveld) en wanneer de kaart erom vraagt ('hallo'), zonder zelf opnieuw op te halen.
  const kopNu = (f.d.taak_koppelingen || []).filter((k) => k.taak_id === taakId);
  const gloedIds = [...new Set(kopNu.flatMap((k) => (k.item_id ? [k.item_id] : k.laag_id ? f.items.filter((i) => i.laag_id === k.laag_id).map((i) => i.id) : k.soort === 'groep' && k.groep_id ? f.items.filter((i) => i.groep_id === k.groep_id).map((i) => i.id) : [])))];
  const gloedRef = useRef(gloedIds); gloedRef.current = gloedIds;
  const gloedSleutel = gloedIds.join();
  const stuurGloed = () => kaartRef.current?.contentWindow?.postMessage({ bron: 'toolen-fiche', soort: 'gloed', ids: gloedRef.current }, window.location.origin);
  useEffect(() => { if (kaartOpen) stuurGloed(); }, [gloedSleutel, kaartOpen]); // eslint-disable-line react-hooks/exhaustive-deps
  // Klikken op een koppeling zoomt de kaart in (nog eens klikken = terug); verdwijnt de koppeling, dan gaat de kaart terug.
  const [zweefPil, setZweefPil] = useState(null);
  const kopIds = kopNu.map((k) => k.id).join();
  useEffect(() => { if (zweefPil && !zweefPil.ids.some((x) => gloedRef.current.includes(x))) setZweefPil(null); }, [kopIds, zweefPil]);
  useEffect(() => { if (kaartOpen) kaartRef.current?.contentWindow?.postMessage({ bron: 'toolen-fiche', soort: 'toon', ids: zweefPil?.ids || null, label: zweefPil?.label }, window.location.origin); }, [zweefPil?.id, kaartOpen]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (kaartOpen && taakId && taakId !== kaartOpen) kaartRef.current?.contentWindow?.postMessage({ bron: 'toolen-fiche', soort: 'taak', id: taakId }, window.location.origin); }, [taakId, kaartOpen]);
  const dagen = (f.d.taak_dagen || []).filter((d) => d.taak_id === taakId).sort((a, b) => (a.anker === b.anker ? a.dag - b.dag : a.anker === 'start' ? -1 : 1));
  const kop = (f.d.taak_koppelingen || []).filter((k) => k.taak_id === taakId);
  if (!t) return null;
  const s = f.schrijven;
  const w = (patch) => f.wijzig('taken', t.id, patch);
  const persMap = new Map((f.d.personen || []).map((p) => [p.id, p]));
  // Soort Levering of Ophaling: geen taak, maar een levering van een leverancier (zelfde regel als vanuit de kaart of de bestelling).
  const kiesSoort = (v) => {
    const k = String(v || '').trim().toLowerCase();
    if ((k === 'levering' || k === 'ophaling') && onLevering) { setWordtLev(k); setLevKeuzeId(t.wie_leverancier_id || null); return; }
    setWordtLev(null); w({ soort: v });
  };
  const maakLevering = async () => {
    if (!levKeuzeId || !wordtLev) return;
    let sl = (f.d.site_leveranciers || []).find((r) => r.leverancier_id === levKeuzeId);
    if (!sl) sl = await f.voegToe('site_leveranciers', { leverancier_id: levKeuzeId });
    if (!sl) return;
    const d0 = dagen[0];
    const titel = String(t.titel || '').trim();
    // Hing er al een levering van die soort mee aan deze taak (samengevoegd)? Dan wordt dat de levering: geen tweede regel.
    const al = (f.d.leveringen || []).find((x) => x.taak_id === t.id && x.soort === wordtLev);
    if (al) {
      await f.wijzig('leveringen', al.id, { taak_id: null, ...(titel && !/^nieuwe taak$/i.test(titel) ? { naam: titel } : {}), item_ids: [...new Set([...(al.item_ids || []), ...gloedIds])],
        ...(d0 ? { anker: d0.anker, dag: d0.dag, uur_van: d0.uur_van || al.uur_van || null } : {}), ...(t.waar_tekst && !al.wat ? { wat: t.waar_tekst } : {}) });
      const kIds0 = (f.d.taak_koppelingen || []).filter((k) => k.taak_id === t.id).map((k) => k.id);
      if (kIds0.length) await f.wis('taak_koppelingen', kIds0);
      if (dagen.length) await f.wis('taak_dagen', dagen.map((d) => d.id));
      await f.wis('taken', t.id);
      onLevering(al.id); return;
    }
    const l = await f.voegToe('leveringen', { site_leverancier_id: sl.id, soort: wordtLev, anker: d0?.anker || (wordtLev === 'ophaling' ? 'einde' : 'start'), dag: d0?.dag ?? (wordtLev === 'ophaling' ? 2 : -2),
      uur_van: d0?.uur_van || null, dagen: 1, vrije_dag: false, naam: titel && !/^nieuwe taak$/i.test(titel) ? titel : null, wat: t.info || t.waar_tekst || null, item_ids: gloedIds });
    if (!l) return;
    const dIds = dagen.map((d) => d.id); const kIds = (f.d.taak_koppelingen || []).filter((k) => k.taak_id === t.id).map((k) => k.id);
    if (kIds.length) await f.wis('taak_koppelingen', kIds);
    if (dIds.length) await f.wis('taak_dagen', dIds);
    await f.wis('taken', t.id);
    onLevering(l.id);
  };
  const zetTeam = (lijst) => w({ team: lijst });
  const itemMap = opId(f.items); const laagMap = opId(f.lagen);
  const slLevNaam = new Map((f.d.site_leveranciers || []).map((x) => [x.id, (f.d.leveranciers || []).find((y) => y.id === x.leverancier_id)?.naam])); const elMap = opId(f.elementen || []);
  const personen = [...(f.d.personen || [])].sort((a, b) => a.naam.localeCompare(b.naam));
  const team = (f.d.site_rollen || []).map((r) => personen.find((p) => p.id === r.persoon_id)).filter(Boolean);
  const andere = personen.filter((p) => !team.includes(p));
  // Soorten: wat al in deze planning gebruikt wordt, plus de soorten met een ingestelde kleur.
  const soortNamen = new Map();
  for (const x of f.d.taken || []) { const n = String(x.soort || '').trim(); if (n && !soortNamen.has(n.toLowerCase())) soortNamen.set(n.toLowerCase(), n); }
  for (const k of Object.keys(f.event?.soortkleuren || f.plan?.instellingen?.soortkleuren || {})) if (k && !soortNamen.has(k)) soortNamen.set(k, k.charAt(0).toUpperCase() + k.slice(1));
  const soortOpties = soortSorteer(f, [...soortNamen.values()]).map((n) => ({ id: n, naam: n }));
  // Team van de site eerst, dan collega's (met een account of zonder leverancier), dan contacten van leveranciers.
  const levNaam = new Map((f.d.leveranciers || []).map((l) => [l.id, l.naam]));
  // Eerst de contactenlijst van de site (ons team, dan de contacten van de firma's erin), daarna de rest.
  const inLijst = contactFirmas(f); const eigenFirma = (lid) => !lid || (f.d.leveranciers || []).find((l) => l.id === lid)?.soort === 'eigen';
  const persOpties = [...team.map((p) => ({ id: p.id, naam: p.naam, sub: p.functie || '', groep: 'Contacten · ons team' })),
    ...andere.filter((p) => !eigenFirma(p.leverancier_id) && inLijst.has(p.leverancier_id)).map((p) => ({ id: p.id, naam: p.naam, sub: levNaam.get(p.leverancier_id) || '', groep: 'Contacten · firma\'s' })),
    ...andere.filter((p) => eigenFirma(p.leverancier_id)).map((p) => ({ id: p.id, naam: p.naam, sub: p.functie || '', groep: "Andere collega's (niet in de contacten)" })),
    ...andere.filter((p) => !eigenFirma(p.leverancier_id) && !inLijst.has(p.leverancier_id)).map((p) => ({ id: p.id, naam: p.naam, sub: levNaam.get(p.leverancier_id) || '', groep: 'Andere contacten (niet in de lijst)' }))];
  const opSite = new Set((f.d.site_leveranciers || []).map((sl) => sl.leverancier_id));
  const levOpties = [...f.d.leveranciers].filter((l) => l.actief !== false || opSite.has(l.id)).sort((a, b) => (opSite.has(b.id) - opSite.has(a.id)) || a.naam.localeCompare(b.naam)).map((l) => ({ id: l.id, naam: l.naam, groep: opSite.has(l.id) ? 'Leveranciers van deze site' : 'Andere leveranciers' }));
  const slMap = opId(f.d.site_leveranciers); const levMap = opId(f.d.leveranciers);
  const leveringen = (f.d.leveringen || []).map((l) => ({ id: l.id, naam: `${momentNaam(l)} ${levMap.get(slMap.get(l.site_leverancier_id)?.leverancier_id)?.naam || ''} · ${dagNaam(f.plan, l.anker, l.dag)}${l.wat ? ` · ${l.wat}` : ''}` }));

  const k = (x) => { const c = canoniek(f.plan, x.anker, x.dag); return sleutel(c.anker, c.dag); };
  const zetDag = (d, x) => f.wijzig('taak_dagen', d.id, canoniek(f.plan, x.anker, x.dag));
  const voegDagToe = async (x) => {
    if (dagen.some((d) => k(d) === k(x))) return f.meld('Die dag staat er al bij');
    const eerste = dagen[0];
    await f.voegToe('taak_dagen', { taak_id: t.id, ...canoniek(f.plan, x.anker, x.dag), uur_van: eerste?.uur_van || null, uur_tot: eerste?.uur_tot || null, uitvoerder_persoon_id: eerste?.uitvoerder_persoon_id || null });
  };
  // Reeks: elke dag van de eerste dag tot en met de gekozen dag.
  const reeks = async (tot) => {
    if (!tot || !dagen.length) return;
    const start = dagen[0];
    if (volgorde(f.plan, tot, start) <= 0) return f.meld('Kies een dag na de eerste dag');
    const bestaand = new Set(dagen.map(k));
    const tussen = wedstrijd(f.plan)
      ? dagLijst(f.plan, [start, tot]).filter((x) => volgorde(f.plan, x, start) > 0 && volgorde(f.plan, x, tot) <= 0)
      : Array.from({ length: Math.max(0, tot.dag - start.dag) }, (_, n) => ({ anker: 'start', dag: start.dag + n + 1 }));
    const nieuw = tussen.filter((x) => !bestaand.has(k(x))).map((x) => ({ taak_id: t.id, anker: x.anker, dag: x.dag, uur_van: start.uur_van, uur_tot: start.uur_tot, uitvoerder_persoon_id: start.uitvoerder_persoon_id }));
    if (nieuw.length) await f.voegToe('taak_dagen', nieuw);
  };
  const afbraak = (f.d.taken || []).find((x) => x.ouder_id === t.id && x.relatie === 'afbraak');
  const maakAfbraak = async () => {
    const titel = `Afbraak ${t.titel.replace(/^(opbouw|bouw|plaatsen|plaatsing|levering)\s*/i, '')}`;
    const n = await f.voegToe('taken', { titel, soort: t.soort, ouder_id: t.id, relatie: 'afbraak', wie_persoon_id: t.wie_persoon_id, wie_leverancier_id: t.wie_leverancier_id, wie_tekst: t.wie_tekst, waar_tekst: t.waar_tekst });
    if (!n) return;
    await f.voegToe('taak_dagen', { taak_id: n.id, anker: 'einde', dag: 1, uitvoerder_persoon_id: dagen[0]?.uitvoerder_persoon_id || null });
    if (kop.length) await f.voegToe('taak_koppelingen', kop.map(({ soort, item_id, groep_id, laag_id, laaggroep, label: lb }) => ({ taak_id: n.id, soort, item_id, groep_id, laag_id, laaggroep, label: lb })));
    f.meld('Afbraak toegevoegd op de dag na de wedstrijd, zelfde plek en uitvoerder');
  };
  const ouder = t.ouder_id && (f.d.taken || []).find((x) => x.id === t.ouder_id);

  // Koppelen met de kaart
  const groepen = [...new Set(f.items.map((i) => i.groep_id).filter(Boolean))];
  const laaggroepen = [...new Set(f.lagen.map((l) => l.map).filter(Boolean))];
  const koppel = (rij) => f.voegToe('taak_koppelingen', { taak_id: t.id, ...rij });
  // Plaatsen die al in de planning gebruikt zijn (vrije tekst), om opnieuw te kiezen; een nieuwe typ je en bevestig je met Tab of Enter.
  // Locaties uit de fiche (en hun ruimtes) eerst: een taak op een locatie staat ook in de tab Locaties.
  const locs = locatiesVan(f.plan, f.items);
  const plekIdx = plekIndex(locs);
  const plekOpties = locs.flatMap((l) => [{ id: `plek:${l.key}`, naam: l.naam, sub: l.soort || '', groep: 'Locatie' }, ...l.ruimtes.map((r) => ({ id: `plek:${r.key}`, naam: `${l.naam} – ${r.naam}`, groep: 'Locatie' }))]);
  const plekNamen = new Set(plekOpties.map((o) => o.naam.toLowerCase()));
  const plaatsen = [...new Set((f.d.taken || []).map((x) => (x.waar_tekst || '').trim()).filter(Boolean))].filter((n) => !plekNamen.has(n.toLowerCase())).sort((a, b) => a.localeCompare(b, 'nl'));
  const waarOpties = [
    ...plekOpties,
    ...plaatsen.map((n) => ({ id: `plaats:${n}`, naam: n, groep: 'Plaats' })),
    ...f.lagen.map((l) => ({ id: `laag:${l.id}`, naam: l.naam, groep: 'Hele laag' })),
    ...laaggroepen.map((g) => ({ id: `map:${g}`, naam: g, groep: 'Laaggroep' })),
    ...groepen.map((g) => { const n = f.items.filter((i) => i.groep_id === g); return { id: `groep:${g}`, naam: `${n[0]?.naam || 'Groep'} (${n.length} items)`, groep: 'Groep op de kaart' }; }),
    ...f.items.filter((i) => i.naam && !kop.some((x) => x.item_id === i.id)).map((i) => ({ id: `item:${i.id}`, naam: i.naam, sub: laagMap.get(i.laag_id)?.naam || (i.vast ? 'Vast item van de locatie' : ''), groep: 'Item op de kaart' })),
  ];
  // Extra locaties naast de eerste (taken.locaties): de taak staat dan bij elk van die locaties.
  const extraLocs = (Array.isArray(t.locaties) ? t.locaties : []).filter((k) => k !== t.locatie && plekIdx.opKey.has(k));
  const locTekst = (eerste, meer) => [eerste, ...meer].map((k) => plekNaam(plekIdx.opKey.get(k))).filter(Boolean).join(', ');
  const zetExtra = (meer) => w({ locaties: meer, waar_tekst: locTekst(t.locatie, meer) || null });
  const kiesWaar = (id) => {
    if (id && String(id).startsWith('plek:')) { const k = String(id).slice(5); const meer = extraLocs.filter((x) => x !== k); w({ locatie: k, locaties: meer, waar_tekst: locTekst(k, meer) || null }); return; }
    if (id && String(id).startsWith('plaats:')) { w({ waar_tekst: String(id).slice(7), locatie: null, locaties: [] }); return; }
    if (!id) return;
    const [soort, ...rest] = id.split(':'); const v = rest.join(':');
    if (soort === 'laag') koppel({ soort: 'laag', laag_id: v, label: laagMap.get(v)?.naam });
    else if (soort === 'map') koppel({ soort: 'laaggroep', laaggroep: v, label: v });
    else if (soort === 'groep') { const n = f.items.filter((i) => i.groep_id === v); koppel({ soort: 'groep', groep_id: v, label: `${n[0]?.naam || 'groep'} (${n.length})` }); }
    else if (soort === 'item') koppel({ soort: 'item', item_id: v, label: itemMap.get(v)?.naam });
  };

  // De items achter de koppelingen, voor de luchtfoto.
  const kaartIds = [...new Set(kop.flatMap((k) => (k.item_id ? [k.item_id] : k.laag_id ? f.items.filter((i) => i.laag_id === k.laag_id).map((i) => i.id) : k.soort === 'groep' && k.groep_id ? f.items.filter((i) => i.groep_id === k.groep_id).map((i) => i.id) : k.laaggroep ? f.items.filter((i) => laagMap.get(i.laag_id)?.map === k.laaggroep).map((i) => i.id) : [])))];
  const verwijder = async () => {
    if (!(await bevestig(`Taak "${t.titel}" verwijderen, met al haar dagen?`, { ok: 'Verwijderen', gevaar: true }))) return;
    await f.wis('taken', t.id); onSluit();
  };

  return (
    <Paneel naast={naast} knoppen={(vorige || volgende) && <><button className="pf-sluit" onClick={vorige || undefined} disabled={!vorige} aria-label="Vorige taak"><Icoon naam="chevronlinks" maat={14} /></button><button className="pf-sluit" onClick={volgende || undefined} disabled={!volgende} aria-label="Volgende taak"><Icoon naam="chevronrechts" maat={14} /></button></>} titel={t.titel} sub={<span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>{soortKleur(f, t.soort) && !soortInst(f, t.soort).icoon && <i style={{ width: 9, height: 9, borderRadius: 2, background: soortKleur(f, t.soort) }} />}<SoortIcoon naam={soortInst(f, t.soort).icoon} kleur={soortKleur(f, t.soort) || undefined} maat={14} />{[t.soort, t.relatie === 'afbraak' ? 'Afbraak' : null].filter(Boolean).join(' · ') || 'Taak'}</span>} onSluit={onSluit}
      voet={<>{s && <button className="t-knop gevaar" onClick={verwijder}>Verwijderen</button>}<span style={{ flex: 1 }} /><button className="t-knop hoofd" onClick={onSluit}>Klaar</button></>}>
      {/* Overzicht: wat, wanneer, wie en waar in één oogopslag; aanpassen gebeurt onder Instellen. */}
      {!nieuw && !t.voorbereiding && <>
      <dl className="pf-overz">
        <div><dt>Wat</dt><dd><b>{t.titel}</b>{t.soort && <span className="sub">{t.soort}{t.relatie === 'afbraak' ? ' · afbraak' : ''}</span>}</dd></div>
        {t.info && !t.voorbereiding && <div><dt>Info</dt><dd><span className="pf-infotekst">{t.info}</span></dd></div>}
        <div><dt>Wanneer</dt><dd>{t.voorbereiding
          ? (t.deadline_anker ? <span>Deadline {dagNaam(f.plan, t.deadline_anker, t.deadline_dag || 0)}{(() => { const o = deadlineVan(f, t)?.over; return o == null || t.status === 'klaar' ? null : <span className={`sub ${o < 0 ? 'let' : ''}`}>{o === 0 ? 'vandaag' : o > 0 ? `over ${o} ${o === 1 ? 'dag' : 'dagen'}` : `${-o} ${o === -1 ? 'dag' : 'dagen'} te laat`}</span>; })()}</span> : <span className="leeg">Geen deadline</span>)
          : t.periode && dagen[0] ? <span className="dag"><b>{dagNaam(f.plan, dagen[0].anker, dagen[0].dag)}</b>{dagen[0].uur_van && <span>{uurKort(dagen[0].uur_van)}</span>}<span>t/m</span><b>{dagNaam(f.plan, t.periode.tot_anker, t.periode.tot_dag)}</b>{t.periode.tot_uur && <span>{uurKort(t.periode.tot_uur)}</span>}</span>
          : dagen.length ? dagen.map((d) => <span key={d.id} className="dag"><b>{dagNaam(f.plan, d.anker, d.dag)}</b>{(d.uur_van || d.uur_tot) && <span>{[uurKort(d.uur_van), uurKort(d.uur_tot)].filter(Boolean).join(' – ')}</span>}<i className={`st ${d.status}`}>{{ open: 'Open', bevestigd: 'Bevestigd', klaar: 'Klaar' }[d.status] || d.status}</i></span>) : <span className="leeg">Nog geen dag</span>}</dd></div>
        <div><dt>Wie</dt><dd>{(() => { const wv = wieVan(t, persMap); const uit = uitvoerdersVan(t, opId(f.d.leveranciers || [])).join(', '); return wv.ver.length || wv.mee.length || uit ? <>{wv.ver.length > 0 && <span><b>{wv.ver.join(', ')}</b><span className="sub">verantwoordelijk</span></span>}{wv.mee.length > 0 && <span><b>{wv.mee.join(', ')}</b><span className="sub">helpt mee</span></span>}{uit && <span><b>{uit}</b><span className="sub">uitvoerder</span></span>}{wv.aantal > 1 && <span className="sub">{wv.aantal} personen</span>}</> : <span className="leeg let">Niemand</span>; })()}</dd></div>
        {(!t.voorbereiding || t.waar_tekst || gloedIds.length > 0) && <div><dt>Waar</dt><dd>{t.waar_tekst || gloedIds.length ? <>{t.waar_tekst && <b>{t.waar_tekst}</b>}{gloedIds.length > 0 && <span className="sub">{gloedIds.length} {gloedIds.length === 1 ? 'item' : 'items'} op de kaart</span>}</> : <span className="leeg">Geen plaats</span>}</dd></div>}
        {machineLabels(f).taak.get(t.id) && <div><dt>Machines</dt><dd><span>{String(machineLabels(f).taak.get(t.id)).replace(/^Machines:\s*/i, '')}</span></dd></div>}
      </dl>
      </>}
      {(!t.voorbereiding || kop.length > 0) && <div className="pf-blok"><b>Op de kaart</b>
        {kaartIds.length > 0 && !kaartOpen && <RijKaart plan={f.plan} items={f.items} lagen={f.lagen} elementen={f.elementen} ids={kaartIds} eigen zonderLijst focus={zweefPil?.ids || null} />}
        {kop.length > 0 && (() => {
          // Eén lijst: gelijke items samen op één regel met hun aantal. Klikken zoomt in (kaart ernaast of de minikaart).
          const groepen = new Map();
          for (const k of kop) {
            const it = k.item_id ? itemMap.get(k.item_id) : null;
            const ids = it ? [it.id] : k.laag_id ? f.items.filter((i) => i.laag_id === k.laag_id).map((i) => i.id) : k.soort === 'groep' && k.groep_id ? f.items.filter((i) => i.groep_id === k.groep_id).map((i) => i.id) : [];
            const naam = (it && (it.naam || elMap.get(it.element_id)?.naam || 'Zonder naam')) || (k.laag_id && `Laag ${laagMap.get(k.laag_id)?.naam || ''}`) || (k.laaggroep && `Laaggroep ${k.laaggroep}`) || (k.soort === 'groep' && `Groep ${k.label || ''}`) || null;
            const sleutel = it ? `i|${naam}` : `k|${k.id}`;
            const g = groepen.get(sleutel) || { id: sleutel, naam, kops: [], ids: [], it, verloren: !naam, label: k.label };
            g.kops.push(k.id); g.ids.push(...ids); groepen.set(sleutel, g);
          }
          return <div className="pf-waarlijst">{[...groepen.values()].map((g) => {
            const een = g.kops.length === 1 && g.it;
            if (een && hernoem?.id === g.kops[0]) return <div key={g.id} className="rij bewerk"><input autoFocus value={hernoem.naam} placeholder={elMap.get(g.it.element_id)?.naam || 'Naam'} aria-label="Naam van het item" onChange={(e) => setHernoem({ id: g.kops[0], naam: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { e.stopPropagation(); setHernoem(null); } }} onBlur={() => { const n = (hernoem?.naam || '').trim(); setHernoem(null); if (hernoem && n !== (g.it.naam || '')) { f.itemWijzig(g.it.id, { naam: n || null }); if (n) f.wijzig('taak_koppelingen', g.kops[0], { label: n }); } }} /></div>;
            return (
              <div key={g.id} className={`rij ${g.verloren ? 'let' : ''} ${zweefPil?.id === g.id ? 'aan' : ''}`}>
                <button className="naam" disabled={!g.ids.length} title={g.ids.length ? 'Tonen op de kaart' : undefined} onClick={() => setZweefPil((z) => (z?.id === g.id ? null : { id: g.id, ids: g.ids, label: g.naam }))}>{g.kops.length > 1 && <b>{g.kops.length} ×</b>}<span>{g.naam || `${g.label || 'Koppeling'} · niet meer op de kaart`}</span></button>
                {s && een && <button className="ik" onClick={() => setHernoem({ id: g.kops[0], naam: g.it.naam || '' })} aria-label="Naam geven" title="Naam geven of wijzigen"><Icoon naam="tekenen" maat={14} /></button>}
                {s && <button className="ik" onClick={() => f.wis('taak_koppelingen', g.kops)} aria-label="Loskoppelen" title={g.kops.length > 1 ? `Alle ${g.kops.length} loskoppelen` : 'Loskoppelen'}><Icoon naam="sluit" maat={14} /></button>}
              </div>
            );
          })}</div>;
        })()}
        
        {kaartOpen && typeof document !== 'undefined' && createPortal(
          <div className={`pf-kaartnaast ${naast ? 'naast' : ''}`}>
            <div className="pf-kaartnaastkop"><b>Items aanduiden</b><span>voor {t.titel}</span><span style={{ flex: 1 }} /><a className="t-knop klein" href={`/maps/${f.plan.id}?taak=${t.id}`} title="De kaart op het volledige scherm openen (je verlaat de planning)">Volledig scherm</a><button className="t-knop klein hoofd" onClick={() => setKaartOpen(null)}>Klaar</button></div>
            <iframe ref={kaartRef} title="Kaart" src={`/maps/${f.plan.id}?taak=${kaartOpen}&ingebed=1`} />
          </div>, document.body)}
              {(f.d.leveringen || []).filter((l) => l.taak_id === t.id).map((l) => { const rs = (f.d.bestelregels || []).filter((r) => r.levering_id === l.id || r.ophaling_id === l.id); const lv = slLevNaam.get(l.site_leverancier_id); return (
          <div key={l.id} className="pf-levblok">
            <div className="kop"><span style={{ flex: 1 }}>{l.soort === 'ophaling' ? 'Ophaling' : 'Levering'} erbij{lv ? ` · ${lv}` : ''}</span>{s && <button className="t-knop klein" title="Toont de levering weer als aparte regel; ze blijft in de bestelling en de leverfiche" onClick={async () => { try { await leveringUitTaak(l.id); await f.herlaad(); } catch (e) { f.meld(e?.message || 'Mislukt.'); } }}>Losmaken</button>}</div>
            {rs.length ? rs.map((r) => <div key={r.id}><b>{aantalTekst(r) ? `${aantalTekst(r)} × ` : ''}</b>{r.wat}</div>) : <span className="pf-stil">{l.naam || 'Nog geen bestelregels aan dit moment gekoppeld.'}</span>}
          </div>
        ); })}
      </div>}
      {(instel || t.voorbereiding) && <>
      {!t.voorbereiding && <div className="pf-sectie" ref={instelRef}>Instellen</div>}
      <div className="pf-blok">{!t.voorbereiding && <b>Wat</b>}
        <label className="pf-veld"><span className="t-label">Taak</span><Bewaarveld klasse="t-veld" waarde={t.titel} uit={!s} label="Taak" selecteer={nieuw} onBewaar={(v) => v.trim() && w({ titel: v.trim() })} /></label>
        {!t.voorbereiding && <div className="pf-velden">
          <label style={{ gridColumn: '1 / -1' }}><span className="t-label">Soort</span><Keuze waarde={soortOpties.some((o) => o.id === t.soort) ? t.soort : null} opties={soortOpties} vrij nieuw="Nieuwe soort" tekst={t.soort || ''} uit={!s} label="Soort" leeg="Geen soort" placeholder="Kies een soort of typ een nieuwe" style={{ width: '100%' }}
            onChange={(v) => kiesSoort(v || null)} onVrij={(v) => kiesSoort(v.trim() || null)} /></label>
        </div>}
        {wordtLev && (
          <div className="pf-wordtlev">
            <b>{wordtLev === 'ophaling' ? 'Ophaling' : 'Levering'}: van welke leverancier?</b>
            <span className="pf-stil pf-klein">Ze komt dan in de planning als {wordtLev}, met dezelfde dag, hetzelfde uur en dezelfde items op de kaart. In de bestelling van die leverancier kun je er regels aan hangen.</span>
            <Keuze waarde={levKeuzeId} opties={levOpties} label="Leverancier" leeg="Kies een leverancier" placeholder="Zoek een leverancier…" style={{ width: '100%' }} onChange={(v) => setLevKeuzeId(v || null)} />
            <div className="pf-rij" style={{ gap: 6 }}>
              <button className="t-knop klein hoofd" disabled={!levKeuzeId} onClick={maakLevering}>Omzetten naar {wordtLev}</button>
              <button className="t-knop klein" onClick={() => { const sk = wordtLev; setWordtLev(null); w({ soort: sk === 'ophaling' ? 'Ophaling' : 'Levering' }); }}>Toch een taak houden</button>
            </div>
          </div>
        )}
        {!t.voorbereiding && <label className="pf-veld"><span className="t-label">Info</span><Bewaartekst waarde={t.info || ''} uit={!s} label="Info" onBewaar={(v) => w({ info: v.trim() || null })} rijen={2} /></label>}
      </div>

      {t.voorbereiding ? (
        <div className="pf-blok"><b>Deadline</b>
          <DagKiezer plan={f.plan} anker={t.deadline_anker} dag={t.deadline_dag} uit={!s} leeg label="Deadline" onChange={(x) => w({ deadline_anker: x?.anker || null, deadline_dag: x ? x.dag : null })} />
          {s && <button className="pf-link" onClick={async () => { await w({ voorbereiding: false }); if (!dagen.length) await f.voegToe('taak_dagen', { taak_id: t.id, anker: 'start', dag: -1 }); }}>Op een dag zetten</button>}
        </div>
      ) : (
        <div className="pf-blok"><b>Wanneer</b>
          {t.periode && dagen[0] ? (() => {
            // Periode: van (eerste dag + uur) tot en met (dag + uur). Staat als band op elke dag in de planning.
            const d = dagen[0]; const pe = t.periode;
            return (<>
              <div className="pf-periodevelden">
                <label><span className="t-label">Van</span><DagKiezer plan={f.plan} anker={d.anker} dag={d.dag} uit={!s} metLabel={false} label="Van" onChange={(x) => zetDag(d, x)} /></label>
                <label><span className="t-label">Uur</span><Bewaarveld klasse="t-veld" waarde={uurKort(d.uur_van)} uit={!s} label="Van uur" placeholder="08:00" onBewaar={(v) => { const u = leesUur(v); if (v && !u) return f.meld('Uur niet herkend, bv. 08:00'); f.wijzig('taak_dagen', d.id, { uur_van: u }); }} /></label>
                <label><span className="t-label">Tot en met</span><DagKiezer plan={f.plan} anker={pe.tot_anker} dag={pe.tot_dag} uit={!s} metLabel={false} label="Tot en met" min={{ anker: d.anker, dag: d.dag }} onChange={(x) => { if (!x) return; const c = canoniek(f.plan, x.anker, x.dag); w({ periode: { ...pe, tot_anker: c.anker, tot_dag: c.dag } }); }} /></label>
                <label><span className="t-label">Uur</span><Bewaarveld klasse="t-veld" waarde={uurKort(pe.tot_uur)} uit={!s} label="Tot uur" placeholder="18:00" onBewaar={(v) => { const u = leesUur(v); if (v && !u) return f.meld('Uur niet herkend, bv. 18:00'); w({ periode: { ...pe, tot_uur: u } }); }} /></label>
              </div>
              <div className="pf-rij" style={{ gap: 6 }}>
                <StatusKeuze waarde={d.status} opties={STATUS_TAAK} uit={!s} label="Status" onChange={(v) => f.wijzig('taak_dagen', d.id, { status: v, klaar_op: v === 'klaar' ? new Date().toISOString() : null })} />
                <span className="pf-stil pf-klein">Staat als band op elke dag van de periode.</span>
                <span className="pf-vul" />
                {s && <button className="pf-link pf-klein" onClick={() => w({ periode: null })}>Geen periode</button>}
              </div>
            </>);
          })() : <>
          {dagen.map((d) => (
            <div key={d.id} className="pf-dagregel">
              <DagKiezer plan={f.plan} anker={d.anker} dag={d.dag} uit={!s} label="Dag" onChange={(x) => zetDag(d, x)} />
              <Bewaarveld klasse="t-veld" waarde={uurKort(d.uur_van)} uit={!s} label="Van" placeholder="van" onBewaar={(v) => { const u = leesUur(v); if (v && !u) return f.meld('Uur niet herkend, bv. 07:30'); f.wijzig('taak_dagen', d.id, { uur_van: u }); }} />
              <Bewaarveld klasse="t-veld" waarde={uurKort(d.uur_tot)} uit={!s} label="Tot" placeholder="tot" onBewaar={(v) => { const u = leesUur(v); if (v && !u) return f.meld('Uur niet herkend, bv. 17:00'); f.wijzig('taak_dagen', d.id, { uur_tot: u }); }} />
              <StatusKeuze waarde={d.status} opties={STATUS_TAAK} uit={!s} label="Status" onChange={(v) => f.wijzig('taak_dagen', d.id, { status: v, klaar_op: v === 'klaar' ? new Date().toISOString() : null })} />
              {s && dagen.length > 1 ? <button className="pf-sluit klein" onClick={() => f.wis('taak_dagen', d.id)} aria-label="Deze dag weghalen"><Icoon naam="sluit" maat={14} /></button> : <span />}
              {d.uitvoerder_persoon_id && <span className="pf-dagwie"><Kiezer waarde={d.uitvoerder_persoon_id} opties={persOpties} uit={!s} label="Uitvoerder op deze dag" leeg="Uitvoerder: zelfde als taak" onChange={(v) => f.wijzig('taak_dagen', d.id, { uitvoerder_persoon_id: v })} /></span>}
            </div>
          ))}
          {s && <div className="pf-rij" style={{ gap: 6 }}>
            <button className={`t-knop klein ${extra === 'dag' ? 'aan' : ''}`} onClick={() => setExtra(extra === 'dag' ? null : 'dag')}><Icoon naam="plus" maat={14} /> Dag</button>
            {dagen.length > 0 && <button className={`t-knop klein ${extra === 'reeks' ? 'aan' : ''}`} onClick={() => setExtra(extra === 'reeks' ? null : 'reeks')}>Reeks tot…</button>}
            {!t.ouder_id && !afbraak && <button className="t-knop klein" onClick={maakAfbraak}>Afbraak toevoegen</button>}
            {dagen.length === 1 && <button className="t-knop klein" title="Van een dag en uur tot een dag en uur, bv. een wegafsluiting" onClick={() => { const d = dagen[0]; const c = canoniek(f.plan, d.anker, (Number(d.dag) || 0) + 1); w({ periode: { tot_anker: c.anker, tot_dag: c.dag, tot_uur: null } }); }}>Periode…</button>}
            <span className="pf-vul" />
            <button className="pf-link pf-klein" onClick={() => w({ voorbereiding: true })}>Zonder dag</button>
          </div>}
          {extra && <div className="pf-rij" style={{ flexWrap: 'nowrap' }}><span className="pf-stil" style={{ flex: 'none' }}>{extra === 'dag' ? 'Dag erbij' : 'Elke dag tot en met'}</span>
            {/* Pas toevoegen als je bevestigt: bladeren in de kalender (volgende maand) verandert de datum al. */}
            <DagKiezer plan={f.plan} leeg anker={extraDag?.anker} dag={extraDag?.dag} metLabel={false} label={extra === 'dag' ? 'Dag toevoegen' : 'Reeks tot en met'} style={{ flex: 1 }} onChange={(x) => setExtraDag(x || null)} />
            <button className="t-knop klein hoofd" disabled={!extraDag} onClick={async () => { const x = extraDag; if (!x) return; if (extra === 'dag') await voegDagToe(x); else await reeks(x); setExtra(null); setExtraDag(null); }}>{extra === 'dag' ? 'Toevoegen' : 'Reeks maken'}</button>
            <button className="t-knop klein" onClick={() => { setExtra(null); setExtraDag(null); }}>Annuleren</button></div>}
          </>}
        </div>
      )}

      <div className="pf-blok"><b>Wie</b>
          <div className="pf-veldlabel"><span className="t-label">Verantwoordelijk</span>
            {(() => {
              // Eén veld, meer namen: de eerste staat op de taak zelf, de andere in team (rol verantwoordelijk).
              const lijst = teamVan(t);
              const eerste = t.wie_persoon_id || t.wie_persoon_tekst ? [{ p: t.wie_persoon_id, n: t.wie_persoon_tekst, eerste: true }] : [];
              const alle = [...eerste, ...lijst.map((x, i) => ({ ...x, i })).filter((x) => x.rol === 'verantwoordelijk')];
              const weg = (x) => {
                if (!x.eerste) return zetTeam(lijst.filter((_, j) => j !== x.i));
                const vlg = alle.find((y) => !y.eerste);
                if (!vlg) return w({ wie_persoon_id: null, wie_persoon_tekst: null });
                w({ wie_persoon_id: vlg.p || null, wie_persoon_tekst: vlg.p ? null : vlg.n, team: lijst.filter((_, j) => j !== vlg.i) });
              };
              const bij = (v, vrij) => {
                if (!v) return;
                // Getypte naam die al als contact bestaat (zelfde naam, één persoon): meteen aan dat contact koppelen.
                if (vrij) { const zelfde = (f.d.personen || []).filter((p) => p.naam.trim().toLowerCase() === String(v).trim().toLowerCase()); if (zelfde.length === 1) { v = zelfde[0].id; vrij = false; } }
                if (!alle.length) return w(vrij ? { wie_persoon_id: null, wie_persoon_tekst: v } : { wie_persoon_id: v, wie_persoon_tekst: null });
                zetTeam([...lijst, { p: vrij ? null : v, n: vrij ? v : null, rol: 'verantwoordelijk', aantal: null }]);
              };
              return (
                <div className={`pf-chipveld ${!s ? 'uit' : ''}`}>
                  {alle.map((x) => <span key={x.eerste ? 'e' : x.i} className="pf-chip2">{teamNaam({ ...x, aantal: null }, persMap) || '?'}{s && <button aria-label="Weghalen" onClick={() => weg(x)}><Icoon naam="sluit" maat={14} /></button>}</span>)}
                  {s && <Keuze key={alle.length} waarde={null} klasse="pf-chipin" wisbaar={false} opties={[...persOpties.filter((o) => !alle.some((x) => x.p === o.id)), ...getypteNamen(f.d.taken).filter((n) => !alle.some((x) => !x.p && x.n === n) && !persOpties.some((o) => o.naam.toLowerCase() === n.toLowerCase())).map((n) => ({ id: `n:${n}`, naam: n, groep: 'Eerder getypt' }))]} vrij label="Verantwoordelijke toevoegen" leeg=""
                    placeholder={alle.length ? '+ nog iemand' : 'Typ een naam'} style={{ flex: '1 1 120px', minWidth: 120 }} onChange={(v) => (String(v || '').startsWith('n:') ? bij(v.slice(2), true) : bij(v, false))} onVrij={(v) => { onthoudNaam(v); bij(v?.trim(), true); }} />}
                  {!s && !alle.length && <span className="pf-stil">Niemand</span>}
                </div>
              );
            })()}
          </div>
        <MetWie t={t} s={s} persMap={persMap} collegas={[...team, ...andere.filter((p) => !p.leverancier_id)]} zetTeam={zetTeam} getypt={getypteNamen(f.d.taken)} />
        {!t.voorbereiding && gekoppeld(f.plan) && (() => {
          // Vrijwilligers uit Crewdesk per dag van de taak; wie die dag al aan een andere taak hangt, staat apart.
          const sh = zichtbareShiften(f.plan);
          const takenM = opId(f.d.taken || []);
          const lijstD = dagen.map((d) => ({ d, iso: isoVan(f.plan, d.anker, d.dag), naam: dagNaam(f.plan, d.anker, d.dag) }));
          const andereOp = (iso, eigen) => {
            const m = new Map();
            for (const d of f.d.taak_dagen || []) {
              if (d.id === eigen || isoVan(f.plan, d.anker, d.dag) !== iso) continue;
              const tt = takenM.get(d.taak_id); if (!tt) continue;
              for (const x of crewVanDag(d).mensen) m.set(x.k, [...(m.get(x.k) || []), tt.titel]);
            }
            return m;
          };
          return <CrewMetWie f={f} dagen={lijstD} shiften={sh} andereOp={andereOp} />;
        })()}
        <div className="pf-velden">
          <div className="pf-veldlabel" style={{ gridColumn: '1 / -1' }}><span className="t-label">Uitvoerder · firma's of vrije tekst</span>
            {(() => {
              // Eén veld, meer firma's: de eerste staat op de taak zelf, de andere in team (rol uitvoerder).
              const lijst = teamVan(t); const lm = opId(f.d.leveranciers || []);
              const eerste = t.wie_leverancier_id || t.wie_tekst ? [{ l: t.wie_leverancier_id, n: t.wie_tekst, eerste: true }] : [];
              const alle = [...eerste, ...lijst.map((x, i) => ({ ...x, i })).filter((x) => x.rol === 'uitvoerder')];
              const naam = (x) => (x.l && lm.get(x.l)?.naam) || x.n || '?';
              const weg = (x) => {
                if (!x.eerste) return zetTeam(lijst.filter((_, j) => j !== x.i));
                const vlg = alle.find((y) => !y.eerste);
                if (!vlg) return w({ wie_leverancier_id: null, wie_tekst: null });
                w({ wie_leverancier_id: vlg.l || null, wie_tekst: vlg.l ? null : vlg.n, team: lijst.filter((_, j) => j !== vlg.i) });
              };
              const bij = (v, vrij) => {
                if (!v) return;
                // Getypte naam die al als contact bestaat (zelfde naam, één persoon): meteen aan dat contact koppelen.
                if (vrij) { const zelfde = (f.d.personen || []).filter((p) => p.naam.trim().toLowerCase() === String(v).trim().toLowerCase()); if (zelfde.length === 1) { v = zelfde[0].id; vrij = false; } }
                if (alle.some((x) => (vrij ? !x.l && x.n === v : x.l === v))) return;
                if (!alle.length) return w(vrij ? { wie_leverancier_id: null, wie_tekst: v } : { wie_leverancier_id: v, wie_tekst: null });
                zetTeam([...lijst, vrij ? { l: null, n: v, rol: 'uitvoerder' } : { l: v, n: null, rol: 'uitvoerder' }]);
              };
              const getypt = [...new Set((f.d.taken || []).flatMap((x) => [x.wie_tekst, ...teamVan(x).filter((y) => y.rol === 'uitvoerder' && !y.l).map((y) => y.n)]).map((n) => String(n || '').trim()).filter(Boolean))]
                .filter((n) => !alle.some((x) => !x.l && x.n === n)).sort((a2, b2) => a2.localeCompare(b2, 'nl'));
              return (
                <div className="pf-chipveld">
                  {alle.map((x) => <span key={x.eerste ? 'e' : x.i} className="pf-chip2">{naam(x)}{s && <button aria-label="Weghalen" onClick={() => weg(x)}><Icoon naam="sluit" maat={14} /></button>}</span>)}
                  {s && <Keuze key={alle.length} waarde={null} klasse="pf-chipin" wisbaar={false} opties={[...levOpties.filter((o) => !alle.some((x) => x.l === o.id)), ...getypt.map((n) => ({ id: `n:${n}`, naam: n, groep: 'Eerder getypt' }))]} vrij label="Uitvoerder toevoegen" leeg=""
                    placeholder={alle.length ? '+ nog een firma' : 'Kies een leverancier of typ (bv. Team Wevelgem, 4 CW)'} style={{ flex: '1 1 160px', minWidth: 160 }} onChange={(v) => (String(v || '').startsWith('n:') ? bij(v.slice(2), true) : bij(v, false))} onVrij={(v) => bij(v?.trim(), true)} />}
                  {!s && !alle.length && <span className="pf-stil">Geen uitvoerder</span>}
                </div>
              );
            })()}
          </div>
        </div>
      </div>

      {t.voorbereiding && <VoorbereidingBlokken f={f} t={t} w={w} />}

      {!t.voorbereiding && <>
      <div className="pf-blok"><b>Waar</b>
      {s ? <label className="pf-veld"><span className="t-label">Plaats · kies of typ een nieuwe (Tab of Enter)</span>
          <Keuze waarde={t.locatie && plekIdx.opKey.has(t.locatie) ? `plek:${t.locatie}` : null} opties={waarOpties} vrij tekst={t.waar_tekst || ''} label="Waar" leeg="Plaats wissen" placeholder="Locatie, plaats, of een item, laag of groep op de kaart"
            onChange={(id) => { if (!id) { w({ locatie: null, locaties: [], waar_tekst: null }); return; } kiesWaar(id); }} onVrij={(v) => w({ waar_tekst: v || null, locatie: null, locaties: [] })} style={{ width: '100%' }} /></label> : <span>{t.waar_tekst || 'Geen plaats'}</span>}
      {s && t.locatie && plekIdx.opKey.has(t.locatie) && (
        <div className="pf-meerloc">
          {extraLocs.map((k) => <span key={k} className="lab">{plekNaam(plekIdx.opKey.get(k))}<button type="button" aria-label={`${plekNaam(plekIdx.opKey.get(k))} weghalen`} onClick={() => zetExtra(extraLocs.filter((x) => x !== k))}><Icoon naam="sluit" maat={14} /></button></span>)}
          <select className="t-veld" value="" aria-label="Nog een locatie" onChange={(e) => e.target.value && zetExtra([...extraLocs, e.target.value])}>
            <option value="">Nog een locatie</option>
            {plekOpties.filter((o) => o.id.slice(5) !== t.locatie && !extraLocs.includes(o.id.slice(5))).map((o) => <option key={o.id} value={o.id.slice(5)}>{o.naam}</option>)}
          </select>
        </div>
      )}
      </div>

      <MachineBlok f={f} t={t} s={s} />

      <div className="pf-blok"><b>Hoort bij</b>
        {ouder && <div className="pf-lijstknop" style={{ cursor: 'default' }}><b>{t.relatie === 'afbraak' ? 'Afbraak van' : 'Hoort bij'}: {ouder.titel}</b></div>}
        {!t.ouder_id && (afbraak
          ? <div className="pf-lijstknop" style={{ cursor: 'default', background: '#F7FBFF', borderColor: '#108AED' }}><b>{afbraak.titel}</b><span>Afbraak, gekoppeld aan deze taak</span></div>
          : null)}
        <label className="pf-veld"><span className="t-label">Na levering</span>
          <Kiezer waarde={t.levering_id} opties={leveringen} leeg="Geen levering" uit={!s} label="Levering" onChange={(v) => w({ levering_id: v, relatie: v ? (t.relatie || 'plaatsing') : (t.relatie === 'plaatsing' ? null : t.relatie) })} /></label>
      </div>
      </>}

      </>}
      {!t.voorbereiding && <div className="pf-onderbalk">
        <button className={`pf-instelknop ${instel ? 'open' : ''}`} aria-expanded={instel} onClick={() => { setInstel(!instel); if (!instel) setTimeout(() => instelRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 60); }}><span><span aria-hidden="true"><Icoon naam="tekenen" maat={14} /></span> Instellen</span><span aria-hidden="true">{instel ? <Icoon naam="chevronomlaag" maat={12} /> : <Icoon naam="chevronomhoog" maat={12} />}</span></button>
        {s && f.plan?.id && <button className={`pf-kaartknop ${kaartOpen ? 'open' : ''}`} onClick={() => (kaartOpen ? setKaartOpen(null) : setKaartOpen(t.id))} title="Opent de kaart naast de planning: wat je aanklikt, hangt aan deze taak. De planning blijft open."><Icoon naam="kaart" maat={18} />{kaartOpen ? 'Kaart sluiten' : 'Aanduiden op de kaart'}</button>}
      </div>}
    </Paneel>
  );
}

// Machines die deze taak nodig heeft: per toestel een rij, per soort hoeveel er op de dagen van de taak nog vrij zijn.
function MachineBlok({ f, t, s }) {
  const soorten = machineSoorten(f);
  const alle = toewijzingen(f);
  const mijn = (f.d.taak_machines || []).filter((m) => m.taak_id === t.id);
  if (!soorten.length && !mijn.length) return s ? <div className="pf-blok"><b>Machines</b><span className="pf-stil pf-klein">Nog geen machines op deze site. Zet ze in de bestelling van een leverancier; wat in de bibliotheek onder Machines staat, kan je daarna hier aan de taak hangen.</span></div> : null;
  const perSoort = soorten.map((so) => ({ so, rijen: mijn.filter((m) => soortSleutel(m.soort) === so.sleutel), v: vrijVoorTaak(f, so, t.id, alle) })).filter((x) => x.rijen.length);
  const voegToe = async (sleutel) => {
    const so = soorten.find((x) => x.sleutel === sleutel); if (!so) return;
    const v = vrijVoorTaak(f, so, t.id, alle); const gebruikt = new Set(mijn.filter((m) => soortSleutel(m.soort) === so.sleutel).map((m) => m.nummer));
    // Het laagste volgnummer dat op de dagen van deze taak nog vrij is.
    const nummer = v.vrijeNummers.find((n) => !gebruikt.has(n)) || null;
    await f.voegToe('taak_machines', { taak_id: t.id, soort: so.naam, nummer });
  };
  return (
    <div className="pf-blok"><b>Machines</b>
      {perSoort.map(({ so, rijen, v }) => {
        const over = v.vrij - rijen.length; const eigen = new Set(rijen.map((m) => m.nummer).filter(Boolean));
        return (
          <div key={so.sleutel} className="pf-machsoort">
            <div className="pf-rij" style={{ flexWrap: 'nowrap', gap: 8 }}>
              <b style={{ flex: 1 }}>{rijen.length} × {so.naam}</b>
              <span className={`pf-mach-pil ${over < 0 ? 'fout' : over === 0 ? 'krap' : 'ok'}`}>{over < 0 ? `${-over} te kort` : `${v.vrij} van ${v.totaal} vrij`}</span>
            </div>
            {over < 0 && <small className="pf-let">Op de dagen van deze taak ook nodig voor: {v.door.join(', ') || 'andere taken'}.</small>}
            {rijen.map((m) => {
              const dubbel = m.nummer && !v.vrijeNummers.includes(m.nummer);
              return (
                <div key={m.id} className="pf-rij" style={{ flexWrap: 'nowrap', gap: 8 }}>
                  <select className="t-veld" style={{ height: 36, flex: 1 }} value={m.nummer || ''} disabled={!s} aria-label={`Volgnummer ${so.naam}`} onChange={(e) => f.wijzig('taak_machines', m.id, { nummer: e.target.value || null })}>
                    <option value="">Nog geen nummer</option>
                    {so.nummers.filter((n) => n === m.nummer || (v.vrijeNummers.includes(n) && !eigen.has(n))).map((n) => <option key={n} value={n}>{so.naam.split(' ')[0]} {n}</option>)}
                    {m.nummer && !so.nummers.includes(m.nummer) && <option value={m.nummer}>{so.naam.split(' ')[0]} {m.nummer}</option>}
                  </select>
                  {dubbel && <small className="pf-let" style={{ flex: 'none' }}>ook bij een andere taak</small>}
                  {s && <button className="t-knop klein" aria-label={`${so.naam} ${m.nummer || ''} weghalen`} onClick={() => f.wis('taak_machines', m.id)}>Weghalen</button>}
                </div>
              );
            })}
          </div>
        );
      })}
      {s && soorten.length > 0 && (
        <select className="t-veld" value="" aria-label="Machine toevoegen" onChange={(e) => { if (e.target.value) voegToe(e.target.value); }}>
          <option value="">Machine toevoegen…</option>
          {soorten.filter((so) => !so.weg).map((so) => { const v = vrijVoorTaak(f, so, t.id, alle); const al = mijn.filter((m) => soortSleutel(m.soort) === so.sleutel).length; return <option key={so.sleutel} value={so.sleutel}>{so.naam} · {Math.max(0, v.vrij - al)} van {v.totaal} vrij</option>; })}
        </select>
      )}
    </div>
  );
}

// Met wie: vrij invullen, bv. "4 vrijwilligers", "Jan", "Team Wevelgem × 3". Een naam van een collega wordt gekoppeld.
function MetWie({ t, s, persMap, collegas, zetTeam, getypt = [] }) {
  const [tekst, setTekst] = useState('');
  const lijst = teamVan(t);
  const mee = lijst.map((x, i) => ({ ...x, i })).filter((x) => x.rol !== 'verantwoordelijk' && x.rol !== 'uitvoerder');
  const lees = (v) => {
    const r = String(v || '').trim(); if (!r) return null;
    let m = r.match(/^(\d+)\s*[x×]?\s+(.+)$/i); if (m) return { aantal: Number(m[1]), naam: m[2].trim() };
    m = r.match(/^(.+?)\s*[x×]\s*(\d+)$/i); if (m) return { aantal: Number(m[2]), naam: m[1].trim() };
    return { aantal: null, naam: r };
  };
  const voeg = (v) => {
    const x = lees(v); if (!x) return;
    const p = collegas.find((c) => c.naam.toLowerCase() === x.naam.toLowerCase());
    if (!p) onthoudNaam(x.naam);
    zetTeam([...lijst, { p: p?.id || null, n: p ? null : x.naam, rol: 'mee', aantal: x.aantal > 1 ? x.aantal : null }]);
    setTekst('');
  };
  const id = `metwie-${t.id}`;
  return (
    <div className="pf-veldlabel"><span className="t-label">Met wie</span>
      <div className={`pf-chipveld ${!s ? 'uit' : ''}`}>
        {mee.map((x) => <span key={x.i} className="pf-chip2">{teamNaam(x, persMap) || '?'}{s && <button aria-label="Weghalen" onClick={() => zetTeam(lijst.filter((_, j) => j !== x.i))}><Icoon naam="sluit" maat={14} /></button>}</span>)}
        {s && <input className="pf-chipin" list={id} value={tekst} placeholder={mee.length ? '+ nog iemand' : 'bv. 4 vrijwilligers, Jan, Teun'} aria-label="Met wie"
          onChange={(e) => setTekst(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); voeg(tekst); } else if (e.key === 'Backspace' && !tekst && mee.length) zetTeam(lijst.filter((_, j) => j !== mee[mee.length - 1].i)); }}
          onBlur={() => tekst.trim() && voeg(tekst)} />}
        {!s && !mee.length && <span className="pf-stil">Niemand</span>}
      </div>
      <datalist id={id}>{[...new Set(['Vrijwilligers', ...collegas.map((c) => c.naam), ...getypt])].map((n) => <option key={n} value={n} />)}</datalist>
    </div>
  );
}

