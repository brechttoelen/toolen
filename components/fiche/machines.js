// Machines van een site en wie ze wanneer heeft.
//   Beschikbaar: bestelregels die als machine tellen (categorie Machines in de bibliotheek, of zelf aangeduid),
//                van hun levering tot hun ophaling. Geteld per soort (de naam van de regel).
//   Gebruikt:    maps.taak_machines, één rij per toestel dat een taak nodig heeft, met een intern volgnummer (001…).
//                Een taak houdt haar machines vast op elke dag waarop ze gepland staat.
import { bestelRijen, momentDagen, momentNaam } from './bestelling';
import { datumVan } from './dagen';

export const soortSleutel = (n) => String(n || '').trim().toLowerCase();
const uur = (u) => (u ? Number(String(u).slice(0, 2)) * 60 + Number(String(u).slice(3, 5)) : null);

// Rangnummer van een dag: met een wedstrijddag het aantal dagen sinds 1970, anders tegenover de wedstrijd.
export function dagRang(plan, anker, dag) {
  const d = datumVan(plan, anker, dag);
  return d ? Math.round(d.getTime() / 864e5) : (anker === 'einde' ? 1000 : 0) + (Number(dag) || 0);
}

// Telt deze bestelregel als machine? Zelf aangeduid gaat voor; anders volgens de bibliotheek.
// Een machineleverancier (site_leveranciers.machines): al zijn regels tellen, tenzij je er één uitzet.
export function isMachineRegel(f, r, cat = null, sl = null) {
  if (r.machine === true) return true;
  if (r.machine === false) return false;
  const s = sl || (f.d.site_leveranciers || []).find((x) => x.id === r.site_leverancier_id);
  if (s?.machines) return true;
  const c = cat || machineNamen(f);
  const elId = String(r.kaart_sleutel || '').split('|')[0];
  return c.ids.has(elId) || c.namen.has(soortSleutel(r.wat)) || c.namen.has(soortSleutel(r.kaart_naam));
}
export function machineNamen(f) {
  const els = (f.elementen || []).filter((e) => soortSleutel(e.categorie) === 'machines');
  return { ids: new Set(els.map((e) => e.id)), namen: new Set(els.map((e) => soortSleutel(e.naam))) };
}

