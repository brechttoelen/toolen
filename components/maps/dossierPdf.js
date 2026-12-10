'use client';

// Totaaldossier voor één partij (bv. een stad): alles wat zij voor dit plan leveren of ter beschikking stellen.
//   1. Overzicht: wat, hoeveel, van wanneer tot wanneer, met een kaartje
//   2. Materialen en reserveringen per soort, met het leverpunt
//   3. Leverplan: een blad per leverpunt (zoals het losse leverplan)
//   4. Stroomkasten van de gekozen beheerders die in gebruik zijn
//   5. Waterpunten van de gekozen beheerders die in gebruik zijn
// Alles komt uit het plan en de fiche; hier wordt niets bewaard.
import { jsPDF } from 'jspdf';
import { maps } from './db';
import { herkomstVan } from './stijl';
import { leverplanPdf, kaartMaker } from './leverPdf';
import { leverLijst, leverLabel, wanneerTekst, ophaalTekst, LEVER_KLEUR } from './leverpunten';
import { laadVasteAansluitingen, vastVoorPlan, SOORT_NAAM, BEHEERDERS, kvaVan } from './vasteAansluitingen';
import { waterBerekening, AANVRAAG } from './water';
import { soortenOverzicht } from '../fiche/reserveringen';
import { stroomOverzicht } from '../fiche/stroomOverzicht';

const W = 210; const H = 297; const M = 14; const B = W - 2 * M;
const GRIJS = [91, 100, 114]; const LIJN = [208, 213, 221]; const ZWART = [16, 24, 40]; const ROOD = [180, 35, 24];
const klein = (s) => String(s || '').trim().toLowerCase();
const BEHEER_NAAM = Object.fromEntries(BEHEERDERS);
const dagKort = (d) => { if (!d) return ''; const x = new Date(`${d}T12:00:00`); return Number.isNaN(x.getTime()) ? d : new Intl.DateTimeFormat('nl-BE', { day: 'numeric', month: 'short' }).format(x).replace(/\./g, ''); };
// Het standaardlettertype van de PDF kent geen pijl: voluit 'tot'.
const periode = (van, tot) => (van || tot ? `${dagKort(van) || '?'} tot ${dagKort(tot) || '?'}` : '');
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

// Wat er voor een partij in het plan zit: voor het keuzevenster (aantallen, beheerders) en voor de PDF.
export async function dossierGegevens({ plan, items, lagen = [], elementenMap = new Map() }) {
  const [alle, sp, lev] = await Promise.all([
    laadVasteAansluitingen().catch(() => []),
    maps().from('stroompunten').select('*').eq('plan_id', plan.id).then((r) => r.data || [], () => []),
    maps().from('leveranciers').select('id, naam').then((r) => r.data || [], () => []),
  ]);
  const vast = vastVoorPlan(alle, plan, items);
  const vaMap = new Map(alle.map((v) => [v.id, v]));
  let stroom = [];
  try {
    const o = stroomOverzicht({ plan, items, elementenMap, vast, stroompunten: sp, leveranciers: lev });
    const ruw = new Map(sp.map((p) => [p.id, p]));
    stroom = o.punten.filter((p) => p.vast).map((p) => ({ ...p, va: vaMap.get(ruw.get(p.id)?.vast_id) || null, status: ruw.get(p.id)?.status || '' })).filter((p) => p.va);
  } catch { stroom = sp.filter((p) => p.vast_id && vaMap.get(p.vast_id)).map((p) => ({ id: p.id, code: p.code || '', naam: p.naam, adres: '', gevraagd: p.aansluiting || '', draaitijd: '', va: vaMap.get(p.vast_id), status: p.status || '', pos: null })); }
  const water = waterBerekening({ items, vast, elementenMap, inst: plan?.instellingen?.water || null }).punten;
  const beheerders = [...new Set([...stroom.map((p) => p.va.beheerder), ...water.map((p) => p.va.beheerder)].filter(Boolean))];
  return { stroom, water, beheerders, lagenMap: new Map(lagen.map((l) => [l.id, l])) };
}
export const beheerderNaam = (b) => BEHEER_NAAM[b] || b;

