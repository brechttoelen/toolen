// Standhouders van de expozone: gedeeld door het beheerscherm, de kaart, de server en de invulpagina van de standhouder.
import { licht } from './icoon';

export const TAAL4 = ['nl', 'fr', 'en', 'de'];
export const BETALEN = { kaart: { nl: 'Kaart', fr: 'Carte', en: 'Card', de: 'Karte' }, cash: { nl: 'Cash', fr: 'Espèces', en: 'Cash', de: 'Bar' }, gsm: { nl: 'Gsm-betaling', fr: 'Paiement mobile', en: 'Mobile payment', de: 'Mobil bezahlen' } };
export const LENGTE = { kort: 90, tekst: 600, actie: 160 };
export const VELDNAAM = { kort: 'In één zin', tekst: 'Tekst', actie: 'Actie op het event', web: 'Website', betalen: 'Betalen', uren: 'Openingsuren', logo: 'Logo', foto: 'Foto' };
export const CATKLEUREN = ['#124c8c', '#f4db3e', '#1f7a3c', '#e87500', '#7a3f98', '#da3649', '#28adee', '#5b6675'];
export const EXPO_STANDAARD = { naam: { nl: 'Expozone', fr: 'Zone expo', en: 'Expo area', de: 'Expobereich' }, zicht: 'zoom', label: true, tot: '', uitleg: {}, categorieen: [{ id: 'partner', naam: { nl: 'Partner', fr: 'Partenaire', en: 'Partner', de: 'Partner' }, kleur: '#124c8c' }, { id: 'shop', naam: { nl: 'Shop', fr: 'Boutique', en: 'Shop', de: 'Shop' }, kleur: '#f4db3e' }, { id: 'vereniging', naam: { nl: 'Vereniging', fr: 'Association', en: 'Association', de: 'Verein' }, kleur: '#1f7a3c' }] };
export const metExpo = (i) => ({ ...EXPO_STANDAARD, ...(i || {}) });
export const tekenOp = (kleur) => (licht(kleur) > 0.55 ? '#211e2e' : '#ffffff');
const GEEN = { id: '', naam: { nl: 'Andere', fr: 'Autres', en: 'Other', de: 'Andere' }, kleur: '#5b6675' };
export const catVan = (expo, id) => expo.categorieen.find((c) => c.id === id) || GEEN;

// Volgorde: eerst op nummer (1, 2, 10, A1), dan op naam.
export const opNummer = (a, b) => (!a.nummer - !b.nummer) || String(a.nummer).localeCompare(String(b.nummer), 'nl', { numeric: true }) || a.naam.localeCompare(b.naam, 'nl');
// Wat de kaart tekent. waar: 'druk' of 'gsm'.
export function standenVoor(bron, waar) { if (!bron?.rijen?.length) return []; const expo = metExpo(bron.inst); return bron.rijen.filter((r) => (waar === 'gsm' ? r.op_kaart : r.op_druk)).slice().sort(opNummer).map((r) => { const c = catVan(expo, r.categorie); return { id: r.id, nr: r.nummer || '', naam: r.naam, cat: c.id, kleur: c.kleur, teken: tekenOp(c.kleur), items: r.items || [], plaats: r.plaats, rij: r }; }); }

