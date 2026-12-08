// Stroomnoden: alles wat uit het plan volgt, zonder scherm. De fiche (tab Stroom), de PDF voor de leverancier en de
// gedeelde link rekenen hiermee, zodat ze altijd hetzelfde tonen.
import { dagNaam, datumVan, vanDatum, uurKort, wedstrijd, datumTekst, label as dagLabel } from './dagen';
import { locaties, functieVan } from './locaties';
import { stroomVan, doorlusGroepen } from '../maps/stroom';
import { alsStroomItem, isVaId, uitgangenTekst, BEHEERDERS } from '../maps/vasteAansluitingen';
import * as geo from '../maps/geo';
import { ONDERDELEN, naamVan, lijnMinuten, totaalUren, urenTekst, periodes, samenstellingTekst } from './stroomnoden';

const getalTekst = (n) => (n == null || n === '' ? '' : Number(n).toLocaleString('nl-BE'));
// Wie staat in voor de aansluiting van een verbruiker: een leverancier, of de organisator zelf ('eigen').
export const EIGEN = 'eigen';
export const partijNaam = (leveranciers, id) => (id === EIGEN ? 'Organisator' : (leveranciers || []).find((x) => x.id === id)?.naam || '');
// Hybride: een vaste aansluiting met een generator erbij heeft er twee; de vaste aansluiting is dan de hoofdbron.
export const vaRef = (p) => (p.vast_id ? `va:${p.vast_id}` : null);
export const refVan = (p) => (p.soort === 'vast' ? vaRef(p) || p.item_id || null : p.item_id || vaRef(p));
export const refsVan = (p) => [vaRef(p), p.item_id || null].filter(Boolean);
// Wat het register over een vaste aansluiting weet: welke stopcontacten er zijn, hoeveel ze aankan, wie ze beheert.
export const vastFeiten = (va) => (!va ? [] : [
  ['Beschikbaar', [uitgangenTekst(va), va.max_ampere ? `maximaal ${getalTekst(va.max_ampere)} A` : '', va.kva ? `${getalTekst(va.kva)} kVA` : ''].filter(Boolean).join(' · ')],
  ['Adres', [va.adres, va.gemeente].filter(Boolean).join(', ')],
  ['Beheerder', naamVan(BEHEERDERS, va.beheerder)],
  ['Sleutel', va.sleutel || ''], ['Contact', va.contact || ''], ['Opmerking uit het register', va.opmerking || ''],
].filter(([, v]) => v));

// Dagen van een plan: het dagnummer van een lijn, de dag erna, en terug van een dagnummer naar een dag.
export function dagHulp(plan) {
  const nr = (d) => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
  const dagNr = (l) => { const d = datumVan(plan, l.anker, l.dag); return d ? nr(d) : (l.anker === 'einde' ? 1000 : 0) + (Number(l.dag) || 0); };
  const volgende = (l) => {
    const d = datumVan(plan, l.anker, l.dag);
    if (!d) return { anker: l.anker === 'einde' ? 'einde' : 'start', dag: (Number(l.dag) || 0) + 1 };
    return vanDatum(plan, new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1));
  };
  const naamVanNr = (n) => { if (!wedstrijd(plan)) return dagLabel(plan, n >= 1000 ? 'einde' : 'start', n >= 1000 ? n - 1000 : n); const u = new Date(n * 864e5); return datumTekst(new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate())); };
  const dagVanNr = (n) => { if (!wedstrijd(plan)) return n >= 1000 ? { anker: 'einde', dag: n - 1000 } : { anker: 'start', dag: n }; const u = new Date(n * 864e5); return vanDatum(plan, new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate())); };
  return { dagNr, volgende, naamVanNr, dagVanNr };
}
// Een periode als tekst: "do 28 jan 12:00 tot zo 31 jan 22:00"; op één dag: "do 28 jan 12:00 tot 22:00".
export function periodeTekst(plan, p, volgende) {
  const a = p.van.lijn; const b = p.tot.lijn;
  const over = lijnMinuten(b) > 0 && String(b.tot) <= String(b.van);
  const eindDag = over && b.tot !== '00:00' ? volgende(b) : b;
  const eindUur = over && b.tot === '00:00' ? '24:00' : b.tot;
  const dagA = dagNaam(plan, a.anker, a.dag); const dagB = dagNaam(plan, eindDag.anker, eindDag.dag);
  return dagA === dagB ? `${dagA} ${a.van} tot ${eindUur}` : `${dagA} ${a.van} tot ${dagB} ${eindUur}`;
}

