'use client';

// PDF Briefing van een externe partij (A4 staand), in de stijl van het leverplan. Blad 1: titel, de luchtfoto met
// de posten genummerd in de kleur van de partij en de planning per dag (uren, post, zone, rol, aantal). Daarna per
// post een blok met de zone, de rol, de tijdvakken en de instructie. Onderaan elk blad de bron en het bladnummer.
// Dezelfde PDF vanuit de deellink (onderdeel Crew) en vanuit de fiche (tab van de partij).
import { jsPDF } from 'jspdf';
import './pdfNaam';
import { kaartMaker } from './leverPdf';
import { urenTekst } from './crew';
import { naarGeojson } from './stijl';
import { metTekeningen } from './tekeningen';

const W = 210; const H = 297; const M = 14; const B = W - 2 * M;
const ZWART = [16, 24, 40]; const GRIJS = [91, 100, 114]; const LIJN = [208, 213, 221]; const BAND = [242, 244, 247];

export const CREW_T = {
  nl: { titel: 'Briefing', posten: (n) => `${n} ${n === 1 ? 'post' : 'posten'}`, plaatsen: (n) => `${n} ${n === 1 ? 'plaats' : 'plaatsen'}`, perDag: 'Planning per dag', perPost: 'Posten', uren: 'Uren', post: 'Post', zone: 'Zone', rol: 'Rol', aantal: 'Aantal', instructie: 'Instructie', zonderPlek: 'zonder vaste plek', geenUren: 'nog geen uren', geenDag: 'Geen dag', blad: (a, b) => `Blad ${a} van ${b}`, plusEen: '(+1) = loopt door tot de volgende dag', vervolg: 'vervolg', locale: 'nl-BE', leeg: 'Nog geen posten.' },
  fr: { titel: 'Briefing', posten: (n) => `${n} ${n === 1 ? 'poste' : 'postes'}`, plaatsen: (n) => `${n} ${n === 1 ? 'place' : 'places'}`, perDag: 'Planning par jour', perPost: 'Postes', uren: 'Heures', post: 'Poste', zone: 'Zone', rol: 'Rôle', aantal: 'Nombre', instructie: 'Instruction', zonderPlek: 'sans emplacement fixe', geenUren: "pas encore d'heures", geenDag: 'Sans jour', blad: (a, b) => `Page ${a} de ${b}`, plusEen: '(+1) = se termine le lendemain', vervolg: 'suite', locale: 'fr-BE', leeg: 'Pas encore de postes.' },
  en: { titel: 'Briefing', posten: (n) => `${n} ${n === 1 ? 'post' : 'posts'}`, plaatsen: (n) => `${n} ${n === 1 ? 'person' : 'people'}`, perDag: 'Schedule per day', perPost: 'Posts', uren: 'Hours', post: 'Post', zone: 'Zone', rol: 'Role', aantal: 'Number', instructie: 'Instruction', zonderPlek: 'no fixed location', geenUren: 'no hours yet', geenDag: 'No day', blad: (a, b) => `Page ${a} of ${b}`, plusEen: '(+1) = ends the next day', vervolg: 'continued', locale: 'en-GB', leeg: 'No posts yet.' },
};

const hexRgb = (h) => (/^#[0-9a-f]{6}$/i.test(h || '') ? [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) : ZWART);
const dagGeldig = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || '');
export const dagLang = (d, t = CREW_T.nl) => {
  if (!dagGeldig(d)) return t.geenDag;
  const s = new Date(`${d}T12:00:00Z`).toLocaleDateString(t.locale, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  return s[0].toUpperCase() + s.slice(1);
};
const dagKort = (d, t) => (dagGeldig(d) ? new Date(`${d}T12:00:00Z`).toLocaleDateString(t.locale, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }) : t.geenDag);
const uren = (s, t) => (!s.van || !s.tot ? t.geenUren : urenTekst(s).replace('-', ' – '));
const opTijd = (a, b) => `${a.dag || '9999'}${a.van || ''}`.localeCompare(`${b.dag || '9999'}${b.van || ''}`);