// ---- Gegevens nakijken: enkel bekende velden, met een maximale lengte. Ook wat van buiten komt, gaat hierdoor.
const net = (s, n) => String(s ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, n); const FOTO = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/; const DAG = /^\d{4}-\d\d-\d\d$/; const UUR = /^([01]\d|2[0-3]):[0-5]\d$/;
export function webadres(u) { let s = net(u, 300); if (!s) return ''; if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = `https://${s}`; try { const x = new URL(s); return /^https?:$/.test(x.protocol) && /\.[a-z]{2,}$/i.test(x.hostname) && !x.username && !x.password ? x.href : ''; } catch { return ''; } }
export function schoonGegevens(v) {
  const o = v && typeof v === 'object' && !Array.isArray(v) ? v : {}; const uit = {};
  for (const k of ['kort', 'tekst', 'actie']) { const t = o[k] && typeof o[k] === 'object' ? o[k] : {}; const u = {}; for (const l of TAAL4) { const s = typeof t[l] === 'string' ? net(t[l], LENGTE[k]) : ''; if (s) u[l] = s; } uit[k] = u; }
  uit.web = webadres(o.web); uit.betalen = Object.keys(BETALEN).filter((k) => Array.isArray(o.betalen) && o.betalen.includes(k));
  uit.uren = (Array.isArray(o.uren) ? o.uren : []).slice(0, 14).filter((u) => u && DAG.test(u.dag) && UUR.test(u.van)).map((u) => ({ dag: u.dag, van: u.van, tot: UUR.test(u.tot) ? u.tot : '' }));
  for (const k of ['logo', 'foto']) uit[k] = FOTO.test(o[k]) ? o[k] : null; return uit;
}
export const heeftTekst = (t) => !!t && Object.values(t).some((x) => String(x || '').trim());
// Welke velden wil de standhouder veranderen?
export function verschil(gegevens, voorstel) { if (!voorstel) return []; const a = schoonGegevens(gegevens); const b = schoonGegevens(voorstel); return Object.keys(VELDNAAM).filter((k) => JSON.stringify(a[k] ?? null) !== JSON.stringify(b[k] ?? null)); }
export const neemOver = (gegevens, voorstel, velden) => { const b = schoonGegevens(voorstel); const n = { ...gegevens }; for (const k of velden) if (k in VELDNAAM) n[k] = b[k]; return n; };
export function statusVan(s) { const g = s.gegevens || {}; if (s.voorstel_status === 'ingezonden') return ['nakijken', 'Na te kijken']; if (!s.items?.length && !s.plaats) return ['plaats', 'Nog geen plaats']; if (s.voorstel_status === 'teruggestuurd') return ['wacht', 'Teruggestuurd']; if (!heeftTekst(g.kort) && !heeftTekst(g.tekst)) return ['wacht', 'Wacht op gegevens']; if (!g.logo) return ['wacht', 'Logo ontbreekt']; return ['klaar', 'Klaar']; }

