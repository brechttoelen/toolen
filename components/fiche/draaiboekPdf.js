'use client';

// Draaiboek als PDF, uit de planning (taken per dag en leveringen). Wat meegaat, kies je in het exportpaneel;
// keuzes bewaar je als profiel (plan.instellingen.draaiboek_pdf.profielen).
import { jsPDF } from 'jspdf';
import '../maps/pdfNaam';
import { laadPdfStijl, kop, voet, tabel, maten, letter, onder, MAAT, GRIJS, ZWART } from '../maps/pdfStijl';
import { canoniek, sleutel, fase, dagNaam, label, datumVan, uurKort, volgorde, FASE_NAAM, datumTekst } from './dagen';
import { momentNaam, momentDagen, locatieTekst } from './bestelling';
import { machineLabels } from './machines';
import { opId } from './data';
import { wieVan, uitvoerdersVan } from './team';
import { locaties, plekIndex, plekkenVanTaak, plekNaam } from './locaties';

export const KOLOMMEN = [['uur', 'Uur', 1.25], ['wat', 'Wat', 4.4], ['soort', 'Soort', 1.5], ['waar', 'Waar', 2.2], ['wie', 'Wie', 1.8], ['status', 'Status', 1], ['info', 'Info onder de titel', 0], ['contact', 'Contact', 1.8], ['machines', 'Machines', 1.6], ['items', 'Items op de kaart', 2.2]];
export const STANDAARD_KEUZES = { periode: 'alles', van: null, tot: null, soorten: null, wie: 'iedereen', leverancier: null, kolommen: ['uur', 'wat', 'info', 'soort', 'waar', 'wie'], per: 'dag', dagBlad: true, overzicht: true, bevestigd: false, richting: 'l' };
const STATUS = { open: 'Open', bevestigd: 'Bevestigd', klaar: 'Klaar' };

// Alle regels van de planning, los van de keuzes.
export function draaiboekRegels(f) {
  const { plan } = f;
  const taken = (f.d.taken || []).filter((t) => !t.voorbereiding);
  const tm = opId(taken);
  const personen = opId(f.d.personen); const levs = opId(f.d.leveranciers); const sl = opId(f.d.site_leveranciers);
  const items = opId(f.items); const lagen = opId(f.lagen);
  const idx = plekIndex(locaties(plan, f.items));
  const kop = f.d.taak_koppelingen || [];
  let mach = { taak: new Map(), levering: new Map() };
  try { mach = machineLabels(f); } catch { /* zonder machines */ }
  const telVan = (id, lijst) => lijst.get(id)?.telefoon || '';
  const regels = [];
  for (const d of f.d.taak_dagen || []) {
    const t = tm.get(d.taak_id); if (!t) continue;
    const c = canoniek(plan, d.anker, d.dag);
    const wv = wieVan(t, personen); const uit = uitvoerdersVan(t, levs);
    const uitvoerder = d.uitvoerder_persoon_id ? personen.get(d.uitvoerder_persoon_id)?.naam : '';
    const plekken = plekkenVanTaak(t, idx, kop).map(plekNaam);
    const gekoppeld = kop.filter((k) => k.taak_id === t.id);
    const itemNamen = [...new Set(gekoppeld.map((k) => (k.item_id && items.get(k.item_id)?.naam) || (k.laag_id && lagen.get(k.laag_id)?.naam) || k.laaggroep || '').filter(Boolean))];
    const tels = [telVan(t.wie_persoon_id, personen), telVan(d.uitvoerder_persoon_id, personen), telVan(t.wie_leverancier_id, levs)].filter(Boolean);
    const levIds = [t.wie_leverancier_id, ...(Array.isArray(t.team) ? t.team.filter((x) => x.rol === 'uitvoerder' && x.l).map((x) => x.l) : [])].filter(Boolean);
    regels.push({
      k: sleutel(c.anker, c.dag), anker: c.anker, dag: c.dag, uur: uurKort(d.uur_van), uurTot: uurKort(d.uur_tot),
      wat: t.titel || '', soort: t.soort || 'Taak', waar: plekken.join(', ') || t.waar_tekst || itemNamen.join(', '),
      wie: uitvoerder || [...wv.ver, ...uit].join(', '), status: d.status || t.status || 'open', info: t.info || '',
      contact: [...new Set(tels)].join(', '), machines: mach.taak.get(t.id) || '', items: itemNamen.join(', '),
      team: !!(t.wie_persoon_id || t.wie_persoon_tekst || (Array.isArray(t.team) && t.team.some((x) => x.p || (x.n && x.rol !== 'uitvoerder')))),
      levIds, programma: /programma/i.test(t.soort || ''),
    });
  }
  for (const l of f.d.leveringen || []) {
    if (l.taak_id && tm.has(l.taak_id)) continue; // staat al bij de taak
    const levId = sl.get(l.site_leverancier_id)?.leverancier_id; const lev = levs.get(levId);
    const soort = momentNaam(l);
    const naam = l.soort === 'ophaling' ? (l.werk ? 'Afbouw leverancier' : 'Ophaling') : (l.werk ? 'Opbouw leverancier' : 'Levering');
    const regelsBij = (f.d.bestelregels || []).filter((r) => r.levering_id === l.id || r.ophaling_id === l.id);
    const waar = (l.leverpunt_item_id && items.get(l.leverpunt_item_id)?.naam) || l.leverpunt_tekst || [...new Set(regelsBij.map((r) => locatieTekst(f, r)).filter(Boolean))].join(', ');
    // De titel blijft kort (eigen naam van de levering); de lijst van wat er komt is detail (Info onder de titel).
    const detail = regelsBij.map((r) => `${r.aantal != null ? `${Number(r.aantal)} × ` : ''}${r.wat}`).join(', ') || l.wat || '';
    const wat = l.naam || '';
    const itemNamen = [...new Set((l.item_ids || []).map((id) => items.get(id)?.naam).filter(Boolean))];
    for (const c of momentDagen(plan, l)) {
      regels.push({
        k: sleutel(c.anker, c.dag), anker: c.anker, dag: c.dag, uur: uurKort(l.uur_van), uurTot: uurKort(l.uur_tot),
        wat: `${soort} ${lev?.naam || 'leverancier'}${wat ? `: ${wat}` : ''}`, soort: naam, waar, wie: lev?.naam || '', status: l.status || 'open', info: [l.naam ? '' : detail, l.opmerking].filter(Boolean).join('\n'),
        contact: lev?.telefoon || '', machines: mach.levering.get(l.id) || '', items: itemNamen.join(', '), team: false, levIds: levId ? [levId] : [], programma: false,
      });
    }
  }
  return regels.sort((a, b) => volgorde(plan, a, b) || String(a.uur || '99').localeCompare(String(b.uur || '99')) || a.wat.localeCompare(b.wat, 'nl'));
}

