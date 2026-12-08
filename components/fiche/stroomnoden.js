// Stroomnoden: wat de stroomleverancier moet weten, per stroompunt. Een stroompunt is een plek waar stroom vandaan
// komt (generatorset, vaste aansluiting, of nog te bepalen) en bestaat los van de kaart. Hier staat enkel het
// rekenwerk; het scherm zit in TabStroom.

export const SOORTEN = [['opwekking', 'Eigen opwekking'], ['vast', 'Vaste aansluiting'], ['onbepaald', 'Nog te bepalen']];
export const STATUS = [['concept', 'Concept'], ['verstuurd', 'Verstuurd'], ['bevestigd', 'Bevestigd']];
export const ONDERDELEN = [['generator', 'Generator'], ['batterij', 'Batterij'], ['tank', 'Brandstoftank']];
export const naamVan = (lijst, k) => (lijst.find(([x]) => x === k) || [null, ''])[1];
export const nieuwId = () => (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2));

// Letter van een stroompunt: A … Z, daarna AA, AB, …
export function codeVan(i) {
  let n = Math.max(0, Math.floor(i)); let uit = '';
  do { uit = String.fromCharCode(65 + (n % 26)) + uit; n = Math.floor(n / 26) - 1; } while (n >= 0);
  return uit;
}
// Eerste vrije letter die nog geen stroompunt van dit plan heeft.
export function vrijeCode(punten) {
  const bezet = new Set((punten || []).map((p) => (p.code || '').trim().toUpperCase()).filter(Boolean));
  for (let i = 0; i < 702; i++) { const c = codeVan(i); if (!bezet.has(c)) return c; }
  return '';
}

const minuten = (u) => { const m = /^(\d{1,2}):(\d{2})/.exec(String(u || '')); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
// Duur van één lijn in minuten. Een einde op of voor de start loopt door tot de volgende dag (00:00 tot 00:00 = 24 uur).
export function lijnMinuten(l) {
  const a = minuten(l?.van); const b = minuten(l?.tot);
  if (a == null || b == null) return 0;
  return b > a ? b - a : b - a + 1440;
}
export const totaalUren = (lijnen) => (lijnen || []).reduce((s, l) => s + lijnMinuten(l), 0) / 60;
export const urenTekst = (u) => (u ? `${Number(u.toFixed(1)).toLocaleString('nl-BE')} u` : '');

// Lijnen samengevoegd tot aaneensluitende periodes. dagNr(l) geeft het dagnummer van een lijn (of null als de
// dag niet gekend is). Uit: [{ van: { dag, min, lijn }, tot: { dag, min, lijn } }], gesorteerd.
export function periodes(lijnen, dagNr) {
  const stukken = (lijnen || []).map((l) => {
    const d = dagNr(l); const a = minuten(l.van); const b = minuten(l.tot);
    if (d == null || a == null || b == null) return null;
    const start = d * 1440 + a; const eind = start + lijnMinuten(l);
    return { start, eind, lijn: l };
  }).filter(Boolean).sort((x, y) => x.start - y.start);
  const uit = [];
  for (const s of stukken) {
    const vorig = uit[uit.length - 1];
    if (vorig && s.start <= vorig.eind) { if (s.eind > vorig.eind) { vorig.eind = s.eind; vorig.laatste = s.lijn; } } else uit.push({ start: s.start, eind: s.eind, eerste: s.lijn, laatste: s.lijn });
  }
  return uit.map((p) => ({ van: { dag: Math.floor(p.start / 1440), min: p.start % 1440, lijn: p.eerste }, tot: { dag: Math.floor(p.eind / 1440), min: p.eind % 1440, lijn: p.laatste } }));
}
export const uurVan = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

// De lijn van morgen met dezelfde uren (knop "Kopieer naar de volgende dag"). volgende(l) geeft { anker, dag }.
export function kopieVolgendeDag(lijnen, volgende) {
  const laatste = (lijnen || [])[(lijnen || []).length - 1];
  if (!laatste) return null;
  const d = volgende(laatste);
  return d ? { id: nieuwId(), anker: d.anker, dag: d.dag, van: laatste.van || '', tot: laatste.tot || '' } : null;
}

// Samenstelling als korte tekst: "2 generatoren, batterij, brandstoftank".
export function samenstellingTekst(p) {
  if (p.soort === 'vast') return p.aansluiting ? `Vaste aansluiting, ${p.aansluiting}` : 'Vaste aansluiting';
  const tel = new Map();
  for (const o of p.samenstelling || []) tel.set(o.soort, (tel.get(o.soort) || 0) + 1);
  const meervoud = { generator: 'generatoren', batterij: 'batterijen', tank: 'brandstoftanks' };
  const delen = ONDERDELEN.filter(([k]) => tel.has(k)).map(([k, n]) => (tel.get(k) > 1 ? `${tel.get(k)} ${meervoud[k]}` : n.toLowerCase()));
  if (!delen.length) return p.soort === 'opwekking' ? 'Eigen opwekking' : 'Nog te bepalen';
  const t = delen.join(', ');
  return t.charAt(0).toUpperCase() + t.slice(1);
}

// Gevraagd vermogen van een lijst verbruikers (kW) en wat dat als generator vraagt (kVA, cos φ 0,8).
export const kwTotaal = (verbruikers) => (verbruikers || []).reduce((s, v) => s + (Number(v.kw) > 0 ? Number(v.kw) : 0), 0);
export const kvaNodig = (kw) => (kw > 0 ? Math.ceil(kw / 0.8) : 0);

// Voorstel voor het materiaal bij een stroompunt met eigen opwekking: een verdeelkast op maat van de inschatting,
// de kabel ernaartoe en de aarding. Wat er al staat (zelfde naam) komt er niet nog eens bij.
const KASTEN = [32, 63, 125, 250, 400];
export function materiaalVoorstel(p, kva) {
  const uit = [];
  if (p.soort !== 'vast' && kva > 0) {
    const a = (kva * 1000) / (Math.sqrt(3) * 400);
    const kast = KASTEN.find((k) => k >= a) || 400;
    uit.push({ naam: `Verdeelkast ${kast} A`, aantal: 1 }, { naam: `Kabel ${kast} A, 5 m`, aantal: 1 });
  }
  if (p.soort !== 'vast') uit.push({ naam: 'Aardingspen met kabel', aantal: 1 });
  const heeft = new Set((p.materiaal || []).map((m) => (m.naam || '').trim().toLowerCase()));
  return uit.filter((m) => !heeft.has(m.naam.toLowerCase())).map((m) => ({ id: nieuwId(), ...m }));
}
