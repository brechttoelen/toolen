'use client';
import TerugKnop from './TerugKnop';

// Delen en exporteren, in twee tabs. Gedeelde links: één register van alles wat gedeeld is (kaartlinks per
// ontvanger, contactenlinks, takenlinks en leverfiches), gegroepeerd per soort ontvanger, met filters, opruimen
// en acties op meerdere links tegelijk. Rechts de gekozen link: deellink, profiel, wat hij krijgt, meer opties en PDF.
// Exporteren: een bestand, nu (PDF van het beeld, plannen per werkplek, lijsten, kaartbestand).
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import { heeftModule } from './merk';
import { maps, foutTekst, publiekeUrl } from './db';
import { bevestig, toonTekst } from './dialoog';
import { startExport, EXPORT_KANAAL } from './planLaden';
import { bestandsnaam } from './uitvoer';
import PlanInstellen, { mappenVan } from './PlanInstellen';
import { SkeletRijen } from '../Skelet';
import { Icoon } from './iconen';
import { zoekPast } from '../ZoekVeld';
import {
  nieuwId, soortenVoorPakket, WERKPLEKKEN, SOORT_NAAM, onderdelenVan, linkAan, onderdeelMeta,
  rijMetOnderdelen, pdfVerouderd, pdfOnderdelen, laagIdsVan, isLinkWerkplek,
} from './ontvangers';
import { leverLijst, perLeverancier, zonderLev, leverLabel, wanneerTekst as wanneerLever } from './leverpunten';
import { constructiesVan, SOORTEN as CONSTR_SOORTEN, TONEN as CONSTR_TONEN, TONEN_STD as CONSTR_STD } from './constructies';
import { mobBerekening, mobKeuzeItems, heeftMobKeuze, MOB_SOORTEN } from './mobiliteit';
import { usePartijen, partijTotalen } from './crewExtern';

const RECHTEN = [
  ['notities', 'Notities, tijden en contact zien'],
  ['opmerkingen', 'Opmerkingen lezen en plaatsen'],
  ['attesten', 'Keuringsattesten zien en openen'],
  ['materialen', 'Materiaallijst zien'],
  ['pdf', 'PDF downloaden en afdrukken'],
];
const datum = (d, uur = false) => new Date(d).toLocaleDateString('nl-BE', { weekday: 'short', day: 'numeric', month: 'long', ...(uur ? { hour: '2-digit', minute: '2-digit' } : {}) }).replace(/^./, (c) => c.toUpperCase());

