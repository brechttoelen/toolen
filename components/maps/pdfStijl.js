'use client';

// Eén stijl voor elke PDF. Kop en voet komen uit de huisstijl van het event (plan.instellingen.pdf_stijl):
// logo links boven, beeld rechts boven, beeld links onder, titelbalk, lettertype, datum, bladnummer en bronregel.
// Zonder eigen stijl: het logo van de organisatie en een zwarte titelbalk.
//
// Gewone bladen:   const S = await laadPdfStijl(plan); const doc = nieuwDoc(S, { formaat: 'a4', richting: 'p' });
//                  let y = kop(doc, S, { titel, sub }); ... tabel(doc, S, y, kolommen, rijen) ...; voet(doc, S, { bron });
// Technische plannen: technischBlad(doc, S, { tekening, schaal, legende, revisies }) geeft het tekenvlak terug.
import { publiekeUrl } from './db';
import { getOrganisatie, merkKort } from './merk';

export const ZWART = [16, 24, 40];
export const GRIJS = [91, 100, 114];
export const LIJN = [208, 213, 221];
export const ZACHT = [238, 240, 243];
export const MAAT = { titel: 13.5, kop: 12, tekst: 9.5, klein: 8, mini: 7.5 };

export const STANDAARD = { balk: '#000000', balkTekst: '#FFFFFF', datum: true, bladnummer: 'blad', bron: true, kaartLogo: true, lettertype: null, logo: null, rechtsboven: null, linksonder: null };
export const stijlVan = (plan) => ({ ...STANDAARD, ...(plan?.instellingen?.pdf_stijl || {}) });