export const soortenVan = (regels) => [...new Set(regels.map((r) => r.soort))].sort((a, b) => a.localeCompare(b, 'nl'));

export function filter(f, regels, k) {
  const { plan } = f;
  const van = k.periode === 'datum' ? k.van : null;
  return regels.filter((r) => {
    if (k.periode === 'opbouw' && fase(plan, r.anker, r.dag) !== 'opbouw') return false;
    if (k.periode === 'event' && fase(plan, r.anker, r.dag) !== 'wedstrijd') return false;
    if (k.periode === 'afbouw' && fase(plan, r.anker, r.dag) !== 'afbraak') return false;
    if (k.periode === 'datum') {
      const d = datumVan(plan, r.anker, r.dag); const iso = d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : null;
      if (van && iso && iso < van) return false; if (k.tot && iso && iso > k.tot) return false;
    }
    if (k.soorten && !k.soorten.includes(r.soort)) return false;
    if (k.wie === 'team' && !r.team) return false;
    if (k.wie === 'leverancier' && !(k.leverancier && r.levIds.includes(k.leverancier))) return false;
    if (k.bevestigd && !['bevestigd', 'klaar'].includes(r.status)) return false;
    return true;
  });
}

const uurTekst = (r) => (r.uur ? `${r.uur}${r.uurTot ? `–${r.uurTot}` : ''}` : r.uurTot ? `tot ${r.uurTot}` : '');
const celVan = (r, c, k) => (c === 'uur' ? uurTekst(r) : c === 'status' ? STATUS[r.status] || r.status : c === 'wat' ? { hoofd: r.wat, detail: k.kolommen.includes('info') ? r.info : '' } : r[c] || '');