// Soorten machines op de site: [{ sleutel, naam, totaal, regels: [{ r, sl, lev, aantal, van, tot }], nummers }].
export function machineSoorten(f) {
  const cat = machineNamen(f);
  const lev = new Map((f.d.leveranciers || []).map((l) => [l.id, l]));
  const lv = new Map((f.d.leveringen || []).map((l) => [l.id, l]));
  const per = new Map();
  for (const sl of f.d.site_leveranciers || []) {
    let rijen = [];
    try { rijen = bestelRijen(f, sl).rijen; } catch { rijen = []; }
    for (const x of rijen) {
      if (!isMachineRegel(f, x.r, cat, sl)) continue;
      // Een vrije regel zonder aantal is één toestel.
      const aantal = x.besteld == null && x.geplaatst == null ? 1 : Math.max(0, Math.round(Number(x.besteld ?? x.geplaatst) || 0));
      const k = soortSleutel(x.r.wat); if (!k) continue;
      const l = lv.get(x.r.levering_id); const o = lv.get(x.r.ophaling_id);
      const s = per.get(k) || { sleutel: k, naam: x.r.wat, totaal: 0, regels: [] };
      s.totaal += aantal;
      s.regels.push({ r: x.r, sl, lev: lev.get(sl.leverancier_id) || null, aantal, levering: l || null, ophaling: o || null,
        van: l ? dagRang(f.plan, l.anker, l.dag) : null, tot: o ? dagRang(f.plan, o.anker, o.dag) : null });
      per.set(k, s);
    }
  }
  // Soorten die nog aan een taak hangen maar niet meer in een bestelling staan: tonen met 0 beschikbaar.
  for (const m of f.d.taak_machines || []) { const k = soortSleutel(m.soort); if (k && !per.has(k)) per.set(k, { sleutel: k, naam: m.soort, totaal: 0, regels: [], weg: true }); }
  // Accessoires (machine_bij op de regel): staan vlak onder hun machine. Een accessoire van een accessoire of van
  // een machine die er niet meer is, staat gewoon tussen de machines.
  const wilBij = (s) => s.regels.map((x) => soortSleutel(x.r.machine_bij)).find(Boolean) || null;
  for (const s of per.values()) { const b = wilBij(s); const ouder = b && b !== s.sleutel ? per.get(b) : null; if (ouder && !wilBij(ouder)) { s.bij = b; s.bijNaam = ouder.naam; } }
  const opNaam = (a, b) => a.naam.localeCompare(b.naam, 'nl');
  const uit = [...per.values()].filter((s) => !s.bij).sort(opNaam).flatMap((s) => { s.accessoires = [...per.values()].filter((x) => x.bij === s.sleutel).sort(opNaam); return [s, ...s.accessoires]; });
  const pad = (n) => String(n).padStart(3, '0');
  for (const s of uit) {
    // Volgnummers staan vast op de regel (machine_nummers). Wat nog geen nummer heeft, krijgt het laagste vrije.
    // Zo verschuiven de nummers niet als een andere regel een toestel meer of minder krijgt.
    // Huurperiodes: één toestel kan meerdere regels hebben (tussendoor afgemeld). Een regel van één toestel waarvan het
    // nummer al op een andere regel staat, is een extra periode van dat toestel als de periodes niet overlappen.
    const bezet = new Set(); const perNr = new Map(); // nummer -> regels
    const overlapt = (a, b) => (a.van ?? -Infinity) <= (b.tot ?? Infinity) && (b.van ?? -Infinity) <= (a.tot ?? Infinity);
    const vast = s.regels.map((x) => {
      const l = [];
      for (const n of (x.r.machine_nummers || [])) {
        if (l.length >= x.aantal || !/^\d{3,}$/.test(n)) continue;
        if (!bezet.has(n)) { l.push(n); bezet.add(n); perNr.set(n, [x]); continue; }
        if (x.aantal === 1 && perNr.get(n).every((y) => y.aantal === 1 && !overlapt(x, y))) { l.push(n); perNr.get(n).push(x); x.vervolg = true; }
      }
      return l;
    });
    let volgende = 1; const vrij = () => { while (bezet.has(pad(volgende))) volgende += 1; const n = pad(volgende); bezet.add(n); return n; };
    s.eenheden = [];
    s.regels.forEach((x, i) => {
      const l = [...vast[i]]; while (l.length < x.aantal) { const n = vrij(); l.push(n); perNr.set(n, [x]); } x.nummers = l;
      if (x.vervolg) return; // komt mee als periode van het toestel hieronder
      for (const n of l) s.eenheden.push({ nummer: n, van: x.van, tot: x.tot, regel: x });
    });
    for (const e of s.eenheden) {
      const rs = (perNr.get(e.nummer) || [e.regel]).filter((x) => x === e.regel || x.vervolg);
      e.perioden = rs.map((x) => ({ regel: x, van: x.van, tot: x.tot })).sort((a, b) => (a.van ?? -Infinity) - (b.van ?? -Infinity));
      e.regel = e.perioden[0].regel; e.van = e.perioden[0].van; e.tot = e.perioden[e.perioden.length - 1].tot;
    }
    s.totaal = s.eenheden.length;
    // Nummers die nog aan een blokje hangen maar niet meer in een bestelling staan.
    for (const m of f.d.taak_machines || []) if (soortSleutel(m.soort) === s.sleutel && m.nummer && !bezet.has(m.nummer)) { bezet.add(m.nummer); s.eenheden.push({ nummer: m.nummer, van: null, tot: null, regel: null, extra: true }); }
    s.eenheden.sort((a, b) => a.nummer.localeCompare(b.nummer, 'nl', { numeric: true }));
    s.nummers = s.eenheden.map((e) => e.nummer);
  }
  return uit;
}

// Is dit toestel op die dag op de site (binnen de periode van zijn regel)?
export const opSite = (eenheid, rang) => !!eenheid && !eenheid.extra && (eenheid.perioden || [eenheid]).some((p) => (p.van == null || p.van <= rang) && (p.tot == null || rang <= p.tot));
// Afgemeld: tussen twee huurperiodes van hetzelfde toestel.
export const afgemeld = (eenheid, rang) => !!eenheid?.perioden && eenheid.perioden.length > 1 && !opSite(eenheid, rang) && eenheid.van != null && eenheid.tot != null && eenheid.van < rang && rang < eenheid.tot;
// Hoeveel van een soort zijn er op de site op een dag (rang)?
export const beschikbaarOp = (soort, rang) => (soort?.regels || []).reduce((n, x) => n + ((x.van == null || x.van <= rang) && (x.tot == null || rang <= x.tot) ? x.aantal : 0), 0);