const hexRgb = (h, terug = [0, 0, 0]) => { const m = String(h || '').match(/^#?([0-9a-f]{6})$/i); if (!m) return terug; const n = parseInt(m[1], 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const pad2 = (n) => String(n).padStart(2, '0');
export const nuTekst = (d = new Date()) => `${pad2(d.getDate())}-${pad2(d.getMonth() + 1)}-${d.getFullYear()} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;

// Beelden en lettertypes: één keer laden per url.
const cache = new Map();
async function alsDataUrl(url) {
  const r = await fetch(url, { mode: 'cors' }); if (!r.ok) throw new Error('niet geladen');
  const blob = await r.blob();
  return new Promise((ok, nok) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = nok; f.readAsDataURL(blob); });
}
export async function beeldVan(bron) {
  if (!bron) return null;
  const url = /^(https?:|data:)/.test(bron) ? bron : bron.startsWith('/') ? (typeof window !== 'undefined' ? window.location.origin : '') + bron : publiekeUrl(bron);
  if (cache.has(url)) return cache.get(url);
  const p = (async () => {
    try {
      const ruw = url.startsWith('data:') ? url : await alsDataUrl(url);
      // Altijd als PNG (jsPDF kent geen webp of svg); de verhouding uit het beeld zelf.
      const im = await new Promise((ok, nok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = nok; i.src = ruw; });
      const s = Math.min(1, 1600 / Math.max(im.naturalWidth, im.naturalHeight));
      const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(im.naturalWidth * s)); c.height = Math.max(1, Math.round(im.naturalHeight * s));
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      return { data: c.toDataURL('image/png'), ratio: c.width / c.height };
    } catch { return null; }
  })();
  cache.set(url, p);
  return p;
}
async function lettertypeVan(bron) {
  if (!bron) return null;
  const url = publiekeUrl(bron);
  if (cache.has(url)) return cache.get(url);
  const p = (async () => { try { const d = await alsDataUrl(url); return d.slice(d.indexOf(',') + 1); } catch { return null; } })();
  cache.set(url, p);
  return p;
}

// Het plan dat nu open staat (kaart of fiche): voor exports die zelf geen plan meekrijgen (bouwers).
let actief = null;
export function zetActiefPlan(p) { actief = p || null; }

// Laadt de stijl van het event met de beelden als data. Werkt ook zonder plan (dan de standaard).
export async function laadPdfStijl(planIn) {
  const plan = planIn?.instellingen ? planIn : (actief && (!planIn?.id || planIn.id === actief.id) ? { ...actief, ...(planIn || {}), instellingen: actief.instellingen } : planIn);
  const s = stijlVan(plan);
  const org = getOrganisatie()?.huisstijl;
  const [logo, rechtsboven, linksonder, normaal, vet] = await Promise.all([
    beeldVan(s.logo || org?.logo_licht || org?.logo_donker || null), beeldVan(s.rechtsboven), beeldVan(s.linksonder),
    lettertypeVan(s.lettertype?.normaal), lettertypeVan(s.lettertype?.vet),
  ]);
  return {
    ...s, logo, rechtsboven, linksonder, letters: normaal ? { normaal, vet: vet || normaal, naam: s.lettertype?.naam || 'Eigen' } : null,
    balkRgb: hexRgb(s.balk, [0, 0, 0]), balkTekstRgb: hexRgb(s.balkTekst, [255, 255, 255]),
    event: plan?.editie_naam || plan?.naam || '', organisatie: merkKort(), gemaakt: nuTekst(),
  };
}

// Lettertype in dit document zetten (opgeladen TTF of Helvetica).
function letters(doc, S) {
  if (!S?.letters || doc.__eigenLetters) return;
  try {
    doc.addFileToVFS('eigen-normaal.ttf', S.letters.normaal); doc.addFont('eigen-normaal.ttf', 'eigen', 'normal');
    doc.addFileToVFS('eigen-vet.ttf', S.letters.vet); doc.addFont('eigen-vet.ttf', 'eigen', 'bold');
    doc.__eigenLetters = true;
  } catch { S.letters = null; }
}
export function letter(doc, S, dikte = 'normal') {
  letters(doc, S);
  try { doc.setFont(S?.letters && doc.__eigenLetters ? 'eigen' : 'helvetica', dikte); } catch { doc.setFont('helvetica', dikte); }
}

export function maten(doc) {
  const W = doc.internal.pageSize.getWidth(); const H = doc.internal.pageSize.getHeight();
  const groot = Math.max(W, H) > 400; // A3 of groter
  const M = groot ? 12 : 14;
  return { W, H, M, B: W - 2 * M, groot };
}

// Beeld in een hoek op een vaste hoogte (mm), met behoud van verhouding.
function hoekBeeld(doc, b, hoek, h) {
  if (!b) return;
  const { W, H } = maten(doc); const w = h * b.ratio;
  const x = hoek.includes('rechts') ? W - w : 0; const y = hoek.includes('onder') ? H - h : 0;
  try { doc.addImage(b.data, 'PNG', x, y, w, h, undefined, 'FAST'); } catch { /* beeld dat niet past */ }
}

// Kop van een blad. Geeft de y terug waar de inhoud begint.
// opties: titel, sub, compact (vervolgblad: enkel titelbalk zonder beelden is niet gewenst, dus altijd volledig).
export function kop(doc, S, { titel = '', sub = '' } = {}) {
  const { W, M, B } = maten(doc);
  doc.setTextColor(...ZWART);
  hoekBeeld(doc, S.rechtsboven, 'rechtsboven', 28);
  if (S.logo) {
    const lh = 8.7; const lw = Math.min(72, lh * S.logo.ratio); const h = lw / S.logo.ratio;
    try { doc.addImage(S.logo.data, 'PNG', 8.7, 9.3 + (lh - h) / 2, lw, h, undefined, 'FAST'); } catch { /* */ }
  } else { letter(doc, S, 'bold'); doc.setFontSize(MAAT.kop); doc.text(S.organisatie || '', M, 15); }
  if (S.datum) { letter(doc, S); doc.setFontSize(MAAT.mini); doc.setTextColor(128, 128, 128); doc.text(S.gemaakt, W - 31.7, 23, { align: 'right' }); }
  let y = 25.4;
  if (titel) {
    letter(doc, S, 'bold'); doc.setFontSize(MAAT.titel);
    const regels = doc.splitTextToSize(String(titel), B - 5);
    const h = 3 + regels.length * 5.6;
    doc.setFillColor(...S.balkRgb); doc.rect(M, y, B, h, 'F');
    doc.setTextColor(...S.balkTekstRgb); doc.text(regels, M + 2.6, y + 1.4 + 4.2);
    y += h + 2.4;
  }
  if (sub) {
    letter(doc, S); doc.setFontSize(MAAT.tekst); doc.setTextColor(...GRIJS);
    const regels = doc.splitTextToSize(String(sub), B); doc.text(regels, M, y + 3.4); y += 2 + regels.length * 4.2;
  }
  doc.setTextColor(...ZWART); letter(doc, S);
  return y + 3;
}

// Onderste rand van het bruikbare vlak (boven de voet).
export const onder = (doc, S) => maten(doc).H - (S?.linksonder ? 30 : 14);

// Voet op elk blad (achteraf, zodat het totaal gekend is): beeld links onder, bronregel, bladnummer rechts onder.
export function voet(doc, S, { bron = '', blad = null } = {}) {
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i += 1) {
    if (doc.__zonderVoet?.has(i) || doc.__voetKlaar?.has(i)) continue;
    doc.setPage(i);
    if (!doc.__voetKlaar) doc.__voetKlaar = new Set();
    doc.__voetKlaar.add(i);
    const { W, H, M } = maten(doc);
    hoekBeeld(doc, S.linksonder, 'linksonder', 28);
    letter(doc, S); doc.setFontSize(MAAT.mini); doc.setTextColor(...GRIJS);
    if (S.bron) {
      const t = bron || [S.event, S.organisatie].filter(Boolean).join(' · ');
      const x = S.linksonder ? Math.max(M, 28 * S.linksonder.ratio + 4) : M;
      doc.text(t, x, H - 7, { maxWidth: W - x - 40 });
    }
    if (S.bladnummer !== 'geen') { letter(doc, S, 'bold'); doc.setTextColor(...ZWART); doc.setFontSize(MAAT.klein); doc.text(S.bladnummer === 'nr' ? String(i) : blad ? blad(i, n) : `Blad ${i} / ${n}`, W - M, H - 7, { align: 'right' }); }
  }
  doc.setTextColor(...ZWART);
}
// Een blad zonder voet (bv. een drukbestand op ware grootte).
export function zonderVoet(doc, i = doc.getCurrentPageInfo().pageNumber) { if (!doc.__zonderVoet) doc.__zonderVoet = new Set(); doc.__zonderVoet.add(i); }

export function sectie(doc, S, y, tekst) {
  const { M, B } = maten(doc);
  letter(doc, S, 'bold'); doc.setFontSize(MAAT.kop); doc.setTextColor(...ZWART); doc.text(String(tekst), M, y + 4.6);
  doc.setDrawColor(...ZWART); doc.setLineWidth(0.4); doc.line(M, y + 6.6, M + B, y + 6.6);
  letter(doc, S);
  return y + 10;
}

// Tabel met kop en scheidingslijnen. kolommen: [{ titel, breedte (fractie), vet?, rechts? }]; rijen: arrays van tekst.
// opties.opNieuwBlad(): tekent de kop op het volgende blad en geeft de nieuwe y terug.
export function tabel(doc, S, y, kolommen, rijen, { opNieuwBlad, maat = MAAT.klein, kopMaat = MAAT.mini, x0, breedte } = {}) {
  const { M, B } = maten(doc);
  const X = x0 ?? M; const BR = breedte ?? B;
  const totaal = kolommen.reduce((s, k) => s + (k.breedte || 1), 0);
  const ws = kolommen.map((k) => ((k.breedte || 1) / totaal) * BR);
  const xs = ws.map((_, i) => X + ws.slice(0, i).reduce((a, b) => a + b, 0));
  const lh = maat * 0.42;
  const tekenKop = (yy) => {
    letter(doc, S, 'bold'); doc.setFontSize(kopMaat); doc.setTextColor(...GRIJS);
    kolommen.forEach((k, i) => doc.text(String(k.titel || ''), k.rechts ? xs[i] + ws[i] - 1.5 : xs[i] + 1.5, yy + 4, k.rechts ? { align: 'right' } : undefined));
    doc.setDrawColor(...ZWART); doc.setLineWidth(0.4); doc.line(X, yy + 5.8, X + BR, yy + 5.8);
    return yy + 6.6;
  };
  y = tekenKop(y);
  const grens = onder(doc, S) - 4;
  rijen.forEach((rij, ri) => {
    // Een cel is tekst, of { hoofd, detail }: de hoofdtitel vet, de details eronder kleiner en grijs.
    const dm = maat - 1; const dlh = dm * 0.42;
    const cellen = rij.map((c, i) => {
      const tweedelig = c && typeof c === 'object' && !Array.isArray(c);
      const vet = tweedelig || (typeof kolommen[i].vet === 'function' ? kolommen[i].vet(rij, ri) : kolommen[i].vet);
      letter(doc, S, vet ? 'bold' : 'normal'); doc.setFontSize(maat);
      const hoofd = doc.splitTextToSize(tweedelig ? String(c.hoofd ?? '') : c == null ? '' : String(c), ws[i] - 3);
      letter(doc, S); doc.setFontSize(dm);
      const detail = tweedelig && c.detail ? doc.splitTextToSize(String(c.detail), ws[i] - 3) : [];
      return { hoofd, detail, vet, hoogte: hoofd.length * lh + (detail.length ? 0.8 + detail.length * dlh : 0) };
    });
    const h = Math.max(lh, ...cellen.map((c) => c.hoogte)) + 3.2;
    if (y + h > grens) {
      doc.addPage();
      y = opNieuwBlad ? opNieuwBlad() : kop(doc, S, {});
      y = tekenKop(y);
    }
    cellen.forEach((c, i) => {
      const k = kolommen[i]; const x = k.rechts ? xs[i] + ws[i] - 1.5 : xs[i] + 1.5; const opt = k.rechts ? { align: 'right' } : undefined;
      letter(doc, S, c.vet ? 'bold' : 'normal'); doc.setFontSize(maat); doc.setTextColor(...ZWART);
      doc.text(c.hoofd, x, y + 1.6 + lh * 0.8, opt);
      if (c.detail.length) { letter(doc, S); doc.setFontSize(dm); doc.setTextColor(...GRIJS); doc.text(c.detail, x, y + 1.6 + c.hoofd.length * lh + 0.8 + dlh * 0.8, opt); }
    });
    y += h;
    if (ri < rijen.length - 1) { doc.setDrawColor(...LIJN); doc.setLineWidth(0.2); doc.line(X, y, X + BR, y); }
  });
  letter(doc, S);
  return y + 2;
}

// Technisch blad: dun kader met rasterverwijzingen, rechts een kolom met legende, revisies en titelblok.
// Geeft het tekenvlak { x, y, w, h } en de kolom { x, y, w, h } voor de legende terug.
export const technischVlak = (W, H) => { const m = 7; const kol = Math.min(80, Math.max(62, W * 0.2)); return { x: m, y: m, w: W - 2 * m - kol, h: H - 2 * m, kol }; };
export function technischBlad(doc, S, { project, tekening = '', schaal = '', formaat = '', fase = '', revisies = [], blad = '', getekend = '' } = {}) {
  const { W, H } = maten(doc);
  const m = 7; const { kol } = technischVlak(W, H);
  const X0 = m; const Y0 = m; const X1 = W - m; const Y1 = H - m;
  doc.setTextColor(...GRIJS); letter(doc, S); doc.setFontSize(5.5);
  for (let i = 0; i < 8; i += 1) { const x = X0 + ((i + 0.5) * (X1 - X0)) / 8; doc.text(String(i + 1), x, Y0 - 1.2, { align: 'center' }); doc.text(String(i + 1), x, Y1 + 2.8, { align: 'center' }); }
  for (let i = 0; i < 6; i += 1) { const y = Y0 + ((i + 0.5) * (Y1 - Y0)) / 6 + 1; const c = 'ABCDEF'[i]; doc.text(c, X0 - 2.4, y, { align: 'center' }); doc.text(c, X1 + 2.4, y, { align: 'center' }); }
  doc.setDrawColor(...ZWART); doc.setLineWidth(0.5); doc.rect(X0, Y0, X1 - X0, Y1 - Y0);
  const KX = X1 - kol;
  doc.setLineWidth(0.3); doc.line(KX, Y0, KX, Y1);
  // Titelblok onderaan de kolom.
  const rij = 7.4; const v = [['PROJECT', project || S.event || ''], ['TEKENING', tekening, true]];
  const paren = [['SCHAAL', schaal], ['FORMAAT', formaat], ['DATUM', S.gemaakt], ['FASE', fase], ['GETEKEND', getekend || S.organisatie || 'Toolen Maps'], ['BLAD', blad]];
  const logoH = 11; const tbH = logoH + v.length * rij + Math.ceil(paren.length / 2) * rij;
  let y = Y1 - tbH;
  doc.line(KX, y, X1, y);
  if (S.logo) { const lw = Math.min(kol - 6, (logoH - 3) * S.logo.ratio); try { doc.addImage(S.logo.data, 'PNG', KX + 3, y + (logoH - lw / S.logo.ratio) / 2, lw, lw / S.logo.ratio, undefined, 'FAST'); } catch { /* */ } }
  else { letter(doc, S, 'bold'); doc.setFontSize(9); doc.setTextColor(...ZWART); doc.text(S.organisatie || '', KX + 3, y + 7); }
  y += logoH;
  const veld = (x, yy, w, label, waarde, vet) => {
    doc.setDrawColor(...ZWART); doc.setLineWidth(0.3); doc.line(x, yy, x + w, yy);
    letter(doc, S); doc.setFontSize(4.6); doc.setTextColor(...GRIJS); doc.text(label, x + 1.6, yy + 2.3);
    letter(doc, S, vet ? 'bold' : 'normal'); doc.setFontSize(vet ? 7.6 : 6.6); doc.setTextColor(...ZWART);
    doc.text(doc.splitTextToSize(String(waarde || ''), w - 3)[0] || '', x + 1.6, yy + 5.9);
  };
  for (const [l, w, vet] of v) { veld(KX, y, kol, l, w, vet); y += rij; }
  for (let i = 0; i < paren.length; i += 2) {
    veld(KX, y, kol / 2, ...paren[i]); if (paren[i + 1]) veld(KX + kol / 2, y, kol / 2, ...paren[i + 1]);
    doc.line(KX + kol / 2, y, KX + kol / 2, y + rij); y += rij;
  }
  // Revisies boven het titelblok.
  const revs = revisies.length ? revisies : [{ rev: 'A', datum: S.gemaakt.slice(0, 10), wat: 'Eerste uitgave' }];
  const revH = 4 + 6.6 + revs.length * 5.6 + 1.5;
  const ry = Y1 - tbH - revH;
  doc.setDrawColor(...ZWART); doc.line(KX, ry, X1, ry);
  letter(doc, S, 'bold'); doc.setFontSize(5.6); doc.setTextColor(...ZWART); doc.text('REVISIES', KX + 2, ry + 3.6);
  tabel(doc, S, ry + 4, [{ titel: 'Rev', breedte: 1.4 }, { titel: 'Datum', breedte: 2.8 }, { titel: 'Omschrijving', breedte: 5.8 }], revs.map((r) => [r.rev, r.datum, r.wat]), { x0: KX + 1, breedte: kol - 2, maat: 5.6, kopMaat: 5 });
  letter(doc, S, 'bold'); doc.setFontSize(5.6); doc.setTextColor(...ZWART); doc.text('LEGENDE', KX + 2, Y0 + 4);
  letter(doc, S);
  return { vlak: { x: X0, y: Y0, w: KX - X0, h: Y1 - Y0 }, kolom: { x: KX + 2, y: Y0 + 6, w: kol - 4, h: ry - Y0 - 8 } };
}

// Noordpijl en schaalbalk links onder in het tekenvlak. meterPerMm: hoeveel meter één mm op papier is.
export function noordEnSchaal(doc, S, vlak, meterPerMm) {
  const x = vlak.x + 4; const y = vlak.y + vlak.h - 4;
  const stappen = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000];
  const doel = 40 * (meterPerMm || 1); const stap = stappen.find((s) => s * 4 >= doel / 1.4) || 1000; const len = (stap * 4) / (meterPerMm || 1);
  const w = len + 22; const h = 12;
  doc.setFillColor(255, 255, 255); doc.setDrawColor(...ZWART); doc.setLineWidth(0.25); doc.rect(x, y - h, w, h, 'FD');
  doc.setFillColor(...ZWART); doc.triangle(x + 6, y - h + 1.6, x + 3.6, y - 3.4, x + 8.4, y - 3.4, 'F');
  letter(doc, S, 'bold'); doc.setFontSize(5.6); doc.setTextColor(...ZWART); doc.text('N', x + 6, y - 1, { align: 'center' });
  const sx = x + 14; const sy = y - h + 4;
  for (let i = 0; i < 4; i += 1) { if (i % 2 === 0) doc.rect(sx + (i * len) / 4, sy, len / 4, 1.6, 'F'); }
  doc.rect(sx, sy, len, 1.6);
  letter(doc, S); doc.setFontSize(5);
  for (let i = 0; i <= 4; i += 1) doc.text(i === 4 ? `${stap * 4} m` : String(stap * i), sx + (i * len) / 4, sy + 4.6, { align: 'center' });
}
