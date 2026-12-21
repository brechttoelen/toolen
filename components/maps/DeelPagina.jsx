'use client';

// Deelpagina van een ontvanger. Een link is een bundel van onderdelen (plan, mobiliteit, planning, locaties,
// contacten); elk onderdeel is een tab bovenaan. Binnenplannen en 3D open je vanaf de kaart.
// Een oude link zonder onderdelen toont gewoon de kaart.
import { useEffect, useRef, useState } from 'react';
import { Icoon } from './iconen';
import DeelWeergave from './DeelWeergave';
import DeelTaken from '../fiche/DeelTaken';
import ContactenDeel from '../fiche/ContactenDeel';
import { DeelPlanning, DeelLocaties } from './DeelOnderdelen';
import DeelStroom from '../fiche/DeelStroom';
import DeelLeverplan from './DeelLeverplan';
import DeelConstructies from './DeelConstructies';
import DeelCrew from './DeelCrew';
import { DeelLijst } from '../fiche/LeverficheDeel';
import { sb, publiekeUrl } from './db';

const T = {
  nl: { lijst: 'Materiaallijst', pdf: 'Alles als PDF', delen: 'Onderdelen', plan: 'Plan', drie: '3D', binnen: 'Binnenplan', mobiliteit: 'Mobiliteit', planning: 'Planning', locaties: 'Locaties', contacten: 'Contacten', stroom: 'Stroom', leverplan: 'Leverplan', constructies: 'Constructies', crew: 'Crew', voor: 'Voor', weg: 'Deze link is niet (meer) geldig. Vraag de organisator om een nieuwe link.' },
  fr: { lijst: 'Liste du matériel', pdf: 'Tout en PDF', delen: 'Parties', plan: 'Plan', drie: '3D', binnen: 'Plan intérieur', mobiliteit: 'Mobilité', planning: 'Planning', locaties: 'Lieux', contacten: 'Contacts', stroom: 'Électricité', leverplan: 'Livraison', constructies: 'Structures', crew: 'Équipe', voor: 'Pour', weg: "Ce lien n'est pas (ou plus) valable. Demandez un nouveau lien à l'organisateur." },
  en: { lijst: 'Material list', pdf: 'Everything as PDF', delen: 'Parts', plan: 'Plan', drie: '3D', binnen: 'Floor plan', mobiliteit: 'Mobility', planning: 'Planning', locaties: 'Locations', contacten: 'Contacts', stroom: 'Power', leverplan: 'Delivery', constructies: 'Structures', crew: 'Crew', voor: 'For', weg: 'This link is not (or no longer) valid. Ask the organiser for a new link.' },
};
const BALK = 52;
const KAART = new Set(['plan', 'werkplek', 'drie', 'binnen']);

export function tabNaam(o, lijst, t) {
  if (o.soort === 'werkplek') return t.mobiliteit;
  if (o.soort === 'plan') return lijst.filter((x) => x.soort === 'plan').length > 1 ? o.naam || t.plan : t.plan;
  if (o.soort === 'drie' || o.soort === 'binnen') return o.naam || t[o.soort];
  return t[o.soort] || o.naam;
}