// ---- Uit het plan en uit Excel
export const plat = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, ' ').trim();
const zonderNr = (n) => String(n || '').replace(/[\s·-]*\d+$/, '').trim();
const naamUit = (it, el) => zonderNr(it.naam) || String(el?.naam || '').split(' · ')[0].split('(')[0].trim();
// Items met dezelfde naam (of dezelfde naam met een volgnummer) horen bij één standhouder.
export function kandidaten(items, elementen, bezet = new Set()) { const M = new Map(); for (const it of items) { if (bezet.has(it.id) || !/Polygon|Point/.test(it.geometrie?.type || '')) continue; const n = naamUit(it, elementen.get?.(it.element_id)); if (!n) continue; const k = plat(n); if (!M.has(k)) M.set(k, { sleutel: k, naam: n, items: [] }); M.get(k).items.push(it); } const lng = (g) => { let c = g.items[0].geometrie.coordinates; while (Array.isArray(c[0])) c = c[0]; return c[0]; }; return [...M.values()].sort((a, b) => lng(a) - lng(b)); }
export function vindPlaats(naam, K) { const q = plat(naam); if (q.length < 2) return null; return K.find((k) => k.sleutel === q) || K.find((k) => q.length > 3 && ` ${k.sleutel} `.includes(` ${q} `)) || K.find((k) => k.sleutel.length > 3 && ` ${q} `.includes(` ${k.sleutel} `)) || K.find((k) => q.split(' ')[0].length > 4 && k.sleutel.split(' ')[0] === q.split(' ')[0]) || null; }
export const IMPORT = [['naam', 'Naam', /^(bedrijf|naam|standhouder|exposant|firma|partner|company|name|societe)/], ['nummer', 'Nummer', /(stand ?(nr|nummer|no)|^nr|^nummer|^number|^stand$|^plaats)/], ['categorie', 'Categorie', /(categorie|category|type|soort)/], ['kort', 'In één zin', /(omschrijving|slogan|kort|wat|description|product)/], ['tekst', 'Tekst NL', /(tekst|uitleg|info|beschrijving)/], ['web', 'Website', /(web|site|url)/], ['contact', 'Contactpersoon', /(contact|verantwoordelijke|persoon)/], ['email', 'E-mail', /(mail)/], ['zoek', 'Zoekwoorden', /(zoek|trefwoord|keyword|tags)/]];
export function raadKolommen(kop) { const uit = {}; const weg = new Set(); const H = kop.map(plat); for (const [k, , re] of [IMPORT[7], ...IMPORT.filter((x) => x[0] !== 'email')]) { const i = H.findIndex((h, j) => !weg.has(j) && re.test(h)); uit[k] = i; if (i >= 0) weg.add(i); } return uit; }
// Per rij: nieuw of bijwerken, en waar staat de stand? Bijwerken vult enkel aan wat nog leeg is.
export function plannen(rijen, kol, { bestaand, K, expo }) {
  const c = (r, k) => (kol[k] >= 0 ? net(r[kol[k]], k === 'tekst' ? LENGTE.tekst : k === 'kort' ? LENGTE.kort : 200) : ''); const vrij = K.slice(); const uit = []; const gezien = new Set(); const cats = expo.categorieen.map((x) => ({ ...x })); const nieuweCats = [];
  // Ook een naam die er sterk op lijkt telt als dezelfde standhouder (Santini en Santini booth), maar elke standhouder hoogstens één keer.
  const namen = rijen.map((r) => plat(c(r, 'naam'))); const bekend = bestaand.map((s) => ({ s, sleutel: plat(s.naam) })); for (const n of namen) { if (!n || bekend.some((k) => k.sleutel === n)) continue; const q = vindPlaats(n, bekend.filter((k) => !namen.includes(k.sleutel))); if (q) q.sleutel = n; }
  for (const r of rijen) { const naam = c(r, 'naam').slice(0, 120); if (!naam || gezien.has(plat(naam))) continue; gezien.add(plat(naam)); const oud = bekend.find((k) => k.sleutel === plat(naam))?.s || null; let cat = ''; const cn = c(r, 'categorie').slice(0, 60); if (cn) { let q = cats.find((x) => Object.values(x.naam).some((n) => plat(n) === plat(cn))); if (!q) { let id = plat(cn).replace(/ /g, '-').slice(0, 40) || `cat-${cats.length}`; while (cats.some((x) => x.id === id)) id = `${id.slice(0, 36)}-${cats.length}`; q = { id, naam: { nl: cn }, kleur: CATKLEUREN[cats.length % CATKLEUREN.length] }; cats.push(q); nieuweCats.push(q); } cat = q.id; }
    let plek = null; if (!oud?.items?.length && !oud?.plaats) { plek = vindPlaats(naam, vrij); if (plek) vrij.splice(vrij.indexOf(plek), 1); }
    const g = oud?.gegevens || {}; const kort = c(r, 'kort'); const tekst = c(r, 'tekst'); const zoek = c(r, 'zoek').split(/[,;]/).map((x) => x.trim()).filter(Boolean).slice(0, 30); const leeg = (a, b) => (String(a || '').trim() ? a : b);
    uit.push({ naam, oud, plek, velden: { naam: oud?.naam || naam, nummer: leeg(oud?.nummer, c(r, 'nummer').replace(/^stand\s*/i, '').replace(/^(\d+)\.0$/, '$1').slice(0, 12)), categorie: leeg(oud?.categorie, cat), contact: leeg(oud?.contact, c(r, 'contact').slice(0, 120)), email: leeg(oud?.email, /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(c(r, 'email')) ? c(r, 'email') : ''), items: oud?.items?.length ? oud.items : plek ? plek.items.map((i) => i.id) : [], gegevens: { ...g, kort: heeftTekst(g.kort) ? g.kort : kort ? { nl: kort } : {}, tekst: heeftTekst(g.tekst) ? g.tekst : tekst ? { nl: tekst } : {}, web: g.web || webadres(c(r, 'web')), zoek: g.zoek?.length ? g.zoek : zoek } } }); }
  return { lijst: uit, nieuweCats };
}