export default function Delen({
  plan, lagen, fasen, items, elementenMap, leveranciers = [], schrijven, eventNaam = '', eventKleur = '#108AED',
  onSluit, onSnel = null, onPdfBeeld = null, onFiche = null, zicht = null,
}) {
  const [extraOpen, setExtraOpen] = useState(() => new Set()); // open groepen bij Extra lagen (mobiliteit)
  const [ds, setDs] = useState(null); // dossier voor een partij: { partij, delen, beheer, g, bezig, fout }
  const [lvKeuze, setLvKeuze] = useState('alles:'); const [lvBezig, setLvBezig] = useState(''); const [lvFout, setLvFout] = useState('');
  const [links, setLinks] = useState(null);
  const [versies, setVersies] = useState({});
  const [kies, setKies] = useState(null);
  const [zoek, setZoek] = useState('');
  const [fout, setFout] = useState('');
  const [nieuw, setNieuw] = useState(false);
  const [bewerk, setBewerk] = useState(null); // { onderdeel } in PdfDialoog
  const [kop, setKop] = useState(false); // naam en contact wijzigen
  const [qr, setQr] = useState('');
  const [gekopieerd, setGekopieerd] = useState(false);
  const [melding, setMelding] = useState('');
  const [deelKies, setDeelKies] = useState(null); // gekozen onderdeel in Link instellen
  // Crew: externe partijen met posten (een partij krijgt een onderdeel Crew met haar posten).
  const crewPartijen = usePartijen(plan);
  const crewTot = partijTotalen(items || []);
  const crewMet = crewPartijen.lijst.filter((p) => crewTot.has(p.id));

  const laad = () => maps().from('deel_links').select('*').eq('plan_id', plan.id).order('created_at', { ascending: false }).then(({ data, error }) => {
    if (error) { setFout(foutTekst(error)); setLinks([]); return; }
    setLinks(data || []);
  });
  useEffect(() => {
    laad();
    maps().from('versies').select('id, versie, created_at').eq('plan_id', plan.id).then(({ data }) => setVersies(Object.fromEntries((data || []).map((v) => [v.id, v]))));
  }, [plan.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // Een PDF die klaar is (in het andere tabblad) verandert de stand van de ontvanger.
  useEffect(() => {
    let k = null; try { k = new BroadcastChannel(EXPORT_KANAAL); k.onmessage = (e) => { if (e.data?.klaar) setTimeout(laad, 800); }; } catch {}
    return () => k?.close();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const sluitRef = useRef(onSluit); sluitRef.current = onSluit;
  useEffect(() => {
    const t = (e) => { if (e.key === 'Escape' && !bewerk && !document.querySelector('.fm-appdialoog-achter, .fm-dialoog-achter, .fm-uitvoer-achter, .fm-pdfscherm')) sluitRef.current(); };
    window.addEventListener('keydown', t); return () => window.removeEventListener('keydown', t);
  }, [bewerk]);

  const link = links?.find((l) => l.id === kies) || null;
  const onderdelen = link ? onderdelenVan(link) : [];
  const url = (t) => `${window.location.origin}/d/${t}`;
  useEffect(() => {
    setQr(''); setGekopieerd(false); setKop(false); setMelding('');
    if (link && linkAan(link)) QRCode.toDataURL(url(link.token), { margin: 1, width: 200, color: { dark: '#022056' } }).then(setQr).catch(() => {});
  }, [link?.id, link?.token, link?.ingetrokken_op]); // eslint-disable-line react-hooks/exhaustive-deps

  const naamVan = (it) => it?.naam || elementenMap.get(it?.element_id)?.naam || 'Element';
  const zonderBinnen = useMemo(() => items.filter((i) => !i.velden?.binnen), [items]);

  // ---------- Bewaren ----------
  // Meteen op het scherm, daarna naar de databank (een vinkje mag niet op de server wachten). Lukt het niet, dan terug.
  const bewaar = async (id, patch) => {
    let vorig = null;
    setLinks((ls) => ls.map((x) => { if (x.id !== id) return x; vorig = x; return { ...x, ...patch }; }));
    const { data, error } = await maps().from('deel_links').update(patch).eq('id', id).select().single();
    if (error) { setFout(foutTekst(error)); if (vorig) setLinks((ls) => ls.map((x) => (x.id === id ? vorig : x))); return null; }
    setFout(''); setLinks((ls) => ls.map((x) => (x.id === id ? data : x)));
    return data;
  };
  const zetOnderdelen = (lijst) => link && bewaar(link.id, rijMetOnderdelen(link, lijst, lagen));
  // Mobiliteit met een keuze van zones of parkings: de berekening van het plan, pas gemaakt als ze nodig is.
  const mobRef = useRef(null);
  const mobR = () => { if (!mobRef.current) { try { mobRef.current = mobBerekening({ plan, items, lagenMap: new Map(lagen.map((l) => [l.id, l])), elementenMap }); } catch { mobRef.current = null; } } return mobRef.current; };
  // Links met zo'n keuze volgen het plan: bij het openen van Delen wordt de lijst van items opnieuw bepaald
  // (een parking die er in een gekozen zone bijkwam, zit er dan ook in).
  const mobBij = useRef(false);
  useEffect(() => {
    if (mobBij.current || !links || !schrijven) return; mobBij.current = true;
    for (const l of links) {
      if (!linkAan(l)) continue;
      const o = onderdelenVan(l); if (!o.some((d) => isLinkWerkplek(d) && heeftMobKeuze(d.mob_keuze))) continue;
      const r = mobR(); if (!r) return;
      const nieuw = o.map((d) => (isLinkWerkplek(d) && heeftMobKeuze(d.mob_keuze) ? { ...d, enkel_items: mobKeuzeItems(r, d.mob_keuze) } : d));
      if (JSON.stringify(nieuw) !== JSON.stringify(o)) bewaar(l.id, rijMetOnderdelen(l, nieuw, lagen));
    }
  }, [links]); // eslint-disable-line react-hooks/exhaustive-deps
  const zetOptie = (k, v) => link && bewaar(link.id, { opties: { ...(link.opties || {}), [k]: v, profiel: null } });
  const publiceer = async (naam) => {
    const { data, error } = await maps().from('versies').insert({ plan_id: plan.id, versie: plan.versie || 1, opmerking: `Gedeeld met ${naam}`, momentopname: { items, lagen, fasen } }).select('id, versie, created_at').single();
    if (error) { setFout(foutTekst(error)); return null; }
    setVersies((v) => ({ ...v, [data.id]: data }));
    return data.id;
  };

  // Eigen profielen van de organisatie (maps.deel_profielen): naam + opties.
  const [eigen, setEigen] = useState([]);
  useEffect(() => { maps().from('deel_profielen').select('id, naam, opties').eq('organisatie_id', plan.organisatie_id).order('naam').then(({ data }) => setEigen(data || []), () => {}); }, [plan.organisatie_id]);
  // Zoals je het plan nu ziet: de lagen die aan staan, de gekozen fase en de verborgen elementen.
  const metZicht = (d) => { if (!zicht) return d; const { fase: _f, ...x } = d; return { ...x, laag_ids: zicht.laag_ids, mappen: [], verberg_elementen: zicht.verberg_elementen?.length ? zicht.verberg_elementen : d.verberg_elementen }; };
  // Een nieuwe link: een bundel met één onderdeel, daarna verder in te stellen. Live: planning, locaties en contacten zijn dat altijd.
  const maakLink = async (naam, onderdeel, profiel = 'Team') => {
    const s = soortenVoorPakket().find((x) => x.id === profiel) || soortenVoorPakket().find((x) => x.id === 'Team') || soortenVoorPakket()[0];
    const rij = { plan_id: plan.id, naam, live: true, ...rijMetOnderdelen({ opties: { ...s.opties, taal: 'nl', ontvanger: { soort: s.id } } }, [onderdeel], lagen) };
    const { data, error } = await maps().from('deel_links').insert(rij).select().single();
    if (error) { setFout(foutTekst(error)); return null; }
    setLinks((ls) => [data, ...ls]); setKies(data.id); setDeelKies(onderdeel.id); setNieuw(false);
    return data;
  };
  const verwijder = async () => {
    if (!await bevestig(`Ontvanger "${link.naam}" verwijderen? Zijn link werkt daarna niet meer.`, { ok: 'Verwijderen', gevaar: true })) return;
    const { error } = await maps().from('deel_links').delete().eq('id', link.id);
    if (error) { setFout(foutTekst(error)); return; }
    setLinks((ls) => ls.filter((x) => x.id !== link.id)); setKies(null);
  };

  // ---------- PDF ----------
  const maakPdf = () => {
    if (!pdfOnderdelen(onderdelen).length) { setMelding('Voeg eerst een plan of een plan per werkplek toe. 3D en binnenplannen staan enkel in de link.'); return; }
    const ok = startExport(plan.id, { soort: 'ontvanger', linkId: link.id, bestandsnaam: bestandsnaam(plan, link.naam) }, link.naam);
    setMelding(ok ? 'De PDF wordt gemaakt in een eigen tabblad. Je ziet de voortgang rechtsonder en kan intussen verder werken.' : 'Je browser blokkeerde het nieuwe tabblad. Sta pop-ups toe voor deze site en probeer opnieuw.');
  };

  const kopieer = async () => { try { await navigator.clipboard.writeText(url(link.token)); setGekopieerd(true); } catch { await toonTekst('Kopieer de link', url(link.token)); } };

  // ---------- Register: alle gedeelde links van dit plan ----------
  // Kaartlinks (ontvangers), contactenlinks en takenlinks staan in deel_links; leverfiches op de site-leverancier.
  const [tab, setTab] = useState('links');
  const [groepF, setGroepF] = useState('Alles');
  const [statusF, setStatusF] = useState(null); // 'actief' | 'nooit' | 'uit'
  const [sel, setSel] = useState(() => new Set());
  const [open, setOpen] = useState(() => new Set()); // opengeklapte reeksen
  const [fiches, setFiches] = useState([]);
  // Onderdeel Stroom: de partijen die een stroompunt leveren of een verbruiker aansluiten.
  const [stroomLev, setStroomLev] = useState([]);
  const [stroomPunten, setStroomPunten] = useState([]); // voor de keuze welke stroompunten een link toont
  useEffect(() => {
    if (!heeftModule('fiche')) return;
    maps().from('stroompunten').select('id, code, naam, status, leverancier_id, verbruikers, volgorde').eq('plan_id', plan.id).order('volgorde').then(({ data }) => { setStroomPunten(data || []); setStroomLev((data || []).flatMap((x) => [x.leverancier_id, ...(Array.isArray(x.verbruikers) ? x.verbruikers.map((v) => v?.partij) : [])]).filter(Boolean)); }, () => {});
  }, [plan.id]);
  // De namen van die partijen: uit de lijst die de fiche meegeeft, anders zelf opgehaald (de editor geeft er geen mee).
  const stroomIds = useMemo(() => [...new Set([...stroomLev, ...items.map((x) => x.velden?.stroom?.partij).filter(Boolean)])].sort(), [stroomLev, items]);
  const [levZelf, setLevZelf] = useState([]);
  useEffect(() => {
    const zoek = stroomIds.filter((id) => /^[0-9a-f-]{36}$/.test(id) && !leveranciers.some((l) => l.id === id));
    if (!zoek.length) return;
    maps().from('leveranciers').select('id, naam').in('id', zoek).then(({ data }) => setLevZelf(data || []), () => {});
  }, [stroomIds.join(','), leveranciers.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const stroomLevs = useMemo(() => [...leveranciers, ...levZelf.filter((l) => !leveranciers.some((x) => x.id === l.id))], [leveranciers, levZelf]);
  const stroomPartijen = useMemo(() => {
    const ids = new Set(stroomIds);
    return [...stroomLevs.filter((l) => ids.has(l.id)).map((l) => ({ id: l.id, naam: l.naam })).sort((a, b) => a.naam.localeCompare(b.naam, 'nl')), ...(ids.has('eigen') ? [{ id: 'eigen', naam: 'Organisator' }] : [])];
  }, [stroomIds, stroomLevs]);
  const [bulkDatum, setBulkDatum] = useState('');
  useEffect(() => {
    maps().from('site_leveranciers').select('id, deel_token, leverancier_id, leveranciers(naam)').eq('plan_id', plan.id).not('deel_token', 'is', null)
      .then(({ data }) => setFiches((data || []).map((x) => ({ id: `lf:${x.id}`, slId: x.id, naam: x.leveranciers?.naam || 'Leverancier', token: x.deel_token, soort: 'leverfiche' }))), () => {});
  }, [plan.id]);
  const wat = (l) => (l.soort === 'leverfiche' ? 'Leverfiche' : l.opties?.contacten ? 'Contacten' : l.persoon_id ? 'Taken' : 'Kaart');
  const GROEPEN = ['Leveranciers', 'Werkplekken', 'Stad & hulpdiensten', 'Publiek & pers', 'Team', 'Contacten', 'Overig'];
  const groepVan = (l) => {
    if (l.soort === 'leverfiche') return 'Leveranciers';
    if (l.opties?.contacten) return 'Contacten';
    if (l.persoon_id) return 'Team';
    const so = l.opties?.ontvanger?.soort;
    if (so === 'Leverancier' || l.opties?.leverancier) return 'Leveranciers';
    if (['Hulpdiensten', 'Gemeente', 'Stroom', 'Mobiliteit'].includes(so)) return 'Stad & hulpdiensten';
    if (so === 'Publiek') return 'Publiek & pers';
    if (so === 'Team') return 'Team';
    if (onderdelenVan(l).some((d) => d.soort === 'werkplek') || /^drukker\b|werkplek|brug|zone/i.test(l.naam || '')) return 'Werkplekken';
    return 'Overig';
  };
  const statusVan = (l) => (l.soort === 'leverfiche' ? 'actief' : !linkAan(l) ? 'uit' : !l.keer_geopend ? 'nooit' : 'actief');
  const alle = useMemo(() => [...(links || []), ...fiches], [links, fiches]);
  const q = zoek.trim().toLowerCase();
  const gefilterd = alle.filter((l) => (groepF === 'Alles' || groepVan(l) === groepF) && (!statusF || statusVan(l) === statusF)
    && (!q || `${l.naam} ${l.opties?.ontvanger?.soort || ''} ${wat(l)}`.toLowerCase().includes(q)));
  const telGroep = (g) => alle.filter((l) => groepVan(l) === g).length;
  const telStatus = (st) => alle.filter((l) => statusVan(l) === st).length;
  // Opruimen: actieve links die na twee weken nog nooit geopend zijn, en dubbele namen.
  const oud = alle.filter((l) => l.soort !== 'leverfiche' && linkAan(l) && !l.keer_geopend && l.created_at && Date.now() - new Date(l.created_at).getTime() > 14 * 864e5);
  const dubbel = Object.entries(alle.filter((l) => l.soort !== 'leverfiche').reduce((m, l) => ({ ...m, [l.naam]: (m[l.naam] || 0) + 1 }), {})).filter(([, n]) => n > 1);
  // Reeksen (bv. "Drukker · Brug 1 … 7"): vanaf drie met hetzelfde begin ingeklapt tot twee.
  const reeksVan = (l) => (String(l.naam || '').includes(' · ') ? String(l.naam).split(' · ')[0] : null);
  const urlVan = (l) => (l.soort === 'leverfiche' ? `${window.location.origin}/d/l/${l.token}` : l.opties?.contacten ? `${window.location.origin}/d/c/${l.token}` : url(l.token));
  const kopieerVan = async (l) => { try { await navigator.clipboard.writeText(urlVan(l)); setMelding2(`Link van ${l.naam} gekopieerd.`); } catch { await toonTekst('Kopieer de link', urlVan(l)); } };
  const [melding2, setMelding2] = useState('');
  useEffect(() => { if (!melding2) return undefined; const t = setTimeout(() => setMelding2(''), 2500); return () => clearTimeout(t); }, [melding2]);
  const trekIn = async (lijst) => {
    const ls = lijst.filter((l) => l.soort === 'leverfiche' || linkAan(l));
    if (!ls.length) return;
    if (!await bevestig(ls.length === 1 ? `De link van "${ls[0].naam}" uitzetten? Wie hem heeft, ziet daarna niets meer.` : `${ls.length} links uitzetten? Wie ze heeft, ziet daarna niets meer.`, { ok: 'Uitzetten', gevaar: true })) return;
    const nu = new Date().toISOString();
    const dl = ls.filter((l) => l.soort !== 'leverfiche').map((l) => l.id);
    const lf = ls.filter((l) => l.soort === 'leverfiche').map((l) => l.slId);
    if (dl.length) { const { error } = await maps().from('deel_links').update({ ingetrokken_op: nu }).in('id', dl); if (error) return setFout(foutTekst(error)); }
    if (lf.length) { const { error } = await maps().from('site_leveranciers').update({ deel_token: null }).in('id', lf); if (error) return setFout(foutTekst(error)); setFiches((x) => x.filter((y) => !lf.includes(y.slId))); }
    setLinks((x) => x.map((y) => (dl.includes(y.id) ? { ...y, ingetrokken_op: nu } : y))); setSel(new Set());
  };
  const zetGeldig = async (lijst, d) => {
    const ids = lijst.filter((l) => l.soort !== 'leverfiche').map((l) => l.id); if (!ids.length) return;
    const g = d ? new Date(`${d}T23:59:59`).toISOString() : null;
    const { error } = await maps().from('deel_links').update({ geldig_tot: g }).in('id', ids);
    if (error) return setFout(foutTekst(error));
    setLinks((x) => x.map((y) => (ids.includes(y.id) ? { ...y, geldig_tot: g } : y))); setBulkDatum(''); setMelding2(`Geldig tot ${d ? datum(g) : 'zonder einddatum'} voor ${ids.length} ${ids.length === 1 ? 'link' : 'links'}.`);
  };
  const gekozenLijst = alle.filter((l) => sel.has(l.id));
  const PROFIEL = { Leverancier: 'Leverancier', Werkplek: 'Team', 'Stad & hulpdienst': 'Hulpdiensten', Publiek: 'Publiek', Team: 'Team' };
  const zetProfiel = (naam) => {
    const so = soortenVoorPakket().find((x) => x.id === PROFIEL[naam]); if (!so || !link) return;
    bewaar(link.id, { opties: { ...(link.opties || {}), ...so.opties, profiel: null, ontvanger: { ...(link.opties?.ontvanger || {}), soort: naam === 'Werkplek' ? 'Werkplek' : so.id } } });
  };
  const profielNu = link ? (Object.keys(PROFIEL).find((k) => (k === 'Werkplek' ? link.opties?.ontvanger?.soort === 'Werkplek' : PROFIEL[k] === link.opties?.ontvanger?.soort && k !== 'Werkplek')) || null) : null;
  const pil = (tekst, soort = '') => <span className={`fm-dl-pil ${soort}`}>{tekst}</span>;
  const lp = link?.opties?.laatste_pdf;
  const vp = link?.opties?.vorige_pdf;
  const gekozenAnder = kies && String(kies).startsWith('lf:') ? fiches.find((x) => x.id === kies) : (link && (link.opties?.contacten || link.persoon_id) ? link : null);
  const WAT_IK = { Kaart: 'kaart', Contacten: 'collegas', Leverfiche: 'document', Taken: 'taak', Mobiliteit: 'auto', Planning: 'kalender', Locaties: 'gebouw' };
  const GROEP_IK = { Leveranciers: 'vrachtwagen', Werkplekken: 'locatie', 'Stad & hulpdiensten': 'gebouw', 'Publiek & pers': 'publiek', Team: 'groep', Contacten: 'collegas', Overig: 'link' };

  const rijVan = (l) => {
    const st = statusVan(l);
    return (
      <div key={l.id} className={`fm-dl-rij${l.id === kies ? ' aan' : ''}`} role="row">
        <span role="cell"><input type="checkbox" checked={sel.has(l.id)} aria-label={`${l.naam} kiezen`} onChange={(e) => setSel((x) => { const n = new Set(x); if (e.target.checked) n.add(l.id); else n.delete(l.id); return n; })} /></span>
        <button role="cell" className="fm-dl-rijnaam" onClick={() => { setKies(l.id); setNieuw(false); }}>{l.naam}</button>
        <span role="cell" className="fm-dl-wat"><Icoon naam={WAT_IK[watVan(l)] || 'link'} maat={13} />{watVan(l)}</span>
        <span role="cell" className="fm-dl-getal">{l.soort === 'leverfiche' ? '' : `${l.keer_geopend || 0}×`}</span>
        <span role="cell" className="fm-dl-klein">{l.created_at ? new Date(l.created_at).toLocaleDateString('nl-BE', { day: 'numeric', month: 'short' }) : ''}</span>
        <span role="cell">{st === 'uit' ? pil(l.ingetrokken_op ? 'Uit' : 'Verlopen') : st === 'nooit' ? pil('Nooit geopend', 'let') : pil(l.soort === 'leverfiche' ? 'Aan' : l.live ? 'Live' : 'Vaste versie', 'ok')}</span>
        <span role="cell" className="fm-dl-rijknoppen">
          {st !== 'uit' && <button className="fm-dl-ik" title="Link kopiëren" aria-label={`Link van ${l.naam} kopiëren`} onClick={() => kopieerVan(l)}><Icoon naam="kopie" maat={15} /></button>}
          {st !== 'uit' && <a className="fm-dl-ik" title="Openen" aria-label={`Link van ${l.naam} openen`} href={urlVan(l)} target="_blank" rel="noreferrer"><Icoon naam="link" maat={15} /></a>}
        </span>
      </div>
    );
  };
  const groepenLijst = GROEPEN.map((g) => [g, gefilterd.filter((l) => groepVan(l) === g)]).filter(([, ls]) => ls.length);

  // ---------- Gegevens voor nieuwe links en de instellingen van onderdelen ----------
  const [extra, setExtra] = useState({ soorten: [], sl: [], mensen: [], tabsUit: [] });
  useEffect(() => {
    Promise.all([
      maps().from('taken').select('soort').eq('plan_id', plan.id).eq('voorbereiding', false),
      maps().from('site_leveranciers').select('id, deel_token, vastgezet_op, wat, leveranciers(naam)').eq('plan_id', plan.id),
      maps().from('site_rollen').select('id, rol, persoon_id, personen(naam)').eq('plan_id', plan.id),
      maps().from('organisaties').select('fiche_tabs_uit').eq('id', plan.organisatie_id).maybeSingle(),
    ]).then(([t, sl, sr, o]) => setExtra({
      soorten: [...new Set((t.data || []).map((x) => (x.soort || '').trim() || 'Taak'))].sort((a, b) => a.localeCompare(b, 'nl')),
      sl: (sl.data || []).map((x) => ({ id: x.id, naam: x.leveranciers?.naam || 'Leverancier', wat: x.wat || '', vast: !!x.vastgezet_op, token: x.deel_token })).sort((a, b) => a.naam.localeCompare(b.naam, 'nl')),
      mensen: (sr.data || []).filter((x) => x.personen?.naam).map((x) => ({ id: x.persoon_id, rolId: x.id, naam: x.personen.naam, rol: x.rol || '' })).sort((a, b) => a.naam.localeCompare(b.naam, 'nl')),
      tabsUit: o.data?.fiche_tabs_uit || [],
    }), () => {});
  }, [plan.id, plan.organisatie_id]);
  const locLijst = Array.isArray(plan.instellingen?.locaties) ? plan.instellingen.locaties : [];
  const categorieen = ['Ons team', ...(Array.isArray(plan.instellingen?.contact_categorieen) ? plan.instellingen.contact_categorieen : ['Leveranciers', 'Partners', 'Stedelijke diensten', 'Hulpdiensten', 'Pers'])];

  // Wat een link bevat, kort.
  const watVan = (l) => {
    if (l.soort === 'leverfiche') return 'Leverfiche';
    if (l.opties?.contacten) return 'Contacten';
    if (l.persoon_id) return 'Taken';
    const o = onderdelenVan(l);
    if (o.length > 1) return `${o.length} onderdelen`;
    const d = o[0];
    return !d ? 'Leeg' : d.soort === 'plan' ? 'Kaart' : isLinkWerkplek(d) ? 'Mobiliteit' : SOORT_NAAM[d.soort] || 'Kaart';
  };
  const deelNaam = (d) => (d.soort === 'plan' ? d.naam || 'Plan' : isLinkWerkplek(d) ? 'Mobiliteit' : d.soort === 'werkplek' ? WERKPLEKKEN.find((w) => w.id === d.werkplek)?.naam || d.naam : d.soort === 'drie' || d.soort === 'binnen' ? naamVan(items.find((x) => x.id === d.item)) || d.naam : d.naam || SOORT_NAAM[d.soort]);
  const ficheUrl = (t, e) => `/maps/${plan.id}/fiche?tab=${t}${e ? `&export=${e}` : ''}`;
  const naarFiche = (t, e) => { if (onFiche) onFiche(t, e); else window.open(ficheUrl(t, e), '_blank', 'noopener'); };
  const naarPlan = (id) => { if (onSnel) { if (id === 'pdf') onPdfBeeld?.(); else onSnel({ tab: 'exporteren', id }); } else window.open(`/maps/${plan.id}?uitvoer=${id}`, '_blank', 'noopener'); };
  const tabAan = (t) => !(extra.tabsUit || []).includes(t);

  const scherm = (
    <div className="fm fm-dl" role="dialog" aria-label="Delen en exporteren">
      <header className="fm-dl-kop">
        <TerugKnop onClick={onSluit} />
        <div className="fm-dl-titel">
          <span className="fm-dl-event"><i style={{ background: eventKleur }} />{[eventNaam, `v${plan.versie}`].filter(Boolean).join(' · ')}</span>
          <h1>{plan.naam}</h1>
        </div>
        <nav className="fm-dl-tabs" role="tablist" aria-label="Delen en exporteren">
          <button role="tab" aria-selected={tab === 'links'} className={tab === 'links' ? 'aan' : ''} onClick={() => { setTab('links'); setKies(null); setNieuw(false); }}>Gedeelde links <small>{alle.filter((l) => statusVan(l) !== 'uit').length}</small></button>
          <button role="tab" aria-selected={tab === 'export'} className={tab === 'export' ? 'aan' : ''} onClick={() => setTab('export')}>Exporteren</button>
        </nav>
        <span style={{ flex: 1 }} />
        {schrijven && tab === 'links' && !kies && !nieuw && <button className="t-knop hoofd" onClick={() => { setNieuw(true); setKies(null); }}><Icoon naam="plus" maat={16} />Nieuwe link</button>}
      </header>

      {tab === 'export' && (
        <div className="fm-dl-export2">
          {heeftModule('fiche') && (
            <section className="fm-dl-exgroep">
              <div className="kop"><b>Fiche</b><span>Lijsten uit de projectfiche</span></div>
              {[
                tabAan('leveranciers') && ['Leveranciers en opvolging', [['Excel', () => naarFiche('leveranciers', 'excel')]]],
                tabAan('leveranciers') && ['Bestelling per leverancier', [['Excel', () => naarFiche('leveranciers')]]],
                tabAan('leveranciers') && ['Leverfiche per leverancier', [['PDF', () => naarFiche('leveranciers')]]],
                tabAan('contacten') && ['Contacten', [['Excel', () => naarFiche('contacten', 'excel')], ['PDF', () => naarFiche('contacten', 'pdf')]]],
                tabAan('stroom') && heeftModule('stroom') && ['Stroomnoden voor de leverancier', [['PDF', () => naarFiche('stroom', 'pdf')]]],
                tabAan('machines') && ['Machines', [['Excel', () => naarFiche('machines', 'excel')]]],
                tabAan('locaties') && ['Locaties voor de gemeente', [['Excel', () => naarFiche('locaties', 'excel')]]],
                tabAan('catering') && ['Catering: bestelbonnen', [['Excel', () => naarFiche('catering')]]],
                tabAan('laadlijst') && ['Laadbonnen', [['Excel', () => naarFiche('laadlijst')]]],
                tabAan('budget') && ['Budget', [['Excel', () => naarFiche('budget', 'excel')]]],
              ].filter(Boolean).map(([n, fm]) => (
                <div key={n} className="rij"><span>{n}</span>{fm.map(([f, doe]) => <button key={f} onClick={doe}>{f}</button>)}</div>
              ))}
            </section>
          )}
          <section className="fm-dl-exgroep">
            <div className="kop"><b>Plan</b><span>{onSnel ? 'Op de kaart' : 'Opent in een apart venster'}</span></div>
            {[
              ['PDF van het plan', [['PDF', () => naarPlan('pdf')]]],
              heeftModule('signalisatie') && ['Mobiliteitsplan', [['PDF', () => naarPlan('mobpdf')]]],
              heeftModule('stroom') && ['Stroomdossier', [['PDF', () => naarPlan('stroomplan')]]],
              heeftModule('veiligheid') && ['Veiligheidsplan', [['PDF', () => naarPlan('veiligheidsplan')]]],
              heeftModule('branding') && ['Brandingplan', [['PDF', () => naarPlan('brandingplan')]]],
              ['Materiaal per leverancier', [['Excel', () => naarPlan('materiaal')], ['PDF', () => naarPlan('materiaal')]]],
              heeftModule('signalisatie') && ['Wegafsluitingen', [['Excel', () => naarPlan('wegafsluitingen')]]],
              ['Google Earth, My Maps of QGIS', [['KMZ', () => naarPlan('kaartbestand')]]],
            ].filter(Boolean).map(([n, fm]) => (
              <div key={n} className="rij"><span>{n}</span>{fm.map(([f, doe]) => <button key={f} onClick={doe}>{f}</button>)}</div>
            ))}
            {leverLijst(plan).length > 0 && (() => {
              // Leverplan: alles samen als één dossier, per leverancier, of één leverpunt (één levering).
              const lijst = leverLijst(plan); const groepen = perLeverancier(lijst);
              const maak = async () => {
                if (lvBezig) return; setLvBezig('Bezig…');
                try { const m = await import('./leverPdf'); const [soort, id] = String(lvKeuze || 'alles:').split(/:(.*)/s); await m.leverplanPdf({ plan, items, lagen, elementenMap, leverancier: soort === 'lev' ? id : null, enkel: soort === 'punt' ? id : null, voortgang: setLvBezig }); }
                catch (e) { setLvFout(`Het leverplan kon niet gemaakt worden: ${e?.message || e}`); }
                setLvBezig('');
              };
              return (
                <div className="rij"><span>Leverplan</span>
                  <select aria-label="Welk leverplan" value={lvKeuze} onChange={(e) => setLvKeuze(e.target.value)} style={{ maxWidth: 230 }}>
                    <option value="alles:">Alles samen als dossier ({lijst.length} leverpunten)</option>
                    <optgroup label="Per leverancier">{groepen.map((g) => <option key={g.naam} value={`lev:${g.naam}`}>{g.naam} ({g.punten.length})</option>)}</optgroup>
                    <optgroup label="Per levering">{[...lijst].sort((a, b) => (a.nr || 0) - (b.nr || 0)).map((l) => <option key={l.id} value={`punt:${l.id}`}>{leverLabel(l)} · {[l.naam, wanneerLever(l)].filter(Boolean).join(' · ') || 'Leverpunt'}</option>)}</optgroup>
                  </select>
                  <button onClick={maak} disabled={!!lvBezig}>{lvBezig || 'PDF'}</button>
                  {lvFout && <span role="alert" style={{ color: '#B42318', flexBasis: '100%' }}>{lvFout}</span>}
                </div>
              );
            })()}
            {(() => {
              // Dossier voor een partij: materialen en reserveringen, leverplan, stroomkasten en waterpunten in één PDF.
              const namen = [...new Set([...leverLijst(plan).map((l) => String(l.leverancier || '').trim()), ...(Array.isArray(plan?.instellingen?.reserveringen) ? plan.instellingen.reserveringen.map((r) => String(r.leverancier || '').trim()) : []), ...(leveranciers || []).map((l) => String(l.naam || l || '').trim())].filter(Boolean))].sort((a, b) => a.localeCompare(b, 'nl'));
              const openen = async () => {
                if (ds) { setDs(null); return; }
                setDs({ partij: namen.find((n) => /^(stad|gemeente)\b/i.test(n)) || namen[0] || '', delen: { overzicht: false, materialen: true, leverplan: true, stroom: true, water: true }, beheer: null, g: null, bezig: '', fout: '' });
                try { const m = await import('./dossierPdf'); const g = await m.dossierGegevens({ plan, items, lagen, elementenMap }); setDs((d) => (d ? { ...d, g, beheer: g.beheerders.filter((b) => b === 'stad'), namen: Object.fromEntries(g.beheerders.map((b) => [b, m.beheerderNaam(b)])) } : d)); }
                catch (e) { setDs((d) => (d ? { ...d, fout: `De kasten en waterpunten konden niet geladen worden: ${e?.message || e}` } : d)); }
              };
              const maak = async () => {
                setDs((d) => ({ ...d, bezig: 'Bezig…', fout: '' }));
                try { const m = await import('./dossierPdf'); await m.dossierPdf({ plan, items, lagen, elementenMap, partij: ds.partij, delen: ds.delen, beheerders: ds.beheer || [], gegevens: ds.g, voortgang: (t) => setDs((d) => (d ? { ...d, bezig: t } : d)) }); setDs((d) => (d ? { ...d, bezig: '' } : d)); }
                catch (e) { setDs((d) => (d ? { ...d, bezig: '', fout: `Het dossier kon niet gemaakt worden: ${e?.message || e}` } : d)); }
              };
              const vink = (k, naam, uitleg) => <label key={k} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', padding: '4px 0' }}><input type="checkbox" checked={ds.delen[k] !== false} onChange={() => setDs({ ...ds, delen: { ...ds.delen, [k]: ds.delen[k] === false } })} style={{ marginTop: 3 }} /><span><b style={{ fontWeight: 600 }}>{naam}</b>{uitleg ? <span style={{ color: '#5B6472' }}> · {uitleg}</span> : null}</span></label>;
              const nS = ds?.g ? ds.g.stroom.filter((x) => (ds.beheer || []).includes(x.va.beheerder)).length : 0; const nW = ds?.g ? ds.g.water.filter((x) => (ds.beheer || []).includes(x.va.beheerder)).length : 0;
              return (<>
                <div className="rij"><span>Dossier voor een partij, bijvoorbeeld een stad</span><button onClick={openen} aria-expanded={!!ds}>{ds ? 'Sluiten' : 'Samenstellen'}</button></div>
                {ds && (
                  <div style={{ padding: '10px 12px 14px', borderTop: '1px solid #EEF0F3', display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13 }}>
                    <label style={{ display: 'flex', flexDirection: 'column', gap: 4, maxWidth: 320 }}><span style={{ color: '#5B6472', fontSize: 12 }}>Voor wie</span>
                      <input list="fm-ds-namen" value={ds.partij} onChange={(e) => setDs({ ...ds, partij: e.target.value })} style={{ height: 32, border: '1px solid #C4CAD4', padding: '0 8px', font: 'inherit' }} /><datalist id="fm-ds-namen">{namen.map((n) => <option key={n} value={n} />)}</datalist></label>
                    <div>{vink('overzicht', 'Overzicht', 'één blad met kaartje')}{vink('materialen', 'Materialen en reserveringen')}{vink('leverplan', 'Leverplan', `${leverLijst(plan).filter((l) => String(l.leverancier || '').trim().toLowerCase() === ds.partij.trim().toLowerCase()).length} leverpunten`)}{vink('stroom', 'Stroomkasten', ds.g ? `${nS} in gebruik` : 'laden…')}{vink('water', 'Waterpunten', ds.g ? `${nW} in gebruik` : 'laden…')}</div>
                    {ds.g && ds.g.beheerders.length > 0 && (
                      <div><span style={{ color: '#5B6472', fontSize: 12 }}>Kasten en waterpunten van welke beheerder</span>
                        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>{ds.g.beheerders.map((b) => <label key={b} style={{ display: 'flex', gap: 6, alignItems: 'center' }}><input type="checkbox" checked={(ds.beheer || []).includes(b)} onChange={() => setDs({ ...ds, beheer: (ds.beheer || []).includes(b) ? ds.beheer.filter((x) => x !== b) : [...(ds.beheer || []), b] })} />{ds.namen?.[b] || b}</label>)}</div></div>
                    )}
                    {ds.g && !ds.g.beheerders.length && <span style={{ color: '#5B6472' }}>Er zijn in dit plan nog geen vaste stroomkasten of waterpunten in gebruik.</span>}
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><button className="zwart" onClick={maak} disabled={!!ds.bezig || !ds.partij.trim()}>{ds.bezig || 'PDF maken'}</button></div>
                    {ds.fout && <span role="alert" style={{ color: '#B42318' }}>{ds.fout}</span>}
                  </div>
                )}
              </>);
            })()}
            {schrijven && onSnel && <div className="rij"><span>Iets inlezen in dit plan</span><button onClick={() => onSnel({ tab: 'importeren' })}>Importeren</button></div>}
          </section>
        </div>
      )}

      {tab === 'links' && !kies && !nieuw && (
        <main className="fm-dl-register fm-dl-vol">
          {fout && <p className="t-melding fout">{fout}</p>}
          <div className="fm-dl-filters">
            <input className="t-veld fm-dl-zoek" value={zoek} onChange={(e) => setZoek(e.target.value)} placeholder="Zoeken" aria-label="Zoek een link" />
            {['Alles', ...GROEPEN.filter((g) => telGroep(g))].map((g) => <button key={g} className={`fm-dl-chip${groepF === g ? ' aan' : ''}`} onClick={() => setGroepF(g)}>{g}<small>{g === 'Alles' ? alle.length : telGroep(g)}</small></button>)}
            <span className="fm-dl-scheid" />
            {[['actief', 'Actief'], ['nooit', 'Nooit geopend'], ['uit', 'Uit']].map(([k, t]) => <button key={k} className={`fm-dl-chip${statusF === k ? ' aan' : ''}`} onClick={() => setStatusF(statusF === k ? null : k)}>{t}<small>{telStatus(k)}</small></button>)}
          </div>
          {schrijven && (oud.length > 0 || dubbel.length > 0) && statusF !== 'nooit' && (
            <div className="fm-dl-opruim"><b>Opruimen?</b><span>{[oud.length ? `${oud.length} ${oud.length === 1 ? 'link' : 'links'} na twee weken nog nooit geopend` : '', ...dubbel.map(([n, k]) => `"${n}" staat er ${k}×`)].filter(Boolean).join(' · ')}</span><span style={{ flex: 1 }} />{oud.length > 0 && <button onClick={() => { setStatusF('nooit'); setGroepF('Alles'); }}>Bekijken</button>}</div>
          )}
          {melding2 && <p className="t-melding" style={{ margin: 0 }}>{melding2}</p>}
          {links === null && <SkeletRijen rijen={5} kop={false} kolommen={['1fr', 90, 60, 90]} rijHoogte={36} />}
          {links && (
            <div className="fm-dl-tabel" role="table" aria-label="Gedeelde links">
              <div className="fm-dl-rij kop" role="row"><span /><span>Naam</span><span>Wat</span><span className="fm-dl-getal">Geopend</span><span>Gemaakt</span><span>Status</span><span /></div>
              {!groepenLijst.length && <p className="fm-dl-leeg">{alle.length ? 'Niets gevonden met deze filters.' : 'Nog geen gedeelde links.'}</p>}
              {groepenLijst.map(([g, ls]) => {
                const tel = ls.reduce((m, l) => { const r = reeksVan(l); if (r) m[r] = (m[r] || 0) + 1; return m; }, {});
                const gezien = {}; const uit = [];
                for (const l of ls) {
                  const r = reeksVan(l);
                  if (r && tel[r] >= 3 && !open.has(r) && !q) { gezien[r] = (gezien[r] || 0) + 1; if (gezien[r] === 3) uit.push(<button key={`r${r}`} className="fm-dl-meerrij" onClick={() => setOpen((x) => new Set([...x, r]))}><Icoon naam="plus" maat={14} /> nog {tel[r] - 2} van {r} tonen</button>); if (gezien[r] > 2) continue; }
                  uit.push(rijVan(l));
                }
                return [<div key={`g${g}`} className="fm-dl-groep" role="row"><Icoon naam={GROEP_IK[g]} maat={13} />{g}<small>{ls.length}</small></div>, ...uit];
              })}
            </div>
          )}
          {sel.size > 0 && (
            <div className="fm-dl-bulk">
              <b>{sel.size} gekozen</b><span style={{ flex: 1 }} />
              <label>Geldig tot <input type="date" value={bulkDatum} onChange={(e) => setBulkDatum(e.target.value)} /></label>
              <button onClick={() => zetGeldig(gekozenLijst, bulkDatum)}>Toepassen</button>
              <button onClick={async () => { const t = gekozenLijst.filter((l) => statusVan(l) !== 'uit').map(urlVan).join('\n'); try { await navigator.clipboard.writeText(t); setMelding2('Links gekopieerd.'); } catch { toonTekst('Links', t); } }}>Links kopiëren</button>
              <button className="gevaar" onClick={() => trekIn(gekozenLijst)}>Uitzetten</button>
              <button onClick={() => setSel(new Set())} aria-label="Selectie wissen"><Icoon naam="sluit" maat={14} /></button>
            </div>
          )}
        </main>
      )}

      {tab === 'links' && nieuw && (
        <NieuweLink plan={plan} lagen={lagen} zicht={zicht} extra={extra} fout={fout}
          onTerug={() => setNieuw(false)}
          onPlan={(naam) => maakLink(naam, zicht ? metZicht({ id: nieuwId(), soort: 'plan', naam: plan.naam }) : { id: nieuwId(), soort: 'plan', naam: plan.naam })}
          onMob={(naam) => maakLink(naam, { id: nieuwId(), soort: 'werkplek', werkplek: 'mobiliteit', naam: 'Mobiliteit' }, 'Mobiliteit')}
          onPlanning={(naam) => maakLink(naam, { id: nieuwId(), soort: 'planning', naam: 'Planning' })}
          onLocaties={(naam) => maakLink(naam, { id: nieuwId(), soort: 'locaties', naam: 'Locaties' })}
          onContacten={(naam) => maakLink(naam, { id: nieuwId(), soort: 'contacten', naam: 'Contacten', contacten: {} })}
          onLev={async (x) => {
            let token = x.token;
            if (!token) {
              const a = new Uint8Array(24); window.crypto.getRandomValues(a); token = [...a].map((v) => v.toString(16).padStart(2, '0')).join('');
              const { error } = await maps().from('site_leveranciers').update({ deel_token: token }).eq('id', x.id);
              if (error) return setFout(foutTekst(error));
              setExtra((e) => ({ ...e, sl: e.sl.map((y) => (y.id === x.id ? { ...y, token } : y)) }));
              setFiches((f) => [{ id: `lf:${x.id}`, slId: x.id, naam: x.naam, token, soort: 'leverfiche' }, ...f]);
            }
            const u = `${window.location.origin}/d/l/${token}`;
            try { await navigator.clipboard.writeText(u); setMelding2(`Link van de leverfiche van ${x.naam} gekopieerd.`); } catch { await toonTekst('Kopieer de link', u); }
            setNieuw(false); setKies(`lf:${x.id}`);
          }}
          onTaken={async (m) => {
            const bestaand = await maps().from('deel_links').select('id').eq('plan_id', plan.id).eq('persoon_id', m.id).is('ingetrokken_op', null).maybeSingle();
            if (bestaand.data?.id) { setNieuw(false); setKies(bestaand.data.id); return; }
            const { data, error } = await maps().from('deel_links').insert({ plan_id: plan.id, naam: `Taken ${m.naam}`, live: true, persoon_id: m.id, laag_ids: lagen.map((l) => l.id), opties: { taal: 'nl', taken: true } }).select().single();
            if (error) return setFout(foutTekst(error));
            if (m.rolId) await maps().from('site_rollen').update({ toegang: 'deellink' }).eq('id', m.rolId);
            setLinks((ls) => [data, ...ls]); setNieuw(false); setKies(data.id);
          }} />
      )}

      {tab === 'links' && !nieuw && gekozenAnder && (
        <div className="fm-dl-scherm">
          <div className="fm-dl-schermkop">
            <button className="fm-dl-tg" onClick={() => setKies(null)}><Icoon naam="chevronlinks" maat={14} /> Gedeelde links</button>
            <b>{gekozenAnder.naam}</b><span className="fm-dl-label">{watVan(gekozenAnder)}</span>
            <span style={{ flex: 1 }} />
            {statusVan(gekozenAnder) !== 'uit' && <a className="t-knop" href={urlVan(gekozenAnder)} target="_blank" rel="noreferrer">Openen</a>}
            {statusVan(gekozenAnder) !== 'uit' && <button className="t-knop hoofd" onClick={() => kopieerVan(gekozenAnder)}>Link kopiëren</button>}
          </div>
          <div className="fm-dl-ander">
            <dl className="fm-dl-feiten">
              <dt>Wat</dt><dd>{watVan(gekozenAnder) === 'Leverfiche' ? 'De vastgezette bestelling van deze leverancier' : watVan(gekozenAnder) === 'Contacten' ? 'De contactenlijst van deze site' : 'Zijn taken, zijn rol en de kaart'}</dd>
              {gekozenAnder.soort !== 'leverfiche' && <><dt>Geopend</dt><dd>{gekozenAnder.keer_geopend ? `${gekozenAnder.keer_geopend} keer` : 'Nog niet'}</dd></>}
            </dl>
            {melding2 && <p className="t-melding" style={{ margin: 0 }}>{melding2}</p>}
            {schrijven && statusVan(gekozenAnder) !== 'uit' && <button className="t-knop stil gevaar" style={{ alignSelf: 'flex-start' }} onClick={() => trekIn([gekozenAnder])}>Uitzetten</button>}
          </div>
        </div>
      )}

      {tab === 'links' && !nieuw && link && !gekozenAnder && (() => {
        const d = onderdelen.find((x) => x.id === deelKies) || onderdelen[0] || null;
        const zetDeel = (patch) => d && zetOnderdelen(onderdelen.map((x) => (x.id === d.id ? { ...x, ...patch } : x)));
        const voegToe = (o) => { zetOnderdelen([...onderdelen, o]); setDeelKies(o.id); };
        const knop = (aanStaat, tekst, doe, extraKlasse = '') => <button className={`${aanStaat ? 'aan' : ''} ${extraKlasse}`} aria-pressed={aanStaat} onClick={doe} disabled={!schrijven}>{tekst}</button>;
        const toggles = (lijst) => <div className="fm-dl-toggles">{lijst.filter(Boolean).map(([aanStaat, tekst, doe]) => <span key={tekst}>{knop(aanStaat, tekst, doe)}</span>)}</div>;
        const heeft = (soort, wp) => onderdelen.some((x) => x.soort === soort && (!wp || x.werkplek === wp));
        // Extra lagen erbij op de kaart van een onderdeel (Mobiliteit, Crew). sluitUit(laag) = lagen die er al in zitten.
        const extraLagen = (d, sluitUit) => {
                      // Extra lagen naast de mobiliteitslagen, bv. een shuttlehalte die op een andere laag getekend staat.
                      const extra = new Set(d.extra_laag_ids || []);
                      const tel = new Map(); for (const i of items) tel.set(i.laag_id, (tel.get(i.laag_id) || 0) + 1);
                      const groepen = mappenVan(lagen.filter((l) => !sluitUit(l) && tel.get(l.id)));
                      if (!groepen.length) return null;
                      const zet = (ids, aanZet) => { const n = new Set(extra); ids.forEach((id) => (aanZet ? n.add(id) : n.delete(id))); zetDeel({ extra_laag_ids: n.size ? [...n] : undefined }); };
                      // Zelfde lijst als bij Wat ze zien: groepen (mappen) open te klappen, met Alles aan of uit per groep.
                      return (<>
                        <span className="fm-dl-k">Extra lagen erbij{extra.size ? ` · ${extra.size} aan` : ''}</span>
                        <div className="pi-mappen" style={{ flex: 'none', border: '1px solid #E4E7EC', background: '#fff' }}>
                          {groepen.map((g) => {
                            const k = g.lagen.filter((l) => extra.has(l.id)).length;
                            const staat = k === 0 ? 'uit' : k === g.lagen.length ? 'aan' : 'deels';
                            const isOpen = extraOpen.has(g.naam);
                            return (
                              <div key={g.naam} className="pi-map">
                                <div className={`pi-mapkop ${staat}`}>
                                  <button className="pi-mapnaam" aria-expanded={isOpen} onClick={() => setExtraOpen((o) => { const n = new Set(o); if (n.has(g.naam)) n.delete(g.naam); else n.add(g.naam); return n; })}>
                                    <b>{g.naam}</b><small>{staat === 'aan' ? `Alle ${g.lagen.length} lagen` : staat === 'uit' ? `${g.lagen.length} ${g.lagen.length === 1 ? 'laag' : 'lagen'}` : `${k} van ${g.lagen.length} lagen`}</small>
                                  </button>
                                  {schrijven && <button className="pi-mapknop" onClick={() => zet(g.lagen.map((l) => l.id), staat !== 'aan')}>{staat === 'aan' ? 'Alles uit' : 'Alles aan'}</button>}
                                </div>
                                {isOpen && g.lagen.map((l) => { const on = extra.has(l.id); return (
                                  <button key={l.id} className={`pi-laag ${on ? 'aan' : ''}`} aria-pressed={on} disabled={!schrijven} onClick={() => zet([l.id], !on)}>
                                    <span className="nm">{l.naam}</span><span className="n">{tel.get(l.id) || 0} items</span><span className="st">{on ? 'Aan' : 'Uit'}</span>
                                  </button>
                                ); })}
                              </div>
                            );
                          })}
                        </div>
                      </>);
        };
        const constrAlle = constructiesVan(items || [], elementenMap || new Map(), plan);
        // Alle leveranciers van het plan: van het materiaal op de kaart, de constructies en de leverpunten.
        const levAlle = [...new Set([...leveranciers, ...constrAlle.map((c) => c.leverancier), ...perLeverancier(leverLijst(plan)).map((g) => g.naam).filter((n) => n !== zonderLev)].map((x) => String(x || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'nl'));
        const linkLev = String(link?.opties?.leverancier || '').trim();
        // Leverancier voor de hele link kiezen: meteen de onderdelen die voor hen zin hebben (Plan met hun materiaal,
        // Leverplan, Materiaallijst) en een Constructies zonder constructies van hen eruit. Eén keer bewaren.
        const zetLinkLev = (lev) => {
          if (!link) return;
          let lijst = onderdelen; const erbij = [];
          if (lev) {
            if (!constrAlle.some((c) => c.leverancier === lev)) lijst = lijst.filter((x) => x.soort !== 'constructies');
            if (!lijst.some((x) => x.soort === 'plan')) { lijst = [{ id: nieuwId(), soort: 'plan', naam: plan.naam }, ...lijst]; erbij.push('Plan'); }
            if (!lijst.some((x) => x.soort === 'leverplan')) { lijst = [...lijst, { id: nieuwId(), soort: 'leverplan', naam: 'Leverplan' }]; erbij.push('Leverplan'); }
            if (heeftModule('leveranciers') && !lijst.some((x) => x.soort === 'lijst')) { lijst = [...lijst, { id: nieuwId(), soort: 'lijst', naam: 'Materiaallijst' }]; erbij.push('Materiaallijst'); }
          }
          bewaar(link.id, rijMetOnderdelen({ ...link, opties: { ...(link.opties || {}), leverancier: lev || null, leverancier_alles: lev ? link.opties?.leverancier_alles : null, profiel: null } }, lijst, lagen));
          if (lev && (erbij.length || lijst.length !== onderdelen.length + erbij.length)) setDeelKies(lijst[0]?.id || null);
        };
        return (
          <div className="fm-dl-scherm">
            <div className="fm-dl-schermkop">
              <button className="fm-dl-tg" onClick={() => setKies(null)}><Icoon naam="chevronlinks" maat={14} /> Gedeelde links</button>
              <b>{link.naam}</b><span className="fm-dl-label">{groepVan(link)}</span>
              {!linkAan(link) && pil(link.ingetrokken_op ? 'Uit' : 'Verlopen')}
              <span style={{ flex: 1 }} />
              {linkAan(link) && <a className="t-knop" href={url(link.token)} target="_blank" rel="noreferrer">Openen</a>}
              {linkAan(link) && <button className="t-knop hoofd" onClick={kopieer}>{gekopieerd ? 'Gekopieerd' : 'Link kopiëren'}</button>}
            </div>
            {fout && <p className="t-melding fout" style={{ margin: '8px 20px 0' }}>{fout}</p>}
            <div className="fm-dl-twee">
              <div className="fm-dl-links">
                <b className="fm-dl-h">Onderdelen</b>
                {onderdelen.map((x, i) => (
                  <div key={x.id} className={`fm-dl-ond${d?.id === x.id ? ' aan' : ''}`}>
                    <button className="hoofd" onClick={() => setDeelKies(x.id)}>
                      <span className="rij"><small>{isLinkWerkplek(x) ? 'Werkplek' : SOORT_NAAM[x.soort]}</small><b>{deelNaam(x)}</b></span>
                      <span className="wat">{onderdeelMeta(x.soort === 'crew' ? { ...x, partij_naam: crewPartijen.lijst.find((p) => p.id === x.partij)?.naam } : x, { lagen, locaties: locLijst, linkLev })}</span>
                    </button>
                    {schrijven && (
                      <span className="knoppen">
                        <button disabled={i === 0} aria-label="Hoger zetten" title="Hoger" onClick={() => { const l = [...onderdelen]; [l[i - 1], l[i]] = [l[i], l[i - 1]]; zetOnderdelen(l); }}><Icoon naam="pijlomhoog" maat={14} /></button>
                        <button disabled={i === onderdelen.length - 1} aria-label="Lager zetten" title="Lager" onClick={() => { const l = [...onderdelen]; [l[i + 1], l[i]] = [l[i], l[i + 1]]; zetOnderdelen(l); }}><Icoon naam="pijlomlaag" maat={14} /></button>
                        <button aria-label={`${deelNaam(x)} weghalen`} title="Weghalen" onClick={() => zetOnderdelen(onderdelen.filter((y) => y.id !== x.id))}><Icoon naam="sluit" maat={14} /></button>
                      </span>
                    )}
                  </div>
                ))}
                {schrijven && (
                  <div className="fm-dl-erbij">
                    <button onClick={() => voegToe({ id: nieuwId(), soort: 'plan', naam: plan.naam })}><Icoon naam="plus" maat={14} /> Plan</button>
                    {heeftModule('signalisatie') && !heeft('werkplek', 'mobiliteit') && <button onClick={() => voegToe({ id: nieuwId(), soort: 'werkplek', werkplek: 'mobiliteit', naam: 'Mobiliteit' })}><Icoon naam="plus" maat={14} /> Mobiliteit</button>}
                    {heeftModule('fiche') && !heeft('planning') && <button onClick={() => voegToe({ id: nieuwId(), soort: 'planning', naam: 'Planning' })}><Icoon naam="plus" maat={14} /> Planning</button>}
                    {heeftModule('fiche') && !heeft('locaties') && <button onClick={() => voegToe({ id: nieuwId(), soort: 'locaties', naam: 'Locaties' })}><Icoon naam="plus" maat={14} /> Locaties</button>}
                    {heeftModule('fiche') && !heeft('contacten') && <button onClick={() => voegToe({ id: nieuwId(), soort: 'contacten', naam: 'Contacten', contacten: {} })}><Icoon naam="plus" maat={14} /> Contacten</button>}
                    {heeftModule('fiche') && !heeft('stroom') && <button onClick={() => voegToe({ id: nieuwId(), soort: 'stroom', naam: 'Stroom' })}><Icoon naam="plus" maat={14} /> Stroom</button>}
                    {constrAlle.length > 0 && !heeft('constructies') && <button onClick={() => { const ln = String(link?.opties?.leverancier || link?.naam || '').toLowerCase(); const lev = [...new Set(constrAlle.map((c) => c.leverancier).filter(Boolean))].find((l) => l.toLowerCase() === ln || ln.includes(l.toLowerCase())); voegToe({ id: nieuwId(), soort: 'constructies', naam: 'Constructies', ...(lev ? { leveranciers: [lev] } : {}) }); }}><Icoon naam="plus" maat={14} /> Constructies</button>}
                    {(leverLijst(plan).length > 0 || linkLev) && !heeft('leverplan') && <button onClick={() => voegToe({ id: nieuwId(), soort: 'leverplan', naam: 'Leverplan', leverancier: perLeverancier(leverLijst(plan)).find((g) => g.naam.toLowerCase() === String(link?.naam || '').trim().toLowerCase())?.naam })}><Icoon naam="plus" maat={14} /> Leverplan</button>}
                    {heeftModule('leveranciers') && levAlle.length > 0 && !heeft('lijst') && <button onClick={() => voegToe({ id: nieuwId(), soort: 'lijst', naam: 'Materiaallijst' })}><Icoon naam="plus" maat={14} /> Materiaallijst</button>}
                    {crewMet.length > 0 && !heeft('crew') && <button onClick={() => { const ln = String(link?.naam || '').toLowerCase(); const p = crewMet.find((x) => ln.includes(x.naam.toLowerCase())) || (crewMet.length === 1 ? crewMet[0] : null); voegToe({ id: nieuwId(), soort: 'crew', naam: 'Crew', ...(p ? { partij: p.id } : {}) }); }}><Icoon naam="plus" maat={14} /> Crew</button>}
                  </div>
                )}
                <div className="fm-dl-heel">
                  <b className="fm-dl-h">Voor de hele link</b>
                  <div className="fm-dl-heelrij">
                    <span className="k">Stand van het plan</span>
                    <div className="fm-dl-seg">
                      {knop(link.live, 'Live', async () => { if (!link.live) bewaar(link.id, { live: true }); })}
                      {knop(!link.live, 'Vaste versie', async () => { if (!link.live) return; const p = { live: false }; if (!link.versie_id) { const id = await publiceer(link.naam); if (!id) return; p.versie_id = id; } bewaar(link.id, p); })}
                    </div>
                    <span className="u">{link.live ? 'Elke wijziging meteen zichtbaar' : link.versie_id && versies[link.versie_id] ? `Versie van ${datum(versies[link.versie_id].created_at, true)}` : 'Vaste versie'}</span>
                    {!link.live && schrijven && <button className="t-knop klein" onClick={async () => { const id = await publiceer(link.naam); if (id) bewaar(link.id, { versie_id: id }); }}>Nu bijwerken</button>}
                  </div>
                  <div className="fm-dl-heelrij">
                    <div className="fm-dl-seg">{knop(link.opties?.pdf !== false, 'Alles als PDF', () => zetOptie('pdf', link.opties?.pdf === false))}</div>
                    <label className="fm-dl-inl">Geldig tot <input type="date" disabled={!schrijven} value={link.geldig_tot ? link.geldig_tot.slice(0, 10) : ''} onChange={(e) => bewaar(link.id, { geldig_tot: e.target.value ? new Date(`${e.target.value}T23:59:59`).toISOString() : null })} /></label>
                    <label className="fm-dl-inl">Taal <select disabled={!schrijven} value={link.opties?.taal || 'nl'} onChange={(e) => zetOptie('taal', e.target.value)}><option value="nl">Nederlands</option><option value="fr">Frans</option><option value="en">Engels</option></select></label>
                  </div>
                  {heeftModule('leveranciers') && levAlle.length > 0 && (
                    <div className="fm-dl-heelrij">
                      <label className="fm-dl-inl">Voor leverancier
                        <select disabled={!schrijven} value={link.opties?.leverancier || ''} onChange={(e) => zetLinkLev(e.target.value || null)}>
                          <option value="">Geen: alles in de gekozen lagen</option>
                          {levAlle.map((l) => <option key={l} value={l}>{l}</option>)}
                        </select>
                      </label>
                      <span className="u">{link.opties?.leverancier ? `Plan, constructies, leverplan en materiaallijst tonen enkel ${link.opties.leverancier}, uit alle lagen` : 'Kies een leverancier om elk onderdeel op hen af te stemmen'}</span>
                    </div>
                  )}
                  {link.opties?.pdf !== false && pdfOnderdelen(onderdelen).length > 0 && (
                    <div className="fm-dl-heelrij">
                      <span className="u">{lp ? `PDF van ${datum(lp.op, true)}, versie ${lp.versie}${pdfVerouderd(link, plan) ? ` · het plan staat op versie ${plan.versie}` : ''}` : 'Nog geen PDF gemaakt'}</span>
                      <button className="t-knop klein" onClick={maakPdf}>{lp ? 'PDF opnieuw maken' : 'PDF maken'}</button>
                      {lp?.pad && <a className="t-knop klein stil" href={publiekeUrl(lp.pad)} target="_blank" rel="noreferrer">Laatste PDF</a>}
                      {vp?.pad && <a className="t-knop klein stil" href={publiekeUrl(vp.pad)} target="_blank" rel="noreferrer">Vorige</a>}
                    </div>
                  )}
                  {melding && <p className="t-melding" style={{ margin: 0 }}>{melding}</p>}
                  <details className="fm-dl-meer2">
                    <summary>Meer</summary>
                    <div className="fm-dl-meerin">
                      {linkAan(link) && (
                        <div className="fm-dl-link">
                          {qr ? <img src={qr} alt="QR-code van de link" width={88} height={88} /> : <span className="fm-dl-qrleeg" />}
                          <div style={{ minWidth: 0, flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
                            <span className="fm-dl-url">{url(link.token).replace(/^https?:\/\//, '')}</span>
                            <div className="t-rij" style={{ gap: 8, flexWrap: 'wrap' }}>
                              <a className="t-knop klein" href={`mailto:?subject=${encodeURIComponent(`${plan.naam}: ${link.naam}`)}&body=${encodeURIComponent(url(link.token))}`}>Mailen</a>
                              <button className="t-knop klein stil" onClick={() => toonTekst('Plak deze code in een webpagina om de link te tonen.', `<iframe src="${url(link.token)}" width="100%" height="600" style="border:0" loading="lazy"></iframe>`, 'Inbedcode')}>Inbedcode</button>
                            </div>
                          </div>
                        </div>
                      )}
                      <p className="fm-sub" style={{ margin: 0 }}>Geopend: {link.keer_geopend ? `${link.keer_geopend} keer` : 'nog niet'}</p>
                      {schrijven && <button className="t-knop klein" style={{ alignSelf: 'flex-start' }} onClick={() => setKop((x) => !x)} aria-expanded={kop}>Naam en contact</button>}
                      {kop && <KopVorm link={link} onBewaar={async (p) => { if (await bewaar(link.id, p)) setKop(false); }} />}
                      {schrijven && (
                        <div className="fm-dl-profielen">
                          {Object.keys(PROFIEL).filter((k) => soortenVoorPakket().some((x) => x.id === PROFIEL[k])).map((k) => <button key={k} className={!link.opties?.profiel && profielNu === k ? 'aan' : ''} aria-pressed={!link.opties?.profiel && profielNu === k} onClick={() => zetProfiel(k)}>{k}</button>)}
                          {eigen.map((ep) => <button key={ep.id} className={link.opties?.profiel === ep.id ? 'aan' : ''} aria-pressed={link.opties?.profiel === ep.id} onClick={() => bewaar(link.id, { opties: { ...(link.opties || {}), ...ep.opties, profiel: ep.id, ontvanger: { ...(link.opties?.ontvanger || {}), soort: ep.naam } } })}>{ep.naam}</button>)}
                        </div>
                      )}
                      {schrijven && (
                        <div className="t-rij" style={{ gap: 8, flexWrap: 'wrap' }}>
                          {linkAan(link)
                            ? <button className="t-knop klein stil gevaar" onClick={async () => { if (await bevestig('De link uitzetten? Wie hem heeft, ziet daarna niets meer. Je kan hem later weer aanzetten.', { ok: 'Uitzetten', gevaar: true })) bewaar(link.id, { ingetrokken_op: new Date().toISOString() }); }}>Uitzetten</button>
                            : <button className="t-knop klein" onClick={() => { const p = { ingetrokken_op: null }; if (link.geldig_tot && new Date(link.geldig_tot) < new Date()) p.geldig_tot = null; bewaar(link.id, p); }}>Link aanzetten</button>}
                          <button className="t-knop klein stil gevaar" onClick={verwijder}>Link verwijderen</button>
                        </div>
                      )}
                    </div>
                  </details>
                </div>
              </div>

              <div className="fm-dl-rechts">
                {!d && <p className="fm-sub">Voeg een onderdeel toe.</p>}
                {d?.soort === 'plan' && (
                  <>
                    <b className="fm-dl-h">Plan instellen</b>
                    <label className="fm-dl-inl">Naam van het tabblad
                      <input key={d.id} type="text" disabled={!schrijven} defaultValue={d.naam || ''} placeholder={plan.naam} maxLength={40}
                        onBlur={(e) => { const v = e.target.value.trim() || plan.naam; if (v !== (d.naam || '')) zetDeel({ naam: v }); }}
                        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
                    </label>
                    <div className="fm-dl-fact">
                      <span>Lagen</span><span>{laagIdsVan(d, lagen).length} van {lagen.length} aan{d.mappen?.length ? ` · ${d.mappen.length === 1 ? 'map' : 'mappen'} ${d.mappen.join(', ')}` : ''}</span>
                      <span>Uitsnede</span><span>{d.beeld ? 'Eigen beeld' : 'Hele parcours'}</span>
                      <span>Ondergrond</span><span>{{ luchtfoto: 'Luchtfoto', stratenkaart: 'Stratenkaart', lijntekening: 'Lijntekening', luchtfoto_straten: 'Luchtfoto met straten' }[d.ondergrond || plan.basiskaart] || 'Luchtfoto'}</span>
                      {d.verberg_elementen?.length > 0 && <><span>Verborgen</span><span>{d.verberg_elementen.map((id) => elementenMap.get(id)?.naam || 'Element').join(', ')}</span></>}
                    </div>
                    {schrijven && (
                      <div className="t-rij" style={{ gap: 8, flexWrap: 'wrap' }}>
                        <button className="t-knop hoofd" onClick={() => setBewerk({ onderdeel: d })}>Op de kaart instellen</button>
                        {zicht && <button className="t-knop" onClick={() => zetOnderdelen(onderdelen.map((x) => (x.id === d.id ? metZicht(x) : x)))}>Zoals ik het nu zie</button>}
                      </div>
                    )}
                    <span className="fm-dl-k">Vanaf de kaart te openen</span>
                    {toggles([[!d.binnen_uit, 'Binnenplannen', () => zetDeel({ binnen_uit: d.binnen_uit ? undefined : true })], [!d.drie_uit, '3D', () => zetDeel({ drie_uit: d.drie_uit ? undefined : true })]])}
                    <span className="fm-dl-k">Wat ze mogen</span>
                    {toggles([
                      ...RECHTEN.filter(([k]) => k !== 'pdf').map(([k, t]) => [!!link.opties?.[k], t, () => zetOptie(k, !link.opties?.[k])]),
                    ])}
                    {linkLev && (<>
                      <span className="fm-dl-k">Rest van het plan</span>
                      {toggles([[!link.opties?.leverancier_alles, `Enkel ${linkLev}`, () => zetOptie('leverancier_alles', null)], [!!link.opties?.leverancier_alles, 'Alles tonen, hun materiaal in de kijker', () => zetOptie('leverancier_alles', true)]])}
                    </>)}
                  </>
                )}
                {d && isLinkWerkplek(d) && (
                  <>
                    <b className="fm-dl-h">Mobiliteit instellen</b>
                    <span className="fm-dl-k">Tonen</span>
                    {toggles([[!!link.opties?.mob_contact, 'Contactgegevens van parkingeigenaars', () => zetOptie('mob_contact', !link.opties?.mob_contact)], ...((plan?.instellingen?.mobiliteit?.doelgroepSamen || []).length ? [[link.opties?.mob_samen_deel !== false, 'Opsplitsing van samengevoegde doelgroepen (bv. Publiek en VIP onder Bezoekers)', () => zetOptie('mob_samen_deel', link.opties?.mob_samen_deel === false)]] : []), [!!link.opties?.opmerkingen, 'Opmerkingen lezen en plaatsen', () => zetOptie('opmerkingen', !link.opties?.opmerkingen)]])}
                    {(() => {
                      // Wat in deze link zit: alles, of een keuze van zones en parkings. Wat er niet in zit, wordt niet meegestuurd.
                      const k = d.mob_keuze || null; const keuze = !!k; const r = keuze ? mobR() : null;
                      const zet = (nk) => zetDeel({ mob_keuze: nk || undefined, enkel_items: nk && mobR() ? mobKeuzeItems(mobR(), nk) || undefined : undefined });
                      const zones = new Set(k?.zones || []); const parkings = new Set(k?.parkings || []);
                      const wisselZone = (id) => { const n = new Set(zones); if (n.has(id)) n.delete(id); else n.add(id); zet({ ...k, zones: [...n] }); };
                      const wisselParking = (id) => { const n = new Set(parkings); if (n.has(id)) n.delete(id); else n.add(id); zet({ ...k, parkings: [...n] }); };
                      const vink = (aan, naam, sub, doe, kleur = null, inspring = 0, uitg = false) => <label key={`${inspring}${naam}`} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: `6px 8px 6px ${8 + inspring}px`, borderTop: '1px solid #EEF0F3', borderLeft: kleur ? `5px solid ${kleur}` : undefined, opacity: uitg ? 0.55 : 1 }}><input type="checkbox" checked={aan} disabled={uitg} onChange={doe} /><span style={{ flex: 1, fontWeight: inspring ? 400 : 600 }}>{naam}</span><span style={{ color: '#5B6472', fontSize: 12 }}>{sub}</span></label>;
                      const nIn = keuze && r ? (() => { const set = new Set(mobKeuzeItems(r, k) || []); const ps = r.parkings.filter((q) => set.has(q.it.id)); return { n: ps.length, plaatsen: ps.reduce((t, q) => t + (q.plaatsen || 0), 0) }; })() : null;
                      return (<>
                        <span className="fm-dl-k">Wat zit in deze link</span>
                        <div className="fm-dl-toggles"><span>{knop(!keuze, 'Alles', () => zet(null))}</span><span>{knop(keuze, 'Een keuze van zones of parkings', () => { if (!keuze) zet({ zones: [], parkings: [], soorten: {} }); })}</span></div>
                        {keuze && r && (<>
                          <div style={{ border: '1px solid #E4E7EC', background: '#fff', fontSize: 13 }}>
                            {r.groepen.filter((g) => g.parkings.length).map((g) => [
                              vink(zones.has(g.id), g.naam, `${g.parkings.length} ${g.parkings.length === 1 ? 'parking' : 'parkings'} · ${g.parkings.reduce((t, q) => t + (q.plaatsen || 0), 0).toLocaleString('nl-BE')}`, () => wisselZone(g.id), g.kleur || '#98A2B3'),
                              ...g.parkings.map((q) => vink(zones.has(g.id) || parkings.has(q.it.id), q.naam, [q.mob?.doelgroep, (q.plaatsen || 0).toLocaleString('nl-BE')].filter(Boolean).join(' · '), () => wisselParking(q.it.id), null, 22, zones.has(g.id))),
                            ])}
                            {r.zonderGroep.map((q) => vink(parkings.has(q.it.id), q.naam, [q.mob?.doelgroep, 'zonder zone', (q.plaatsen || 0).toLocaleString('nl-BE')].filter(Boolean).join(' · '), () => wisselParking(q.it.id)))}
                          </div>
                          <span className="fm-dl-k">Wat ze erbij zien</span>
                          <div style={{ border: '1px solid #E4E7EC', background: '#fff', fontSize: 13 }}>
                            {MOB_SOORTEN.filter(([s0]) => s0 !== 'parking').map(([s0, naam]) => (s0 === 'crew' ? vink(k.soorten?.crew === true, naam, 'Standaard uit', () => zet({ ...k, soorten: { ...(k.soorten || {}), crew: k.soorten?.crew !== true } })) : vink(k.soorten?.[s0] !== false, naam, '', () => zet({ ...k, soorten: { ...(k.soorten || {}), [s0]: k.soorten?.[s0] === false } }))))}
                          </div>
                          <span className="fm-sub">{heeftMobKeuze(k) ? `In de link: ${nIn.n} ${nIn.n === 1 ? 'parking' : 'parkings'}, ${nIn.plaatsen.toLocaleString('nl-BE')} plaatsen. De rest wordt niet meegestuurd.` : 'Vink minstens één zone of parking aan; tot dan zit alles in de link.'}</span>
                        </>)}
                        {keuze && !r && <span className="fm-sub">Er zijn nog geen parkings in dit plan.</span>}
                      </>);
                    })()}
                    {/* Met "Alles" zitten de lagen van Mobiliteit en Sportief al in de link; met een keuze van zones of parkings
                        enkel die parkings, dus dan kun je elke laag erbij zetten (bv. een shuttlehalte op een mobiliteitslaag). */}
                    {extraLagen(d, (l) => !d.mob_keuze && (['Mobiliteit', 'Sportief'].includes(l.map) || /^mob\b/i.test(l.naam || '')))}
                  </>
                )}
                {d?.soort === 'werkplek' && !isLinkWerkplek(d) && <><b className="fm-dl-h">{deelNaam(d)}</b><p className="fm-sub">Eigen PDF, niet in de link.</p></>}
                {(d?.soort === 'drie' || d?.soort === 'binnen') && <><b className="fm-dl-h">{deelNaam(d)}</b><p className="fm-sub">{SOORT_NAAM[d.soort]}</p></>}
                {d?.soort === 'planning' && (
                  <>
                    <b className="fm-dl-h">Planning instellen</b>
                    <span className="fm-dl-k">Soorten</span>
                    {toggles([[!d.soorten?.length, 'Alle soorten', () => zetDeel({ soorten: undefined })], ...[...extra.soorten, 'Leveringen'].map((so) => [!!d.soorten?.includes(so), so, () => { const n = d.soorten?.includes(so) ? d.soorten.filter((x) => x !== so) : [...(d.soorten || []), so]; zetDeel({ soorten: n.length ? n : undefined }); }])])}
                  </>
                )}
                {d?.soort === 'locaties' && (
                  <>
                    <b className="fm-dl-h">Locaties instellen</b>
                    <span className="fm-dl-k">Welke gebouwen</span>
                    {!locLijst.length && <p className="fm-sub">Nog geen gebouwen in de fiche.</p>}
                    {toggles([locLijst.length > 0 && [!Array.isArray(d.gebouwen), 'Alle gebouwen', () => zetDeel({ gebouwen: Array.isArray(d.gebouwen) ? undefined : [] })], ...locLijst.map((g) => [Array.isArray(d.gebouwen) ? d.gebouwen.includes(g.id) : false, g.naam || 'Gebouw', () => { const cur = Array.isArray(d.gebouwen) ? d.gebouwen : []; zetDeel({ gebouwen: cur.includes(g.id) ? cur.filter((x) => x !== g.id) : [...cur, g.id] }); }])])}
                    <span className="fm-dl-k">Tonen</span>
                    {toggles([['uren', 'Openingsuren', true], ['ruimtes', 'Ruimtes en functies', true], ['beschikbaarheid', 'Beschikbaarheid', true], ['planning', 'Planning in het gebouw', true], ['contacten', 'Contactpersonen', false]].map(([k, t, std]) => {
                      const v = d.tonen?.[k] ?? std;
                      return [v, t, () => zetDeel({ tonen: { ...(d.tonen || {}), [k]: !v } })];
                    }))}
                  </>
                )}
                {d?.soort === 'lijst' && (
                  <>
                    <b className="fm-dl-h">Materiaallijst instellen</b>
                    <span className="fm-dl-k">Voor wie</span>
                    <select aria-label="Leverancier" value={d.leverancier || ''} onChange={(e) => zetDeel({ leverancier: e.target.value || undefined })}>
                      <option value="">{linkLev ? `Zoals de hele link: ${linkLev}` : 'Kies een leverancier'}</option>
                      {levAlle.map((n) => <option key={n} value={n}>{n}</option>)}
                    </select>
                    <span className="fm-sub">De lijst zoals ze laatst in de fiche stond (Leveranciers): omschrijving, aantal, levering, ophaling, locatie en opmerking.</span>
                  </>
                )}
                {d?.soort === 'leverplan' && (
                  <>
                    <b className="fm-dl-h">Leverplan instellen</b>
                    <span className="fm-dl-k">Voor wie</span>
                    <select aria-label="Leverancier" value={d.leverancier || ''} onChange={(e) => zetDeel({ leverancier: e.target.value || undefined })}>
                      <option value="">{linkLev ? `Zoals de hele link: ${linkLev}` : 'Alle leverpunten'}</option>
                      {levAlle.map((n) => { const g = perLeverancier(leverLijst(plan)).find((x) => x.naam === n); return <option key={n} value={n}>{n} ({g ? g.punten.length : 'nog geen leverpunt'})</option>; })}
                    </select>
                    <span className="fm-sub">Wat van hen nog geen leverpunt heeft, staat eronder in een aparte lijst.</span>
                  </>
                )}
                {d?.soort === 'stroom' && (
                  <>
                    <b className="fm-dl-h">Stroom instellen</b>
                    <span className="fm-dl-k">Voor wie</span>
                    {(() => {
                      // Voor wie: meerdere partijen mogelijk (vroeger één, in d.partij). Leeg = iedereen.
                      const wie = Array.isArray(d.partijen) && d.partijen.length ? d.partijen : d.partij ? [d.partij] : [];
                      const zetWie = (l) => zetDeel({ partijen: l.length ? l : undefined, partij: undefined });
                      const zonder = Array.isArray(d.zonder) ? d.zonder : [];
                      const levNaam = (id) => stroomLevs.find((l) => l.id === id)?.naam || '';
                      const kan = stroomPunten.filter((p) => p.status !== 'concept');
                      return (
                        <>
                          {toggles([[!wie.length, 'Iedereen samen', () => zetWie([])], ...stroomPartijen.map((x) => [wie.includes(x.id), x.naam, () => zetWie(wie.includes(x.id) ? wie.filter((y) => y !== x.id) : [...wie, x.id])])])}
                          <p className="fm-sub">Een gekozen partij ziet haar eigen stroompunten volledig, en van de andere enkel wat zij aansluit.</p>
                          <span className="fm-dl-k">Stroompunten</span>
                          <div className="fm-dl-punten">
                            {stroomPunten.map((p) => {
                              const concept = p.status === 'concept'; const aan = !concept && !zonder.includes(p.id);
                              return (
                                <label key={p.id} className={concept ? 'uit' : ''}>
                                  <input type="checkbox" checked={aan} disabled={concept || !schrijven} onChange={() => zetDeel({ zonder: (() => { const n = aan ? [...zonder, p.id] : zonder.filter((x) => x !== p.id); return n.length ? n : undefined; })() })} />
                                  <b>{p.code || ''}</b><span className="nm">{p.naam}</span><span className="lev">{concept ? 'Concept' : levNaam(p.leverancier_id)}</span>
                                </label>
                              );
                            })}
                          </div>
                          {kan.length > 0 && <div className="fm-dl-toggles">{knop(false, 'Alles aan', () => zetDeel({ zonder: undefined }))}{knop(false, 'Alles uit', () => zetDeel({ zonder: kan.map((p) => p.id) }))}</div>}
                          <p className="fm-sub">Een uitgevinkt stroompunt en een stroompunt met status Concept komen niet in de link.</p>
                        </>
                      );
                    })()}
                  </>
                )}
                {d?.soort === 'constructies' && (() => {
                  // Constructies: voor wie (leveranciers), welke soorten, wat de link toont en per constructie aan of uit.
                  const levs = [...new Set(constrAlle.map((c) => c.leverancier).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'nl'));
                  const wie = Array.isArray(d.leveranciers) ? d.leveranciers : []; const soorten = Array.isArray(d.soorten) ? d.soorten : [];
                  const zonder = Array.isArray(d.zonder) ? d.zonder : []; const tonen = { ...CONSTR_STD, ...(d.tonen || {}) };
                  const aanwezig = CONSTR_SOORTEN.filter(([k]) => constrAlle.some((c) => c.soort === k));
                  const lijst = constrAlle.filter((c) => (linkLev ? c.leverancier === linkLev : (!wie.length || wie.includes(c.leverancier))) && (!soorten.length || soorten.includes(c.soort)));
                  const wissel = (l, k) => (l.includes(k) ? l.filter((x) => x !== k) : [...l, k]);
                  return (
                    <>
                      <b className="fm-dl-h">Constructies instellen</b>
                      <span className="fm-dl-k">Voor wie</span>
                      {linkLev ? <span className="fm-sub">{linkLev}, gekozen bij Voor de hele link{constrAlle.some((c) => c.leverancier === linkLev) ? '' : '. Zij hebben nog geen constructies in dit plan.'}</span>
                        : toggles([[!wie.length, 'Iedereen', () => zetDeel({ leveranciers: undefined })], ...levs.map((l) => [wie.includes(l), l, () => { const n = wissel(wie, l); zetDeel({ leveranciers: n.length ? n : undefined }); }])])}
                      <span className="fm-dl-k">Soorten</span>
                      {toggles([[!soorten.length, 'Alle soorten', () => zetDeel({ soorten: undefined })], ...aanwezig.map(([k, n]) => [soorten.includes(k), n, () => { const l = wissel(soorten, k); zetDeel({ soorten: l.length ? l : undefined }); }])])}
                      <span className="fm-dl-k">Tonen</span>
                      {toggles(CONSTR_TONEN.map(([k, n]) => [!!tonen[k], n, () => zetDeel({ tonen: { ...(d.tonen || {}), [k]: !tonen[k] } })]))}
                      <span className="fm-dl-k">Constructies</span>
                      <div className="fm-dl-punten">
                        {lijst.map((c) => {
                          const aan = !zonder.includes(c.it.id);
                          return (
                            <label key={c.it.id}>
                              <input type="checkbox" checked={aan} disabled={!schrijven} onChange={() => { const n = aan ? [...zonder, c.it.id] : zonder.filter((x) => x !== c.it.id); zetDeel({ zonder: n.length ? n : undefined }); }} />
                              <b>{CONSTR_SOORTEN.find((s) => s[0] === c.soort)?.[1] || ''}</b><span className="nm">{c.naam}</span><span className="lev">{c.leverancier}</span>
                            </label>
                          );
                        })}
                        {!lijst.length && <p className="fm-sub">Geen constructies voor deze keuze.</p>}
                      </div>
                    </>
                  );
                })()}
                {d?.soort === 'crew' && (() => {
                  // Crew: de posten van één externe partij (leverancier van de site). Wie ze zijn, staat in de fiche › Crew.
                  const keuze = crewPartijen.lijst.filter((p) => crewTot.has(p.id) || p.id === d.partij);
                  return (
                    <>
                      <b className="fm-dl-h">Crew instellen</b>
                      <span className="fm-dl-k">Voor welke partij</span>
                      {keuze.length ? toggles(keuze.map((p) => [d.partij === p.id, `${p.naam} · ${crewTot.get(p.id)?.posten || 0} posten`, () => zetDeel({ partij: p.id })])) : <p className="fm-sub">Nog geen posten van een externe partij. Zet in de werkplek Crew bij een post "Externe partij".</p>}
                      <p className="fm-sub">De partij ziet haar posten met zone, rol, tijdvakken en instructie, op de kaart en als PDF. Geen namen uit Crewdesk.</p>
                      {extraLagen(d, (l) => l.map === 'Crew')}
                      <p className="fm-sub">Extra lagen staan op het kaartje van de link en op de luchtfoto in de PDF, zonder notities.</p>
                    </>
                  );
                })()}
                {d?.soort === 'contacten' && (
                  <>
                    <b className="fm-dl-h">Contacten instellen</b>
                    <span className="fm-dl-k">Welke groepen</span>
                    {toggles([[!d.contacten?.categorieen?.length && !d.contacten?.enkel_sleutel, 'Iedereen', () => zetDeel({ contacten: {} })], [!!d.contacten?.enkel_sleutel, 'Enkel hoofdcontacten', () => zetDeel({ contacten: { enkel_sleutel: !d.contacten?.enkel_sleutel } })],
                      ...categorieen.map((c) => { const cur = d.contacten?.categorieen || []; return [!d.contacten?.enkel_sleutel && cur.includes(c), c, () => { const n = cur.includes(c) ? cur.filter((x) => x !== c) : [...cur, c]; zetDeel({ contacten: { categorieen: n.length ? n : undefined } }); }]; })])}
                  </>
                )}
                <span className="fm-dl-voet">Planning, locaties en contacten zijn altijd live. Een vaste versie geldt voor het plan en de werkplek.</span>
              </div>
            </div>
          </div>
        );
      })()}

      {bewerk && (
        <PlanInstellen plan={plan} lagen={lagen} items={zonderBinnen} elementenMap={elementenMap} ontvanger={link?.naam || ''} waarde={bewerk.onderdeel} zicht={zicht}
          anderen={(links || []).filter((l) => l.id !== link?.id).flatMap((l) => onderdelenVan(l).filter((x) => x.soort === 'plan' && (Array.isArray(x.laag_ids) || Array.isArray(x.mappen))).slice(0, 1).map((x) => ({ naam: l.naam, d: x }))).slice(0, 3)}
          onSluit={() => setBewerk(null)}
          onBewaar={(d) => zetOnderdelen(onderdelen.map((x) => (x.id === d.id ? d : x)))} />
      )}
    </div>
  );
  return typeof document !== 'undefined' ? createPortal(scherm, document.body) : scherm;
}

const SOORTEN_NIEUW = [
  ['plan', 'Plan', 'Kaart met gekozen lagen, binnenplannen en 3D'],
  ['lev', 'Leverfiche', 'Wat, waar en wanneer voor één leverancier', 'leveranciers'],
  ['taken', 'Taken van een persoon', 'Planning van één medewerker of vrijwilliger', 'fiche'],
  ['contacten', 'Contacten', 'Telefoonlijst voor een groep', 'fiche'],
  ['mob', 'Mobiliteit', 'Parkings, routes en shuttles per dag', 'signalisatie'],
  ['planning', 'Productieplanning', 'De planning per dag, zonder kaart', 'fiche'],
  ['locaties', 'Locaties', 'Gebouwen met uren, ruimtes en planning', 'fiche'],
];

function NieuweLink({ extra, fout, onTerug, onPlan, onMob, onPlanning, onLocaties, onContacten, onLev, onTaken }) {
  const soorten = SOORTEN_NIEUW.filter((x) => !x[3] || heeftModule(x[3]));
  const [soort, setSoort] = useState(soorten[0][0]);
  const [naam, setNaam] = useState('');
  const [q, setQ] = useState('');
  const [bezig, setBezig] = useState(false);
  const metNaam = !['lev', 'taken'].includes(soort);
  const maak = async () => {
    if (!naam.trim() || bezig) return;
    setBezig(true);
    const doe = { plan: onPlan, mob: onMob, planning: onPlanning, locaties: onLocaties, contacten: onContacten }[soort];
    await doe(naam.trim());
    setBezig(false);
  };
  const lijst = soort === 'lev' ? extra.sl.filter((x) => zoekPast(`${x.naam} ${x.wat}`, q)) : soort === 'taken' ? extra.mensen.filter((x) => zoekPast(`${x.naam} ${x.rol}`, q)) : [];
  return (
    <div className="fm-dl-scherm">
      <div className="fm-dl-schermkop"><button className="fm-dl-tg" onClick={onTerug}><Icoon naam="chevronlinks" maat={14} /> Gedeelde links</button><b>Nieuwe link</b></div>
      {fout && <p className="t-melding fout" style={{ margin: '8px 20px 0' }}>{fout}</p>}
      <div className="fm-dl-nieuw2">
        <div className="fm-dl-soorten2">
          {soorten.map(([k, n, s]) => <button key={k} className={soort === k ? 'aan' : ''} aria-pressed={soort === k} onClick={() => { setSoort(k); setQ(''); }}><b>{n}</b><span>{s}</span></button>)}
        </div>
        {metNaam && (
          <form className="fm-dl-naamrij" onSubmit={(e) => { e.preventDefault(); maak(); }}>
            <label>Voor wie<input className="t-veld" autoFocus value={naam} onChange={(e) => setNaam(e.target.value)} placeholder="bv. Stad Oostende, Politie, Tentenbouwer" /></label>
            <button type="submit" className="t-knop hoofd" disabled={!naam.trim() || bezig}>{bezig ? 'Bezig…' : 'Link maken'}</button>
          </form>
        )}
        {!metNaam && (
          <div className="fm-dl-kiesvak">
            <div className="kop"><b>{soort === 'lev' ? 'Leverfiche voor' : 'Taken van'}</b><input className="t-veld" value={q} onChange={(e) => setQ(e.target.value)} placeholder={soort === 'lev' ? 'Zoek een leverancier' : 'Zoek een persoon'} aria-label="Zoeken" /></div>
            <div className="raster">
              {!lijst.length && <p className="fm-sub" style={{ padding: 14 }}>{soort === 'lev' ? 'Nog geen leveranciers in de fiche.' : 'Nog niemand in het team van deze site.'}</p>}
              {lijst.map((x) => (
                <button key={x.id} disabled={soort === 'lev' && !x.vast} title={soort === 'lev' && !x.vast ? 'Zet de bestelling eerst vast in de fiche' : undefined}
                  onClick={async () => { setBezig(true); await (soort === 'lev' ? onLev(x) : onTaken(x)); setBezig(false); }}>
                  <span>{x.naam}</span><small>{soort === 'lev' ? (x.vast ? x.wat || (x.token ? 'Link bestaat al' : '') : 'Bestelling nog niet vast') : x.rol}</small>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function KopVorm({ link, onBewaar }) {
  const [naam, setNaam] = useState(link.naam);
  const [soort, setSoort] = useState(link.opties?.ontvanger?.soort || '');
  const [contact, setContact] = useState(link.opties?.ontvanger?.contact || '');
  return (
    <form className="fm-dl-kaart fm-dl-kopvorm" onSubmit={(e) => { e.preventDefault(); if (!naam.trim()) return; onBewaar({ naam: naam.trim(), opties: { ...(link.opties || {}), ontvanger: { ...(link.opties?.ontvanger || {}), soort: soort.trim() || null, contact: contact.trim() || null } } }); }}>
      <label><span className="t-label">Naam</span><input className="t-veld" value={naam} onChange={(e) => setNaam(e.target.value)} /></label>
      <label><span className="t-label">Soort</span><input className="t-veld" list="dl-soorten" value={soort} onChange={(e) => setSoort(e.target.value)} placeholder="bv. Leverancier" /></label>
      <datalist id="dl-soorten">{soortenVoorPakket().map((s) => <option key={s.id} value={s.id} />)}</datalist>
      <label><span className="t-label">Contact</span><input className="t-veld" value={contact} onChange={(e) => setContact(e.target.value)} placeholder="Naam, telefoon of e-mail" /></label>
      <button type="submit" className="t-knop hoofd" style={{ alignSelf: 'end' }}>Bewaren</button>
    </form>
  );
}