export default function DeelPagina({ token }) {
  const [bundel, setBundel] = useState(undefined); // undefined = laden, null = geen geldige link
  const [deel, setDeel] = useState(() => (typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('deel') : null));
  const [focus, setFocus] = useState(null); // { ids, binnen } vanuit een andere tab
  const [locOpen, setLocOpen] = useState(null);
  const [oud, setOud] = useState(null);
  const itemsRef = useRef(null); // oude link: { lijst, huidig, pdf, taal } uit deel_link_lezen
  // Snel openen: de kaart wordt al opgevraagd terwijl de inhoud van de link nog onderweg is (anders wachten ze op elkaar).
  const voorraad = useRef(null);
  useEffect(() => {
    const d0 = new URLSearchParams(window.location.search).get('deel');
    voorraad.current = { gebruikt: false, p: sb().schema('maps').rpc('deel_link_lezen', d0 ? { p_token: token, p_deel: d0 } : { p_token: token }).then((r) => r, () => ({ data: null, error: true })) };
    sb().schema('maps').rpc('deel_link_bundel', { p_token: token }).then(({ data }) => setBundel(data || null), () => setBundel(null));
  }, [token]);
  const kies = (id) => {
    setDeel(id);
    try { const u = new URL(window.location.href); u.searchParams.set('deel', id); window.history.replaceState(null, '', u); } catch {}
    window.scrollTo(0, 0);
  };

  if (bundel === undefined) return null;
  const lijst = bundel?.onderdelen || [];

  // Oude link (of enkel een kaart): de kaart zoals vroeger.
  if (!lijst.length) {
    const t = T[oud?.taal] || T.nl;
    return (
      <>
        <DeelTaken token={token} />
        <DeelWeergave token={token} voorraad={voorraad.current} onData={(d) => setOud(d ? { pdf: d.pdf || null, taal: d.link?.opties?.taal } : null)} />
        {oud?.pdf?.pad && <nav className="fm-deelbalk" aria-label={t.delen}><a className="pdf" href={publiekeUrl(oud.pdf.pad)} target="_blank" rel="noreferrer">{t.pdf}</a></nav>}
      </>
    );
  }

  const t = T[bundel.taal] || T.nl;
  const huidig = lijst.find((o) => o.id === deel) || lijst[0];
  const eerstePlan = lijst.find((o) => o.soort === 'plan') || lijst.find((o) => o.soort === 'werkplek');
  const locTab = lijst.find((o) => o.soort === 'locaties');
  const naarKaart = eerstePlan ? (ids, binnen = null) => { setFocus({ ids, binnen }); kies(eerstePlan.id); } : null;
  const naarLocatie = locTab ? (key) => { setLocOpen(String(key || '').startsWith('loc:') ? key.slice(4) : null); kies(locTab.id); } : null;
  // De items van het plan, één keer opgehaald: voor het kaartje dat in de planning openklapt.
  const laadItems = eerstePlan ? () => { if (!itemsRef.current) itemsRef.current = sb().schema('maps').rpc('deel_link_lezen', { p_token: token, p_deel: eerstePlan.id }).then(({ data }) => data || null); return itemsRef.current; } : null;
  const IK = { plan: 'kaart', werkplek: 'auto', planning: 'kalender', locaties: 'gebouw', contacten: 'collegas', stroom: 'bliksem', leverplan: 'vrachtwagen', constructies: 'bouw-truss', lijst: 'lijstje', crew: 'schild', drie: 'kaart', binnen: 'gebouw' };
  const titel = bundel.event || bundel.plan?.editie_naam || bundel.plan?.naam || '';

  return (
    <div className="dl-pagina">
      <header className="dl-balk" style={{ height: BALK }}>
        <div className="dl-titel"><b>{titel}</b>{bundel.naam && <span>{t.voor} {bundel.naam}</span>}</div>
        {lijst.length > 1 && (
          <nav className="dl-tabs" aria-label={t.delen}>
            {lijst.map((o) => <button key={o.id} aria-current={o.id === huidig.id ? 'page' : undefined} className={o.id === huidig.id ? 'aan' : ''} onClick={() => { if (o.id !== huidig.id) { setFocus(null); kies(o.id); } }}>{tabNaam(o, lijst, t)}</button>)}
          </nav>
        )}
        <span style={{ flex: 1 }} />
        {bundel.pdf?.pad && <a className="dl-pdf" href={publiekeUrl(bundel.pdf.pad)} target="_blank" rel="noreferrer">{t.pdf}</a>}
      </header>
      {KAART.has(huidig.soort) && <DeelWeergave key={huidig.id} token={token} deel={huidig.id} voorraad={voorraad.current} boven={BALK} inBundel focus={focus?.ids || null} openBinnen={focus?.binnen || null} />}
      {huidig.soort === 'planning' && <div style={{ paddingTop: BALK }}><DeelPlanning token={token} deel={huidig.id} taal={bundel.taal} onKaart={naarKaart} onLocatie={naarLocatie} laadItems={laadItems} /></div>}
      {huidig.soort === 'locaties' && <div style={{ paddingTop: BALK }}><DeelLocaties token={token} deel={huidig.id} taal={bundel.taal} open={locOpen} onKaart={naarKaart} /></div>}
      {huidig.soort === 'stroom' && <div style={{ paddingTop: BALK }}><DeelStroom token={token} deel={huidig.id} wie={bundel.naam || ''} laadPlan={laadItems} onKaart={naarKaart} /></div>}
      {huidig.soort === 'leverplan' && <div style={{ paddingTop: BALK }}><DeelLeverplan token={token} deel={huidig.id} taal={bundel.taal} /></div>}
      {huidig.soort === 'constructies' && <div style={{ paddingTop: BALK }}><DeelConstructies token={token} deel={huidig.id} /></div>}
      {huidig.soort === 'lijst' && <div style={{ paddingTop: BALK }}><DeelLijst token={token} deel={huidig.id} /></div>}
      {huidig.soort === 'crew' && <div style={{ paddingTop: BALK }}><DeelCrew token={token} deel={huidig.id} taal={bundel.taal} /></div>}
      {huidig.soort === 'contacten' && <div style={{ paddingTop: BALK }}><ContactenDeel token={token} deel={huidig.id} /></div>}
      {lijst.length > 1 && (
        <nav className="dl-onder" aria-label={t.delen}>
          {lijst.map((o) => <button key={o.id} aria-current={o.id === huidig.id ? 'page' : undefined} className={o.id === huidig.id ? 'aan' : ''} onClick={() => { if (o.id !== huidig.id) { setFocus(null); kies(o.id); } }}><Icoon naam={IK[o.soort] || 'kaart'} maat={22} /><span>{tabNaam(o, lijst, t)}</span></button>)}
        </nav>
      )}
    </div>
  );
}