export async function draaiboekPdf(f, keuzes, { profielNaam = '' } = {}) {
  const { plan } = f;
  const k = { ...STANDAARD_KEUZES, ...keuzes };
  const regels = filter(f, draaiboekRegels(f), k);
  if (!regels.length) throw new Error('er zijn geen regels met deze keuzes');
  const S = await laadPdfStijl(plan);
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: k.richting === 'p' ? 'portrait' : 'landscape' });
  // Info is geen eigen kolom: de details staan kleiner en grijs onder de titel in Wat.
  const kols = KOLOMMEN.filter(([c]) => k.kolommen.includes(c) && c !== 'info');
  const kolDef = kols.map(([c, t, b]) => ({ titel: t, breedte: b, vet: c === 'uur' }));
  const periodeNaam = { alles: 'Volledige planning', opbouw: 'Opbouw', event: 'Event', afbouw: 'Afbouw', datum: 'Periode' }[k.periode] || '';
  // Soorten kort: de weggelaten soorten als dat er weinig zijn, anders de gekozen of enkel het aantal.
  const alleSoorten = soortenVan(draaiboekRegels(f));
  const zonder = k.soorten ? alleSoorten.filter((x) => !k.soorten.includes(x)) : [];
  const soortTekst = !k.soorten ? '' : k.soorten.length <= 3 ? k.soorten.join(', ') : zonder.length <= 3 ? `zonder ${zonder.join(', ')}` : `${k.soorten.length} van ${alleSoorten.length} soorten`;
  const extra = [profielNaam ? `profiel ${profielNaam}` : '', k.bevestigd ? 'enkel bevestigd' : '', soortTekst].filter(Boolean).join(' · ');
  const dagTitel = (r) => `${datumVan(plan, r.anker, r.dag) ? datumTekst(datumVan(plan, r.anker, r.dag), true) : label(plan, r.anker, r.dag)}`;
  const faseVan = (r) => { const fz = fase(plan, r.anker, r.dag); return `${FASE_NAAM[fz] || ''} · ${label(plan, r.anker, r.dag)}`; };
  let eerste = true;
  const blad = (titel, sub) => { if (!eerste) doc.addPage(); eerste = false; return kop(doc, S, { titel, sub }); };
  const rijVan = (r) => kols.map(([c]) => celVan(r, c, k));

  // Overzicht in grote lijnen: per dag het aantal regels per soort en het eerste en laatste uur.
  if (k.overzicht) {
    let y = blad(`Draaiboek · ${plan.editie_naam || plan.naam}`, [periodeNaam, extra].filter(Boolean).join(' · '));
    const perDag = new Map();
    for (const r of regels) { if (!perDag.has(r.k)) perDag.set(r.k, []); perDag.get(r.k).push(r); }
    const rijen = [...perDag.values()].map((rs) => {
      const uren = rs.flatMap((r) => [r.uur, r.uurTot]).filter(Boolean).sort();
      const soorten = [...rs.reduce((m, r) => m.set(r.soort, (m.get(r.soort) || 0) + 1), new Map())].map(([s, n]) => `${s} ${n}`).join(' · ');
      const prog = rs.filter((r) => r.programma).map((r) => `${uurTekst(r)} ${r.wat}`.trim()).slice(0, 6).join('\n');
      return [dagTitel(rs[0]), faseVan(rs[0]), uren.length ? `${uren[0]}–${uren[uren.length - 1]}` : '', String(rs.length), soorten, prog];
    });
    tabel(doc, S, y, [{ titel: 'Dag', breedte: 2, vet: true }, { titel: 'Fase', breedte: 1.6 }, { titel: 'Van–tot', breedte: 1.2 }, { titel: 'Regels', breedte: 0.8, rechts: true }, { titel: 'Soorten', breedte: 3.6 }, { titel: 'Programma', breedte: 4.2 }], rijen,
      { opNieuwBlad: () => kop(doc, S, { titel: 'Overzicht (vervolg)' }) });
  }

  if (k.per === 'dag') {
    const perDag = new Map();
    for (const r of regels) { if (!perDag.has(r.k)) perDag.set(r.k, []); perDag.get(r.k).push(r); }
    let y = null;
    for (const rs of perDag.values()) {
      const titel = `Draaiboek · ${dagTitel(rs[0])}`; const sub = [faseVan(rs[0]), extra].filter(Boolean).join(' · ');
      if (k.dagBlad || y == null || y > onder(doc, S) - 30) y = blad(titel, sub);
      else { y += 4; letter(doc, S, 'bold'); doc.setFontSize(MAAT.kop); doc.setTextColor(...ZWART); doc.text(dagTitel(rs[0]), maten(doc).M, y + 4); letter(doc, S); doc.setFontSize(MAAT.klein); doc.setTextColor(...GRIJS); doc.text(faseVan(rs[0]), maten(doc).M, y + 8.4); y += 11; }
      y = tabel(doc, S, y, kolDef, rs.map(rijVan), { opNieuwBlad: () => kop(doc, S, { titel: `${titel} (vervolg)`, sub }) });
    }
  } else {
    const sleutelVan = k.per === 'soort' ? (r) => r.soort : (r) => r.wie || 'Niet toegewezen';
    const groepen = new Map();
    for (const r of regels) { const g = sleutelVan(r); if (!groepen.has(g)) groepen.set(g, []); groepen.get(g).push(r); }
    const kolMetDag = [{ titel: 'Dag', breedte: 1.6, vet: true }, ...kolDef];
    for (const [g, rs] of [...groepen].sort((a, b) => a[0].localeCompare(b[0], 'nl'))) {
      const titel = `Draaiboek · ${g}`;
      const y = blad(titel, [`${rs.length} regels`, extra].filter(Boolean).join(' · '));
      tabel(doc, S, y, kolMetDag, rs.map((r) => [dagNaam(plan, r.anker, r.dag), ...kols.map(([c]) => celVan(r, c, k))]),
        { opNieuwBlad: () => kop(doc, S, { titel: `${titel} (vervolg)` }) });
    }
  }
  voet(doc, S, { bron: `Draaiboek · ${plan.editie_naam || plan.naam}${profielNaam ? ` · ${profielNaam}` : ''}` });
  doc.save(`${plan.naam} - draaiboek${profielNaam ? ` ${profielNaam}` : ''}.pdf`);
  return regels.length;
}
