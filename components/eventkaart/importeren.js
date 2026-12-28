// Iconen inlezen: SVG, een Illustrator- of PDF-bestand (elke pagina of tekengebied is een icoon) of een iconenset (JSON).
import { leesSvgVormen, maakIcoon, kleurHex } from './icoon';
import { slugVan } from './slug';

const g = (n) => String(Math.round(n * 1000) / 1000);
const schoon = (n) => n.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').trim().slice(0, 80) || 'Icoon';
const PADEN = /^[MLCQZHVAmlcqzhvasSTt0-9.,\-+eE\s]*$/;
export function keurIcoon(x) { return x && typeof x.naam === 'string' && Array.isArray(x.vormen) && x.vormen.length > 0 && x.vormen.length < 400 && x.vormen.every((v) => typeof v.d === 'string' && v.d.length < 200000 && PADEN.test(v.d)); }

export async function leesIconen(bestand, { eigenKleuren = false } = {}) {
  const naam = schoon(bestand.name); const ext = bestand.name.split('.').pop().toLowerCase(); const maak = (n, vormen, extra = {}) => ({ sleutel: `eigen-${slugVan(n)}`.slice(0, 58), naam: n, categorie: 'Eigen', vormen, ...extra });
  if (ext === 'json') { let j; try { j = JSON.parse(await bestand.text()); } catch { throw new Error('Dit bestand is geen geldige iconenset.'); } const l = (Array.isArray(j) ? j : j.iconen || []).filter(keurIcoon); if (!l.length) throw new Error('In dit bestand staan geen iconen.'); return l.slice(0, 500).map((x) => ({ sleutel: slugVan(x.sleutel || `eigen-${x.naam}`).slice(0, 58), naam: x.naam.slice(0, 80), categorie: String(x.categorie || 'Eigen').slice(0, 40), kleur: kleurHex(x.kleur) || null, teken: kleurHex(x.teken) || null, vormen: x.vormen })); }
  if (ext === 'svg') { const v = maakIcoon(leesSvgVormen(await bestand.text()), { eigenKleuren }); if (!v?.length) throw new Error(`${bestand.name}: geen vormen gevonden. Zet teksten eerst om naar contouren.`); return [maak(naam, v)]; }
  if (ext === 'pdf' || ext === 'ai') { const P = await paginas(await bestand.arrayBuffer()); const uit = P.map((p, i) => ({ p, i })).map(({ p, i }) => { const v = maakIcoon(p, { eigenKleuren }); return v?.length ? maak(P.length > 1 ? `${naam} ${i + 1}` : naam, v) : null; }).filter(Boolean); if (!uit.length) throw new Error(`${bestand.name}: geen vormen gevonden. Bewaar een Illustrator-bestand met "PDF-compatibel bestand maken" aan.`); return uit; }
  throw new Error('Kies een SVG-, AI-, PDF- of JSON-bestand.');
}
// Elke pagina van een PDF als lijst vormen met kleur, in de maat van de pagina.
async function paginas(buf) {
  const { laadPdfjs } = await import('./pdfjs'); const lib = await laadPdfjs(); const doc = await lib.getDocument({ data: new Uint8Array(buf) }).promise; const uit = [];
  for (let n = 1; n <= Math.min(300, doc.numPages); n++) { const pg = await doc.getPage(n); const vp = pg.getViewport({ scale: 1 }); const L = await pg.getOperatorList(); uit.push({ vb: [0, 0, vp.width, vp.height], vormen: vormenUit(L, lib.OPS, vp.transform) }); }
  return uit;
}
export function vormenUit(L, O, start) {
  const maal = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]]; let M = start.slice(); let S = { vul: '#000000', lijn: '#000000', dikte: 1 }; const st = []; const uit = []; let pad = '';
  const P = (x, y) => `${g(M[0] * x + M[2] * y + M[4])} ${g(M[1] * x + M[3] * y + M[5])}`; const kl = (a) => { if (typeof a[0] === 'string') return a[0]; const v = Array.isArray(a[0]) || ArrayBuffer.isView(a[0]) ? [...a[0]] : [...a]; return `#${v.slice(0, 3).map((q) => Math.round(q <= 1 && v.every((z) => z <= 1) ? q * 255 : q).toString(16).padStart(2, '0')).join('')}`; };
  const leg = (soort) => { if (!pad) return; const vul = /fill/i.test(soort); const lijn = /stroke/i.test(soort); if (vul) uit.push({ d: pad, kleur: S.vul, ...(/eo/i.test(soort) ? { even: true } : {}) }); if (lijn) uit.push({ d: pad, kleur: S.lijn, lijn: S.dikte * Math.sqrt(Math.abs(M[0] * M[3] - M[1] * M[2])) }); pad = ''; };
  const naam = {}; for (const k of Object.keys(O)) naam[O[k]] = k;
  for (let i = 0; i < L.fnArray.length; i++) { const k = naam[L.fnArray[i]]; const a = L.argsArray[i] || [];
    if (k === 'save') st.push([M.slice(), { ...S }]); else if (k === 'restore') { const q = st.pop(); if (q) [M, S] = q; } else if (k === 'transform') M = maal(M, a); else if (k === 'setLineWidth') [S.dikte] = a; else if (/^setFill.*Color$/.test(k)) S.vul = kl(a); else if (/^setStroke.*Color$/.test(k)) S.lijn = kl(a);
    else if (k === 'paintFormXObjectBegin') { st.push([M.slice(), { ...S }]); if (a[0]) M = maal(M, a[0]); } else if (k === 'paintFormXObjectEnd') { const q = st.pop(); if (q) [M, S] = q; }
    else if (k === 'constructPath') { const los = Array.isArray(a[1]) && (ArrayBuffer.isView(a[1][0]) || a[1][0] === null) ? a[1][0] : null; if (los) { let p = 0; while (p < los.length) { const c = los[p++]; if (c === 0) { pad += `M${P(los[p], los[p + 1])}`; p += 2; } else if (c === 1) { pad += `L${P(los[p], los[p + 1])}`; p += 2; } else if (c === 2) { pad += `C${P(los[p], los[p + 1])} ${P(los[p + 2], los[p + 3])} ${P(los[p + 4], los[p + 5])}`; p += 6; } else if (c === 3) { pad += `Q${P(los[p], los[p + 1])} ${P(los[p + 2], los[p + 3])}`; p += 4; } else if (c === 4) pad += 'Z'; else break; } const doe = naam[a[0]] || ''; if (/fill|stroke/i.test(doe)) leg(doe); else pad = ''; } }
    else if (/^(eo)?fill|stroke/i.test(k || '') && !/Color/.test(k)) leg(k); else if (k === 'endPath') pad = '';
  }
  return uit;
}
