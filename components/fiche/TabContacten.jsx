'use client';

// Contacten van de site: één lijst, per organisatie. Bovenaan ons eigen team, daaronder de firma's en partners.
// Elke persoon heeft dezelfde kolommen: naam, rol, telefoon, e-mail en toegang tot de site.
//   Rol: de rol op deze site (site_rollen) of anders de functie van de persoon.
//   Toegang: Geen, Deellink, Lezer of Lid; wie een toegang of rol krijgt, staat in het siteteam (site_rollen).
// Firma's komen er vanzelf bij: materiaal op de kaart, afspraak in de fiche, uitvoerder van een taak.
// Partners die niet leveren (bv. een veiligheidspartner) voeg je zelf toe (plan.instellingen.contacten_extra).
// Export naar Excel en PDF.
import { useState, useEffect } from 'react';
import { useExportVraag } from './exportVraag';
import { opId } from './data';
import { leveranciersOpKaart, betrokken } from './TabLeveranciers';
import { losseLeveranciers } from './bestelling';
import { teamVan, inTeam, levInTaak } from './team';
import { maakXlsx, maakPdf, bewaarBestand } from '../maps/tabelExport';
import { laadPdfStijl } from '../maps/pdfStijl';
import { Icoon } from '../maps/iconen';
import { telNorm } from './telefoon';
import { Bewaarveld, Zoek, TabNotities, Paneel } from './gedeeld';
import { maps, foutTekst } from '../maps/db';
import { bevestig, toonTekst, vraagTekst } from '../maps/dialoog';

const TOEGANG = { geen: 'Geen', deellink: 'Deellink', lezer: 'Lezer', lid: 'Lid' };
const TOEGANG_UITLEG = { lid: 'Logt in, plaats in het pakket', lezer: 'Gsm, kan eigen taken afvinken, gratis', deellink: 'Link met zijn taken, zonder login', geen: 'Enkel in de lijst' };
const LEEG = { naam: '', rol: '', telefoon: '', email: '' };
// Categorieën van firma's op de site; de lijst en de keuze per firma staan in plan.instellingen.
const STANDAARD_CAT = ['Leveranciers', 'Partners', 'Stedelijke diensten', 'Hulpdiensten', 'Pers'];

// Firma's in de contactenlijst van de site, met de reden (op de kaart, leverancier, taak, partner, team).
export function contactFirmas(f) {
  const lev = opId(f.d.leveranciers); const pers = opId(f.d.personen);
  const isEigen = (lid) => !lid || lev.get(lid)?.soort === 'eigen';
  const opKaart = leveranciersOpKaart(f);
  const extra = Array.isArray(f.plan.instellingen?.contacten_extra) ? f.plan.instellingen.contacten_extra : [];
  const waarom = new Map();
  const zet = (id, w) => { if (!id || !lev.get(id) || isEigen(id)) return; if (!waarom.has(id)) waarom.set(id, new Set()); waarom.get(id).add(w); };
  for (const id of opKaart.keys()) zet(id, 'op de kaart');
  for (const x of f.d.site_leveranciers || []) if (betrokken(f, x, opKaart)) zet(x.leverancier_id, 'leverancier');
  for (const t of f.d.taken || []) { zet(t.wie_leverancier_id, 'taak'); for (const y of teamVan(t)) if (y.rol === 'uitvoerder') zet(y.l, 'taak'); }
  for (const id of extra) zet(id, 'partner');
  for (const r of f.d.site_rollen || []) zet(pers.get(r.persoon_id)?.leverancier_id, 'team');
  return waarom;
}