// Dagen van een taak: [{ rang, anker, dag, van, tot }] (uren in minuten of null). Voorbereiding telt niet.
export function taakDagen(f, taakId) {
  const t = (f.d.taken || []).find((x) => x.id === taakId);
  if (!t || t.voorbereiding) return [];
  return (f.d.taak_dagen || []).filter((d) => d.taak_id === taakId).map((d) => ({ rang: dagRang(f.plan, d.anker, d.dag), anker: d.anker, dag: d.dag, van: uur(d.uur_van), tot: uur(d.uur_tot) }));
}
// Overlappen twee dagen van taken? Zelfde dag, en de uren overlappen (zonder uren: de hele dag).
const overlapt = (a, b) => a.rang === b.rang && (a.van == null || b.van == null || ((a.tot ?? 1440) > b.van && (b.tot ?? 1440) > a.van));

// Alle toewijzingen met hun taak en dagen: [{ m, t, dagen, wie }].
export function toewijzingen(f) {
  const taken = new Map((f.d.taken || []).map((t) => [t.id, t]));
  const lev = new Map((f.d.leveranciers || []).map((l) => [l.id, l]));
  const pers = new Map((f.d.personen || []).map((p) => [p.id, p]));
  const dagenVan = new Map();
  const lvg = new Map((f.d.leveringen || []).map((l) => [l.id, l])); const sls = new Map((f.d.site_leveranciers || []).map((x) => [x.id, x]));
  return (f.d.taak_machines || []).map((m) => {
    // Een regel uit de planning die geen taak is (levering, ophaling, opbouw, afbraak): bij = { id, titel }.
    const l = !m.taak_id && m.levering_id ? lvg.get(m.levering_id) : null;
    const lNaam = l ? lev.get(sls.get(l.site_leverancier_id)?.leverancier_id)?.naam || '' : '';
    const bij = l ? { id: l.id, titel: l.naam || `${momentNaam(l)}${lNaam ? ` · ${lNaam}` : ''}`, levering: l } : null;
    const t = taken.get(m.taak_id) || null;
    if (m.taak_id && !t) return null;
    if (t && !dagenVan.has(t.id)) dagenVan.set(t.id, taakDagen(f, t.id));
    // Een blokje met een eigen periode (in de kalender gezet) houdt die; anders gelden de dagen van de taak.
    const eigen = m.dag != null ? Array.from({ length: Math.max(1, Number(m.dagen) || 1) }, (_, i) => ({ rang: dagRang(f.plan, m.anker || 'start', m.dag) + i, anker: m.anker || 'start', dag: Number(m.dag) + i, van: null, tot: null, eigen: true })) : null;
    const lDagen = l ? momentDagen(f.plan, l).map((c) => ({ rang: dagRang(f.plan, c.anker, c.dag), anker: c.anker, dag: c.dag, van: uur(l.uur_van), tot: uur(l.uur_tot) })) : [];
    return { m, t, bij: t ? { id: t.id, titel: t.titel } : bij, dagen: eigen || (t ? dagenVan.get(t.id) : lDagen),
      wie: (t && (lev.get(t.wie_leverancier_id)?.naam || t.wie_tekst || pers.get(t.wie_persoon_id)?.naam || t.wie_persoon_tekst)) || m.label || lNaam || '' };
  }).filter(Boolean);
}