// Wat er op de kaart aan stroom staat: de bronnen (generator, generatorplek, vaste aansluiting) en de verbruikers,
// elk met de bron die hem voedt (via kasten heen).
export function kaartBeeld(items, elementenMap, vast) {
  const alle = [...vast.map(alsStroomItem), ...(items || []).filter((it) => !it.vast)];
  const sm = new Map(alle.map((it) => [it.id, stroomVan(it, elementenMap.get(it.element_id))]));
  const wortel = (id) => {
    let x = id;
    for (let i = 0; i < 20; i++) {
      const s = sm.get(x); if (!s) return null;
      if (s.rol === 'bron') return x;
      const v = s.voeding || (s.aansluitingen || []).find((a) => a.voeding)?.voeding; if (!v) return null;
      x = String(v).split('#')[0];
    }
    return null;
  };
  // Doorgeluste units (bv. composttoiletten): enkel de kop van elke groep is een verbruiker, voor de hele groep.
  const lussen = doorlusGroepen((items || []).filter((it) => !it.vast), elementenMap);
  const itemVan = new Map(alle.map((it) => [it.id, it]));
  const bronnen = []; const verbruikers = [];
  for (const it of alle) {
    const s = sm.get(it.id); const el = elementenMap.get(it.element_id);
    const pos = it.geometrie && !it.velden?.binnen ? geo.middelpunt(it.geometrie) : null;
    if (s.rol === 'bron') {
      const va = it.vast && isVaId(it.id) ? it.vast : null;
      bronnen.push({ ref: it.id, item: va ? null : it, va, naam: it.naam || el?.naam || 'Bron', pos, kva: s.kva, plek: s.plek,
        tekst: va ? `Vaste aansluiting${va.max_ampere ? `, ${va.max_ampere} A` : ''}` : s.plek ? 'Generatorplek' : `Generator${s.kva ? `, ${getalTekst(s.kva)} kVA` : ''}` });
    // Met eigen generator (lichtmast): hoeft geen stroom, maar staat wel in de lijst zodra hij aan een stroompunt hangt.
    } else if (s.rol === 'verbruiker' && (!s.autonoom || it.velden?.stroom?.stroompunt)) {
      const lus = lussen.get(it.id); if (lus && lus.kop !== it.id) continue;
      const nLus = lus ? lus.groep.length : 1;
      const aans = s.aansluitingen;
      const kwVan = (x) => (x?.aansluitingen ? x.aansluitingen.reduce((t, a) => t + (Number(a.kw) || 0), 0) : Number(x?.kw) || 0);
      const kw = lus ? lus.groep.reduce((t, id) => t + kwVan(sm.get(id)), 0) : kwVan(s);
      // Een groep draagt de naam die je een van de units gaf (bv. Productiecontainers).
      const naamIt = it.naam ? it : (lus ? lus.groep.map((id) => itemVan.get(id)).find((x) => x?.naam) : null) || it;
      const tel = new Map();
      for (const a of aans || []) { const k = `${a.ampere || '?'} A ${a.fase === '3F' ? '3F' : 'mono'}`; tel.set(k, (tel.get(k) || 0) + 1); }
      const tekst = aans ? [...tel].map(([k, n]) => `${n} × ${k}`).join(', ') : s.ampere ? `1 × ${s.ampere} A ${s.fase === '3F' ? '3F' : 'mono'}` : '';
      verbruikers.push({ id: it.id, item: it, groepIds: lus ? lus.groep : [it.id], naamItem: naamIt, elNaam: el?.naam || 'Verbruiker', lusTekst: nLus > 1 ? `${nLus} units doorgelust` : '', partij: it.velden?.stroom?.partij || null, naam: `${naamIt.naam || el?.naam || 'Verbruiker'}${nLus > 1 ? ` · ${nLus} units doorgelust` : ''}`, wat: naamIt.naam && el?.naam && el.naam !== naamIt.naam ? el.naam : '', tekst, kw, expliciet: it.velden?.stroom?.stroompunt || null, wortel: wortel(it.id), binnen: !!it.velden?.binnen, host: it.velden?.binnen?.host || null, pos, uren: Array.isArray(it.velden?.stroom?.uren) ? it.velden.stroom.uren : null });
    }
  }
  const opNaam = (a, b) => a.naam.localeCompare(b.naam, 'nl', { numeric: true });
  // Wat op een binnenplan getekend staat en stroom verdeelt (stekkerdozen, kasten): per gebouw, per ruimte en per
  // naam geteld. De ruimte is het kleinste ruimtevlak van dezelfde verdieping waar het midden van het item in ligt.
  const middenVan = (l) => { if (Array.isArray(l?.midden)) return l.midden; const uit = []; const loop = (c) => { if (typeof c?.[0] === 'number') uit.push(c); else for (const x of c || []) loop(x); }; loop(l?.geometrie?.coordinates); return uit.length ? [uit.reduce((t, c) => t + c[0], 0) / uit.length, uit.reduce((t, c) => t + c[1], 0) / uit.length] : null; };
  const inRing = (p, r) => { let binnen2 = false; for (let a = 0, b = r.length - 1; a < r.length; b = a++) { const [xa, ya] = r[a]; const [xb, yb] = r[b]; if ((ya > p[1]) !== (yb > p[1]) && p[0] < ((xb - xa) * (p[1] - ya)) / (yb - ya) + xa) binnen2 = !binnen2; } return binnen2; };
  const oppRing = (r) => Math.abs(r.reduce((t, c, q) => { const d = r[(q + 1) % r.length]; return t + c[0] * d[1] - d[0] * c[1]; }, 0)) / 2;
  const ruimtes = alle.filter((it) => it.velden?.ruimte && it.velden?.binnen?.host && it.velden.binnen.lokaal?.geometrie?.type === 'Polygon' && it.naam)
    .map((it) => ({ host: it.velden.binnen.host, verd: it.velden.binnen.verd || 'g', naam: it.naam, ring: it.velden.binnen.lokaal.geometrie.coordinates[0] })).map((r) => ({ ...r, opp: oppRing(r.ring) })).sort((a, b) => a.opp - b.opp);
  const binnen = new Map();
  for (const it of alle) {
    const h = it.velden?.binnen?.host; if (!h || sm.get(it.id)?.rol !== 'kast') continue;
    const naam = it.naam || elementenMap.get(it.element_id)?.naam || 'Kast'; const m = binnen.get(h) || new Map();
    const mp = middenVan(it.velden.binnen.lokaal); const verd = it.velden.binnen.verd || 'g';
    const ruimte = (mp && ruimtes.find((r) => r.host === h && r.verd === verd && inRing(mp, r.ring))?.naam) || '';
    const k = `${ruimte}|${naam}`; const rij = m.get(k) || { ruimte, naam, aantal: 0 }; rij.aantal += 1; m.set(k, rij); binnen.set(h, m);
  }
  return { bronnen: bronnen.sort(opNaam), verbruikers: verbruikers.sort(opNaam), binnen };
}