/** Genummerde posten met gesorteerde tijdvakken, gefilterd op een dag ('' = alle dagen). */
export function crewLijst(posten, dag = '') {
  return (posten || []).map((p, i) => ({ ...p, nr: i + 1, slots: [...(p.slots || [])].sort(opTijd) }))
    .map((p) => ({ ...p, op: p.slots.filter((s) => !dag || s.dag === dag) }))
    .filter((p) => !dag || p.op.length);
}
export const crewDagen = (posten) => [...new Set((posten || []).flatMap((p) => (p.slots || []).map((s) => s.dag)).filter(Boolean))].sort();

/**
 * d = { plan, partij: { naam, kleur }, posten, event?, organisatie?, items?, lagen?, elementen? } (zoals maps.deel_link_crew;
 * items/lagen/elementen = de extra lagen voor op de luchtfoto).
 * dag: enkel die dag. taal: nl, fr of en.
 */
export async function crewPdf(d, { dag = '', taal = 'nl', bewaren = true, voortgang = () => {} } = {}) {
  const t = CREW_T[taal] || CREW_T.nl;
  const kleur = hexRgb(d.partij?.kleur); const partij = d.partij?.naam || '';
  const lijst = crewLijst(d.posten, dag);
  const plaatsen = lijst.reduce((n, p) => n + p.op.reduce((m, s) => m + (Number(s.aantal) || 0), 0), 0);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  const tekst = (s, x, y, { maat = 9, vet = false, kl = ZWART, rechts = false, midden = false, breed = null } = {}) => {
    doc.setFont('helvetica', vet ? 'bold' : 'normal'); doc.setFontSize(maat); doc.setTextColor(kl[0], kl[1], kl[2]);
    let v = String(s ?? '');
    if (breed && doc.getTextWidth(v) > breed) { while (v.length > 1 && doc.getTextWidth(`${v}…`) > breed) v = v.slice(0, -1); v = `${v}…`; }
    doc.text(v, x, y, rechts ? { align: 'right' } : midden ? { align: 'center' } : undefined);
  };
  const snij = (s, w, maat = 9) => doc.setFont('helvetica', 'normal').setFontSize(maat).splitTextToSize(String(s || ''), w);
  const lijn = (x1, y1, x2, y2, kl = LIJN, dik = 0.2) => { doc.setDrawColor(kl[0], kl[1], kl[2]); doc.setLineWidth(dik); doc.line(x1, y1, x2, y2); };
  const nummer = (nr, x, y, r = 2.9) => { doc.setFillColor(...kleur); doc.setDrawColor(255, 255, 255); doc.setLineWidth(0.5); doc.circle(x, y, r, 'FD'); tekst(String(nr), x, y + 1.05, { maat: r > 2.6 ? 7.5 : 6.5, vet: true, kl: [255, 255, 255], midden: true }); };
  const kop = [d.event || d.plan?.editie_naam, d.plan?.locatie].filter(Boolean).join(' · ');
  const datum = new Date().toLocaleDateString(t.locale, { day: 'numeric', month: 'short', year: 'numeric' });
  const sub = [partij, t.posten(lijst.length), t.plaatsen(plaatsen), dag ? dagLang(dag, t) : null].filter(Boolean).join(' · ');

  // Titel van het eerste blad; een vervolgblad krijgt een korte kop.
  const titelBlok = () => {
    doc.setFillColor(...kleur); doc.rect(M, 12, 2.2, 15, 'F');
    tekst(t.titel, M + 5, 19, { maat: 18, vet: true }); doc.setFont('helvetica', 'bold'); doc.setFontSize(18); const tw = doc.getTextWidth(t.titel);
    tekst(sub, M + 5 + tw + 4, 19, { maat: 10, kl: GRIJS, breed: B - tw - 12 });
    if (kop) tekst(kop, M + 5, 25, { maat: 9, kl: GRIJS, breed: B - 6 });
    return 34;
  };
  const vervolgKop = (wat) => { doc.setFillColor(...kleur); doc.rect(M, 12, 2.2, 8, 'F'); tekst(`${t.titel} ${partij}`, M + 5, 17.5, { maat: 11, vet: true }); tekst(`${wat} · ${t.vervolg}`, M + B, 17.5, { maat: 9, kl: GRIJS, rechts: true }); return 27; };
  let y = titelBlok();
  const nieuwBlad = (wat) => { doc.addPage('a4', 'portrait'); y = vervolgKop(wat); };

  // 1. Luchtfoto met de posten (enkel posten met een plek).
  const metPlek = lijst.filter((p) => p.geometrie?.type === 'Point' && Array.isArray(p.geometrie.coordinates));
  if (metPlek.length && d.plan?.centrum) {
    voortgang('Luchtfoto maken');
    const xs = metPlek.map((p) => p.geometrie.coordinates[0]); const ys = metPlek.map((p) => p.geometrie.coordinates[1]);
    const kh = 105; let km = null;
    try {
      km = await kaartMaker(d.plan, [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]);
      // Extra lagen (gekozen in de deellink): getekend op de luchtfoto, onder de nummers van de posten.
      if (d.items?.length) {
        try {
          const { vormen, labels } = naarGeojson(d.items, new Map((d.lagen || []).map((l) => [l.id, l])), new Map(metTekeningen(d.elementen || []).map((e) => [e.id, e])), { camNamen: false });
          km.zetPlan(vormen, labels);
        } catch { /* zonder extra lagen */ }
      }
      const beeld = await km.beeld({ type: 'FeatureCollection', features: [] }, [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], kh, { maxZoom: 18, rand: 90 });
      if (beeld) {
        doc.addImage(beeld, 'JPEG', M, y, B, kh);
        for (const p of metPlek) { const [x, yy] = km.punt(p.geometrie.coordinates, M, y); if (x > M + 2 && x < M + B - 2 && yy > y + 2 && yy < y + kh - 2) nummer(p.nr, x, yy, 3.1); }
        doc.setDrawColor(152, 162, 179); doc.setLineWidth(0.25); doc.rect(M, y, B, kh);
        y += kh + 8;
      }
    } catch { /* zonder luchtfoto */ } finally { km?.weg(); }
  }

  // 2. Planning per dag: één band per dag, daaronder de tijdvakken op uur.
  voortgang('Planning');
  const K = { uren: M + 1.5, nr: M + 33, post: M + 38.5, zone: M + 100, rol: M + 140, aantal: M + B - 1.5 };
  const tabelKop = () => {
    doc.setFillColor(...ZWART); doc.rect(M, y, B, 7, 'F');
    [[t.uren, K.uren], [t.post, K.nr - 1.5], [t.zone, K.zone], [t.rol, K.rol]].forEach(([s, x]) => tekst(s, x, y + 4.8, { maat: 8.5, vet: true, kl: [255, 255, 255] }));
    tekst(t.aantal, K.aantal, y + 4.8, { maat: 8.5, vet: true, kl: [255, 255, 255], rechts: true });
    y += 12;
  };
  if (y > H - 50) nieuwBlad(t.perDag);
  tekst(t.perDag, M, y, { maat: 12, vet: true }); y += 4;
  tabelKop();
  const dagen = [...new Set(lijst.flatMap((p) => p.op.map((s) => s.dag || '')))].sort((a, b) => (a || '9999').localeCompare(b || '9999'));
  for (const dg of dagen) {
    const regels = lijst.flatMap((p) => p.op.filter((s) => (s.dag || '') === dg).map((s) => ({ p, s }))).sort((a, b) => String(a.s.van || '99').localeCompare(String(b.s.van || '99')) || a.p.nr - b.p.nr);
    const tot = regels.reduce((n, r) => n + (Number(r.s.aantal) || 0), 0);
    if (y + 16 > H - 16) { nieuwBlad(t.perDag); tabelKop(); }
    doc.setFillColor(...BAND); doc.rect(M, y - 4.6, B, 6.6, 'F');
    tekst(dagLang(dg, t), K.uren, y, { maat: 9.5, vet: true }); tekst(t.plaatsen(tot), K.aantal, y, { maat: 8.5, kl: GRIJS, rechts: true });
    y += 7;
    for (const { p, s } of regels) {
      const zone = [p.zone?.naam, p.algemeen ? t.zonderPlek : null].filter(Boolean).join(' · ');
      const naamR = snij(p.naam || `${t.post} ${p.nr}`, K.zone - K.post - 3).slice(0, 2); const zoneR = snij(zone, K.rol - K.zone - 3, 8.5).slice(0, 2); const rolR = snij(p.rol || '', K.aantal - K.rol - 12, 8.5).slice(0, 2);
      const h = Math.max(naamR.length, zoneR.length, rolR.length, 1) * 4.2 + 2.4;
      if (y + h > H - 16) { nieuwBlad(t.perDag); tabelKop(); }
      tekst(uren(s, t), K.uren, y, { maat: 9 });
      nummer(p.nr, K.nr, y - 1.1, 2.3);
      naamR.forEach((v, k) => tekst(v, K.post, y + k * 4.2, { vet: k === 0 }));
      zoneR.forEach((v, k) => tekst(v, K.zone, y + k * 4.2, { maat: 8.5, kl: GRIJS }));
      rolR.forEach((v, k) => tekst(v, K.rol, y + k * 4.2, { maat: 8.5 }));
      tekst(String(Number(s.aantal) || 0), K.aantal, y, { vet: true, rechts: true });
      y += h; lijn(M, y - 3.6, M + B, y - 3.6, [232, 235, 239]);
    }
    y += 2;
  }
  if (!lijst.length) { tekst(t.leeg, M, y, { kl: GRIJS }); y += 8; }
  if (lijst.some((p) => p.op.some((s) => s.van && s.tot && s.tot <= s.van))) { tekst(t.plusEen, M, y, { maat: 7.5, kl: GRIJS }); y += 6; }

  // 3. Per post: zone, rol, tijdvakken en de instructie.
  voortgang('Posten');
  if (lijst.length) {
    y += 4;
    if (y > H - 50) nieuwBlad(t.perPost);
    tekst(t.perPost, M, y, { maat: 12, vet: true }); y += 7;
  }
  for (const p of lijst) {
    const zone = [p.zone?.naam, p.algemeen ? t.zonderPlek : null, p.rol].filter(Boolean).join(' · ');
    const instr = p.instructie ? snij(p.instructie, B - 18) : [];
    const sl = p.op.length ? p.op : [];
    const h = 11 + Math.max(1, sl.length) * 4.6 + (instr.length ? instr.length * 4.3 + 6 : 0) + 4;
    if (y + Math.min(h, 60) > H - 16) nieuwBlad(t.perPost);
    const y0 = y;
    nummer(p.nr, M + 3.2, y - 1.2, 3.1);
    tekst(p.naam || `${t.post} ${p.nr}`, M + 9, y, { maat: 10.5, vet: true, breed: B - 12 });
    if (zone) tekst(zone, M + 9, y + 4.8, { maat: 8.5, kl: GRIJS, breed: B - 12 });
    y += 10.5;
    if (!sl.length) { tekst(t.geenUren, M + 9, y, { kl: GRIJS }); y += 4.6; }
    for (const s of sl) {
      if (y > H - 18) { nieuwBlad(t.perPost); }
      tekst(dagKort(s.dag, t), M + 9, y); tekst(uren(s, t), M + 42, y); tekst(t.plaatsen(Number(s.aantal) || 0), M + B, y, { vet: true, rechts: true });
      y += 4.6;
    }
    if (instr.length) {
      y += 1.5;
      for (let k = 0; k < instr.length; k += 1) {
        if (y > H - 18) { nieuwBlad(t.perPost); }
        doc.setFillColor(...BAND); doc.rect(M + 9, y - (k === 0 ? 4.4 : 3.3), B - 9, k === 0 ? 5.4 : 4.3, 'F');
        if (k === instr.length - 1) doc.rect(M + 9, y + 1, B - 9, 1.2, 'F');
        tekst(instr[k], M + 12, y); y += 4.3;
      }
      y += 1.5;
    }
    y += 3; if (y0 < y) lijn(M, y - 2.6, M + B, y - 2.6);
    y += 3;
  }

  // Voet op elk blad.
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i += 1) {
    doc.setPage(i);
    tekst([d.plan?.naam, `${t.titel} ${partij}`, datum].filter(Boolean).join(' · '), M, H - 9, { maat: 7.5, kl: GRIJS, breed: B - 30 });
    tekst(t.blad(i, n), M + B, H - 9, { maat: 7.5, kl: GRIJS, rechts: true });
  }
  const schoon = (s) => String(s || '').replace(/[^\p{L}\p{N} ._-]+/gu, ' ').replace(/\s+/g, ' ').trim();
  const naam = `${t.titel} - ${schoon(partij) || 'partij'}${dag ? ` - ${dag}` : ''}.pdf`;
  if (bewaren) doc.save(naam);
  return { doc, naam };
}
