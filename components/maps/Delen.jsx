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
import { bevestig, toonTekst, vraagTekst } from './dialoog';
import { startExport, EXPORT_KANAAL } from './planLaden';
import { heeft3d } from './drie3d';
import { bestandsnaam } from './uitvoer';
import PdfDialoog from './PdfDialoog';
import { PlanVoorbeeld } from './PlanVoorbeeld';
import { SkeletRijen } from '../Skelet';
import { Icoon } from './iconen';
import { ZoekVeld, zoekPast, MIN_KEUZES } from '../ZoekVeld';
import {
  nieuwId, soortenVoorPakket, WERKPLEKKEN, SOORT_NAAM, onderdelenVan, linkAan, onderdeelMeta,
  rijMetOnderdelen, pdfVerouderd, pdfOnderdelen, itemsVanOnderdeel,
} from './ontvangers';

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
  onSluit, onSnel, onPdfBeeld, kaartBeeld = null, zicht = null,
}) {
  const [links, setLinks] = useState(null);
  const [versies, setVersies] = useState({});
  const [kies, setKies] = useState(null);
  const [zoek, setZoek] = useState('');
  const [fout, setFout] = useState('');
  const [nieuw, setNieuw] = useState(false);
  const [bewerk, setBewerk] = useState(null); // { onderdeel } in PdfDialoog
  const [kiezer, setKiezerRuw] = useState(null); // 'drie' | 'binnen' | 'werkplek'
  const [kiesQ, setKiesQ] = useState('');
  const setKiezer = (k) => { setKiesQ(''); setKiezerRuw(k); };
  const [kop, setKop] = useState(false); // naam en contact wijzigen
  const [qr, setQr] = useState('');
  const [gekopieerd, setGekopieerd] = useState(false);
  const [melding, setMelding] = useState('');

  const laad = () => maps().from('deel_links').select('*').eq('plan_id', plan.id).order('created_at', { ascending: false }).then(({ data, error }) => {
    if (error) { setFout(foutTekst(error)); setLinks([]); return; }
    setLinks(data || []);
    setKies((k) => k || data?.[0]?.id || null);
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
    setQr(''); setGekopieerd(false); setKop(false); setKiezer(null); setMelding('');
    if (link && linkAan(link)) QRCode.toDataURL(url(link.token), { margin: 1, width: 200, color: { dark: '#022056' } }).then(setQr).catch(() => {});
  }, [link?.id, link?.token, link?.ingetrokken_op]); // eslint-disable-line react-hooks/exhaustive-deps

  const drieLijst = useMemo(() => items.filter((i) => heeft3d(i, elementenMap.get(i.element_id))), [items, elementenMap]);
  const gebouwen = useMemo(() => items.filter((i) => i.velden?.binnenplan && items.some((x) => x.velden?.binnen?.host === i.id)), [items]);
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
  const metZicht = (d) => (zicht ? { ...d, laag_ids: zicht.laag_ids, mappen: [], fase: zicht.fase || null, verberg_elementen: zicht.verberg_elementen?.length ? zicht.verberg_elementen : d.verberg_elementen } : d);
  const maak = async (naam, soort, zoalsNu = false) => {
    const ep = eigen.find((x) => `e:${x.id}` === soort);
    const s = ep ? { id: ep.naam, opties: { ...ep.opties, profiel: ep.id } } : soortenVoorPakket().find((x) => x.id === soort) || soortenVoorPakket()[0];
    const versie_id = await publiceer(naam); if (!versie_id) return;
    const onderdeel = zoalsNu ? metZicht({ id: nieuwId(), soort: 'plan', naam: plan.naam }) : { id: nieuwId(), soort: 'plan', naam: plan.naam };
    const rij = { plan_id: plan.id, naam, live: false, versie_id, ...rijMetOnderdelen({ opties: { ...s.opties, taal: 'nl', ontvanger: { soort: s.id } } }, [onderdeel], lagen) };
    const { data, error } = await maps().from('deel_links').insert(rij).select().single();
    if (error) { setFout(foutTekst(error)); return; }
    setLinks((ls) => [data, ...ls]); setKies(data.id); setNieuw(false);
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
  const WAT_IK = { Kaart: 'kaart', Contacten: 'collegas', Leverfiche: 'document', Taken: 'taak' };
  const GROEP_IK = { Leveranciers: 'vrachtwagen', Werkplekken: 'locatie', 'Stad & hulpdiensten': 'gebouw', 'Publiek & pers': 'publiek', Team: 'groep', Contacten: 'collegas', Overig: 'link' };

  const rijVan = (l) => {
    const st = statusVan(l);
    return (
      <div key={l.id} className={`fm-dl-rij${l.id === kies ? ' aan' : ''}`} role="row">
        <span role="cell"><input type="checkbox" checked={sel.has(l.id)} aria-label={`${l.naam} kiezen`} onChange={(e) => setSel((x) => { const n = new Set(x); if (e.target.checked) n.add(l.id); else n.delete(l.id); return n; })} /></span>
        <button role="cell" className="fm-dl-rijnaam" onClick={() => { setKies(l.id); setNieuw(false); }}>{l.naam}</button>
        <span role="cell" className={`fm-dl-wat ${wat(l).toLowerCase()}`}><Icoon naam={WAT_IK[wat(l)]} maat={13} />{wat(l)}</span>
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

  const scherm = (
    <div className="fm fm-dl" role="dialog" aria-label="Delen en exporteren">
      <header className="fm-dl-kop">
        <TerugKnop onClick={onSluit} />
        <div className="fm-dl-titel">
          <span className="fm-dl-event"><i style={{ background: eventKleur }} />{[eventNaam, `v${plan.versie}`].filter(Boolean).join(' · ')}</span>
          <h1>{plan.naam}</h1>
        </div>
        <nav className="fm-dl-tabs" role="tablist" aria-label="Delen en exporteren">
          <button role="tab" aria-selected={tab === 'links'} className={tab === 'links' ? 'aan' : ''} onClick={() => setTab('links')}>Gedeelde links <small>{alle.filter((l) => statusVan(l) !== 'uit').length}</small></button>
          <button role="tab" aria-selected={tab === 'export'} className={tab === 'export' ? 'aan' : ''} onClick={() => setTab('export')}>Exporteren</button>
        </nav>
        <span style={{ flex: 1 }} />
        {schrijven && tab === 'links' && <button className="t-knop hoofd" onClick={() => { setNieuw(true); setKies(null); }}><Icoon naam="plus" maat={16} />Nieuwe link</button>}
      </header>

      {tab === 'export' && (
        <div className="fm-dl-export">
          <p className="fm-sub">Een bestand, nu. Voor iets dat iemand blijft volgen, maak je een gedeelde link.</p>
          <div className="fm-dl-tegels">
            <button className="fm-dl-tegel" onClick={onPdfBeeld}><Icoon naam="kaartblad" maat={22} /><b>PDF van het beeld</b><span>Wat je nu op de kaart ziet, A4 tot A0</span><small>PDF</small></button>
            <button className="fm-dl-tegel" onClick={() => onSnel({ tab: 'exporteren', id: heeftModule('stroom') ? 'stroomplan' : heeftModule('veiligheid') ? 'veiligheidsplan' : 'materiaal' })}><Icoon naam="locatie" maat={22} /><b>Plannen per werkplek</b><span>Een plan per werkplek of zone</span><small>PDF</small></button>
            <button className="fm-dl-tegel" onClick={() => onSnel({ tab: 'exporteren', id: 'materiaal' })}><Icoon naam="lijstje" maat={22} /><b>Lijsten</b><span>Materiaal, bestellingen, stroom</span><small>Excel · PDF</small></button>
            <button className="fm-dl-tegel" onClick={() => onSnel({ tab: 'exporteren', id: 'kaartbestand' })}><Icoon naam="kaart" maat={22} /><b>Kaartbestand</b><span>Voor GIS of een tekenaar</span><small>GeoJSON · KML · DXF</small></button>
          </div>
          {schrijven && <p className="fm-sub">Iets inlezen in dit plan? <button className="fm-dl-linkknop" onClick={() => onSnel({ tab: 'importeren' })}>Importeren</button></p>}
        </div>
      )}

      {tab === 'links' && (
      <div className="fm-dl-romp2">
        <main className="fm-dl-register">
          {fout && <p className="t-melding fout">{fout}</p>}
          <div className="fm-dl-filters">
            {['Alles', ...GROEPEN.filter((g) => telGroep(g))].map((g) => <button key={g} className={`fm-dl-chip${groepF === g ? ' aan' : ''}`} onClick={() => setGroepF(g)}>{g}<small>{g === 'Alles' ? alle.length : telGroep(g)}</small></button>)}
            <span className="fm-dl-scheid" />
            {[['actief', 'Actief'], ['nooit', 'Nooit geopend'], ['uit', 'Uit']].map(([k, t]) => <button key={k} className={`fm-dl-chip${statusF === k ? ' aan' : ''}`} onClick={() => setStatusF(statusF === k ? null : k)}>{t}<small>{telStatus(k)}</small></button>)}
            <span style={{ flex: 1 }} />
            <input className="t-veld fm-dl-zoek" value={zoek} onChange={(e) => setZoek(e.target.value)} placeholder="Zoek een link" aria-label="Zoek een link" />
          </div>
          {schrijven && (oud.length > 0 || dubbel.length > 0) && statusF !== 'nooit' && (
            <div className="fm-dl-opruim"><b>Opruimen?</b><span>{[oud.length ? `${oud.length} ${oud.length === 1 ? 'link' : 'links'} na twee weken nog nooit geopend` : '', ...dubbel.map(([n, k]) => `"${n}" staat er ${k}×`)].filter(Boolean).join(' · ')}</span><span style={{ flex: 1 }} />{oud.length > 0 && <button onClick={() => { setStatusF('nooit'); setGroepF('Alles'); }}>Bekijken</button>}</div>
          )}
          {melding2 && <p className="t-melding" style={{ margin: 0 }}>{melding2}</p>}
          {links === null && <SkeletRijen rijen={5} kop={false} kolommen={['1fr', 90, 60, 90]} rijHoogte={36} />}
          {links && (
            <div className="fm-dl-tabel" role="table" aria-label="Gedeelde links">
              <div className="fm-dl-rij kop" role="row"><span /><span>Ontvanger</span><span>Wat</span><span className="fm-dl-getal">Geopend</span><span>Gemaakt</span><span>Status</span><span /></div>
              {!groepenLijst.length && <p className="fm-dl-leeg">{alle.length ? 'Niets gevonden met deze filters.' : 'Nog geen gedeelde links. Maak er een voor wie iets van dit plan krijgt, bv. de tentenbouwer of de politie.'}</p>}
              {groepenLijst.map(([g, ls]) => {
                // Reeksen inklappen.
                const tel = ls.reduce((m, l) => { const r = reeksVan(l); if (r) m[r] = (m[r] || 0) + 1; return m; }, {});
                const gezien = {}; const uit = [];
                for (const l of ls) {
                  const r = reeksVan(l);
                  if (r && tel[r] >= 3 && !open.has(r) && !q) { gezien[r] = (gezien[r] || 0) + 1; if (gezien[r] === 3) uit.push(<button key={`r${r}`} className="fm-dl-meerrij" onClick={() => setOpen((x) => new Set([...x, r]))}>+ nog {tel[r] - 2} van {r} tonen</button>); if (gezien[r] > 2) continue; }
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
              <button onClick={() => setSel(new Set())} aria-label="Selectie wissen">×</button>
            </div>
          )}
        </main>

        <aside className="fm-dl-detail">
          {nieuw && <NieuweOntvanger eigen={eigen} zicht={zicht} lagen={lagen} onMaak={maak} onAnnuleer={() => setNieuw(false)} />}
          {!nieuw && !kies && <div className="fm-dl-uitleg"><h2>Kies een link</h2><p>Links zie je wie wat van dit plan krijgt. Klik op een ontvanger om te zien wat hij ziet en mag, of maak een nieuwe link.</p></div>}
          {!nieuw && gekozenAnder && (
            <div className="fm-dl-ander">
              <p className="fm-dl-meta">{wat(gekozenAnder)}</p>
              <h2>{gekozenAnder.naam}</h2>
              <dl className="fm-dl-feiten">
                <dt>Wat</dt><dd>{wat(gekozenAnder) === 'Leverfiche' ? 'De vastgezette bestelling van deze leverancier' : wat(gekozenAnder) === 'Contacten' ? 'De contactenlijst van deze site' : 'Zijn taken, zijn rol en de kaart'}</dd>
                {gekozenAnder.soort !== 'leverfiche' && <><dt>Geopend</dt><dd>{gekozenAnder.keer_geopend ? `${gekozenAnder.keer_geopend} keer` : 'Nog niet'}</dd></>}
              </dl>
              {statusVan(gekozenAnder) !== 'uit' && <div className="t-rij" style={{ gap: 8, flexWrap: 'wrap' }}>
                <button className="t-knop hoofd klein" onClick={() => kopieerVan(gekozenAnder)}>Link kopiëren</button>
                <a className="t-knop klein" href={urlVan(gekozenAnder)} target="_blank" rel="noreferrer">Openen</a>
                {schrijven && <button className="t-knop klein stil gevaar" onClick={() => trekIn([gekozenAnder])}>Uitzetten</button>}
              </div>}
              <p className="fm-sub">{wat(gekozenAnder) === 'Leverfiche' ? 'Beheer de bestelling in de fiche, tab Leveranciers.' : wat(gekozenAnder) === 'Contacten' ? 'Wat de link toont, kies je in de fiche, tab Contacten.' : 'Deze link hoort bij een persoon in het team van de site.'}</p>
            </div>
          )}
          {!nieuw && link && !gekozenAnder && (
            <>
              <div className="fm-dl-ontvkop2">
                <div style={{ flex: '1 1 200px', minWidth: 0 }}>
                  <p className="fm-dl-meta">{[link.opties?.ontvanger?.soort || 'Deellink', link.opties?.ontvanger?.contact].filter(Boolean).join(' · ')}</p>
                  <h2>{link.naam}</h2>
                </div>
                {schrijven && <button className="t-knop klein" onClick={() => setKop((x) => !x)} aria-expanded={kop}>Naam en contact</button>}
              </div>
              {kop && <KopVorm link={link} onBewaar={async (p) => { if (await bewaar(link.id, p)) setKop(false); }} />}
              <section className="fm-dl-kaart" aria-labelledby="dl-link">
                    <div className="fm-dl-kaartkop"><h3 id="dl-link">Deellink</h3>{linkAan(link) ? pil(link.live ? 'Live' : 'Vaste versie', 'ok') : pil(link.ingetrokken_op ? 'Uit' : 'Verlopen')}</div>
                    {linkAan(link) ? (
                      <>
                        <div className="fm-dl-link">
                          {qr ? <img src={qr} alt="QR-code van de link" width={88} height={88} /> : <span className="fm-dl-qrleeg" />}
                          <div style={{ minWidth: 0, flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
                            <span className="fm-dl-url">{url(link.token).replace(/^https?:\/\//, '')}</span>
                            <div className="t-rij" style={{ gap: 8, flexWrap: 'wrap' }}>
                              <button className="t-knop hoofd klein" onClick={kopieer}>{gekopieerd ? 'Gekopieerd' : 'Link kopiëren'}</button>
                              <a className="t-knop klein" href={`mailto:?subject=${encodeURIComponent(`${plan.naam}: plan voor ${link.naam}`)}&body=${encodeURIComponent(url(link.token))}`}>Mailen</a>
                              <a className="t-knop klein stil" href={url(link.token)} target="_blank" rel="noreferrer">Openen</a>
                            </div>
                          </div>
                        </div>
                        <dl className="fm-dl-feiten">
                          <dt>Geopend</dt><dd>{link.keer_geopend ? `${link.keer_geopend} keer` : 'Nog niet'}</dd>
                          <dt>Stand</dt><dd>{link.live ? 'Live: elke wijziging meteen zichtbaar' : link.versie_id && versies[link.versie_id] ? `Vaste versie van ${datum(versies[link.versie_id].created_at, true)}` : 'Vaste versie'}</dd>
                          <dt>Geldig</dt><dd>{link.geldig_tot ? `Tot ${datum(link.geldig_tot)}` : 'Zonder einddatum'}</dd>
                        </dl>
                        {schrijven && (
                          <div className="t-rij" style={{ gap: 8, flexWrap: 'wrap' }}>
                            {!link.live && <button className="t-knop klein" title="De ontvanger ziet vanaf nu de huidige stand" onClick={async () => { const id = await publiceer(link.naam); if (id) bewaar(link.id, { versie_id: id }); }}>Huidige stand publiceren</button>}
                            <button className="t-knop klein stil" onClick={() => bewaar(link.id, link.live ? { live: false } : { live: true })}>{link.live ? 'Vaste versie' : 'Live maken'}</button>
                            <button className="t-knop klein stil" onClick={() => toonTekst('Plak deze code in een webpagina om de kaart te tonen.', `<iframe src="${url(link.token)}" width="100%" height="600" style="border:0" loading="lazy"></iframe>`, 'Inbedcode')}>Inbedcode</button>
                            <button className="t-knop klein stil gevaar" onClick={async () => { if (await bevestig('De link uitzetten? Wie hem heeft, ziet daarna niets meer. Je kan hem later weer aanzetten.', { ok: 'Uitzetten', gevaar: true })) bewaar(link.id, { ingetrokken_op: new Date().toISOString() }); }}>Uitzetten</button>
                          </div>
                        )}
                      </>
                    ) : (
                      <>
                        <p className="fm-dl-tekst">{link.ingetrokken_op ? 'Deze ontvanger krijgt geen link, enkel een PDF.' : `De link verliep op ${datum(link.geldig_tot)}.`}</p>
                        {schrijven && <button className="t-knop klein" style={{ alignSelf: 'flex-start' }} onClick={async () => {
                          const p = { ingetrokken_op: null }; if (link.geldig_tot && new Date(link.geldig_tot) < new Date()) p.geldig_tot = null;
                          if (!link.live && !link.versie_id) { const id = await publiceer(link.naam); if (!id) return; p.versie_id = id; }
                          bewaar(link.id, p);
                        }}>Link aanzetten</button>}
                      </>
                    )}
                  </section>

                  
              {schrijven && (
                <section className="fm-dl-kaart">
                  <div className="fm-dl-kaartkop"><h3>Profiel</h3></div>
                  <div className="fm-dl-profielen">
                    {Object.keys(PROFIEL).filter((k) => soortenVoorPakket().some((x) => x.id === PROFIEL[k])).map((k) => <button key={k} className={!link.opties?.profiel && profielNu === k ? 'aan' : ''} aria-pressed={!link.opties?.profiel && profielNu === k} onClick={() => zetProfiel(k)}>{k}</button>)}
                    {eigen.map((ep) => (
                      <span key={ep.id} className={`fm-dl-eigen${link.opties?.profiel === ep.id ? ' aan' : ''}`}>
                        <button aria-pressed={link.opties?.profiel === ep.id} onClick={() => bewaar(link.id, { opties: { ...(link.opties || {}), ...ep.opties, profiel: ep.id, ontvanger: { ...(link.opties?.ontvanger || {}), soort: ep.naam } } })}>{ep.naam}</button>
                        <button className="weg" title={`Profiel ${ep.naam} verwijderen`} aria-label={`Profiel ${ep.naam} verwijderen`} onClick={async () => { if (!await bevestig(`Profiel "${ep.naam}" verwijderen? Links die het gebruiken, houden hun instellingen.`, { ok: 'Verwijderen', gevaar: true })) return; const { error } = await maps().from('deel_profielen').delete().eq('id', ep.id); if (error) return setFout(foutTekst(error)); setEigen((x) => x.filter((y) => y.id !== ep.id)); }}><Icoon naam="prullenbak" maat={12} /></button>
                      </span>
                    ))}
                    <button className="fm-dl-nieuwprofiel" onClick={async () => {
                      const n = (await vraagTekst('Naam van het profiel, bv. Signalisatiefirma of Pers. Het bewaart wat deze link nu mag en ziet.', '', { titel: 'Profiel bewaren', ok: 'Bewaren' }))?.trim();
                      if (!n) return;
                      const o = link.opties || {};
                      const opties = Object.fromEntries(['notities', 'opmerkingen', 'attesten', 'materialen', 'pdf', 'stroom', 'mobiliteit', 'planning', 'taal', 'leverancier_alles'].filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));
                      const { data, error } = await maps().from('deel_profielen').insert({ organisatie_id: plan.organisatie_id, naam: n, opties }).select('id, naam, opties').single();
                      if (error) return setFout(foutTekst(error));
                      setEigen((x) => [...x, data].sort((a2, b2) => a2.naam.localeCompare(b2.naam, 'nl')));
                      bewaar(link.id, { opties: { ...o, profiel: data.id, ontvanger: { ...(o.ontvanger || {}), soort: n } } });
                    }}><Icoon naam="plus" maat={12} />Profiel bewaren</button>
                  </div>
                  <p className="fm-sub" style={{ margin: 0 }}>Zet in één klik wat hij ziet en mag. Stel iets fijner in onder Meer opties en bewaar het als eigen profiel, voor deze en volgende links.</p>
                </section>
              )}
              <section className="fm-dl-kaart" aria-labelledby="dl-inhoud">
                    <div className="fm-dl-kaartkop"><h3 id="dl-inhoud">Wat krijgt {link.opties?.ontvanger?.soort === 'Team' ? 'het team' : 'hij'}</h3><span>{onderdelen.length} {onderdelen.length === 1 ? 'onderdeel' : 'onderdelen'}</span></div>
                    {onderdelen.map((d, i) => {
                      const it = d.item ? items.find((x) => x.id === d.item) : null;
                      const wp = d.soort === 'werkplek' ? WERKPLEKKEN.find((w) => w.id === d.werkplek) : null;
                      const weg = (d.soort === 'drie' || d.soort === 'binnen') && !it;
                      return (
                        <div key={d.id} className="fm-dl-deel">
                          <div className={`fm-dl-beeld ${d.soort}`}>
                            {d.soort === 'plan' ? <PlanVoorbeeld items={itemsVanOnderdeel(d, zonderBinnen, lagen)} kaart={false} hoogte={252} label={`Voorbeeld van ${d.naam}`} /> : <span>{SOORT_NAAM[d.soort]}</span>}
                          </div>
                          <div className="fm-dl-deeltekst">
                            <small>{SOORT_NAAM[d.soort]}</small>
                            <b>{d.soort === 'plan' ? d.naam || 'Plan' : d.soort === 'werkplek' ? wp?.naam || d.naam : naamVan(it) || d.naam}</b>
                            <span>{weg ? 'Dit element bestaat niet meer in het plan.' : onderdeelMeta(d, { lagen, fasen })}</span>
                          </div>
                          {schrijven && (
                            <div className="fm-dl-deelknoppen">
                              {d.soort === 'plan' && <button className="t-knop klein" onClick={() => setBewerk({ onderdeel: d })}>Wijzigen</button>}
                              {d.soort === 'plan' && zicht && <button className="t-knop klein" title="De lagen die nu aan staan, de gekozen fase en de verborgen elementen overnemen" onClick={() => zetOnderdelen(onderdelen.map((x) => (x.id === d.id ? metZicht(x) : x)))}>Zoals ik het nu zie</button>}
                              {i > 0 && <button className="t-knop klein stil" title="Hoger zetten" aria-label="Hoger zetten" onClick={() => { const l = [...onderdelen]; [l[i - 1], l[i]] = [l[i], l[i - 1]]; zetOnderdelen(l); }}>↑</button>}
                              <button className="t-knop klein stil" title="Weghalen" aria-label={`${d.naam || SOORT_NAAM[d.soort]} weghalen`} onClick={() => zetOnderdelen(onderdelen.filter((x) => x.id !== d.id))}>×</button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                    {!onderdelen.length && <p className="fm-sub">Nog niets. Voeg een plan, 3D of binnenplan toe.</p>}
                    {schrijven && (
                      <div className="fm-dl-toevoegen">
                        <button className="fm-dl-plus" onClick={() => setBewerk({ onderdeel: { id: nieuwId(), soort: 'plan', naam: '' }, nieuw: true })}>+ Plan</button>
                        {drieLijst.length > 0 && <button className="fm-dl-plus" aria-expanded={kiezer === 'drie'} onClick={() => setKiezer((k) => (k === 'drie' ? null : 'drie'))}>+ 3D</button>}
                        {heeftModule('binnen') && gebouwen.length > 0 && <button className="fm-dl-plus" aria-expanded={kiezer === 'binnen'} onClick={() => setKiezer((k) => (k === 'binnen' ? null : 'binnen'))}>+ Binnenplan</button>}
                        {WERKPLEKKEN.some((w) => heeftModule(w.module)) && <button className="fm-dl-plus" aria-expanded={kiezer === 'werkplek'} onClick={() => setKiezer((k) => (k === 'werkplek' ? null : 'werkplek'))}>+ Plan per werkplek</button>}
                      </div>
                    )}
                    {kiezer && (
                      <div className="fm-dl-kiezer" role="listbox" aria-label="Kies wat je toevoegt">
                        {(kiezer === 'drie' ? drieLijst.length : kiezer === 'binnen' ? gebouwen.length : 0) >= MIN_KEUZES && <ZoekVeld waarde={kiesQ} onChange={setKiesQ} label="Zoeken" />}
                        {kiezer === 'drie' && drieLijst.filter((x) => zoekPast(naamVan(x), kiesQ)).map((x) => {
                          const host = x.velden?.binnen?.host ? items.find((y) => y.id === x.velden.binnen.host) : null;
                          const al = onderdelen.some((d) => d.item === x.id);
                          return <button key={x.id} disabled={al} onClick={() => { zetOnderdelen([...onderdelen, { id: nieuwId(), soort: 'drie', naam: naamVan(x), item: x.id }]); setKiezer(null); }}>{naamVan(x)}{host ? <small> · In {naamVan(host)}</small> : null}{al ? <small> · Al toegevoegd</small> : null}</button>;
                        })}
                        {kiezer === 'binnen' && gebouwen.filter((x) => zoekPast(naamVan(x), kiesQ)).map((x) => {
                          const al = onderdelen.some((d) => d.item === x.id);
                          return <button key={x.id} disabled={al} onClick={() => { zetOnderdelen([...onderdelen, { id: nieuwId(), soort: 'binnen', naam: naamVan(x), item: x.id }]); setKiezer(null); }}>{naamVan(x)}{al ? <small> · Al toegevoegd</small> : null}</button>;
                        })}
                        {kiezer === 'werkplek' && WERKPLEKKEN.filter((w) => heeftModule(w.module)).map((w) => {
                          const al = onderdelen.some((d) => d.werkplek === w.id);
                          return <button key={w.id} disabled={al} onClick={() => { zetOnderdelen([...onderdelen, { id: nieuwId(), soort: 'werkplek', naam: w.naam, werkplek: w.id }]); setKiezer(null); }}>{w.naam}{al ? <small> · Al toegevoegd</small> : null}</button>;
                        })}
                      </div>
                    )}
                  </section>

                  
              <details className="fm-dl-kaart fm-dl-meer"><summary><h3>Meer opties</h3><span>wat hij mag, taal, geldig tot{heeftModule('leveranciers') ? ', materiaal' : ''}</span></summary>
                    <div className="fm-dl-rechten">
                      {RECHTEN.map(([k, t]) => (
                        <label key={k} className="fm-vink"><input type="checkbox" disabled={!schrijven} checked={link.opties?.[k] !== false && (k === 'pdf' || !!link.opties?.[k])} onChange={(e) => zetOptie(k, e.target.checked)} />{t}</label>
                      ))}
                      {heeftModule('stroom') && <label className="fm-vink"><input type="checkbox" disabled={!schrijven} checked={!!link.opties?.stroom} onChange={(e) => zetOptie('stroom', e.target.checked)} />Stroompunten en aansluitschema</label>}
                      {heeftModule('signalisatie') && <label className="fm-vink"><input type="checkbox" disabled={!schrijven} checked={!!link.opties?.mobiliteit} onChange={(e) => zetOptie('mobiliteit', e.target.checked)} />Mobiliteit: parkings, shuttles en fiets</label>}
                      {heeftModule('signalisatie') && !!link.opties?.mobiliteit && <label className="fm-vink"><input type="checkbox" disabled={!schrijven} checked={!!link.opties?.mob_contact} onChange={(e) => zetOptie('mob_contact', e.target.checked)} />Contactgegevens van parkingeigenaars tonen</label>}
                      {heeftModule('fiche') && <label className="fm-vink"><input type="checkbox" disabled={!schrijven} checked={!!link.opties?.planning} onChange={(e) => zetOptie('planning', e.target.checked)} />Productieplanning zien (taken en leveringen per dag, met waar en wie)</label>}
                    </div>
                    <div className="fm-dl-velden">
                      <label><span className="t-label">Taal</span>
                        <select className="t-veld" disabled={!schrijven} value={link.opties?.taal || 'nl'} onChange={(e) => zetOptie('taal', e.target.value)}><option value="nl">Nederlands</option><option value="fr">Frans</option><option value="en">Engels</option></select>
                      </label>
                      <label><span className="t-label">Geldig tot</span>
                        <input className="t-veld" type="date" disabled={!schrijven} value={link.geldig_tot ? link.geldig_tot.slice(0, 10) : ''} onChange={(e) => bewaar(link.id, { geldig_tot: e.target.value ? new Date(`${e.target.value}T23:59:59`).toISOString() : null })} />
                      </label>
                      {heeftModule('leveranciers') && leveranciers.length > 0 && (
                        <label><span className="t-label">Enkel het materiaal van</span>
                          <select className="t-veld" disabled={!schrijven} value={link.opties?.leverancier || ''} onChange={(e) => zetOptie('leverancier', e.target.value || null)}>
                            <option value="">Alles in de gekozen lagen</option>
                            {leveranciers.map((l) => <option key={l} value={l}>{l}</option>)}
                          </select>
                        </label>
                      )}
                      {heeftModule('leveranciers') && link.opties?.leverancier && (
                        <label><span className="t-label">Wat ziet {link.opties.leverancier}?</span>
                          <select className="t-veld" disabled={!schrijven} value={link.opties?.leverancier_alles ? 'alles' : 'enkel'} onChange={(e) => zetOptie('leverancier_alles', e.target.value === 'alles' || null)}>
                            <option value="enkel">Enkel zijn materiaal op de kaart</option>
                            <option value="alles">Het hele plan, zijn materiaal gemarkeerd en in een lijst om op in te zoomen</option>
                          </select>
                        </label>
                      )}
                    </div>
                  </details>

              <section className="fm-dl-kaart" aria-labelledby="dl-pdf">
                    <div className="fm-dl-kaartkop"><h3 id="dl-pdf">PDF</h3>{lp ? (pdfVerouderd(link, plan) ? pil('Verouderd', 'oud') : pil('Bij de laatste versie', 'ok')) : null}</div>
                    {lp
                      ? <p className="fm-dl-tekst">Laatst gemaakt op {datum(lp.op, true)}, bij versie {lp.versie}.{pdfVerouderd(link, plan) ? ` Het plan staat nu op versie ${plan.versie}.` : ''}</p>
                      : <p className="fm-dl-tekst">Nog geen PDF gemaakt voor deze ontvanger.</p>}
                    <p className="fm-sub">{(() => {
                      const p = onderdelen.filter((d) => d.soort === 'plan').length; const w = onderdelen.filter((d) => d.soort === 'werkplek').length; const rest = onderdelen.length - p - w;
                      return [p ? `${p} ${p === 1 ? 'plan' : 'plannen'} in één PDF` : null, w ? `${w} ${w === 1 ? 'werkplek als eigen PDF' : 'werkplekken als eigen PDF'}` : null, rest ? `${rest} enkel in de link (3D of binnenplan)` : null].filter(Boolean).join(' · ') || 'Niets om af te drukken.';
                    })()}</p>
                    <div className="t-rij" style={{ gap: 8, flexWrap: 'wrap' }}>
                      <button className="t-knop hoofd" onClick={maakPdf}>{lp ? 'PDF opnieuw maken' : 'PDF maken'}</button>
                      {lp?.pad && <a className="t-knop" href={publiekeUrl(lp.pad)} target="_blank" rel="noreferrer">Laatste PDF (v{lp.versie})</a>}
                      {vp?.pad && <a className="t-knop stil" href={publiekeUrl(vp.pad)} target="_blank" rel="noreferrer">Vorige (v{vp.versie})</a>}
                    </div>
                    {melding && <p className="t-melding" style={{ margin: 0 }}>{melding}</p>}
                  </section>
              {schrijven && <button className="t-knop stil gevaar" style={{ alignSelf: 'flex-start' }} onClick={verwijder}>Ontvanger verwijderen</button>}
            </>
          )}
        </aside>
      </div>
      )}

      {bewerk && (
        <PdfDialoog plan={plan} lagen={lagen} fasen={fasen} items={zonderBinnen} elementenMap={elementenMap} actieveFase={null}
          kaart={null} onSluit={() => setBewerk(null)}
          onderdeel={{
            ontvanger: link?.naam || '', waarde: bewerk.onderdeel, leverancier: link?.opties?.leverancier || null,
            onBewaar: (d) => zetOnderdelen(bewerk.nieuw ? [...onderdelen, d] : onderdelen.map((x) => (x.id === d.id ? d : x))),
          }} />
      )}
    </div>
  );
  return typeof document !== 'undefined' ? createPortal(scherm, document.body) : scherm;
}

function NieuweOntvanger({ eigen = [], zicht = null, lagen = [], onMaak, onAnnuleer }) {
  const soorten = [...soortenVoorPakket(), ...eigen.map((x) => ({ id: `e:${x.id}`, naam: x.naam, uitleg: 'Eigen profiel' }))];
  const [naam, setNaam] = useState('');
  const [soort, setSoort] = useState(soorten[0].id);
  const [bezig, setBezig] = useState(false);
  const uit = zicht ? lagen.length - zicht.laag_ids.length : 0;
  const [zoalsNu, setZoalsNu] = useState(!!zicht && (uit > 0 || !!zicht.fase));
  const s = soorten.find((x) => x.id === soort);
  return (
    <form className="fm-dl-kaart fm-dl-nieuw" onSubmit={async (e) => { e.preventDefault(); if (!naam.trim() || bezig) return; setBezig(true); await onMaak(naam.trim(), soort, zoalsNu); setBezig(false); }}>
      <h2>Nieuwe ontvanger</h2>
      <label><span className="t-label">Naam</span><input className="t-veld" autoFocus value={naam} onChange={(e) => setNaam(e.target.value)} placeholder="bv. Tentenbouwer, Politie, Stad" /></label>
      <div>
        <span className="t-label">Wie is het</span>
        <div className="fm-dl-soorten">
          {soorten.map((x) => <button type="button" key={x.id} aria-pressed={soort === x.id} className={soort === x.id ? 'aan' : ''} onClick={() => setSoort(x.id)}>{x.naam || x.id}</button>)}
        </div>
        <p className="fm-sub" style={{ margin: '6px 0 0' }}>{s?.uitleg}. Achteraf aan te passen.</p>
      </div>
      {zicht && <label className="fm-vink fm-dl-zoalsnu"><input type="checkbox" checked={zoalsNu} onChange={(e) => setZoalsNu(e.target.checked)} /><span>Zoals ik het nu zie <span className="fm-sub">({zicht.laag_ids.length} van {lagen.length} lagen)</span></span></label>}
      <div className="t-rij" style={{ gap: 8 }}>
        <button type="button" className="t-knop" onClick={onAnnuleer}>Annuleren</button>
        <button type="submit" className="t-knop hoofd" disabled={!naam.trim() || bezig}>{bezig ? 'Bezig…' : 'Ontvanger maken'}</button>
      </div>
    </form>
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