// Alles in één keer. vast = de vaste aansluitingen van dit plan (al gefilterd op stroom).
export function stroomOverzicht({ plan, items, elementenMap, vast = [], stroompunten = [], leveranciers = [], taken = [], taakDagen = [] }) {
  const f = { items, d: { stroompunten, leveranciers, taken, taak_dagen: taakDagen } };
  const locs = locaties(plan, f.items);
  // Staat de bron van een stroompunt op een binnenplan, dan hoort het punt bij dat gebouw, ook zonder dat je het kiest.
  const punten = (() => {
    const gebouw = new Map(locs.filter((l) => l.item?.id).map((l) => [l.item.id, l.key])); const itemVan = new Map((f.items || []).map((x) => [x.id, x]));
    return [...(f.d.stroompunten || [])].sort((a, b) => (a.volgorde - b.volgorde) || String(a.created_at).localeCompare(String(b.created_at)))
      .map((p) => { const k = !p.locatie && p.item_id ? gebouw.get(itemVan.get(p.item_id)?.velden?.binnen?.host) : null; return k ? { ...p, locatie: k } : p; });
  })();
  const beeld = kaartBeeld(f.items, elementenMap, vast);
  // Het gebouw (item met binnenplan) van een stroompunt, en wat daar aan stekkerdozen en kasten getekend staat.
  const gebouwVan = (p) => { const l = p.locatie ? locs.find((x) => x.key === p.locatie || x.ruimtes.some((r) => r.key === p.locatie)) : null; return l?.item?.id || null; };
  // De functie van elke ruimte in het gebouw van een stroompunt (bv. Elisabeth: perszaal), op naam van de ruimte.
  const functiesVan = (p) => { const h = gebouwVan(p); const l = h ? locs.find((x) => x.item?.id === h) : null; return new Map((l?.ruimtes || []).map((r) => [r.naam, functieVan(r)]).filter(([, v]) => v)); };
  const ingetekend = (p) => { const h = gebouwVan(p); const m = h ? beeld.binnen.get(h) : null; return m ? [...m.values()].map((x) => ({ ...x, host: h })).sort((a, b) => (a.ruimte || '~').localeCompare(b.ruimte || '~', 'nl', { numeric: true }) || a.naam.localeCompare(b.naam, 'nl')) : []; };
  const plekken = (() => { const m = new Map(); for (const l of locs) { m.set(l.key, l.naam); for (const r of l.ruimtes) m.set(r.key, `${l.naam} · ${r.naam}`); } return m; })();
  const { dagNr, volgende, naamVanNr, dagVanNr } = dagHulp(plan);

  // Bij welk stroompunt een verbruiker hoort: zelf gekozen, anders dat van de bron die hem op de kaart voedt.
  // Een bron hoort bij het stroompunt waarvan ze de hoofdbron is; staat ze er elders enkel bij (hybride), dan telt
  // dat pas als niemand ze als hoofdbron heeft. Zo kan één vaste aansluiting een eigen stroompunt zijn en tegelijk
  // een generator van een ander stroompunt bijspringen.
  const puntVanRef = (() => { const m = new Map(); for (const p of punten) { const r = refVan(p); if (r) m.set(r, p); } for (const p of punten) for (const r of refsVan(p)) if (!m.has(r)) m.set(r, p); return m; })();
  // Wat op een binnenplan getekend staat, hoort vanzelf bij het stroompunt van die binnenlocatie: het punt van het
  // gebouw zelf, anders het enige punt in een ruimte van dat gebouw.
  const hostPunt = (() => {
    const m = new Map(); const perRuimte = new Map();
    for (const l of locs) { const h = l.item?.id; if (!h) continue; const p = punten.find((x) => x.locatie === l.key); if (p) m.set(h, p); const rp = punten.filter((x) => l.ruimtes.some((r) => r.key === x.locatie)); if (rp.length === 1) perRuimte.set(h, rp[0]); }
    for (const [h, p] of perRuimte) if (!m.has(h)) m.set(h, p);
    return m;
  })();
  const kaartV = (() => { const ids = new Set(punten.map((p) => p.id)); return beeld.verbruikers.map((v) => { const eigen = v.expliciet && ids.has(v.expliciet) ? v.expliciet : null; const af = puntVanRef.get(v.wortel) || (v.host ? hostPunt.get(v.host) : null) || null; return { ...v, punt: eigen || af?.id || null, viaBron: !eigen && !!af }; }); })();
  // Hybride: de generatoren van andere stroompunten die deze vaste aansluiting erbij hebben. Voor dit stroompunt
  // zijn dat verbruikers van de aansluiting.
  const hybridenVan = (p) => (refVan(p) && refVan(p) === vaRef(p) ? punten.filter((q) => q.id !== p.id && q.item_id && q.vast_id === p.vast_id).map((q) => ({ q, b: beeld.bronnen.find((x) => x.ref === q.item_id) })).filter((x) => x.b) : []);
  const bronVan = (p) => beeld.bronnen.find((b) => b.ref === refVan(p)) || null;
  const periodesVan = (lijnen) => periodes(lijnen || [], dagNr).map((x) => periodeTekst(plan, x, volgende));
  const takenVan = (p) => (f.d.taken || []).filter((t) => t.stroompunt_id === p.id).map((t) => ({ t, d: (f.d.taak_dagen || []).find((d) => d.taak_id === t.id) || null }))
    .sort((a, b) => (a.d ? dagNr(a.d) : 1e9) - (b.d ? dagNr(b.d) : 1e9) || String(a.d?.uur_van || '').localeCompare(String(b.d?.uur_van || '')));
  // Alles over één stroompunt, zoals het in de PDF en in de gedeelde link komt.
  const volledig = () => punten.map((p) => {
    const vast0 = p.soort === 'vast'; const b = bronVan(p); const hyb = !!p.vast_id && !!p.item_id; const vaErbij = !vast0 && hyb ? beeld.bronnen.find((x) => x.ref === vaRef(p))?.va : null;
    const vk = kaartV.filter((v) => v.punt === p.id); const eigen = (p.verbruikers || []).filter((v) => v.naam);
    const onderdelen = (p.samenstelling || []).map((x) => `${naamVan(ONDERDELEN, x.soort)}${x.waarde ? ` ${x.waarde}` : ''}`);
    const ps = periodesVan(p.draaitijd); const u = totaalUren(p.draaitijd);
    const lev = (f.d.leveranciers || []).find((x) => x.id === p.leverancier_id);
    const planning = takenVan(p).map(({ t, d }) => `${t.titel}${d ? `: ${dagNaam(plan, d.anker, d.dag)}${d.uur_van ? ` ${uurKort(d.uur_van)}` : ''}${d.uur_tot ? ` tot ${uurKort(d.uur_tot)}` : ''}` : ''}`);
    const rijen = [
      ['Oplossing', vast0 ? [samenstellingTekst(p), ...(hyb ? onderdelen : [])].join(' + ') : [onderdelen.length ? onderdelen.join(', ') : samenstellingTekst(p), ...(vaErbij ? [`vaste aansluiting ${vaErbij.naam || ''}${vaErbij.max_ampere ? `, ${vaErbij.max_ampere} A` : ''}`.trim()] : [])].join(' + ')],
      vast0 ? ['Aansluiting', [p.aansluiting, p.waar].filter(Boolean).join(' · ')] : ['Inschatting', p.kva ? `${getalTekst(p.kva)} kVA` : ''],
      ...vastFeiten(b?.va || vaErbij).filter(([l]) => l !== 'Opmerking uit het register'),
      [vast0 ? 'Uren' : 'Draaitijd', ps.length ? `${ps.join('\n')}${u ? `\nSamen ${urenTekst(u)}` : ''}` : ''],
      ['Planning', planning.join('\n')],
      !vast0 && ['Opstelling', p.waar || ''],
      (!vast0 || hyb) && ['Bijtanken', p.bijtanken == null ? '' : p.bijtanken ? 'Bereikbaar' : 'Niet bereikbaar. Externe tank voorzien als de interne te klein is.'],
      ['Leverancier', lev?.naam || ''],
      ['Opmerking', p.opmerking || ''],
    ].filter((x) => x && x[1]);
    const verbruikers = [...vk, ...eigen].map((v, i) => ({ nr: i + 1, naam: v.wat ? `${v.naam}\n${v.wat}` : v.naam, aansluiting: v.tekst ?? v.aansluiting ?? '', kw: v.kw ? getalTekst(v.kw) : '', uren: periodesVan(v.uren).join('\n'), pos: v.pos || null, id: v.item?.id || null, partij: v.partij || null, wie: partijNaam(f.d.leveranciers, v.partij) }));
    for (const { q, b: g } of hybridenVan(p)) verbruikers.push({ nr: verbruikers.length + 1, naam: `${g.naam}\n${g.tekst}, hybride`, aansluiting: '', kw: '', uren: '', pos: g.pos || null, id: g.item?.id || null, partij: q.leverancier_id || null, wie: partijNaam(f.d.leveranciers, q.leverancier_id) });
    const fn = functiesVan(p); const materiaal = (p.materiaal || []).filter((m) => m.naam).map((m) => ({ naam: m.waarvoor ? `${m.naam} (${m.waarvoor}${fn.get(m.waarvoor) ? ` · ${fn.get(m.waarvoor)}` : ''})` : m.naam, kaal: m.naam, waar: m.waarvoor || '', functie: (m.waarvoor && fn.get(m.waarvoor)) || '', aantal: getalTekst(m.aantal) }));
    return {
      id: p.id, binnen: !!p.locatie, leverancier_id: p.leverancier_id || null,
      vast: vast0, adres: vast0 ? [b?.va?.adres, b?.va?.gemeente].filter(Boolean).join(', ') : '', gevraagd: vast0 ? [p.aansluiting, p.waar].filter(Boolean).join(' · ') || (b?.va?.max_ampere ? `${getalTekst(b.va.max_ampere)} A` : '') : '',
      code: p.code || '', naam: p.naam, sub: p.locatie ? plekken.get(p.locatie) || '' : '', rijen, verbruikers, materiaal,
      oplossing: rijen.find(([l]) => l === 'Oplossing')?.[1] || samenstellingTekst(p), netPos: !vast0 && hyb ? beeld.bronnen.find((x) => x.ref === vaRef(p))?.pos || null : null, inschatting: vast0 ? '' : p.kva ? `${getalTekst(p.kva)} kVA` : '', draaitijd: ps.join('\n'), uren: urenTekst(u),
      pos: b?.pos || null, itemIds: [b?.item?.id, p.item_id, ...verbruikers.map((v) => v.id)].filter(Boolean),
    };
  });
  return { punten, beeld, locs, plekken, puntVanRef, hostPunt, kaartV, hybridenVan, bronVan, gebouwVan, functiesVan, ingetekend, periodesVan, takenVan, dagNr, volgende, naamVanNr, dagVanNr, volledig };
}
// Voor één partij: haar eigen stroompunten volledig, en van de andere enkel de verbruikers die zij aansluit.
// partij: één partij, een lijst van partijen, of niets (iedereen).
export function voorPartij(p, partij) {
  const wie = new Set((Array.isArray(partij) ? partij : [partij]).filter(Boolean));
  if (!wie.size || wie.has(p.leverancier_id)) return p;
  const vb = p.verbruikers.filter((v) => wie.has(v.partij)).map((v, i) => ({ ...v, nr: i + 1 }));
  return vb.length ? { ...p, verbruikers: vb, materiaal: [], itemIds: [p.itemIds.find((id) => !p.verbruikers.some((v) => v.id === id)), ...vb.map((v) => v.id)].filter(Boolean) } : null;
}