export async function dossierPdf({ plan, items, lagen = [], elementenMap = new Map(), partij, delen = {}, beheerders = [], gegevens = null, voortgang = () => {} }) {
  const naam = String(partij || '').trim(); if (!naam) throw new Error('kies voor wie het dossier is');
  voortgang('Gegevens ophalen…');
  const g = gegevens || await dossierGegevens({ plan, items, lagen, elementenMap });
  const kies = new Set(beheerders);
  const stroom = delen.stroom === false ? [] : g.stroom.filter((p) => kies.has(p.va.beheerder));
  const water = delen.water === false ? [] : g.water.filter((p) => kies.has(p.va.beheerder));
  const std = plan?.instellingen?.leveranciers || null;
  const soorten = soortenOverzicht({ plan, leverancier: naam, items, elementenMap, lagenMap: g.lagenMap, herkomst: (i) => herkomstVan(i, elementenMap.get(i.element_id), std) });
  const punten = leverLijst(plan).filter((l) => klein(l.leverancier) === klein(naam)).sort((a, b) => (a.nr || 0) - (b.nr || 0));
  if (!soorten.length && !punten.length && !stroom.length && !water.length) throw new Error(`er staat niets van ${naam} in dit plan`);

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  const tekst0 = doc.text.bind(doc); doc.text = (t, ...r) => tekst0(typeof t === 'string' ? t.replace(/³/g, '3') : Array.isArray(t) ? t.map((x) => String(x).replace(/³/g, '3')) : t, ...r);
  const tekst = (t, x, y, { maat = 9, vet = false, kleur = ZWART, rechts = false, breed = null } = {}) => {
    doc.setFont('helvetica', vet ? 'bold' : 'normal'); doc.setFontSize(maat); doc.setTextColor(kleur[0], kleur[1], kleur[2]);
    let s = String(t ?? '');
    if (breed && doc.getTextWidth(s) > breed) { while (s.length > 1 && doc.getTextWidth(`${s}…`) > breed) s = s.slice(0, -1); s = `${s}…`; }
    doc.text(s, x, y, rechts ? { align: 'right' } : undefined);
  };
  const lijn = (y, kleur = LIJN) => { doc.setDrawColor(kleur[0], kleur[1], kleur[2]); doc.setLineWidth(0.2); doc.line(M, y, M + B, y); };
  const kader = (x, y, w, h) => { doc.setDrawColor(152, 162, 179); doc.setLineWidth(0.25); doc.rect(x, y, w, h); };
  const datum = new Date().toLocaleDateString('nl-BE', { day: 'numeric', month: 'short', year: 'numeric' });
  const voet = () => tekst([plan.naam, `Dossier ${naam}`, datum].filter(Boolean).join(' · '), M, H - 9, { maat: 7.5, kleur: GRIJS });
  let eerste = true; let y = 0;
  const blad = (titel, sub) => { if (!eerste) doc.addPage(); eerste = false; tekst(titel, M, 22, { maat: 18, vet: true }); if (sub) tekst(sub, M, 28, { maat: 9, kleur: GRIJS, breed: B }); voet(); y = 36; };
  const verder = (h = 6) => { y += h; if (y > H - 18) { doc.addPage(); voet(); y = 22; } };
  // Tabel: kolommen [titel, breedte, rechts], rijen met tekst die mag afbreken over meerdere regels.
  const tabel = (kolommen, rijen) => {
    let x = M; for (const [t, w, r] of kolommen) { tekst(t, r ? x + w - 2 : x, y, { maat: 8, vet: true, kleur: GRIJS, rechts: !!r }); x += w; }
    y += 2.5; lijn(y); y += 5;
    for (const rij of rijen) {
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
      const cellen = rij.cellen.map((c, i) => doc.splitTextToSize(String(c ?? ''), kolommen[i][1] - 3));
      const n = Math.max(1, ...cellen.map((c) => c.length));
      if (y + n * 4.3 > H - 16) { doc.addPage(); voet(); y = 22; }
      x = M;
      cellen.forEach((c, i) => { const [, w, r] = kolommen[i]; c.forEach((s, k) => tekst(s, r ? x + w - 2 : x, y + k * 4.3, { vet: i === 0 && rij.vet, kleur: rij.kleur?.[i] || (rij.stil ? GRIJS : ZWART), rechts: !!r })); x += w; });
      y += n * 4.3 + 1.2; lijn(y - 3, [238, 240, 243]); y += 1.6;
    }
  };
  const merk = (label, x, y0, kleur, maat = 6.5) => { doc.setFillColor(255, 255, 255); doc.setDrawColor(kleur[0], kleur[1], kleur[2]); doc.setLineWidth(0.7); doc.rect(x - maat / 2, y0 - maat / 2, maat, maat, 'FD'); doc.setFont('helvetica', 'bold'); doc.setFontSize(7); doc.setTextColor(kleur[0], kleur[1], kleur[2]); doc.text(String(label), x, y0 + 1, { align: 'center' }); };

  const stroomMerk = stroom.map((p, i) => ({ ...p, merk: p.code || String.fromCharCode(65 + (i % 26)) }));
  const waterMerk = water.map((p, i) => ({ ...p, merk: String(i + 1) }));
  const ORANJE = hex(LEVER_KLEUR); const STROOM = [14, 116, 144]; const WATER = [2, 132, 199];
  const alleMerken = [...punten.map((l) => ({ c: l.punt, t: leverLabel(l), k: ORANJE })), ...stroomMerk.map((p) => ({ c: p.va.geometrie?.coordinates, t: p.merk, k: STROOM })), ...waterMerk.map((p) => ({ c: p.va.geometrie?.coordinates, t: p.merk, k: WATER }))].filter((m) => Array.isArray(m.c));
  const kaartMet = async (km, merken, yk, hk) => {
    if (!km || !merken.length) return false;
    const k = merken.reduce((a, m) => [Math.min(a[0], m.c[0]), Math.min(a[1], m.c[1]), Math.max(a[2], m.c[0]), Math.max(a[3], m.c[1])], [Infinity, Infinity, -Infinity, -Infinity]);
    const beeld = await km.beeld({ type: 'FeatureCollection', features: [] }, k, hk, { maxZoom: 17.5, rand: 110 });
    if (beeld) doc.addImage(beeld, 'JPEG', M, yk, B, hk); kader(M, yk, B, hk);
    for (const m of merken) { const [x, yy] = km.punt(m.c, M, yk); merk(m.t, Math.max(M + 4, Math.min(M + B - 4, x)), Math.max(yk + 4, Math.min(yk + hk - 4, yy)), m.k); }
    return true;
  };
  let km = null;
  try {
    if (alleMerken.length) { voortgang('Kaart laden…'); km = await kaartMaker(plan, alleMerken[0].c); km.zetPlan({ type: 'FeatureCollection', features: [] }, { type: 'FeatureCollection', features: [] }); }
    const levDagen = punten.map((l) => l.dag).filter(Boolean).sort(); const ophDagen = punten.map((l) => l.ophaal_dag).filter(Boolean).sort();
    const res = soorten.flatMap((x) => x.reserveringen.map((v) => v.r));
    const resVan = res.map((r) => r.van).filter(Boolean).sort()[0]; const resTot = res.map((r) => r.tot).filter(Boolean).sort().pop();
    const watVan = water.map((p) => p.van).filter(Boolean).sort()[0]; const watTot = water.map((p) => p.tot).filter(Boolean).sort().pop();

    if (delen.overzicht !== false) {
      voortgang('Overzicht…');
      blad(`Dossier ${naam}`, [plan.naam, plan.editie_naam, plan.locatie].filter(Boolean).join(' · '));
      const rijen = [];
      if (soorten.length) rijen.push({ cellen: ['Materialen', soorten.slice(0, 8).map((x) => `${(x.reserveringen.length ? x.reserveringen.reduce((t, v) => t + v.r.aantal, 0) : x.getekend).toLocaleString('nl-BE')} ${x.naam}`).join(', ') + (soorten.length > 8 ? ` en ${soorten.length - 8} andere` : ''), periode(resVan, resTot)], vet: true });
      if (punten.length) rijen.push({ cellen: ['Leveringen', `${punten.length} ${punten.length === 1 ? 'leverpunt' : 'leverpunten'}`, levDagen.length ? periode(levDagen[0], levDagen[levDagen.length - 1]) : 'Nog geen dag'], vet: true });
      if (ophDagen.length) rijen.push({ cellen: ['Ophalingen', `${ophDagen.length} ${ophDagen.length === 1 ? 'leverpunt' : 'leverpunten'}`, periode(ophDagen[0], ophDagen[ophDagen.length - 1])], vet: true });
      if (stroom.length) rijen.push({ cellen: ['Stroom', `${stroom.length} ${stroom.length === 1 ? 'kast' : 'kasten'} in gebruik`, ''], vet: true });
      if (water.length) rijen.push({ cellen: ['Water', `${water.length} ${water.length === 1 ? 'punt' : 'punten'} · ${water.reduce((t, p) => t + (p.gevraagd || 0), 0).toLocaleString('nl-BE')} m³/u gevraagd`, periode(watVan, watTot)], vet: true });
      tabel([['Onderdeel', 30], ['Wat', B - 80], ['Periode', 50]], rijen);
      const hk = Math.min(130, H - 26 - y);
      if (hk > 50 && await kaartMet(km, alleMerken, y + 2, hk)) y += hk + 8;
    }

    if (delen.materialen !== false && soorten.length) {
      voortgang('Materialen…');
      blad('Materialen', 'Gereserveerd, toegewezen en bij welk leverpunt');
      const rijen = [];
      for (const x of soorten) {
        const waar = (delenL) => delenL.reduce((acc, d) => { const k = d.lp ? leverLabel(d.lp) : 'nog zonder leverpunt'; const al = acc.find((q) => q.k === k); if (al) al.n += d.n; else acc.push({ k, n: d.n }); return acc; }, []).map((q) => `${q.k}: ${q.n.toLocaleString('nl-BE')}`).join(' · ');
        if (x.reserveringen.length) x.reserveringen.forEach((v, i) => rijen.push({ cellen: [`${x.naam}${x.reserveringen.length > 1 ? ` (${i + 1})` : ''}`, v.r.aantal.toLocaleString('nl-BE'), v.toegewezen.toLocaleString('nl-BE'), periode(v.r.van, v.r.tot), waar(v.delen)], vet: true, kleur: v.vrij < 0 ? { 2: ROOD } : null }));
        else rijen.push({ cellen: [x.naam, '–', x.getekend.toLocaleString('nl-BE'), '', waar(x.delen)], vet: true });
      }
      tabel([['Wat', 58], ['Gereserveerd', 24, true], ['Toegewezen', 24, true], ['Periode', 34], ['Waar', B - 140]], rijen);
      if (punten.length) {
        verder(4); tekst('Leverpunten', M, y, { maat: 11, vet: true }); verder(7);
        tabel([['Punt', 14], ['Waar lossen', 62], ['Leveren', 46], ['Ophalen', B - 122]], punten.map((l) => ({ cellen: [leverLabel(l), l.naam || '', wanneerTekst(l) || 'Nog geen dag', ophaalTekst(l) || ''], vet: true })));
      }
    }

    if (delen.leverplan !== false && punten.length) {
      if (eerste) blad(`Dossier ${naam}`, [plan.naam, plan.editie_naam, plan.locatie].filter(Boolean).join(' · '));
      await leverplanPdf({ plan, items, lagen, elementenMap, leverancier: naam, doc, bewaren: false, zonderOverzicht: true, voortgang: (t) => voortgang(`Leverplan · ${t}`) });
      eerste = false;
    }

    if (stroomMerk.length) {
      voortgang('Stroomkasten…');
      blad('Stroomkasten', `${stroomMerk.length} ${stroomMerk.length === 1 ? 'kast' : 'kasten'} in gebruik · ${[...new Set(stroomMerk.map((p) => beheerderNaam(p.va.beheerder)))].join(', ')}`);
      if (await kaartMet(km, stroomMerk.map((p) => ({ c: p.va.geometrie?.coordinates, t: p.merk, k: STROOM })).filter((m) => Array.isArray(m.c)), y, 96)) y += 104;
      tabel([['Kast', 12], ['Naam en adres', 56], ['Beschikbaar', 26], ['Gevraagd', 30], ['Periode', B - 124]], stroomMerk.map((p) => ({ cellen: [p.merk, [p.va.naam || p.naam, p.adres || [p.va.adres, p.va.gemeente].filter(Boolean).join(', ')].filter(Boolean).join('\n'), kvaVan(p.va) ? `${kvaVan(p.va)} kVA` : (p.va.max_ampere ? `${p.va.max_ampere} A` : ''), p.gevraagd || '', p.draaitijd || 'Nog geen uren ingevuld'], vet: true })));
    }

    if (waterMerk.length) {
      voortgang('Waterpunten…');
      blad('Waterpunten', `${waterMerk.length} ${waterMerk.length === 1 ? 'punt' : 'punten'} in gebruik · ${[...new Set(waterMerk.map((p) => beheerderNaam(p.va.beheerder)))].join(', ')}`);
      if (await kaartMet(km, waterMerk.map((p) => ({ c: p.va.geometrie?.coordinates, t: p.merk, k: WATER })).filter((m) => Array.isArray(m.c)), y, 96)) y += 104;
      tabel([['Punt', 10], ['Naam en soort', 40], ['Gevraagd', 20, true], ['Darm', 14, true], ['Periode', 34], ['Aanvraag', 28], ['Wat eraan hangt', B - 146]], waterMerk.map((p) => ({ cellen: [p.merk, [p.va.naam || 'Waterpunt', SOORT_NAAM[p.va.soort] || ''].filter(Boolean).join('\n'), `${(p.gevraagd || 0).toLocaleString('nl-BE')} m³/u`, `${Math.round(p.lengte || 0)} m`, periode(p.van, p.tot) || 'Nog in te vullen', (AANVRAAG.find(([k]) => k === p.aanvraag) || AANVRAAG[0])[1], [p.verbruikers.map((v) => v.naam).join(', '), p.opmerking].filter(Boolean).join('\n')], vet: true })));
    }
  } finally { km?.weg(); }
  if (eerste) throw new Error('er is niets aangevinkt dat in het dossier kan');
  const schoon = (t) => String(t || '').replace(/[^\p{L}\p{N} ._-]+/gu, ' ').replace(/\s+/g, ' ').trim();
  doc.save(`Dossier - ${schoon(naam)} - ${schoon(plan.naam)}.pdf`);
}