export default function TabContacten({ f, naar }) {
  const s = f.schrijven;
  const pers = opId(f.d.personen); const lev = opId(f.d.leveranciers);
  const rollen = f.d.site_rollen || [];
  const rolVan = new Map(rollen.map((r) => [r.persoon_id, r]));
  const [zoek, setZoek] = useState('');
  const [nieuw, setNieuw] = useState({}); // per groep: invulrij voor een nieuwe persoon

  // Eigen organisatie: personen zonder firma of van een firma met soort 'eigen'.
  const isEigen = (lid) => !lid || lev.get(lid)?.soort === 'eigen';
  const eigenLev = (f.d.leveranciers || []).find((l) => l.soort === 'eigen');

  // Firma's op deze site, met de reden.
  const extra = Array.isArray(f.plan.instellingen?.contacten_extra) ? f.plan.instellingen.contacten_extra : [];
  const waarom = contactFirmas(f);
  // Namen op de kaart die nog geen firma in de stamlijst zijn.
  const negeer = Array.isArray(f.plan.instellingen?.contacten_negeer) ? f.plan.instellingen.contacten_negeer : [];
  const alias = f.plan.instellingen?.contacten_alias || {};
  const losseNamen = losseLeveranciers(f).filter((n) => !negeer.includes(n) && !alias[n] && !(f.d.leveranciers || []).some((l) => l.naam.trim().toLowerCase() === n.toLowerCase()));
  // Verantwoordelijken in de planning die nog niet in de contactenlijst staan (sleutel p:<id> of n:<naam> in contacten_negeer).
  const voorstellen = (() => {
    const uit = new Map(); const namen = new Set((f.d.personen || []).map((p) => p.naam.trim().toLowerCase()));
    const taakVan = (k, t) => { const v = uit.get(k); if (v && !v.taken.includes(t.titel)) v.taken.push(t.titel); };
    const persoon = (id, t) => {
      const p = pers.get(id); if (!p || negeer.includes(`p:${id}`)) return;
      const inLijst = isEigen(p.leverancier_id) ? rolVan.has(id) : waarom.has(p.leverancier_id);
      if (inLijst) return; const k = `p:${id}`;
      if (!uit.has(k)) uit.set(k, { k, p, eigen: isEigen(p.leverancier_id), firma: lev.get(p.leverancier_id)?.naam || '', taken: [] });
      taakVan(k, t);
    };
    const naam = (n, t) => {
      const v = String(n || '').trim(); if (!v || namen.has(v.toLowerCase()) || negeer.includes(`n:${v}`)) return; const k = `n:${v}`;
      if (!uit.has(k)) uit.set(k, { k, naam: v, taken: [] }); taakVan(k, t);
    };
    const takenMap = opId(f.d.taken || []);
    for (const t of f.d.taken || []) {
      if (t.wie_persoon_id) persoon(t.wie_persoon_id, t); else naam(t.wie_persoon_tekst, t);
      for (const x of teamVan(t)) if (x.rol === 'verantwoordelijk') { if (x.p) persoon(x.p, t); else naam(x.n, t); }
    }
    for (const d of f.d.taak_dagen || []) if (d.uitvoerder_persoon_id && takenMap.get(d.taak_id)) persoon(d.uitvoerder_persoon_id, takenMap.get(d.taak_id));
    return [...uit.values()].sort((a2, b2) => (a2.p?.naam || a2.naam).localeCompare(b2.p?.naam || b2.naam, 'nl'));
  })();
  const neemVoorstel = async (v) => {
    if (v.p && v.eigen) await f.voegToe('site_rollen', { persoon_id: v.p.id, rol: v.p.functie || null, toegang: 'geen', volgorde: rollen.length });
    else if (v.p) await zetInst({ contacten_extra: [...extra, v.p.leverancier_id] });
    else {
      // Vrije naam: als persoon in ons team aanmaken en de taken aan die persoon koppelen.
      const p = await f.voegToe('personen', { naam: v.naam, leverancier_id: eigenLev?.id || null, organisatie_id: f.plan.organisatie_id });
      if (!p) return;
      await f.voegToe('site_rollen', { persoon_id: p.id, rol: null, toegang: 'geen', volgorde: rollen.length });
      for (const t of f.d.taken || []) {
        const patch = {};
        if (!t.wie_persoon_id && String(t.wie_persoon_tekst || '').trim() === v.naam) { patch.wie_persoon_id = p.id; patch.wie_persoon_tekst = null; }
        if (teamVan(t).some((x) => !x.p && String(x.n || '').trim() === v.naam)) patch.team = teamVan(t).map((x) => (!x.p && String(x.n || '').trim() === v.naam ? { ...x, p: p.id, n: null } : x));
        if (Object.keys(patch).length) await f.wijzig('taken', t.id, patch);
      }
      f.meld(`${v.naam} staat nu in het team. Vul nog telefoon en e-mail aan.`);
    }
  };
  const nLos = losseNamen.length + voorstellen.length;
  const [losOpen, setLosOpen] = useState(false);
  useEffect(() => { if (!losOpen) return undefined; const weg = (e) => { if (!e.target.closest?.('.pf-losmenu')) setLosOpen(false); }; document.addEventListener('mousedown', weg); return () => document.removeEventListener('mousedown', weg); }, [losOpen]);
  // De lijst schuift binnen het vak; kop, filters en kolomtitels blijven staan (zoals in de planning).
  const [kopH, setKopH] = useState(60);
  useEffect(() => { const meet = () => { const k = document.querySelector('.pf-kop'); if (k) setKopH(k.offsetHeight); }; meet(); window.addEventListener('resize', meet); return () => window.removeEventListener('resize', meet); }, []);

  // Groepen: eerst ons team, dan de firma's alfabetisch.
  const q = zoek.trim().toLowerCase();
  const past = (p, g) => !q || g.naam.toLowerCase().includes(q) || String(f.plan.instellingen?.contact_wat?.[g.id] || '').toLowerCase().includes(q) || `${p.naam} ${p.functie || ''} ${rolVan.get(p.id)?.rol || ''} ${p.telefoon || ''} ${p.email || ''}`.toLowerCase().includes(q);
  // Hoofdcontact (ster): staat als eerste bij zijn firma.
  const hoofd = (pid) => (Array.isArray(f.plan.instellingen?.contacten_ster) && f.plan.instellingen.contacten_ster.includes(pid) ? 1 : 0);
  const eigenPers = rollen.filter((r) => isEigen(pers.get(r.persoon_id)?.leverancier_id)).sort((a, b) => (hoofd(b.persoon_id) - hoofd(a.persoon_id)) || a.volgorde - b.volgorde).map((r) => pers.get(r.persoon_id)).filter(Boolean);
  const inst = f.plan.instellingen || {};
  const cats = Array.isArray(inst.contact_categorieen) && inst.contact_categorieen.length ? inst.contact_categorieen : STANDAARD_CAT;
  const catVan = (id) => inst.contact_categorie?.[id] || (extra.includes(id) || lev.get(id)?.soort === 'partner' ? 'Partners' : 'Leveranciers');
  // Bewaren in plan.instellingen, samengevoegd met de laatste stand in de databank (iemand anders, of een ander
  // tabblad, kan intussen iets gewijzigd hebben). Lijsten per firma (categorie, wat ze doen) worden per sleutel samengevoegd.
  const zetInst = async (patch) => {
    const { data } = await maps().from('plannen').select('instellingen').eq('id', f.plan.id).maybeSingle();
    const vers = data?.instellingen || f.plan.instellingen || {};
    const uit = { ...vers };
    for (const [k, v] of Object.entries(patch)) {
      const oud = vers[k];
      uit[k] = (['contact_wat', 'contact_categorie'].includes(k) && oud && typeof oud === 'object' && v && typeof v === 'object') ? { ...oud, ...v } : v;
    }
    return f.planWijzig({ instellingen: uit });
  };
  const kiesCat = async (id, v) => {
    if (v === '__nieuw') {
      const n = (await vraagTekst('Naam van de nieuwe categorie', '', { titel: 'Categorie', ok: 'Toevoegen' }))?.trim();
      if (!n) return;
      if (!cats.includes(n)) await zetInst({ contact_categorieen: [...cats, n], contact_categorie: { ...(inst.contact_categorie || {}), [id]: n } });
      else await zetInst({ contact_categorie: { ...(inst.contact_categorie || {}), [id]: n } });
      return;
    }
    zetInst({ contact_categorie: { ...(inst.contact_categorie || {}), [id]: v } });
  };
  // Categorieën beheren: hernoemen (firma's gaan mee), volgorde, weghalen (firma's naar de eerste categorie), toevoegen.
  const hernoemCat = (oud, nieuwN) => {
    const n = nieuwN.trim(); if (!n || n === oud) return;
    if (cats.includes(n)) return f.meld(`${n} bestaat al.`);
    const map = Object.fromEntries(Object.entries(inst.contact_categorie || {}).map(([k, v]) => [k, v === oud ? n : v]));
    // Firma's die impliciet in deze categorie zaten (standaard Leveranciers of Partners), krijgen de nieuwe naam expliciet.
    for (const g of groepen) if (!g.eigen && g.cat === oud) map[g.id] = n;
    zetInst({ contact_categorieen: cats.map((c) => (c === oud ? n : c)), contact_categorie: map });
  };
  const schuifCat = (c, d) => { const l = [...cats]; const i = l.indexOf(c); const j = i + d; if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; zetInst({ contact_categorieen: l }); };
  const wisCat = async (c) => {
    const n = groepen.filter((g) => g.cat === c).length;
    const rest = cats.filter((x) => x !== c);
    if (!rest.length) return;
    if (n && !(await bevestig(`${c} weghalen? ${n} ${n === 1 ? 'firma gaat' : "firma's gaan"} naar ${rest[0]}.`, { ok: 'Weghalen' }))) return;
    const map = Object.fromEntries(Object.entries(inst.contact_categorie || {}).map(([k, v]) => [k, v === c ? rest[0] : v]));
    for (const g of groepen) if (!g.eigen && g.cat === c) map[g.id] = rest[0];
    zetInst({ contact_categorieen: rest, contact_categorie: map });
  };
  const [nieuweCat, setNieuweCat] = useState('');
  const beheerCats = () => setOpen({ soort: 'cats' });
  const catVolg = (c) => { const i = cats.indexOf(c); return i < 0 ? 999 : i; };
  const groepen = [
    { id: 'eigen', naam: eigenLev?.naam || 'Eigen organisatie', cat: 'Ons team', lev: eigenLev?.id || null, w: [], p: eigenPers, eigen: true },
    ...[...waarom.keys()].map((id) => ({ id, naam: lev.get(id).naam, lev: id, w: [...waarom.get(id)], p: (f.d.personen || []).filter((x) => x.leverancier_id === id).sort((a, b) => (hoofd(b.id) - hoofd(a.id)) || (rolVan.has(b.id) - rolVan.has(a.id)) || a.naam.localeCompare(b.naam, 'nl')) }))
      .map((g) => ({ ...g, cat: catVan(g.id) }))
      .sort((a, b) => catVolg(a.cat) - catVolg(b.cat) || a.cat.localeCompare(b.cat, 'nl') || a.naam.localeCompare(b.naam, 'nl')),
  ].map((g) => ({ ...g, p: g.p.filter((p) => past(p, g)) })).filter((g) => !q || g.p.length || g.naam.toLowerCase().includes(q));
  const aantal = groepen.reduce((n, g) => n + g.p.length, 0);

  // Rol: op de site als de persoon in het siteteam zit, anders de functie.
  const zetRol = async (p, v) => {
    const r = rolVan.get(p.id); const t = v.trim() || null;
    if (r) return f.wijzig('site_rollen', r.id, { rol: t });
    return f.wijzig('personen', p.id, { functie: t });
  };
  const zetToegang = async (p, v) => {
    let r = rolVan.get(p.id);
    if (!r) { r = await f.voegToe('site_rollen', { persoon_id: p.id, rol: null, toegang: v, volgorde: rollen.length }); if (!r) return; }
    else await f.wijzig('site_rollen', r.id, { toegang: v });
    if (v === 'deellink') {
      const bestaand = await maps().from('deel_links').select('token').eq('plan_id', f.plan.id).eq('persoon_id', p.id).is('ingetrokken_op', null).maybeSingle();
      let token = bestaand.data?.token;
      if (!token) {
        const { data, error } = await maps().from('deel_links').insert({ plan_id: f.plan.id, naam: `Taken ${p.naam}`, live: true, persoon_id: p.id, laag_ids: f.lagen.map((l) => l.id), opties: { taal: 'nl', taken: true } }).select('token').single();
        if (error) return f.meld(foutTekst(error));
        token = data.token;
      }
      await toonTekst(`Deellink voor ${p.naam}: zijn taken, zijn rol en de kaart. Werkt zonder login.`, `${window.location.origin}/d/${token}`, 'Deellink');
    }
    if (v === 'lezer' && !p.user_id) f.meld(`${p.naam} heeft nog geen account. Nodig hem uit als lezer bij Beheer, met hetzelfde e-mailadres.`);
  };
  const uitTeam = async (p) => { const r = rolVan.get(p.id); if (r && await bevestig(`${p.naam} uit het team van deze site halen? Het contact blijft bewaard.`, { ok: 'Weghalen' })) f.wis('site_rollen', r.id); };

  const bewaarNieuw = async (g, k = g.id) => {
    const x = nieuw[k]; if (!x?.naam.trim()) { setNieuw({ ...nieuw, [k]: null }); return; }
    const p = await f.voegToe('personen', { naam: x.naam.trim(), functie: g.eigen ? null : x.rol.trim() || null, telefoon: telNorm(x.telefoon.trim()) || null, email: x.email.trim() || null, leverancier_id: g.eigen ? (g.lev || null) : g.lev, organisatie_id: f.plan.organisatie_id });
    if (p && g.eigen) await f.voegToe('site_rollen', { persoon_id: p.id, rol: x.rol.trim() || null, toegang: 'geen', volgorde: rollen.length });
    setNieuw({ ...nieuw, [k]: null });
  };

  const zetExtra = (lijst) => zetInst({ contacten_extra: lijst });
  const maakFirma = async (n) => { const l = await f.voegToe('leveranciers', { naam: n, organisatie_id: f.plan.organisatie_id, soort: 'extern' }); if (l) f.meld(`${n} staat nu in de contacten.`); };

  // Export: dezelfde lijst, groepen als tussenkop.
  const exportRijen = () => {
    const rijen = [['Naam', 'Rol', 'Telefoon', 'E-mail', 'Organisatie', 'Categorie', 'Toegang']];
    const st = groepen.flatMap((g) => g.p.filter((p) => sterren.includes(p.id)).map((p) => [p, g]));
    if (st.length) { rijen.push(['Hoofdcontacten', '', '', '', '', '', '']); for (const [p, g] of st) rijen.push([p.naam, rolVan.get(p.id)?.rol || p.functie || '', p.telefoon || '', p.email || '', g.naam, g.cat, '']); }
    let vorige = null;
    for (const g of groepen.filter((x) => cat === 'Alles' || x.cat === cat)) {
      if (g.cat !== vorige) { rijen.push([g.cat, '', '', '', '', '', '']); vorige = g.cat; }
      if (!g.p.length) rijen.push(['', '', '', '', g.naam, g.cat, '']);
      for (const p of g.p) { const r = rolVan.get(p.id); rijen.push([p.naam, r?.rol || p.functie || '', p.telefoon || '', p.email || '', watVan(g.id) ? `${g.naam} (${watVan(g.id)})` : g.naam, g.cat, r ? TOEGANG[r.toegang] || '' : '']); }
    }
    return rijen;
  };
  const bestand = `Contacten ${f.plan.naam}`;
  const naarExcel = async () => bewaarBestand(await maakXlsx([{ naam: 'Contacten', rijen: exportRijen() }]), `${bestand}.xlsx`);
  const naarPdf = async () => bewaarBestand(maakPdf({ stijl: await laadPdfStijl(f.plan), titel: `Contacten · ${f.plan.naam}`, regels: [f.event?.naam || ''], rijen: exportRijen().map((r) => [r[0], r[1], r[4], r[2], r[3]]), breedtes: [2.2, 2.4, 2, 1.7, 3], liggend: true }), `${bestand}.pdf`);

  useExportVraag({ excel: naarExcel, pdf: naarPdf });
  const veld = (p, k, label, waarde, onBewaar) => (
    <Bewaarveld waarde={waarde || ''} uit={!s} label={`${label} van ${p.naam}`} klasse="pf-cel breed" placeholder={s ? label : ''} onBewaar={onBewaar || ((v) => f.wijzig('personen', p.id, { [k]: (k === 'telefoon' ? telNorm(v.trim()) : v.trim()) || (k === 'naam' ? p.naam : null) }))} />
  );

  // Filter per categorie (zoals een crew list: snel naar één afdeling) en sleutelcontacten bovenaan.
  const [cat, setCat] = useState('Alles');
  // Klik op een firma of persoon: zijpaneel met overzicht en Instellen, zoals een taak in de planning.
  const [open, setOpen] = useState(null); // { soort: 'firma' | 'persoon', id }
  const sterren = Array.isArray(inst.contacten_ster) ? inst.contacten_ster : [];
  const zetSter = (pid) => zetInst({ contacten_ster: sterren.includes(pid) ? sterren.filter((x) => x !== pid) : [...sterren, pid] });
  const catTel = new Map(); for (const g of groepen) catTel.set(g.cat, (catTel.get(g.cat) || 0) + g.p.length);
  const [catWeg, setCatWeg] = useState([]);
  const [enkelHoofd, setEnkelHoofd] = useState(false);
  const [filtOpen, setFiltOpen] = useState(false);
  useEffect(() => { if (!filtOpen) return undefined; const weg = (e) => { if (!e.target.closest?.('.pf-cfilter')) setFiltOpen(false); }; document.addEventListener('mousedown', weg); return () => document.removeEventListener('mousedown', weg); }, [filtOpen]);
  const nFilt = (cat !== 'Alles' ? 1 : 0) + catWeg.length + (enkelHoofd ? 1 : 0);
  const zicht = groepen.filter((g) => (cat === 'Alles' || g.cat === cat) && !catWeg.includes(g.cat))
    .map((g) => (enkelHoofd ? { ...g, p: g.p.filter((p) => sterren.includes(p.id)) } : g)).filter((g) => !enkelHoofd || g.p.length);
  const aantalZicht = zicht.reduce((n, g) => n + g.p.length, 0);

  const telLink = (t) => `tel:${String(t).replace(/[^+\d]/g, '')}`;

  const persoonRij = (p, g, i, sl = false, span = 1) => {
    const r = rolVan.get(p.id);
    return (
      <tr key={`${sl ? 's' : g.id}${p.id}`} className={`pf-persoonrij ${i === 0 ? 'pf-firmaeerste' : ''} ${!sl && i === span - 1 ? 'pf-firmalaatste' : ''}`}>
        {(i === 0 || sl) && <td className="pf-orgkol" rowSpan={sl ? 1 : span}>{firmaKnop(g, true)}</td>}
        <td className="pf-naamkol"><button className={`pf-persoonnaam ${sterren.includes(p.id) ? 'hoofd' : ''}`} onClick={() => setOpen({ soort: 'persoon', id: p.id })}>{p.naam}</button></td>
        <td>{veld(p, 'rol', 'Rol', r?.rol || (r ? '' : p.functie), (v) => zetRol(p, v))}</td>
        <td style={{ whiteSpace: 'nowrap' }}>{s ? veld(p, 'telefoon', 'Telefoon', p.telefoon) : p.telefoon && <a href={telLink(p.telefoon)}>{p.telefoon}</a>}</td>
        <td>{s ? veld(p, 'email', 'E-mail', p.email) : p.email && <a href={`mailto:${p.email}`}>{p.email}</a>}</td>
        <td><select className={`pf-toegang ${r && r.toegang !== 'geen' ? 'aan' : ''}`} value={r?.toegang || 'geen'} disabled={!s} onChange={(e) => zetToegang(p, e.target.value)} title={TOEGANG_UITLEG[r?.toegang || 'geen']} aria-label={`Toegang van ${p.naam}`}>
          {(p.user_id ? ['geen', 'lezer', 'lid'] : ['geen', 'deellink', 'lezer']).map((k) => <option key={k} value={k}>{k === 'geen' ? '–' : TOEGANG[k]}</option>)}</select></td>
        <td><span className="pf-contactacties">
          {s ? <button className={`pf-ster ${sterren.includes(p.id) ? 'aan' : ''}`} onClick={() => zetSter(p.id)} aria-pressed={sterren.includes(p.id)} title={sterren.includes(p.id) ? 'Geen hoofdcontact meer' : 'Hoofdcontact: eerste bij de firma, bovenaan in de PDF'}><Icoon naam="ster" maat={14} vol /></button> : sterren.includes(p.id) && <span className="pf-ster aan"><Icoon naam="ster" maat={14} vol /></span>}
          {p.telefoon && <a href={telLink(p.telefoon)} title={`${p.naam} bellen`} aria-label="Bellen"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/></svg></a>}
          {p.email && <a href={`mailto:${p.email}`} title={`Mail naar ${p.naam}`} aria-label="Mailen"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg></a>}
          {s && r && <button onClick={() => uitTeam(p)} title="Uit het team van deze site halen" aria-label="Uit het team"><Icoon naam="sluit" maat={14} /></button>}
        </span></td>
      </tr>
    );
  };
  // Wat een firma doet op deze site (instellingen.contact_wat), als tweede regel onder de naam.
  const watVan = (id) => inst.contact_wat?.[id] || '';
  const firmaKnop = (g, metWat = false) => <span className="pf-firmacel"><button className="pf-firmanaam" onClick={() => setOpen({ soort: 'firma', id: g.id })} title={g.w.length ? `Op de lijst omdat: ${g.w.join(', ')}` : g.naam}>{g.naam}</button>{metWat && watVan(g.id) && <small>{watVan(g.id)}</small>}</span>;

  // Taken waar een firma of persoon bij betrokken is, op dag gesorteerd zoals de planning.
  const takenVan = (pred) => (f.d.taken || []).filter(pred).slice(0, 12);
  const takenLijst = (ts) => ts.length ? <span className="pf-paneellijst">{ts.map((t) => <span key={t.id}>{t.titel}{t.soort && <small> · {t.soort}</small>}</span>)}</span> : <span className="leeg">Geen</span>;

  // Live link met de contactenlijst (zonder login). Standaard enkel de sleutelcontacten.
  const [links, setLinks] = useState(null);
  const [deelKeuze, setDeelKeuze] = useState({ alles: false, cats: [], sleutel: true });
  const laadLinks = () => maps().from('deel_links').select('id, token, naam, opties, keer_geopend, created_at').eq('plan_id', f.plan.id).is('ingetrokken_op', null).not('opties->contacten', 'is', null).order('created_at', { ascending: false }).then(({ data }) => setLinks(data || []));
  useEffect(() => { if (open?.soort === 'delen') laadLinks(); }, [open?.soort]); // eslint-disable-line react-hooks/exhaustive-deps
  const adresVan = (t) => `${typeof window !== 'undefined' ? window.location.origin : ''}/d/c/${t}`;
  const maakLink = async () => {
    const k = deelKeuze;
    const c = { categorieen: k.alles ? null : [...k.cats, ...(k.sleutel ? ['Sleutelcontacten'] : [])], enkel_sleutel: !k.alles && !k.cats.length && k.sleutel };
    if (!k.alles && !k.cats.length && !k.sleutel) return f.meld('Kies wat de link toont.');
    const naam = k.alles ? 'Alle contacten' : [k.sleutel && 'Sleutelcontacten', ...k.cats].filter(Boolean).join(', ');
    const { data, error } = await maps().from('deel_links').insert({ plan_id: f.plan.id, organisatie_id: f.plan.organisatie_id, naam: `Contacten · ${naam}`, live: true, laag_ids: [], opties: { contacten: c } }).select('token').single();
    if (error) return f.meld(foutTekst(error));
    await laadLinks();
    try { await navigator.clipboard.writeText(adresVan(data.token)); f.meld('Link gekopieerd.'); } catch { await toonTekst('Link naar de contacten', adresVan(data.token), 'Deellink'); }
  };
  const trekIn = async (l) => { if (!(await bevestig(`De link "${l.naam}" intrekken? Wie hem heeft, ziet de contacten niet meer.`, { ok: 'Intrekken', gevaar: true }))) return; await maps().from('deel_links').update({ ingetrokken_op: new Date().toISOString() }).eq('id', l.id); laadLinks(); };
  const delenPaneel = () => (
    <Paneel titel="Contacten delen" sub="Live link, zonder login" onSluit={() => setOpen(null)} voet={<><span style={{ flex: 1 }} /><button className="t-knop hoofd" onClick={() => setOpen(null)}>Klaar</button></>}>
      <div className="pf-blok"><b>Wat toont de link?</b>
        <label className="pf-rij" style={{ gap: 8 }}><input type="checkbox" checked={deelKeuze.alles} onChange={(e) => setDeelKeuze({ ...deelKeuze, alles: e.target.checked })} /> Alle contacten</label>
        {!deelKeuze.alles && <>
          <label className="pf-rij" style={{ gap: 8 }}><input type="checkbox" checked={deelKeuze.sleutel} onChange={(e) => setDeelKeuze({ ...deelKeuze, sleutel: e.target.checked })} /> Hoofdcontacten ({sterren.length})</label>
          {['Ons team', ...cats].map((c) => <label key={c} className="pf-rij" style={{ gap: 8 }}><input type="checkbox" checked={deelKeuze.cats.includes(c)} onChange={(e) => setDeelKeuze({ ...deelKeuze, cats: e.target.checked ? [...deelKeuze.cats, c] : deelKeuze.cats.filter((x) => x !== c) })} /> {c} ({catTel.get(c) || 0})</label>)}
        </>}
        <span className="pf-stil pf-klein">Wie de link heeft, ziet namen, telefoonnummers en e-mails. Deel enkel wat nodig is.</span>
        <button className="t-knop hoofd" style={{ alignSelf: 'flex-start' }} onClick={maakLink}>Link maken en kopiëren</button>
      </div>
      <div className="pf-blok"><b>Gedeelde links</b>
        {links === null && <span className="pf-stil">Laden…</span>}
        {links && !links.length && <span className="pf-stil">Nog geen links.</span>}
        {links && links.map((l) => (
          <div key={l.id} className="pf-deellink">
            <div style={{ flex: 1, minWidth: 0 }}><b>{String(l.naam || '').replace(/^Contacten · /, '')}</b><small>{new Date(l.created_at).toLocaleDateString('nl-BE')} · {l.keer_geopend || 0}× geopend</small></div>
            <button className="t-knop klein" onClick={async () => { try { await navigator.clipboard.writeText(adresVan(l.token)); f.meld('Link gekopieerd.'); } catch { toonTekst('Link', adresVan(l.token), 'Deellink'); } }}>Kopieer</button>
            <a className="t-knop klein" href={adresVan(l.token)} target="_blank" rel="noreferrer" style={{ textDecoration: 'none' }}>Open</a>
            <button className="t-knop klein stil" onClick={() => trekIn(l)}>Intrekken</button>
          </div>
        ))}
      </div>
    </Paneel>
  );

  // Toevoegen: één zijpaneel voor een persoon bij een firma, een nieuwe firma of partner, of iemand van ons team.
  const [nc, setNc] = useState(null);
  const ONS = eigenLev?.naam ? `Ons team · ${eigenLev.naam}` : 'Ons team';
  const catsPaneel = () => (
    <Paneel titel="Categorieën" sub="Groepen in de contactenlijst" onSluit={() => setOpen(null)} voet={<><span style={{ flex: 1 }} /><button className="t-knop hoofd" onClick={() => setOpen(null)}>Klaar</button></>}>
      <div className="pf-blok"><b>Ons team</b><span className="pf-stil pf-klein">Staat altijd bovenaan.</span></div>
      <div className="pf-blok">
        {cats.map((c, i) => (
          <div key={c} className="pf-catrij">
            <span className="pf-catpijlen"><button disabled={i === 0} onClick={() => schuifCat(c, -1)} aria-label={`${c} hoger`}><Icoon naam="chevronomhoog" maat={14} /></button><button disabled={i === cats.length - 1} onClick={() => schuifCat(c, 1)} aria-label={`${c} lager`}><Icoon naam="chevronomlaag" maat={14} /></button></span>
            <Bewaarveld klasse="t-veld" waarde={c} label={`Naam van ${c}`} onBewaar={(v) => hernoemCat(c, v)} />
            <span className="pf-stil pf-klein" style={{ whiteSpace: 'nowrap' }}>{groepen.filter((g) => g.cat === c).length} firma&apos;s</span>
            <button className="pf-link pf-stil" disabled={cats.length < 2} onClick={() => wisCat(c)}>weghalen</button>
          </div>
        ))}
        <div className="pf-rij" style={{ gap: 8 }}>
          <input className="t-veld" style={{ flex: 1 }} value={nieuweCat} onChange={(e) => setNieuweCat(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && nieuweCat.trim() && !cats.includes(nieuweCat.trim())) { zetInst({ contact_categorieen: [...cats, nieuweCat.trim()] }); setNieuweCat(''); } }} placeholder="Nieuwe categorie, bv. Catering" aria-label="Nieuwe categorie" />
          <button className="t-knop" disabled={!nieuweCat.trim() || cats.includes(nieuweCat.trim())} onClick={() => { zetInst({ contact_categorieen: [...cats, nieuweCat.trim()] }); setNieuweCat(''); }}>Toevoegen</button>
        </div>
        <span className="pf-stil pf-klein">Een firma zet je in een categorie via haar paneel: klik op de naam van de firma.</span>
      </div>
    </Paneel>
  );

  const nieuwPaneel = () => {
    const x = nc || {}; const zet2 = (k, v) => setNc({ ...x, [k]: v });
    const orgNaam = x.org.trim();
    const isOns = orgNaam === ONS;
    const bestaand = !isOns && orgNaam ? (f.d.leveranciers || []).find((l) => l.naam.trim().toLowerCase() === orgNaam.toLowerCase()) : null;
    const opLijst = bestaand && waarom.has(bestaand.id);
    const bestaandPers = x.naam.trim().length > 1 ? (f.d.personen || []).filter((p) => p.naam.toLowerCase().includes(x.naam.trim().toLowerCase()) && (!bestaand || p.leverancier_id === bestaand.id)).slice(0, 5) : [];
    const bewaar2 = async () => {
      if (!x.naam.trim() && !orgNaam) return;
      let levId = isOns ? (eigenLev?.id || null) : bestaand?.id || null;
      if (!isOns && orgNaam && !bestaand) { const l = await f.voegToe('leveranciers', { naam: orgNaam, organisatie_id: f.plan.organisatie_id, soort: 'partner' }); if (!l) return; levId = l.id; }
      const patch = {};
      if (!isOns && levId && !waarom.has(levId)) patch.contacten_extra = [...extra, levId];
      if (!isOns && levId && x.cat) patch.contact_categorie = { ...(inst.contact_categorie || {}), [levId]: x.cat };
      let p = null;
      if (x.naam.trim()) {
        p = await f.voegToe('personen', { naam: x.naam.trim(), functie: isOns ? null : x.rol.trim() || null, telefoon: telNorm(x.telefoon.trim()) || null, email: x.email.trim() || null, leverancier_id: levId, organisatie_id: f.plan.organisatie_id });
        if (!p) return;
        if (isOns) await f.voegToe('site_rollen', { persoon_id: p.id, rol: x.rol.trim() || null, toegang: 'geen', volgorde: rollen.length });
        if (x.ster) patch.contacten_ster = [...sterren, p.id];
      }
      if (Object.keys(patch).length) await zetInst(patch);
      f.meld(x.naam.trim() ? `${x.naam.trim()} toegevoegd${orgNaam ? ` bij ${isOns ? 'ons team' : orgNaam}` : ''}.` : `${orgNaam} staat in de contacten.`);
      setNc({ ...x, naam: '', rol: '', telefoon: '', email: '', ster: false });
    };
    return (
      <Paneel titel="Contact toevoegen" sub="Persoon, firma of partner" onSluit={() => setOpen(null)}
        voet={<><button className="t-knop" onClick={() => setOpen(null)}>Klaar</button><span style={{ flex: 1 }} /><button className="t-knop hoofd" disabled={!x.naam.trim() && !orgNaam} onClick={bewaar2}>{x.naam.trim() ? 'Toevoegen' : 'Firma toevoegen'}</button></>}>
        <div className="pf-blok"><b>Organisatie</b>
          <label className="pf-veld"><span className="t-label">Firma, dienst of ons team</span>
            <input className="t-veld" autoFocus list="pf-orgs3" value={x.org} onChange={(e) => zet2('org', e.target.value)} placeholder="bv. UCI, Politie Oostende, To-be seen" /></label>
          <datalist id="pf-orgs3"><option value={ONS} />{(f.d.leveranciers || []).filter((l) => !isEigen(l.id)).map((l) => <option key={l.id} value={l.naam} />)}</datalist>
          {orgNaam && !isOns && <span className="pf-stil pf-klein">{opLijst ? `Staat al in de contacten, bij ${catVan(bestaand.id)}.` : bestaand ? 'Bestaat al, komt nu ook in de contacten van deze site.' : 'Nieuwe firma of partner.'}</span>}
          {orgNaam && !isOns && !opLijst && <label className="pf-veld"><span className="t-label">Categorie</span>
            <select className="t-veld" value={x.cat || (bestaand ? catVan(bestaand.id) : 'Partners')} onChange={(e) => zet2('cat', e.target.value)}>{cats.map((c) => <option key={c} value={c}>{c}</option>)}</select></label>}
        </div>
        <div className="pf-blok"><b>Persoon</b>
          <div className="pf-velden">
            <label className="pf-veld"><span className="t-label">Naam</span><input className="t-veld" value={x.naam} onChange={(e) => zet2('naam', e.target.value)} /></label>
            <label className="pf-veld"><span className="t-label">{isOns ? 'Rol op deze site' : 'Functie'}</span><input className="t-veld" value={x.rol} onChange={(e) => zet2('rol', e.target.value)} /></label>
            <label className="pf-veld"><span className="t-label">Telefoon</span><input className="t-veld" value={x.telefoon} onChange={(e) => zet2('telefoon', e.target.value)} /></label>
            <label className="pf-veld"><span className="t-label">E-mail</span><input className="t-veld" type="email" value={x.email} onChange={(e) => zet2('email', e.target.value)} /></label>
          </div>
          <label className="pf-rij" style={{ gap: 8 }}><input type="checkbox" checked={!!x.ster} onChange={(e) => zet2('ster', e.target.checked)} /> Hoofdcontact</label>
          {bestaandPers.length > 0 && <div className="pf-stil pf-klein">Bestaat al: {bestaandPers.map((p) => <button key={p.id} className="pf-link" style={{ marginRight: 8 }} onClick={async () => { if (isOns || !p.leverancier_id || isEigen(p.leverancier_id)) { if (!rolVan.has(p.id)) await f.voegToe('site_rollen', { persoon_id: p.id, rol: x.rol.trim() || null, toegang: 'geen', volgorde: rollen.length }); f.meld(`${p.naam} staat in ons team.`); } else setOpen({ soort: 'persoon', id: p.id }); }}>{p.naam}{p.leverancier_id ? ` · ${lev.get(p.leverancier_id)?.naam || ''}` : ''}</button>)}</div>}
          <span className="pf-stil pf-klein">Laat de naam leeg om enkel de firma toe te voegen.</span>
        </div>
      </Paneel>
    );
  };

  const firmaPaneel = () => {
    const g = groepen.find((x) => x.id === open.id) || (open.id === 'eigen' ? null : null);
    if (!g) return null;
    const ts = g.eigen ? [] : takenVan((t) => levInTaak(t, g.id));
    const sl = (f.d.site_leveranciers || []).find((x) => x.leverancier_id === g.id);
    const nLev = sl ? (f.d.leveringen || []).filter((l) => l.site_leverancier_id === sl.id).length : 0;
    const alle = g.eigen ? g.p : (f.d.personen || []).filter((x) => x.leverancier_id === g.id);
    return (
      <Paneel titel={g.naam} sub={g.cat} onSluit={() => setOpen(null)}
        voet={<>{s && extra.includes(g.id) && <button className="t-knop gevaar" onClick={() => { zetExtra(extra.filter((x) => x !== g.id)); setOpen(null); }}>Weghalen uit de contacten</button>}<span style={{ flex: 1 }} /><button className="t-knop hoofd" onClick={() => setOpen(null)}>Klaar</button></>}>
        <dl className="pf-overz">
          <div><dt>Categorie</dt><dd><b>{g.cat}</b>{g.w.length > 0 && <span className="sub">op de lijst: {g.w.join(', ')}</span>}</dd></div>
          {!g.eigen && <div><dt>Doet</dt><dd>{watVan(g.id) || <span className="leeg let">Nog niet ingevuld</span>}</dd></div>}
          <div><dt>Contacten</dt><dd>{alle.length ? <span className="pf-paneellijst">{alle.map((p) => <button key={p.id} className="pf-link" onClick={() => setOpen({ soort: 'persoon', id: p.id })}>{p.naam}{(rolVan.get(p.id)?.rol || p.functie) && <small> · {rolVan.get(p.id)?.rol || p.functie}</small>}</button>)}</span> : <span className="leeg let">Nog geen contactpersoon</span>}</dd></div>
          {!g.eigen && <div><dt>Taken</dt><dd>{takenLijst(ts)}</dd></div>}
          {!g.eigen && sl && <div><dt>Leverancier</dt><dd><span>{nLev ? `${nLev} ${nLev === 1 ? 'levering of ophaling' : 'leveringen en ophalingen'}` : 'Nog geen leveringen'}</span>{naar && <button className="pf-link" onClick={() => naar('leveranciers')}>Naar Leveranciers <Icoon naam="chevronrechts" maat={14} /></button>}</dd></div>}
        </dl>
        {s && <>
          <div className="pf-sectie">Instellen</div>
          {g.lev && <div className="pf-blok"><b>{g.eigen ? 'Naam van onze organisatie' : 'Naam van de firma'}</b>
            <Bewaarveld klasse="t-veld" waarde={g.naam} label="Naam van de firma" onBewaar={async (v) => { const n = v.trim(); if (!n || n === g.naam) return; if ((f.d.leveranciers || []).some((l) => l.id !== g.lev && l.naam.trim().toLowerCase() === n.toLowerCase())) return f.meld(`${n} bestaat al. Zet de personen over via hun paneel.`); await f.wijzig('leveranciers', g.lev, { naam: n }); }} />
            <span className="pf-stil pf-klein">Geldt overal waar deze firma voorkomt, ook bij andere events.</span>
          </div>}
          {!g.eigen && <div className="pf-blok"><b>Wat doen ze op deze site?</b>
            <Bewaarveld klasse="t-veld" waarde={watVan(g.id)} label="Wat doet deze firma" placeholder="bv. Shuttlebussen, Tribunes en podia, Veiligheid" onBewaar={(v) => zetInst({ contact_wat: { [g.id]: v.trim() || null } })} />
          </div>}
          {!g.eigen && <div className="pf-blok"><b>Categorie</b>
            <select className="t-veld" style={{ width: '100%' }} value={g.cat} onChange={(e) => kiesCat(g.id, e.target.value)} aria-label="Categorie">{[...new Set([...cats, g.cat])].map((c) => <option key={c} value={c}>{c}</option>)}<option value="__nieuw">Nieuwe categorie…</option></select>
          </div>}
          <div className="pf-blok"><b>{g.eigen ? 'Teamlid toevoegen' : 'Contactpersoon toevoegen'}</b>
            {(() => { const pk = `p:${g.id}`; const x = nieuw[pk] || LEEG; const zet2 = (k, v) => setNieuw({ ...nieuw, [pk]: { ...x, [k]: v } }); return (
              <div className="pf-velden">
                <input className="t-veld" placeholder="Naam" value={x.naam} onChange={(e) => zet2('naam', e.target.value)} aria-label="Naam" />
                <input className="t-veld" placeholder={g.eigen ? 'Rol op deze site' : 'Functie'} value={x.rol} onChange={(e) => zet2('rol', e.target.value)} aria-label="Rol" />
                <input className="t-veld" placeholder="Telefoon" value={x.telefoon} onChange={(e) => zet2('telefoon', e.target.value)} aria-label="Telefoon" />
                <input className="t-veld" placeholder="E-mail" value={x.email} onChange={(e) => zet2('email', e.target.value)} aria-label="E-mail" />
                <button className="t-knop hoofd" style={{ gridColumn: '1 / -1', justifySelf: 'start' }} disabled={!x.naam.trim()} onClick={() => bewaarNieuw(g, pk)}>Toevoegen</button>
              </div>
            ); })()}
          </div>
        </>}
      </Paneel>
    );
  };

  const persoonPaneel = () => {
    const p = pers.get(open.id); if (!p) return null;
    const r = rolVan.get(p.id);
    const g = groepen.find((x) => x.p.some((y) => y.id === p.id));
    const ts = takenVan((t) => t.wie_persoon_id === p.id || inTeam(t, p.id) || (f.d.taak_dagen || []).some((d) => d.taak_id === t.id && d.uitvoerder_persoon_id === p.id));
    const vd = (k, label, w, onB) => <label className="pf-veld"><span className="t-label">{label}</span><Bewaarveld klasse="t-veld" waarde={w || ''} uit={!s} label={label} onBewaar={onB} /></label>;
    return (
      <Paneel titel={p.naam} sub={g ? `${g.cat} · ${g.naam}` : (p.leverancier_id && lev.get(p.leverancier_id)?.naam) || ''} onSluit={() => setOpen(null)}
        voet={<>{s && r && <button className="t-knop gevaar" onClick={async () => { await uitTeam(p); }}>Uit het siteteam</button>}<span style={{ flex: 1 }} /><button className="t-knop hoofd" onClick={() => setOpen(null)}>Klaar</button></>}>
        <dl className="pf-overz">
          <div><dt>Rol</dt><dd>{r?.rol || p.functie ? <b>{r?.rol || p.functie}</b> : <span className="leeg">Geen rol</span>}{r?.rol && p.functie && r.rol !== p.functie && <span className="sub">functie: {p.functie}</span>}</dd></div>
          <div><dt>Bereik</dt><dd>{p.telefoon || p.email ? <>{p.telefoon && <a href={telLink(p.telefoon)}>{p.telefoon}</a>}{p.email && <a href={`mailto:${p.email}`}>{p.email}</a>}</> : <span className="leeg let">Geen telefoon of e-mail</span>}</dd></div>
          <div><dt>Toegang</dt><dd><span>{r ? TOEGANG[r.toegang] : 'Geen'}</span><span className="sub">{TOEGANG_UITLEG[r?.toegang || 'geen']}</span></dd></div>
          <div><dt>Taken</dt><dd>{takenLijst(ts)}</dd></div>
          {g && <div><dt>Organisatie</dt><dd><button className="pf-link" onClick={() => setOpen({ soort: 'firma', id: g.id })}>{g.naam} <Icoon naam="chevronrechts" maat={14} /></button></dd></div>}
        </dl>
        {s && <>
          <div className="pf-sectie">Instellen</div>
          <div className="pf-blok"><b>Wie</b>
            {vd('naam', 'Naam', p.naam, (v) => v.trim() && f.wijzig('personen', p.id, { naam: v.trim() }))}
            <label className="pf-veld"><span className="t-label">Organisatie</span>
              <select className="t-veld" style={{ width: '100%' }} value={p.leverancier_id || ''} onChange={async (e) => {
                let nl = e.target.value || null;
                if (nl === '__nieuw') {
                  const n = (await vraagTekst('Naam van de nieuwe firma', '', { titel: 'Nieuwe firma', ok: 'Toevoegen' }))?.trim();
                  if (!n) return;
                  const best = (f.d.leveranciers || []).find((l) => l.naam.trim().toLowerCase() === n.toLowerCase());
                  const l = best || await f.voegToe('leveranciers', { naam: n, organisatie_id: f.plan.organisatie_id, soort: 'partner' });
                  if (!l) return; nl = l.id;
                }
                if (!(await f.wijzig('personen', p.id, { leverancier_id: nl }))) return;
                if (nl && !isEigen(nl) && !waarom.has(nl)) await zetInst({ contacten_extra: [...extra, nl] });
              }} aria-label="Organisatie">
                <option value="">Geen firma</option>
                <option value="__nieuw">Nieuwe firma…</option>
                {[...(f.d.leveranciers || [])].sort((a, b) => a.naam.localeCompare(b.naam, 'nl')).map((l) => <option key={l.id} value={l.id}>{l.naam}{waarom.has(l.id) ? '' : ' (nog niet in de contacten)'}</option>)}
              </select></label>
            <div className="pf-velden">
              {r && vd('rol', 'Rol op deze site', r.rol, (v) => f.wijzig('site_rollen', r.id, { rol: v.trim() || null }))}
              {vd('functie', 'Functie', p.functie, (v) => f.wijzig('personen', p.id, { functie: v.trim() || null }))}
            </div>
          </div>
          <div className="pf-blok"><b>Bereik</b>
            <div className="pf-velden">
              {vd('telefoon', 'Telefoon', p.telefoon, (v) => f.wijzig('personen', p.id, { telefoon: telNorm(v.trim()) || null }))}
              {vd('email', 'E-mail', p.email, (v) => f.wijzig('personen', p.id, { email: v.trim() || null }))}
            </div>
          </div>
          <div className="pf-blok"><b>Op deze site</b>
            <label className="pf-veld"><span className="t-label">Toegang</span>
              <select className="t-veld" style={{ width: '100%' }} value={r?.toegang || 'geen'} onChange={(e) => zetToegang(p, e.target.value)} aria-label="Toegang">
                {(p.user_id ? ['geen', 'lezer', 'lid'] : ['geen', 'deellink', 'lezer']).map((k) => <option key={k} value={k}>{TOEGANG[k]} · {TOEGANG_UITLEG[k]}</option>)}</select></label>
            <label className="pf-rij" style={{ gap: 8 }}><input type="checkbox" checked={sterren.includes(p.id)} onChange={() => zetSter(p.id)} /> Hoofdcontact (eerste bij de firma, bovenaan de PDF)</label>
          </div>
        </>}
      </Paneel>
    );
  };

  return (
    <div className="pf-romp">
      <section className="pf-kaart pf-contactvak" style={{ height: `calc(100vh - ${kopH + 32}px)` }}>
        <div className="pf-planbalk pf-contactbalk">
          <Zoek waarde={zoek} onChange={setZoek} placeholder="Zoek naam, rol of firma" />
          <span className="pf-filterwrap pf-cfilter">
            <button className={`t-knop ${nFilt ? 'aan' : ''}`} aria-expanded={filtOpen} onClick={() => setFiltOpen(!filtOpen)}>Filter{nFilt ? ` · ${nFilt}` : ''}</button>
            {filtOpen && <div className="pf-filterpop" role="dialog" aria-label="Filter" style={{ width: 340 }}>
              <span className="t-label">Categorie</span>
              <div className="pf-ooglijst">
                {['Ons team', ...cats].filter((c) => catTel.has(c)).map((c) => { const weg = catWeg.includes(c); return (
                  <div key={c} className={`${weg ? 'weg' : ''} ${cat === c ? 'solo' : ''}`}>
                    <button type="button" className="oog" aria-pressed={!weg} aria-label={weg ? `${c} tonen` : `${c} verbergen`} title={weg ? 'Tonen' : 'Verbergen'} onClick={() => setCatWeg(weg ? catWeg.filter((x) => x !== c) : [...catWeg, c])}><Icoon naam={weg ? 'oogdicht' : 'oog'} maat={18} /></button>
                    <button type="button" className="naam" aria-pressed={cat === c} title={cat === c ? 'Weer alle categorieën tonen' : 'Enkel deze categorie tonen'} onClick={() => setCat(cat === c ? 'Alles' : c)}><span>{c}</span><small>{cat === c ? 'enkel deze' : catTel.get(c) || 0}</small></button>
                  </div>
                ); })}
              </div>
              <label className="pf-rij" style={{ gap: 8 }}><input type="checkbox" checked={enkelHoofd} onChange={() => setEnkelHoofd(!enkelHoofd)} /> Enkel hoofdcontacten</label>
              {s && <button className="t-knop klein" style={{ marginTop: 6 }} onClick={() => { setFiltOpen(false); beheerCats(); }}><Icoon naam="instellingen" maat={14} /> Categorieën beheren…</button>}
            </div>}
          </span>
          <span className="pf-stil pf-klein">{aantalZicht} van {aantal}</span>
          {s && nLos > 0 && (
            <span className="pf-levmenu pf-losmenu">
              <button className={`t-knop ${losOpen ? 'aan' : ''}`} aria-expanded={losOpen} title="Firma's op de kaart en verantwoordelijken uit de planning die nog niet in de contacten staan" onClick={() => setLosOpen(!losOpen)}>Nog niet in de contacten <span className="pf-tpbol">{nLos}</span></button>
              {losOpen && <div className="pf-levpop pf-teplannen" role="dialog" aria-label="Nog niet in de contacten">
                {voorstellen.length > 0 && <>
                  <span className="pf-stil pf-klein">Verantwoordelijk in de planning, maar nog niet in de contacten.</span>
                  <ul>{voorstellen.map((v) => (
                    <li key={v.k}><span className="t"><b>{v.p ? v.p.naam : v.naam}</b>
                      <small>{v.p ? (v.eigen ? 'Collega, niet in het team van deze site' : `${v.firma || 'Firma'} staat nog niet in de lijst`) : 'Enkel als naam getypt'} · {v.taken.slice(0, 2).join(', ')}{v.taken.length > 2 ? ` +${v.taken.length - 2}` : ''}</small></span>
                      <button className="t-knop klein hoofd" title={v.p ? (v.eigen ? 'In het team van deze site zetten' : `${v.firma} aan de contacten toevoegen`) : 'Als persoon in ons team aanmaken en de taken koppelen'} onClick={() => neemVoorstel(v)}>{v.p && !v.eigen ? 'Firma toevoegen' : 'In team'}</button>
                      <button className="t-knop klein stil" title="Niet nodig in de contacten" aria-label={`${v.p ? v.p.naam : v.naam} negeren`} onClick={() => zetInst({ contacten_negeer: [...negeer, v.k] })}><Icoon naam="sluit" maat={14} /></button>
                    </li>))}</ul>
                </>}
                {losseNamen.length > 0 && <span className="pf-stil pf-klein">Staan op de kaart als leverancier, maar nog niet in de contacten.</span>}
                <ul>{losseNamen.map((n) => (
                  <li key={n}><span className="t"><b>{n}</b>
                    <select className="pf-koppel" value="" onChange={(e) => e.target.value && zetInst({ contacten_alias: { ...(f.plan.instellingen?.contacten_alias || {}), [n]: e.target.value } })} aria-label={`${n} koppelen aan een bestaande firma`}>
                      <option value="">of hoort bij een bestaande firma…</option>
                      {[...(f.d.leveranciers || [])].sort((a2, b2) => a2.naam.localeCompare(b2.naam, 'nl')).map((l) => <option key={l.id} value={l.id}>{l.naam}</option>)}
                    </select></span>
                    <button className="t-knop klein hoofd" onClick={() => maakFirma(n)}>Toevoegen</button>
                    <button className="t-knop klein stil" title="Niet nodig in de contacten" aria-label={`${n} negeren`} onClick={() => zetInst({ contacten_negeer: [...negeer, n] })}><Icoon naam="sluit" maat={14} /></button>
                  </li>))}</ul>
              </div>}
            </span>
          )}
          <div className="pf-vul" />
          <button className="t-knop" onClick={naarExcel}>Excel</button>
          <button className="t-knop" onClick={naarPdf}>PDF</button>
          {s && <button className="t-knop" onClick={() => window.dispatchEvent(new Event('fiche-delen'))}>Delen</button>}
          {s && <button className="t-knop hoofd" onClick={() => { setNc({ org: '', naam: '', rol: '', telefoon: '', email: '', cat: '', ster: false }); setOpen({ soort: 'nieuw' }); }}><Icoon naam="plus" maat={14} /> Toevoegen</button>}
        </div>
        <div className="pf-tabvak pf-contactscroll" style={{ border: 0 }}>
          <table className="pf-tabel pf-contacttabel" style={{ minWidth: 1000 }}>
            <colgroup><col style={{ width: '18%' }} /><col style={{ width: '17%' }} /><col style={{ width: '18%' }} /><col style={{ width: 175 }} /><col /><col style={{ width: 96 }} /><col style={{ width: 124 }} /></colgroup>
            <tbody>
              {!zicht.length && <tr><td colSpan={7} className="pf-leeg">Niets gevonden.</td></tr>}
              {zicht.map((g, gi) => [
                (gi === 0 || zicht[gi - 1].cat !== g.cat) && <tr key={`c${g.cat}`} className="pf-contactcat"><td colSpan={7}>{g.cat}<span>{catTel.get(g.cat) || 0}</span></td></tr>,
                !g.p.length && !nieuw[g.id] && <tr key={`l${g.id}`} className="pf-persoonrij pf-firmaeerste"><td className="pf-orgkol">{firmaKnop(g, true)}</td><td colSpan={2} className="pf-stil">{g.eigen ? 'Nog niemand van ons team op deze site.' : 'Nog geen contactpersoon'}{s && <> · <button className="pf-link" onClick={() => setNieuw({ ...nieuw, [g.id]: { ...LEEG } })}>toevoegen</button></>}</td><td colSpan={4} /></tr>,
                ...g.p.map((p, i) => persoonRij(p, g, i, false, g.p.length + (s && nieuw[g.id] ? 1 : 0))),
                s && nieuw[g.id] && (
                  <tr key={`n${g.id}`} className={`pf-contactnieuw ${g.p.length ? '' : 'pf-firmaeerste'}`}>
                    {!g.p.length && <td className="pf-orgkol">{firmaKnop(g, true)}</td>}
                    {['naam', 'rol'].map((k) => <td key={k}><input className="t-veld" style={{ width: '100%', height: 30, boxSizing: 'border-box' }} placeholder={{ naam: 'Naam', rol: g.eigen ? 'Rol op deze site' : 'Functie' }[k]} value={nieuw[g.id][k]} autoFocus={k === 'naam'}
                      onChange={(e) => setNieuw({ ...nieuw, [g.id]: { ...nieuw[g.id], [k]: e.target.value } })} onKeyDown={(e) => { if (e.key === 'Escape') setNieuw({ ...nieuw, [g.id]: null }); if (e.key === 'Enter') bewaarNieuw(g); }} aria-label={k} /></td>)}
                    {['telefoon', 'email'].map((k) => <td key={k}><input className="t-veld" style={{ width: '100%', height: 30, boxSizing: 'border-box' }} placeholder={{ telefoon: 'Telefoon', email: 'E-mail' }[k]} value={nieuw[g.id][k]}
                      onChange={(e) => setNieuw({ ...nieuw, [g.id]: { ...nieuw[g.id], [k]: e.target.value } })} onKeyDown={(e) => { if (e.key === 'Escape') setNieuw({ ...nieuw, [g.id]: null }); if (e.key === 'Enter') bewaarNieuw(g); }} aria-label={k} /></td>)}
                    <td colSpan={2}><span className="pf-rij" style={{ gap: 4, flexWrap: 'nowrap' }}><button className="t-knop klein hoofd" onClick={() => bewaarNieuw(g)}>Bewaren</button><button className="t-knop klein stil" onClick={() => setNieuw({ ...nieuw, [g.id]: null })} aria-label="Annuleren"><Icoon naam="sluit" maat={14} /></button></span></td>
                  </tr>
                ),
              ])}
            </tbody>
          </table>
        </div>
      </section>
      <TabNotities f={f} tab="contacten" />
      {open?.soort === 'firma' && firmaPaneel()}
      {open?.soort === 'persoon' && persoonPaneel()}
      {open?.soort === 'delen' && delenPaneel()}
      {open?.soort === 'nieuw' && nieuwPaneel()}
      {open?.soort === 'cats' && catsPaneel()}
    </div>
  );
}