// Voor één taak en één soort: hoeveel er zijn, hoeveel andere taken er op die dagen hebben, en welke nummers vrij zijn.
//   { totaal, anderen, vrij, door: [taaktitels], vrijeNummers } ; vrij telt de toestellen van de taak zelf niet mee als bezet.
export function vrijVoorTaak(f, soort, taakId, alle = toewijzingen(f)) {
  // De dagen waarop deze taak machines vasthoudt: haar eigen dagen, plus de eigen periode van haar blokjes.
  const mijn = [...taakDagen(f, taakId), ...alle.filter((x) => x.t?.id === taakId && soortSleutel(x.m.soort) === soort.sleutel && x.m.dag != null).flatMap((x) => x.dagen)];
  const zelfde = alle.filter((x) => soortSleutel(x.m.soort) === soort.sleutel);
  const anderen = zelfde.filter((x) => x.t?.id !== taakId && x.dagen.some((d) => mijn.some((e) => overlapt(d, e))));
  // Krapste dag van de taak: minste beschikbaar min wat anderen die dag hebben.
  let vrij = null; let totaal = null;
  for (const e of (mijn.length ? mijn : [null])) {
    const b = e ? beschikbaarOp(soort, e.rang) : soort.totaal;
    const g = e ? zelfde.filter((x) => x.t?.id !== taakId && x.dagen.some((d) => overlapt(d, e))).length : 0;
    if (vrij == null || b - g < vrij) { vrij = b - g; totaal = b; }
  }
  const bezet = new Set(anderen.map((x) => x.m.nummer).filter(Boolean));
  // Een nummer is vrij als geen andere taak het heeft en het toestel op alle dagen van de taak op de site is.
  const erIs = (n) => { const e = (soort.eenheden || []).find((y) => y.nummer === n); return !!e && !e.extra && mijn.every((d) => opSite(e, d.rang)); };
  return { totaal: totaal ?? soort.totaal, anderen: anderen.length, vrij: vrij ?? soort.totaal, door: [...new Set(anderen.map((x) => x.bij?.titel || x.m.label || 'een blokje zonder taak'))], vrijeNummers: (soort.nummers || []).filter((n) => !bezet.has(n) && erIs(n)) };
}

// Overzicht per soort en per dag: { dagen: [rang…], perDag: Map(rang → { beschikbaar, gebruikt, vrij }), perNummer: Map(nummer|'' → Map(rang → [toewijzing])) }.
export function soortRooster(f, soort, alle = toewijzingen(f)) {
  const zelfde = alle.filter((x) => soortSleutel(x.m.soort) === soort.sleutel);
  const perDag = new Map(); const perNummer = new Map();
  for (const x of zelfde) for (const d of x.dagen) {
    const p = perDag.get(d.rang) || { gebruikt: 0, anker: d.anker, dag: d.dag }; p.gebruikt += 1; perDag.set(d.rang, p);
    const k = x.m.nummer || ''; if (!perNummer.has(k)) perNummer.set(k, new Map());
    const cel = perNummer.get(k).get(d.rang) || []; cel.push(x); perNummer.get(k).set(d.rang, cel);
  }
  for (const [rang, p] of perDag) { p.beschikbaar = beschikbaarOp(soort, rang); p.vrij = p.beschikbaar - p.gebruikt; }
  return { dagen: [...perDag.keys()].sort((a, b) => a - b), perDag, perNummer, zonderDag: zelfde.filter((x) => !x.dagen.length) };
}

// Eén lijst van alle toestellen: [{ soort, nummer, index }] (index = 1…n binnen de soort).
export function toestellen(soorten) {
  return soorten.flatMap((so) => so.nummers.map((n, i) => ({ soort: so, nummer: n, index: i + 1 })));
}

// Regels waarvan de volgnummers nog niet (of niet meer juist) bewaard zijn: [{ id, machine_nummers }].
export function nummersTeBewaren(soorten) {
  const uit = [];
  for (const so of soorten) for (const x of so.regels) {
    if (!x.r.id) continue;
    const nu = x.r.machine_nummers || [];
    if (nu.length !== x.nummers.length || nu.some((n, i) => n !== x.nummers[i])) uit.push({ id: x.r.id, machine_nummers: x.nummers });
  }
  return uit;
}

// Voor de planning: per taak en per levering welke machines eraan hangen, als korte tekst
// ("Gator 001, 002 · Manitou 003"). Geeft { taak: Map(id → tekst), levering: Map(id → tekst) }.
export function machineLabels(f) {
  const groep = (lijst) => { const per = new Map(); for (const m of lijst) { const k = m.soort; if (!per.has(k)) per.set(k, []); per.get(k).push(m.nummer || ''); }
    return [...per].map(([so, nrs]) => { const n = nrs.filter(Boolean).sort(); return `${so}${n.length ? ` ${n.join(', ')}` : nrs.length > 1 ? ` × ${nrs.length}` : ''}`; }).join(' · '); };
  const taak = new Map(); const levering = new Map(); const pt = new Map(); const pl = new Map();
  for (const m of f.d.taak_machines || []) { const [doel, id] = m.taak_id ? [pt, m.taak_id] : m.levering_id ? [pl, m.levering_id] : [null, null]; if (!doel) continue; if (!doel.has(id)) doel.set(id, []); doel.get(id).push(m); }
  for (const [id, l] of pt) taak.set(id, groep(l)); for (const [id, l] of pl) levering.set(id, groep(l));
  return { taak, levering };
}
