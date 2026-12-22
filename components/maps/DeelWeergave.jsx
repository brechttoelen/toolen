'use client';

import BrandingDeel from './BrandingDeel';
import { FotoStrook } from './fotos';
import { materiaalVan } from './materiaalHier';
import { getOrganisatie } from './merk';
import { ToolenTeken } from '../ToolenLogo';
import { tvCamTekst } from './tvcamera';
import { MeetPaneel, MEET_TEKST, zorgVoorMeetLagen, meetGeometrie } from './deelmeten';
import { VeldpuntPaneel, VeldpuntBewerk, VP_TEKST, zorgVoorVeldpuntLagen, zetVeldpunten } from './veldpunten';
import { AttestenLijst } from './attesten';
import { useEffect, useMemo, useRef, useState, Fragment } from 'react';
import { dagNaam, datumVan, datumTekst, uurKort } from '../fiche/dagen';
import { createPortal } from 'react-dom';
import * as maplibregl from 'maplibre-gl';
import './kaartwerker';
import 'maplibre-gl/dist/maplibre-gl.css';
import './maps.css';
import { zetFeedbackContext } from './Feedback';
import { sb, zetDeelToken } from './db';
import { basisStijl, registreerProtocollen, zetOndergrond, klapBronvermeldingIn, kiesFotoVl } from './ondergronden';
import { kaartLagen, naarGeojson, zorgVoorPatronen } from './stijl';
import { berekenStuklijst } from './Stuklijst';
import { metTekeningen } from './tekeningen';
import { kader as bbox, middelpunt } from './geo';
import { PopupKop, PopupInfo, NavKnoppen } from './PopupInhoud';
import { isSign } from './signalisatie';
import { maten, matenTekst } from './stijl';
import BinnenScherm from './BinnenScherm';
import MobiliteitDeel, { useMobiliteit, mobKort } from './MobiliteitDeel';
import { relevanteItems } from './werkruimtes';
import { Icoon } from './iconen';
import { voedingLijnen, doorlusGroepen } from './stroom';
import { naarGeojsonVa, zorgVoorVaIconen, vaKaartLagen } from './vasteAansluitingen';
import { leesBeeld } from './camerabeeld';
import { containerHoofd } from './containerbouw';
import OntwerpDuimen, { ontwerpenVan } from './OntwerpDuimen';
import { heeft3d, Mini3D, Knop3D, Groot3D } from './drie3d';
import { RenderKnoppen } from './renders';
import { DoorgangLijst } from './StellingBlok';
import { isStellingBouw } from './stellingbouw';
import { hitOp } from './hit';
import { binnenTekst } from './binnenTaal';
import DeelOpmerkingen from './DeelOpmerkingen';

// Vaste teksten van de deelpagina in de taal van de link.
const T = {
  nl: { laden: 'Plan laden…', weg: 'Deze link is niet (meer) geldig. Vraag de organisator om een nieuwe link.', lagen: 'Lagen', pdf: 'PDF afdrukken', bezig: 'PDF maken…', navigeer: 'Navigeer', opm: 'Opmerkingen', naam: 'Je naam', tekst: 'Je opmerking', plaats: 'Plaatsen', dank: 'Bedankt, je opmerking is doorgegeven.', kaart: 'Luchtfoto', lijn: 'Lijntekening', straat: 'Stratenkaart', versie: 'versie', geen: 'Nog geen opmerkingen.', attesten: 'Keuringsattesten', herkomst: 'Geleverd door', alleLev: 'Alle leveranciers', materialen: 'Materialen', zonderLeg: 'Kaart zonder legende', metLeg: 'Kaart met legende', binnen: 'Binnen bekijken', drie: 'In 3D bekijken', },
  fr: { laden: 'Chargement du plan…', weg: "Ce lien n'est pas (ou plus) valable. Demandez un nouveau lien à l'organisateur.", lagen: 'Couches', pdf: 'Imprimer en PDF', bezig: 'Création du PDF…', navigeer: 'Itinéraire', opm: 'Remarques', naam: 'Votre nom', tekst: 'Votre remarque', plaats: 'Envoyer', dank: 'Merci, votre remarque a été transmise.', kaart: 'Photo aérienne', lijn: 'Plan au trait', straat: 'Carte routière', versie: 'version', geen: 'Pas encore de remarques.', attesten: "Attestations d'inspection", herkomst: 'Fourni par', alleLev: 'Tous les fournisseurs', materialen: 'Matériel', zonderLeg: 'Plan sans légende', metLeg: 'Plan avec légende', binnen: "Voir l'intérieur", drie: 'Voir en 3D', },
  en: { laden: 'Loading plan…', weg: 'This link is not (or no longer) valid. Ask the organiser for a new link.', lagen: 'Layers', pdf: 'Print PDF', bezig: 'Creating PDF…', navigeer: 'Navigate', opm: 'Comments', naam: 'Your name', tekst: 'Your comment', plaats: 'Post', dank: 'Thank you, your comment has been sent.', kaart: 'Aerial photo', lijn: 'Line drawing', straat: 'Street map', versie: 'version', geen: 'No comments yet.', attesten: 'Inspection certificates', herkomst: 'Supplied by', alleLev: 'All suppliers', materialen: 'Materials', zonderLeg: 'Map without legend', metLeg: 'Map with legend', binnen: 'Look inside', drie: 'View in 3D', },
};

const GEEN_KAART = {
  nl: ['De kaart kan hier niet getoond worden', 'Zet hardwareversnelling aan in de instellingen van je browser, of open de link in een andere browser.'],
  fr: ['La carte ne peut pas être affichée ici', "Activez l'accélération matérielle dans les paramètres de votre navigateur, ou ouvrez le lien dans un autre navigateur."],
  en: ['The map cannot be shown here', 'Turn on hardware acceleration in your browser settings, or open the link in another browser.'],
};
export default function DeelWeergave({ token, deel = null, voorraad = null, onData = null, boven = 0, inBundel = false, focus = null, openBinnen = null }) {
  zetDeelToken(token);
  const [data, setData] = useState(undefined); // undefined = laden, null = ongeldig
  // Na vernieuwen terug waar je was: kaartbeeld, ondergrond, verborgen lagen en het gebouw waar je binnenkeek
  // (per link, in dit tabblad). Lukt het bewaren niet (privévenster), dan gewoon het startbeeld.
  const opslag = `fm-deel:${token}${deel ? `:${deel}` : ''}`;
  const bewaard = useRef(undefined);
  if (bewaard.current === undefined) { try { bewaard.current = JSON.parse(sessionStorage.getItem(opslag) || 'null'); } catch { bewaard.current = null; } }
  const bewaar = (patch) => { try { const v = { ...(JSON.parse(sessionStorage.getItem(opslag) || 'null') || {}), ...patch }; sessionStorage.setItem(opslag, JSON.stringify(v)); } catch {} };
  const [verborgen, setVerborgen] = useState(new Set());
  const [gekozen, setGekozen] = useState(null);
  const [popupDiv, setPopupDiv] = useState(null);
  const [geenKaart, setGeenKaart] = useState(false); // de browser kan geen kaart tekenen (geen WebGL)
  const [zweef, setZweef] = useState(null); // { id, x, y } zwarte ballon bij zweven
  const [ondergrond, setOndergrond] = useState('luchtfoto');
  const [bezig, setBezig] = useState('');
  const [fout, setFout] = useState('');
  const [klaar, setKlaar] = useState(false);
  const [offline, setOffline] = useState(null); // tijdstip van de bewaarde stand als het netwerk wegviel
  const [herkomst, setHerkomst] = useState('');
  // Link van een leverancier: wanneer wat geleverd, geplaatst, weggehaald en opgehaald wordt (deel_link_planning).
  const [planning, setPlanning] = useState(null);
  const [moment, setMoment] = useState('');
  const [toonLijst, setToonLijst] = useState(false);
  // Link van een leverancier met het hele plan: zijn materiaal staat gemarkeerd en in de lijst; klik = inzoomen op die stuks.
  const [matKies, setMatKies] = useState(null); // { k, ids }
  const [toonLagen, setToonLagen] = useState(() => !(data?.link?.opties?.mobiliteit && !data?.link?.opties?.stroom) && !data?.link?.opties?.branding && (typeof window === 'undefined' || window.innerWidth > 640)); // een mobiliteitslink opent met de mobiliteitsinfo, niet met de lagen
  // Leveringen en ophalingen: vast paneel links (op gsm een onderblad), open bij het laden op een groot scherm.
  const [toonMomenten, setToonMomenten] = useState(() => typeof window === 'undefined' || window.innerWidth > 640);
  const [dichtMap, setDichtMap] = useState(() => new Set());
  const [binnenOpen, setBinnenOpen] = useState(null); // id van het gebouw waar je binnenkijkt
  const [groot3d, setGroot3d] = useState(null); // wand of truss in 3D over het hele scherm
  // Veldpunten: een punt zetten op het terrein ("camera 3 hier"), voor de organisator om achteraf in te tekenen.
  const [vpModus, setVpModus] = useState(false); const [vpPlek, setVpPlek] = useState(null); const [vpLijst, setVpLijst] = useState([]); const [vpKeuze, setVpKeuze] = useState(null);
  const [vpVerplaats, setVpVerplaats] = useState(false);
  const [meet, setMeet] = useState(false); const [meetPunten, setMeetPunten] = useState([]); const [meetVlak, setMeetVlak] = useState(false); const meetRef = useRef(false); meetRef.current = meet;
  const vpRef = useRef(false); vpRef.current = vpModus; const vpPlekRef = useRef(null); vpPlekRef.current = vpPlek; const vpVerRef = useRef(null); vpVerRef.current = vpVerplaats && vpKeuze ? vpKeuze : null;
  useEffect(() => { if (data?.veldpunten) setVpLijst(data.veldpunten); }, [data]);
  // Gsm: info als onderblad in plaats van een pop-up op de kaart.
  const [gsm, setGsm] = useState(() => typeof window !== 'undefined' && window.matchMedia?.('(max-width: 760px)').matches);
  useEffect(() => { const mq = window.matchMedia?.('(max-width: 760px)'); if (!mq) return undefined; const f = () => setGsm(mq.matches); mq.addEventListener?.('change', f); return () => mq.removeEventListener?.('change', f); }, []);
  const kaartRef = useRef(null);
  const mapRef = useRef(null);
  useEffect(() => zetFeedbackContext(() => { const m = mapRef.current; let zoom = null; let centrum = null; try { zoom = Math.round(m.getZoom() * 10) / 10; const c = m.getCenter(); centrum = [Number(c.lng.toFixed(6)), Number(c.lat.toFixed(6))]; } catch {} return { scherm: 'Deellink', kaart: m, zoom, centrum }; }), []);
  const popupRef = useRef(null);

  const taal = T[data?.link?.opties?.taal] ? data.link.opties.taal : 'nl';
  const t = T[taal];

  useEffect(() => {
    // Offline in het veld: de laatst geladen stand bewaren en tonen als het netwerk wegvalt.
    const sleutel = `fm-deel-${token}${deel ? `:${deel}` : ''}`;
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/maps-sw.js', { scope: '/maps/' }).catch(() => {});
    const init = (d) => {
      if (d.link?.opties?.leverancier && d.link.opties.leverancier_alles) {
        // Leverancier met het hele plan: standaard zijn materiaallijst open, niet de lagen.
        setHerkomst(d.link.opties.leverancier);
        setToonLijst(true); setToonLagen(false);
        if (typeof window !== 'undefined' && window.innerWidth <= 640) setToonMomenten(false);
      }
      // Een mobiliteitslink start op de stratenkaart: die laadt veel sneller dan de luchtfoto en routes zijn er leesbaarder
      // op. Een eerder bewaarde keuze telt pas als ze onder die nieuwe standaard gemaakt is.
      const mobLink = d.link?.opties?.mobiliteit && !d.link?.opties?.stroom;
      setOndergrond(mobLink ? 'luchtfoto_straten' : bewaard.current?.o || d.link?.opties?.ondergrond || d.plan.basiskaart || 'luchtfoto');
      if (Array.isArray(bewaard.current?.v)) setVerborgen(new Set(bewaard.current.v));
      if (bewaard.current?.binnen) setBinnenOpen(bewaard.current.binnen);
      if (typeof document !== 'undefined') document.title = `${d.plan.naam} · ${getOrganisatie()?.huisstijl?.toolen_verbergen ? (getOrganisatie()?.huisstijl?.kort || getOrganisatie()?.naam) : 'Toolen Maps'}`;
    };
    // Snel openen: de laatst bewaarde stand meteen tonen, de verse stand vervangt ze zodra ze binnen is.
    let toonde = false;
    try { const c = JSON.parse(localStorage.getItem(sleutel) || 'null'); if (c?.d && Date.now() - c.op < 7 * 864e5) { setData(c.d); onData?.(c.d); init(c.d); toonde = true; } } catch {}
    const vraag = () => sb().schema('maps').rpc('deel_link_lezen', deel ? { p_token: token, p_deel: deel } : { p_token: token });
    // De pagina vroeg de kaart al op bij het openen: die gebruiken als ze bij dit onderdeel hoort, anders zelf vragen.
    let bron = null;
    if (voorraad && !voorraad.gebruikt) { voorraad.gebruikt = true; bron = voorraad.p.then((r) => (r?.data && !r.error && (!deel || r.data.deel === deel) ? r : vraag())); }
    (bron || vraag()).then(({ data: d0, error }) => {
      let d = d0;
      if (error) {
        let c = null; try { c = JSON.parse(localStorage.getItem(sleutel) || 'null'); } catch {}
        if (c?.d) { d = c.d; setOffline(c.op); } else { setData(null); console.warn('deel_link_lezen', error); return; }
      } else if (d) { try { localStorage.setItem(sleutel, JSON.stringify({ op: Date.now(), d })); } catch {} }
      if (!d) { setData(null); onData?.(null); return; }
      setData(d); onData?.(d);
      if (!(toonde && !error)) init(d); // bij de bewaarde stand liep dit al
    });
  }, [token, deel]); // eslint-disable-line react-hooks/exhaustive-deps

  // De server geeft enkel iets terug voor een link van een leverancier (optie leverancier, of ontvanger van de soort Leverancier).
  const planGeladen = !!data;
  useEffect(() => {
    if (!planGeladen) return;
    sb().schema('maps').rpc('deel_link_planning', { p_token: token }).then(({ data: d }) => setPlanning(d || null));
  }, [token, planGeladen]);
  const MOMENT_NAAM = { levering: 'Levering', plaatsen: 'Plaatsen', weghalen: 'Weghalen', ophaling: 'Ophaling' };
  const momenten = useMemo(() => {
    const pp = planning?.plan || {};
    const tijd = (m) => { const d = datumVan(pp, m.anker, m.dag); return (d ? d.getTime() : (m.anker === 'einde' ? 1e15 : 0) + m.dag * 864e5) + (m.uur_van ? Number(String(m.uur_van).slice(0, 2)) * 36e5 + Number(String(m.uur_van).slice(3, 5)) * 6e4 : 0); };
    // Enkel de items die deze link toont.
    const zicht = new Set((data?.items || []).map((i) => i.id));
    return (planning?.momenten || []).map((m) => ({ ...m, item_ids: (m.item_ids || []).filter((id) => zicht.has(id)) })).filter((m) => m.item_ids.length || planning?.volledig).sort((a, b) => tijd(a) - tijd(b))
      .map((m) => ({ ...m, soortNaam: [MOMENT_NAAM[m.soort] && !m.met?.length ? MOMENT_NAAM[m.soort] : null, ...(m.met || []).map((x) => MOMENT_NAAM[x] || x)].filter(Boolean).join(' en ') || MOMENT_NAAM[m.soort] || m.soort,
        // Voor de leverancier: gewoon de datum en het uur, zonder D-dag.
        // Kort voor de lijst: "do 4 – vr 12 feb · 08:00".
        wanneerKort: `${(() => { const dt = datumVan(pp, m.anker, m.dag); const n = Math.max(1, Number(m.dagen) || 1); const tot = n > 1 ? datumVan(pp, m.anker, (Number(m.dag) || 0) + n - 1) : null; if (!dt) return dagNaam(pp, m.anker, m.dag); if (!tot) return datumTekst(dt); return `${dt.getMonth() === tot.getMonth() ? datumTekst(dt).split(' ').slice(0, 2).join(' ') : datumTekst(dt)} – ${datumTekst(tot)}`; })()}${m.uur_van ? ` · ${uurKort(m.uur_van)}` : ''}`,
        vrij: !!m.vrije_dag && (Number(m.dagen) || 1) > 1,
        dagKop: (() => { const dt = datumVan(pp, m.anker, m.dag); return dt ? dt.toLocaleDateString('nl-BE', { weekday: 'long', day: 'numeric', month: 'long' }) : dagNaam(pp, m.anker, m.dag); })(),
        wanneer: `${(() => { const dt = datumVan(pp, m.anker, m.dag); const n = Math.max(1, Number(m.dagen) || 1); const tot = n > 1 ? datumVan(pp, m.anker, (Number(m.dag) || 0) + n - 1) : null; return dt ? (tot && m.vrije_dag ? `tussen ${datumTekst(dt)} en ${datumTekst(tot)}` : `${datumTekst(dt)}${tot ? ` t/m ${datumTekst(tot)}` : ''}`) : dagNaam(pp, m.anker, m.dag); })()}${m.uur_van ? ` · ${uurKort(m.uur_van)}` : ''}`, // Levering of ophaling met een eigen naam, of een taak waar de levering mee op de regel staat: de soort erachter.
        naam: m.titel && ['levering', 'ophaling'].includes(m.soort) ? `${m.titel} · ${MOMENT_NAAM[m.soort]}` : m.titel && m.met?.length ? `${m.titel} · ${m.met.map((x) => MOMENT_NAAM[x] || x).join(' en ')}` : m.titel || MOMENT_NAAM[m.soort] || m.soort }));
  }, [planning, data]); // eslint-disable-line react-hooks/exhaustive-deps
  const momentIds = useMemo(() => { const m = momenten.find((x) => x.id === moment); return m ? new Set(m.item_ids) : null; }, [momenten, moment]);
  const lagenMap = useMemo(() => new Map((data?.lagen || []).map((l) => [l.id, l])), [data]);
  // Vanuit een andere tab (planning, locaties): op deze items inzoomen en ze in kleur zetten.
  const focusSleutel = (focus || []).join(',');
  useEffect(() => {
    if (!klaar || !focusSleutel || !data) return;
    const ids = new Set(focusSleutel.split(','));
    setMatKies({ k: 'focus', ids }); setGekozen(null);
    const b = bbox((data.items || []).filter((i) => ids.has(i.id) && !i.velden?.binnen).map((i) => i.geometrie));
    if (b && mapRef.current) mapRef.current.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: 80, maxZoom: 19, duration: 0 });
  }, [klaar, focusSleutel, data]); // eslint-disable-line react-hooks/exhaustive-deps
  // Materiaallijst: zoals de stuklijst in de editor, per leverancier ("geleverd door").
  const materialen = useMemo(() => {
    if (!data) return [];
    const els = new Map((data.elementen || []).map((e) => [e.id, e]));
    const its = (data.items || []).filter((i) => !momentIds || momentIds.has(i.id)).map((i) => ({ ...i, velden: { ...(i.velden || {}), herkomst: i.herkomst && i.herkomst !== '-' ? i.herkomst : null } }));
    return berekenStuklijst(its, els, new Map()).elementen;
  }, [data, momentIds]);
  // Link van een leverancier met het hele plan: zijn materiaal stuk per stuk, per soort (klik = inzoomen op dat stuk).
  const levAlles = !!(data?.link?.opties?.leverancier && data.link.opties.leverancier_alles);
  // Losse IT-items (zonder bibliotheekelement) per soort in de lijst van de leverancier.
  const IT_NAAM = { box: 'Netwerkbox', ap: 'Access point', aplijn: "AP's langs een lijn", camera: 'Camera', kabel: 'Netwerkkabel' };
  const levGroepen = useMemo(() => {
    if (!levAlles) return [];
    const lev = data.link.opties.leverancier;
    const els = new Map((data.elementen || []).map((e) => [e.id, e]));
    const lagen = new Map((data.lagen || []).map((l) => [l.id, l.naam]));
    const per = new Map();
    for (const i of data.items || []) {
      if (i.herkomst !== lev || i.velden?.binnen) continue;
      // "(Triledgy)" achter de naam is overbodig in de lijst van Triledgy zelf.
      const naam = (els.get(i.element_id)?.naam || IT_NAAM[i.velden?.it?.soort] || i.naam || 'Materiaal').replace(new RegExp(`\\s*\\(${lev.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\)\\s*$`, 'i'), '');
      if (!per.has(naam)) per.set(naam, []);
      per.get(naam).push(i);
    }
    return [...per].map(([naam, its]) => {
      const nr = new Map();
      const stuks = its.map((i) => {
        const ln = lagen.get(i.laag_id) || '';
        if (i.naam) return { i, t: i.naam, sub: ln };
        const k = (nr.get(ln) || 0) + 1; nr.set(ln, k);
        return { i, t: `${ln || naam} · ${k}`, sub: '' };
      }).sort((a, b) => a.t.localeCompare(b.t, 'nl', { numeric: true }));
      return { naam, stuks };
    }).sort((a, b) => b.stuks.length - a.stuks.length || a.naam.localeCompare(b.naam, 'nl'));
  }, [data, levAlles]);
  const herkomsten = useMemo(() => {
    const m = new Map(); for (const i of data?.items || []) if (i.herkomst) m.set(i.herkomst, (m.get(i.herkomst) || 0) + 1);
    return [...m].sort((a, b) => a[0].localeCompare(b[0], 'nl'));
  }, [data]);
  const elementenMap = useMemo(() => new Map(metTekeningen(data?.elementen || []).map((e) => [e.id, e])), [data]);
  // Server filtert al; dit is een vangnet voor de fijnmazige keuze van de link.
  const items = useMemo(() => {
    const o = data?.link?.opties || {};
    const vEl = new Set([...(o.verberg_elementen || []), ...(data?.plan?.instellingen?.verborgen_elementen || [])]);
    const vSo = new Set(o.verberg_soorten || []);
    const vIt = new Set(o.verberg_items || []);
    // Een gekozen levering of ophaling filtert niet meer: de rest blijft staan (gedimd), dat moment licht op.
    // Een plan-onderdeel met één fase (bv. "zoals ik het nu zie"): enkel die fase. Items zonder fase staan altijd.
    const plannen = (o.onderdelen || []).filter((d) => d.soort === 'plan');
    const fase = plannen.length && plannen.every((d) => d.fase && d.fase === plannen[0].fase) ? plannen[0].fase : null;
    for (const d of plannen) for (const x of d.verberg_elementen || []) vEl.add(x);
    return (data?.items || []).filter((i) => !vIt.has(i.id) && (i.element_id ? !vEl.has(i.element_id) : !vSo.has(i.soort)) && (!fase || !i.fase_ids?.length || i.fase_ids.includes(fase)));
  }, [data]);
  const itemsRef = useRef(items); itemsRef.current = items;
  const emRef = useRef(elementenMap); emRef.current = elementenMap;
  // Een containeropstelling (units, trap en wagen in één groep) is één geheel, zoals in de editor: altijd hetzelfde kaartje.
  const hoofdId = (id) => { if (!id) return id; const it = (itemsRef.current || []).find((x) => x.id === id); return it?.groep_id ? containerHoofd(it, itemsRef.current || [], emRef.current || new Map()).id : id; };
  const mobAanRef = useRef(false);
  // Deellink "Stroom": stroompunten met per punt het dossier.
  const sd = null; // de oude stroomweergave in het plan is weg: stroom deel je met het onderdeel Stroom
  const [toonStroom, setToonStroom] = useState(true);
  // Deellink mobiliteit: parkings, shuttles en fiets (naast of in plaats van stroom).
  const mob = useMobiliteit(data, items, elementenMap, lagenMap);
  const [toonMob, setToonMob] = useState(() => !data?.link?.opties?.stroom);
  const [mobKlik, setMobKlik] = useState({ id: null, n: 0 }); // een klik op de kaart terwijl de mobiliteitsinfo openstaat
  const [mobKijk, setMobKijk] = useState({ focus: null, weg: null }); // wat de mobiliteitsinfo op de kaart in kleur wil en wat ze verbergt
  // Een link die alleen mobiliteit toont: de mobiliteitsinfo staat er altijd, zonder knoppen Mobiliteit en Lagen in de kop.
  const mobLink = !!(data?.link?.opties?.mobiliteit && !data?.link?.opties?.stroom);
  mobAanRef.current = !!(mob && toonMob && !toonLagen && !(sd && toonStroom));
  // De link wordt pas na het laden bekend: een mobiliteitslink opent dan met de mobiliteitsinfo, niet met de lagen.
  const mobStart = useRef(false);
  useEffect(() => { if (mobStart.current || !data?.link) return; mobStart.current = true; if (data.link.opties?.branding) setToonLagen(false); if (data.link.opties?.mobiliteit && !data.link.opties?.stroom) { setToonLagen(false); setToonMob(true); } }, [data]);
  // Elektriciteit scherp, de rest grijs (zoals de werkplek Elektriciteit in de editor).
  const stroomFocus = useMemo(() => (sd && toonStroom && data?.plan ? relevanteItems('stroom', { plan: data.plan, items, lagenMap, elementenMap }) : mob && toonMob && data?.plan ? (mobKijk.focus || relevanteItems('sign', { plan: data.plan, items, lagenMap, elementenMap, modus: 'parkeren' })) : null), [mobKijk, sd, toonStroom, mob, toonMob, data, items, lagenMap, elementenMap]);
  useEffect(() => { if (data?.link?.opties?.stroom) setToonLagen(false); }, [data]);
  // Gebouwen, tenten en containers met een binnenplan (of iets dat erin staat): daar kan je binnenkijken.
  const binnenHosts = useMemo(() => {
    if (data?.link?.opties?.binnen_uit) return new Set();
    const tel = new Set(items.filter((i) => i.velden?.binnen?.host).map((i) => i.velden.binnen.host));
    const ols = new Set((data?.plan?.instellingen?.onderleggers || []).map((o) => o.binnen?.host).filter(Boolean));
    return new Set(items.filter((i) => !i.velden?.binnen && i.geometrie && (tel.has(i.id) || ols.has(i.id))).map((i) => i.id));
  }, [items, data]);
  useEffect(() => { if (klaar && openBinnen && binnenHosts.has(openBinnen)) setBinnenOpen(openBinnen); }, [klaar, openBinnen, binnenHosts]);
  // Wat binnen te bekijken is: ook als knop bovenaan, niet enkel via een klik op de kaart.
  const kijkBinnen = useMemo(() => items.filter((i) => binnenHosts.has(i.id)).sort((a, b) => String(a.naam || '').localeCompare(String(b.naam || ''), 'nl')), [items, binnenHosts]);

  useEffect(() => { if (data) bewaar({ o: ondergrond, om: !!(data.link?.opties?.mobiliteit && !data.link?.opties?.stroom), v: [...verborgen], binnen: binnenOpen || null }); }, [data, ondergrond, verborgen, binnenOpen]); // eslint-disable-line react-hooks/exhaustive-deps
  // Kaart opstarten
  useEffect(() => {
    if (!data || !kaartRef.current || mapRef.current) return;
    registreerProtocollen();
    const b = bbox(items.filter((i) => !i.velden?.binnen).map((i) => i.geometrie));
    const centrum = Array.isArray(data.plan.centrum) ? data.plan.centrum : [4.4, 50.9];
    // Zonder WebGL (hardwareversnelling uit, verouderde grafische kaart) gooit maplibre hier een fout:
    // die mag niet het hele scherm doen crashen, de andere tabbladen blijven bruikbaar.
    let map;
    try { map = new maplibregl.Map({
      container: kaartRef.current, style: (kiesFotoVl(data.plan.instellingen), basisStijl(ondergrond || data.plan.basiskaart || 'luchtfoto')), // meteen de gekozen ondergrond: geen luchtfoto laden die daarna verborgen wordt
      center: centrum, zoom: Number(data.plan.zoom) || 16, maxZoom: 22, dragRotate: false,
      attributionControl: { compact: true },
      // Op gsm en tablet: op hoogstens 2x tekenen en minder tegels bijhouden, anders sluit iOS de pagina af bij een groot plan.
      ...(window.matchMedia?.('(pointer: coarse)').matches ? { pixelRatio: Math.min(window.devicePixelRatio || 1, 2), maxTileCacheZoomLevels: 2 } : {}),
    }); } catch { setGeenKaart(true); return undefined; }
    map.touchZoomRotate.disableRotation();
    klapBronvermeldingIn(map);
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right');
    map.addControl(new maplibregl.ScaleControl({ unit: 'metric', maxWidth: window.innerWidth < 640 ? 80 : 140 }), 'bottom-left');
    map.addControl(new maplibregl.GeolocateControl({ trackUserLocation: true, showAccuracyCircle: true, positionOptions: { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 } }), 'bottom-right');
    // Startbeeld van de link (zoals de afzender het instelde), anders alles in beeld.
    // Vastgezet kader: binnen de grens in- en uitzoomen en schuiven, niet verder.
    const gr = data.link?.opties?.grens;
    if (Array.isArray(gr) && gr.length === 4 && gr.every((v) => Number.isFinite(Number(v)))) map.setMaxBounds([[Number(gr[0]), Number(gr[1])], [Number(gr[2]), Number(gr[3])]]);
    const sb = data.link?.opties?.beeld;
    const bw = bewaard.current?.beeld;
    if (bw && Array.isArray(bw.c)) map.jumpTo({ center: bw.c, zoom: Number(bw.z) || 16, bearing: Number(bw.b) || 0 });
    else if (sb && Array.isArray(sb.c)) map.jumpTo({ center: sb.c, zoom: Number(sb.z) || 16, bearing: Number(sb.b) || 0 });
    else if (b) map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: 60, maxZoom: 19, duration: 0 });
    map.on('moveend', () => { const c = map.getCenter(); bewaar({ beeld: { c: [c.lng, c.lat], z: map.getZoom(), b: map.getBearing() } }); });
    // Het plan komt op de kaart zodra de stijl er is; niet wachten tot alle achtergrondtegels (een trage luchtfoto) binnen zijn.
    let gestart = false;
    const start = () => {
      if (gestart) return; gestart = true;
      map.addSource('fm-vormen', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addSource('fm-labels', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      for (const l of kaartLagen(centrum[1])) map.addLayer(l);
      // Binnenkijken: label en klikzone op elk gebouw met een binnenplan.
      // Link voor een leverancier: een stip op elk stuk van hen, zodat kleine dingen (toiletten, IBC's) uitgezoomd opvallen.
      // Ingezoomd verdwijnt de stip en zie je het stuk zelf.
      map.addSource('fm-levpin', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({ id: 'fm-levpin-rand', type: 'circle', source: 'fm-levpin', paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 13, 5, 18, 9], 'circle-color': '#ffffff', 'circle-opacity': ['interpolate', ['linear'], ['zoom'], 18.5, 1, 20, 0] } });
      map.addLayer({ id: 'fm-levpin', type: 'circle', source: 'fm-levpin', paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 13, 3.5, 18, 6.5], 'circle-color': '#E8590C', 'circle-opacity': ['interpolate', ['linear'], ['zoom'], 18.5, 1, 20, 0] } });
      map.addSource('fm-binnen', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({ id: 'fm-binnen-hit', type: 'circle', source: 'fm-binnen', minzoom: 15, paint: { 'circle-radius': 20, 'circle-opacity': 0, 'circle-stroke-opacity': 0 } });
      zorgVoorVeldpuntLagen(map);
      map.addLayer({ id: 'fm-binnen', type: 'symbol', source: 'fm-binnen', minzoom: 15, layout: { 'text-field': ['get', 't'], 'text-size': 12, 'text-font': ['Noto Sans Bold'], 'text-allow-overlap': true, 'text-offset': [0, 1.4] }, paint: { 'text-color': '#ffffff', 'text-halo-color': '#1d1d1b', 'text-halo-width': 2.5, 'text-halo-blur': 0.5 } });
      setKlaar(true);
    };
    map.once('style.load', start); map.once('load', start);
    const lagenIds = ['fm-punt', 'fm-tekst', 'fm-lijn-vol', 'fm-lijn-streep', 'fm-lijn-stip', 'fm-lijn-streeppunt', 'fm-stuk-vulling', 'fm-stuk-lijn-vol', 'fm-vulling', 'fm-patroon', 'fm-vloer', 'fm-vloer-lijn'];
    // Aanraakscherm: een tik stuurt ook een nagebootste muisbeweging. Daar hoort geen zwarte ballon bij: die bleef
    // staan naast (of in plaats van) het venster van het aangetikte item en is zelf niet aan te tikken.
    let tikOp = 0;
    map.getCanvas().addEventListener('touchstart', () => { tikOp = Date.now(); setZweef(null); }, { passive: true });
    map.on('click', (e) => {
      setZweef(null);
      if (meetRef.current) { setMeetPunten((l) => [...l, [e.lngLat.lng, e.lngLat.lat]]); return; }
      // Veldpunt raken: ruime zone voor een vinger (en ook op de tekst eronder), het dichtste punt wint.
      const vpHit = () => {
        if (!map.getLayer('fm-veldpunt')) return null; const R = 22;
        const fs = map.queryRenderedFeatures([[e.point.x - R, e.point.y - R], [e.point.x + R, e.point.y + R]], { layers: ['fm-veldpunt', 'fm-veldpunt-t'] }).filter((f) => f.properties?.id);
        let best = null; let bd = Infinity;
        for (const f of fs) { const q = map.project(f.geometry.coordinates); const d = Math.hypot(q.x - e.point.x, q.y - e.point.y); if (d < bd) { bd = d; best = f.properties.id; } }
        return best;
      };
      // Tijdens "Punt zetten": tik je op een bestaand punt, dan open je dat punt (niet een nieuw punt ernaast).
      if (vpRef.current) { const id = vpHit(); if (id && !vpPlekRef.current) { setVpModus(false); setGekozen(null); setVpKeuze(id); return; } setVpPlek([e.lngLat.lng, e.lngLat.lat]); return; }
      if (vpVerRef.current) { const id = vpVerRef.current; setVpVerplaats(false); wijzigVpRef.current?.({ id }, { punt: [e.lngLat.lng, e.lngLat.lat] }); return; }
      { const id = vpHit(); if (id) { setGekozen(null); setVpKeuze(id); return; } }
      setVpKeuze(null);
      const bh = map.getLayer('fm-binnen') ? map.queryRenderedFeatures(e.point, { layers: ['fm-binnen', 'fm-binnen-hit'] }) : [];
      if (bh[0]?.properties?.host) { setGekozen(null); setBinnenOpen(bh[0].properties.host); return; }
      // Zoals in de editor: ruime zone met de vinger, voorrang voor punten en lijnen boven grote vlakken.
      const it0 = hitOp(map, e.point, itemsRef.current || [], { stellingEerst: true });
      if (mobAanRef.current) { setGekozen(null); setMobKlik((k) => ({ id: it0?.id || null, n: k.n + 1 })); return; } // de mobiliteitsinfo volgt de klik
      setGekozen(hoofdId(it0?.id) || null);
    });
    map.on('mousemove', (e) => {
      if (Date.now() - tikOp < 1200) return;
      const hits = map.queryRenderedFeatures(e.point, { layers: lagenIds.filter((l) => map.getLayer(l)) });
      map.getCanvas().style.cursor = hits.length ? 'pointer' : '';
      const id = hoofdId(hits[0]?.properties?.id || null);
      if (map.getLayer('fm-binnen') && map.queryRenderedFeatures(e.point, { layers: ['fm-binnen', 'fm-binnen-hit'] }).length) map.getCanvas().style.cursor = 'pointer';
      setZweef((z) => (!id ? null : z?.id === id && Math.abs(z.x - e.point.x) < 2 && Math.abs(z.y - e.point.y) < 2 ? z : { id, x: e.point.x, y: e.point.y }));
    });
    map.on('mouseout', () => setZweef(null));
    map.on('movestart', () => setZweef(null));
    mapRef.current = map;
    // Eén kaart per link: eerst de bewaarde gegevens, daarna de verse uit de databank. Die tweede mag de kaart
    // niet opnieuw opbouwen (dan bleef klaar op true en kwamen de items nooit op de nieuwe kaart).
    return () => { setKlaar(false); map.remove(); mapRef.current = null; };
  }, [!!data]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !klaar) return;
    // Filter "Geleverd door": die items scherp, de rest gedimd.
    // Aangeklikt item met een levering of ophaling: alles wat mee in die levering zit licht op.
    const samen = gekozen ? new Set(momenten.filter((m) => m.item_ids.includes(gekozen)).flatMap((m) => m.item_ids)) : null;
    const focus = matKies ? matKies.ids : momentIds && momentIds.size ? momentIds : samen && samen.size > 1 ? samen : herkomst ? new Set(items.filter((i) => i.herkomst === herkomst).map((i) => i.id)) : stroomFocus;
    const mobWeg = mob && toonMob ? mobKijk.weg : null;
    const { vormen, labels } = naarGeojson(items.filter((i) => !i.velden?.binnen && !(mobWeg && mobWeg.has(i.id))), lagenMap, elementenMap, { verborgenLagen: verborgen, verbergElementen: data?.plan?.instellingen?.verborgen_elementen, focus });
    zorgVoorPatronen(map, vormen.features, labels.features);
    map.getSource('fm-vormen')?.setData(vormen);
    map.getSource('fm-labels')?.setData(labels);
    const bf = items.filter((x) => binnenHosts.has(x.id) && !verborgen.has(x.laag_id)).map((x) => {
      const k = bbox([x.geometrie]);
      return { type: 'Feature', geometry: { type: 'Point', coordinates: x.parameters?.midden || [(k[0] + k[2]) / 2, (k[1] + k[3]) / 2] }, properties: { host: x.id, t: `▦ ${x.naam || elementenMap.get(x.element_id)?.naam || 'Binnenplan'}` } };
    });
    map.getSource('fm-binnen')?.setData({ type: 'FeatureCollection', features: bf });
    const levPin = data?.link?.opties?.leverancier || '';
    const pins = !levPin ? [] : items.filter((x) => x.herkomst === levPin && !x.velden?.binnen && !verborgen.has(x.laag_id) && (!momentIds || !momentIds.size || momentIds.has(x.id))).map((x) => {
      const k = bbox([x.geometrie]);
      return { type: 'Feature', geometry: { type: 'Point', coordinates: x.parameters?.midden || [(k[0] + k[2]) / 2, (k[1] + k[3]) / 2] }, properties: { id: x.id } };
    });
    map.getSource('fm-levpin')?.setData({ type: 'FeatureCollection', features: pins });
  }, [items, lagenMap, elementenMap, verborgen, klaar, herkomst, binnenHosts, gekozen, momenten, matKies, momentIds, stroomFocus, mobKijk, mob, toonMob]);
  // Stroom gedeeld: zoals de werkplek Elektriciteit. Vaste aansluitingen (stad) en wie wie voedt (stippellijn).
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !klaar) return;
    const aan = !!sd && toonStroom;
    zorgVoorVaIconen(map);
    const va = naarGeojsonVa(aan ? data?.vast || [] : []);
    if (map.getSource('fm-va')) map.getSource('fm-va').setData(va); else { map.addSource('fm-va', { type: 'geojson', data: va }); for (const l of vaKaartLagen()) map.addLayer(l); }
    const vl = { type: 'FeatureCollection', features: aan ? voedingLijnen(items, elementenMap, data?.vast || []) : [] };
    if (map.getSource('fm-voeding')) map.getSource('fm-voeding').setData(vl);
    else { map.addSource('fm-voeding', { type: 'geojson', data: vl }); map.addLayer({ id: 'fm-voeding', type: 'line', source: 'fm-voeding', paint: { 'line-color': '#5B21B6', 'line-width': 1.5, 'line-dasharray': [1, 2], 'line-opacity': 0.8 } }); }
  }, [klaar, sd, toonStroom, data, items, elementenMap]);

  useEffect(() => { if (mapRef.current && klaar) zetOndergrond(mapRef.current, ondergrond); }, [ondergrond, klaar]);
  useEffect(() => { if (mapRef.current && klaar) { zorgVoorVeldpuntLagen(mapRef.current); zetVeldpunten(mapRef.current, vpLijst, vpModus ? vpPlek : null); } }, [vpLijst, vpPlek, vpModus, klaar, ondergrond]);
  useEffect(() => { const m = mapRef.current; if (m) m.getCanvas().style.cursor = vpModus || vpVerplaats || meet ? 'crosshair' : ''; }, [vpModus, vpVerplaats, meet]);
  useEffect(() => { const m = mapRef.current; if (!m || !klaar) return; zorgVoorMeetLagen(m); m.getSource('fm-deelmeet')?.setData(meet ? meetGeometrie(meetPunten, meetVlak) : { type: 'FeatureCollection', features: [] }); }, [meet, meetPunten, meetVlak, klaar, ondergrond]);
  const bewaarVeldpunt = async ({ punt, tekst, naam }) => {
    const { data: id, error } = await sb().schema('maps').rpc('deel_link_punt', { p_token: token, p_lng: punt[0], p_lat: punt[1], p_naam: naam, p_tekst: tekst });
    if (error || !id) return false;
    setVpLijst((l) => [...l, { id, punt, tekst, auteur: naam || '—', status: 'open', op: new Date().toISOString(), eigen: true }]);
    return true;
  };
  const wijzigVeldpunt = async (o, { tekst = null, punt = null, weg = false }) => {
    const { data: ok, error } = await sb().schema('maps').rpc('deel_link_punt_wijzig', { p_token: token, p_id: o.id, p_lng: punt ? punt[0] : null, p_lat: punt ? punt[1] : null, p_tekst: tekst, p_weg: weg });
    if (error || !ok) return false;
    if (weg) { setVpLijst((l) => l.filter((x) => x.id !== o.id)); setVpKeuze(null); }
    else setVpLijst((l) => l.map((x) => (x.id === o.id ? { ...x, ...(tekst ? { tekst } : {}), ...(punt ? { punt } : {}) } : x)));
    return true;
  };
  const wijzigVpRef = useRef(null); wijzigVpRef.current = wijzigVeldpunt;

  // Pop-up
  useEffect(() => {
    const map = mapRef.current;
    popupRef.current?.remove();
    popupRef.current = null;
    setPopupDiv(null);
    if (!map || !gekozen) return;
    const it = items.find((x) => x.id === gekozen);
    if (!it) return;
    if (gsm) { setToonLagen(false); setToonLijst(false); map.easeTo({ center: middelpunt(it.geometrie), padding: { top: 0, bottom: Math.round(window.innerHeight * 0.45), left: 0, right: 0 }, duration: 350 }); return; }
    const div = document.createElement('div');
    const p = new maplibregl.Popup({ className: 'fm-popup', maxWidth: 'none', offset: 12 })
      .setLngLat(middelpunt(it.geometrie)).setDOMContent(div).addTo(map);
    p.on('close', () => { if (popupRef.current === p) { setPopupDiv(null); setGekozen(null); } });
    popupRef.current = p;
    setPopupDiv(div);
  }, [gekozen, gsm]); // eslint-disable-line react-hooks/exhaustive-deps

  const [pdfMenu, setPdfMenu] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false); // gsm in een bundel: de knoppen zitten achter één knop
  const [kijkMenu, setKijkMenu] = useState(null); // 'drie' | 'binnen'
  const stroomPdf = async () => {
    setPdfMenu(false); setFout('');
    try {
      const { stroomDossierPdf } = await import('./stroomDossier');
      await stroomDossierPdf({ plan: data.plan, lagen: data.lagen || [], items, elementenMap, fase: null, fasen: [], stroom: sd.stroom, voortgang: setBezig });
    } catch (e) { setFout(e?.message || String(e)); } finally { setBezig(''); }
  };
  const pdf = async (legende = false) => {
    setPdfMenu(false);
    setFout('');
    try {
      const { maakPdf } = await import('./pdf');
      const map = mapRef.current;
      const c = map.getCenter();
      const lagen = (data.lagen || []).filter((l) => !verborgen.has(l.id));
      const inst = {
        papier: 'A3', orientatie: 'liggend', schaal: null, ondergrond: ondergrond === 'stratenkaart' ? 'lijntekening' : ondergrond,
        dimmen: 0, legende, stuklijst: false, maten: false, dpi: 150, raster: { aan: false },
        lagen: lagen.map((l) => l.id), centrum: [c.lng, c.lat],
      };
      const { doc } = await maakPdf({ plan: data.plan, lagen, items: items.filter((i) => !verborgen.has(i.laag_id)), elementenMap, fase: null, inst, voortgang: setBezig });
      doc.save(`${[data.plan.editie_naam, data.plan.naam].filter(Boolean).join(' - ').replace(/[\\/:*?"<>|]/g, '')}.pdf`);
    } catch (e) {
      setFout(e?.message || String(e));
    } finally {
      setBezig('');
    }
  };

  if (data === undefined) return <div className="fm" style={{ padding: 32 }}>{T.nl.laden}</div>;
  if (data === null) {
    return (
      <div className="fm" style={{ padding: 32, maxWidth: 560 }}>
        <h1 className="t-titel" style={{ fontSize: 26 }}>Toolen Maps</h1>
        <p>{T.nl.weg}</p><p className="fm-sub">{T.fr.weg}</p><p className="fm-sub">{T.en.weg}</p>
      </div>
    );
  }

  const opties = data.link.opties || {};
  // Deel-link van enkel een binnenplan: meteen het binnenscherm, alleen om te bekijken.
  if (opties.binnen) return <DeelBinnen data={data} elementenMap={elementenMap} taal={taal} token={token} />;
  // Deel-link van enkel een 3D (stelling, wand, truss, tent): meteen over het hele scherm, zonder kaart.
  if (opties.drie) {
    const di = items.find((x) => x.id === opties.drie);
    if (!di) return <div className="fm" style={{ padding: 32 }}><p>{T.nl.weg}</p></div>;
    return <Groot3D vast it={di} el={elementenMap.get(di.element_id)} naam={data.link.naam ? `${di.naam || elementenMap.get(di.element_id)?.naam || ''}` : undefined} elementenMap={elementenMap} items={items} plannen={(data.stellingplannen || []).filter((p) => p.item_id === di.id).map((p) => ({ pad: p.pad, meta: { naam: p.naam } }))} onSluit={() => {}} />;
  }
  const it = gekozen ? items.find((x) => x.id === gekozen) : null;
  const hs = getOrganisatie()?.huisstijl || null;

  return (
    <div className="fm" style={{ position: 'fixed', inset: `${boven}px 0 0 0`, display: 'flex', flexDirection: 'column' }}>
      <header className={`fm-deelkop${inBundel ? ' bundel' : ''}${toolsOpen ? ' open' : ''}`} style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', padding: '8px 16px', background: inBundel ? '#fff' : 'var(--t-navy, #022056)', color: inBundel ? 'var(--t-tekst, #101828)' : '#fff', borderBottom: inBundel ? '1px solid #E4E7EC' : 0 }}>
        {!inBundel && (hs && (hs.logo_donker || hs.logo_licht)
          ? <img src={hs.logo_donker || hs.logo_licht} alt={hs.naam || ''} style={{ height: 26, width: 'auto', maxWidth: 160, objectFit: 'contain' }} />
          : <span aria-hidden style={{ width: 12, height: 12, borderRadius: 3, background: 'var(--t-blauw, #108AED)' }} />)}
        {!inBundel && <div className="fm-deeltitel">
          <strong>{data.plan.naam}{data.link.naam && data.link.naam !== data.plan.naam ? <span className="fm-deeltitel-link"> · {data.link.naam}</span> : null}</strong>
          <span>{[data.plan.editie_naam, data.plan.locatie, `${t.versie} ${data.plan.versie}`, data.link.stand ? new Date(data.link.stand.op).toLocaleDateString(taal === 'en' ? 'en-GB' : taal === 'fr' ? 'fr-BE' : 'nl-BE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : (data.link.live ? 'live' : null)].filter(Boolean).join(' · ')}</span>
        </div>}
        {inBundel && <span style={{ flex: 1 }} />}
        {inBundel && <button className="fm-deel-toolsknop" aria-expanded={toolsOpen} aria-label="Kaartopties" title="Kaartopties" onClick={() => setToolsOpen((x) => !x)}><Icoon naam="lagen" maat={20} /></button>}
        <div className="fm-deel-tools" onClick={(e) => { if (inBundel && e.target.closest('button')) setToolsOpen(false); }}>
        <select aria-label="Ondergrond" value={ondergrond} onChange={(e) => setOndergrond(e.target.value)} style={{ height: 30, border: inBundel ? '1px solid #D5D9E0' : 0, padding: '0 8px', flex: '1 1 140px', maxWidth: 220, ...(inBundel ? { color: '#101828', background: '#fff' } : {}) }}>
          <option value="luchtfoto">{t.kaart}</option><option value="luchtfoto_straten">{t.kaart} + {t.straat.toLowerCase()}</option><option value="lijntekening">{t.lijn}</option><option value="stratenkaart">{t.straat}</option>
        </select>
        {momenten.length > 0 && <button className="fm-knop klein" aria-pressed={toonMomenten} onClick={() => { setToonMomenten((x) => !x); setToonLagen(false); if (gsm) { setToonLijst(false); setGekozen(null); } }}>{planning?.volledig ? 'Planning' : 'Leveringen'}{moment ? ' · 1 gekozen' : ''}</button>}
        {!sd && (opties.materialen !== false || levGroepen.length > 0) && (materialen.length > 0 || levGroepen.length > 0) && <button className="fm-knop klein" aria-pressed={toonLijst} onClick={() => { setToonLijst((x) => !x); if (gsm) { setToonLagen(false); setGekozen(null); } }}>{t.materialen}</button>}
        <button className="fm-knop klein" aria-pressed={meet} onClick={() => { setMeet((x) => !x); setMeetPunten([]); setVpModus(false); setGekozen(null); setVpKeuze(null); if (gsm) { setToonLagen(false); setToonLijst(false); } }}><Icoon naam="liniaal" maat={14} /> {(MEET_TEKST[taal] || MEET_TEKST.nl).knop}</button>
        {opties.opmerkingen && <button className="fm-knop klein" aria-pressed={vpModus} title={(VP_TEKST[taal] || VP_TEKST.nl).uitleg} onClick={() => { setVpModus((x) => !x); setVpPlek(null); setMeet(false); setGekozen(null); if (gsm) { setToonLagen(false); setToonLijst(false); } }}><Icoon naam="locatie" maat={14} /> {(VP_TEKST[taal] || VP_TEKST.nl).knop}</button>}
        {mob && !mobLink && <button className="fm-knop klein" aria-pressed={toonMob} onClick={() => { setToonMob((x) => (toonLagen ? true : !x)); setToonStroom(false); setToonLagen(false); if (gsm) { setToonLijst(false); setGekozen(null); } }}><Icoon naam="auto" maat={14} /> Mobiliteit</button>}
        {sd && <button className="fm-knop klein" aria-pressed={toonStroom} onClick={() => { setToonStroom((x) => !x); setToonMob(false); if (gsm) { setToonLagen(false); setToonLijst(false); setGekozen(null); } }}><Icoon naam="bliksem" maat={14} /> Stroompunten</button>}
        {!(mob && mobLink) && <button className="fm-knop klein" aria-pressed={toonLagen} onClick={() => { setToonLagen((x) => !x); setToonMomenten(false); if (gsm) { setToonLijst(false); setGekozen(null); setToonStroom(false); } }}>{t.lagen}</button>}
        {kijkBinnen.length > 0 && <button className="fm-knop klein" aria-expanded={kijkMenu === 'binnen'} onClick={() => setKijkMenu((x) => (x === 'binnen' ? null : 'binnen'))}>{t.binnen || 'Binnenplan'}</button>}
        {opties.pdf !== false && <button className="fm-knop klein rood" data-menuknop disabled={!!bezig} aria-expanded={pdfMenu} onClick={() => setPdfMenu((x) => !x)}>{bezig || t.pdf}</button>}
        </div>
      </header>
      {kijkMenu && (
        <>
          <div className="fm-deel-pdfachter" onClick={() => setKijkMenu(null)} />
          <div className="fm-menu fm-deel-pdfmenu fm-deel-kijkmenu" role="menu" style={boven && !gsm ? { top: boven + 46 } : undefined}>
            {kijkBinnen.map((x) => (
              <button key={x.id} role="menuitem" onClick={() => { setKijkMenu(null); setGekozen(null); setBinnenOpen(x.id); }}>{x.naam || elementenMap.get(x.element_id)?.naam || 'Element'}</button>
            ))}
          </div>
        </>
      )}
      {pdfMenu && (
        <>
          <div className="fm-deel-pdfachter" onClick={() => setPdfMenu(false)} />
          <div className="fm-menu fm-deel-pdfmenu" role="menu" style={boven && !gsm ? { top: boven + 46 } : undefined}>
            <button role="menuitem" onClick={() => pdf(false)}>{t.zonderLeg}</button>
            <button role="menuitem" onClick={() => pdf(true)}>{t.metLeg}</button>
            {sd && <button role="menuitem" onClick={stroomPdf}>Stroomdossier (alle punten)</button>}
          </div>
        </>
      )}
      {fout && <div className="fm-melding fout" style={{ margin: 8 }}>{fout}</div>}
      {offline && <div className="fm-melding info" style={{ margin: 0, borderRadius: 0 }}>Geen netwerk: je ziet de stand van {new Date(offline).toLocaleString('nl-BE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}.</div>}
      <div style={{ position: 'relative', flex: 1, minHeight: 0 }}>
        <div ref={kaartRef} style={{ position: 'absolute', inset: 0 }} />
        {geenKaart && <div className="dl-geenkaart"><b>{GEEN_KAART[taal]?.[0] || GEEN_KAART.nl[0]}</b><span>{GEEN_KAART[taal]?.[1] || GEEN_KAART.nl[1]}</span></div>}
        {hs && !hs.toolen_verbergen && <a className="t-powered fm-deel-powered" href="https://toolen.be" target="_blank" rel="noreferrer">Powered by <ToolenTeken op="licht" grootte={12} /><b>Toolen Maps</b></a>}
        {meet && <MeetPaneel taal={taal} punten={meetPunten} setPunten={setMeetPunten} vlak={meetVlak} setVlak={setMeetVlak} onSluit={() => { setMeet(false); setMeetPunten([]); }} />}
        {vpModus && <VeldpuntPaneel taal={taal} eigen={vpLijst.filter((o) => o.eigen && o.status === 'open')} onKies={(o) => { setVpModus(false); setVpPlek(null); setVpKeuze(o.id); mapRef.current?.easeTo({ center: o.punt, duration: 300 }); }} plek={vpPlek} setPlek={(p) => { setVpPlek(p); if (p) mapRef.current?.easeTo({ center: p, duration: 300 }); }} onBewaar={bewaarVeldpunt} onSluit={() => { setVpModus(false); setVpPlek(null); }} />}
        {vpKeuze && !vpModus && (() => { const o = vpLijst.find((x) => x.id === vpKeuze); if (!o) return null; return (
          <VeldpuntBewerk o={o} taal={taal} verplaatsen={vpVerplaats} setVerplaatsen={setVpVerplaats} onWijzig={wijzigVeldpunt} onSluit={() => { setVpKeuze(null); setVpVerplaats(false); }} />); })()}
        {zweef && !gsm && zweef.id !== gekozen && (() => {
          const zi = items.find((x) => x.id === zweef.id); if (!zi) return null;
          const el = zi.element_id ? elementenMap.get(zi.element_id) : null; const lg = lagenMap.get(zi.laag_id);
          const m = matenTekst(maten(zi, el));
          return (
            <div className="fm-zweef" style={{ left: zweef.x + 14, top: zweef.y + 14, ...(heeft3d(zi, el) ? { maxWidth: 266 } : {}) }}>
              <strong>{zi.naam || el?.naam || lg?.naam || 'Item'}</strong>
              {zi.velden?.functie && <span className="functie">{zi.velden.functie}</span>}
              {tvCamTekst(zi, el) && <span className="functie">{tvCamTekst(zi, el)}</span>}
              {el && zi.naam && zi.naam !== el.naam && <span>{el.naam}</span>}
              {m && <span>{m}</span>}
              {mob && toonMob && (() => { const t3 = mobKort(zi, mob); return t3 ? <span className="stroom">{t3}</span> : null; })()}
              {sd && toonStroom && (() => { const t2 = stroomKort(zi, sd.stroom, items, elementenMap); return t2 ? <span className={`stroom${t2.los ? ' los' : ''}`}>{t2.tekst}</span> : null; })()}
              {lg && <span className="laag"><i style={{ background: lg.kleur || '#686D76' }} />{lg.naam}</span>}
              {heeft3d(zi, el) ? <div className="fm-zweef-3d"><Mini3D it={zi} el={el} elementenMap={elementenMap} items={items} /></div> : <OntwerpDuimen it={zi} el={el} elementenMap={elementenMap} hoogte={64} />}
            </div>
          );
        })()}
        {toonLijst && levGroepen.length > 0 && (() => {
          const zoom = (ids, k) => {
            const set = new Set(ids);
            if (matKies?.k === k) { setMatKies(null); return; }
            setMatKies({ k, ids: set }); setGekozen(null);
            const b = bbox((data?.items || []).filter((i) => set.has(i.id)).map((i) => i.geometrie));
            if (b && mapRef.current) mapRef.current.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: gsm ? 60 : { top: 80, bottom: 80, left: toonMomenten ? 360 : 80, right: 380 }, maxZoom: set.size === 1 ? 19.5 : 19, duration: 600 });
            if (gsm) setToonLijst(false);
          };
          return (
            <div className="fm-zwevend fm-deel-matpaneel fm-deel-levlijst">
              <div className="fm-deel-lagenkop"><strong>{t.materialen} · {opties.leverancier}</strong>
                <span style={{ display: 'flex', gap: 4 }}>{matKies && <button className="fm-knop klein" onClick={() => setMatKies(null)}>Alles tonen</button>}<button className="fm-x" aria-label="Sluiten" onClick={() => setToonLijst(false)}><Icoon naam="sluit" maat={14} /></button></span></div>
              {levGroepen.map((g) => (
                <div key={g.naam} className="fm-deel-levgroep">
                  <button className="fm-deel-levsoort" aria-pressed={matKies?.k === `g:${g.naam}`} onClick={() => zoom(g.stuks.map((x) => x.i.id), `g:${g.naam}`)}>
                    <span>{g.naam}</span><span className="aantal">{g.stuks.length}</span></button>
                  {g.stuks.map((x) => (
                    <button key={x.i.id} className="fm-deel-levstuk" aria-pressed={matKies?.k === x.i.id} onClick={() => zoom([x.i.id], x.i.id)}>
                      <span className="fm-deel-matpijl" aria-hidden="true"><Icoon naam="richt" maat={14} /></span><span className="t">{x.t}{x.sub && <small>{x.sub}</small>}</span></button>
                  ))}
                </div>
              ))}
            </div>
          );
        })()}
        {toonLijst && !levGroepen.length && opties.materialen !== false && (
          <div className="fm-zwevend fm-deel-matpaneel" style={{ right: 12, top: 12, width: 320, maxWidth: 'calc(100% - 24px)', maxHeight: 'calc(100% - 80px)', overflowY: 'auto', padding: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <strong style={{ fontSize: 14 }}>{t.materialen}{herkomst ? ` · ${herkomst}` : ''}</strong>
              <span style={{ display: 'flex', gap: 4 }}>{matKies && <button className="fm-knop klein" onClick={() => setMatKies(null)}>Alles tonen</button>}<button className="fm-knop klein" onClick={() => setToonLijst(false)} aria-label="Sluiten"><Icoon naam="sluit" maat={14} /></button></span>
            </div>
            <table className="fm-tabel">
              <tbody>
                {materialen.filter((e) => !herkomst || e.leverancier === herkomst).map((e) => {
                  const k = `${e.naam}|${e.leverancier}`; const aan = matKies?.k === k;
                  const ids = e.ids ? [...e.ids] : [];
                  const kies = () => {
                    if (aan || !ids.length) { setMatKies(null); return; }
                    setMatKies({ k, ids: new Set(ids) }); setGekozen(null);
                    const b = bbox((data?.items || []).filter((i) => e.ids.has(i.id) && !i.velden?.binnen).map((i) => i.geometrie));
                    if (b && mapRef.current) mapRef.current.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: gsm ? 50 : { top: 70, bottom: 70, left: 70, right: 360 }, maxZoom: 19, duration: 600 });
                    if (gsm) setToonLijst(false);
                  };
                  return (
                  <tr key={k} className={`fm-deel-matrij${aan ? ' aan' : ''}`} role={ids.length ? 'button' : undefined} tabIndex={ids.length ? 0 : undefined} aria-pressed={ids.length ? aan : undefined}
                    title={ids.length ? (aan ? 'Toon alles' : 'Inzoomen op deze stuks') : undefined} onClick={ids.length ? kies : undefined} onKeyDown={(ev) => { if (ids.length && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); kies(); } }}>
                    <td>{ids.length > 0 && <span className="fm-deel-matpijl" aria-hidden="true"><Icoon naam="richt" maat={14} /></span>}{e.naam}{!herkomst && e.leverancier && <div className="fm-sub">{t.herkomst}: {e.leverancier}</div>}{e.tekenwijze === 'lijn' && e.meter > 0 && <div className="fm-sub">{Math.round(e.meter)} m</div>}</td>
                    <td className="getal">{e.aantal || ''}</td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {data?.link?.opties?.branding && !toonLagen && <BrandingDeel items={items} elementenMap={elementenMap} map={mapRef.current} plan={data.plan} gsm={gsm} token={token} />}
        {mob && toonMob && !(sd && toonStroom) && !toonLagen && <MobiliteitDeel r={mob} map={mapRef.current} gsm={gsm} onSluit={mobLink ? null : () => setToonMob(false)} onFocus={(focus, weg) => setMobKijk({ focus, weg })} klik={mobKlik} />}
        {momenten.length > 0 && toonMomenten && (
          <div className="fm-zwevend fm-deel-lagenpaneel fm-deel-momenten">
            <div className="fm-deel-lagenkop"><strong>{planning?.volledig ? 'Productieplanning' : 'Leveringen en ophalingen'}</strong><button className="fm-x" aria-label="Dichtklappen" onClick={() => setToonMomenten(false)}><Icoon naam="sluit" maat={14} /></button></div>
            <button className="fm-deel-moment" aria-pressed={!moment} onClick={() => { setMoment(''); setGekozen(null); }}><span className="tekst"><b>Alles tonen</b></span></button>
            {momenten.map((m, mi) => (<Fragment key={m.id}>
              {planning?.volledig && (mi === 0 || momenten[mi - 1].dagKop !== m.dagKop) && <div className="fm-deel-dagkop">{m.dagKop}</div>}
              {planning?.volledig && !m.item_ids.length ? (
                <div className="fm-deel-moment zonder">
                  <span className="bol" aria-hidden="true" style={{ background: '#9CA3AF' }} />
                  <span className="tekst"><b>{m.uur_van ? uurKort(m.uur_van) : 'Hele dag'}{m.status === 'klaar' ? <> <Icoon naam="vink" maat={12} /></> : null} · {m.naam}</b><small>{[m.label, m.waar, m.wie, m.wat].filter(Boolean).join(' · ')}</small></span>
                </div>
              ) : (
              <button className="fm-deel-moment" aria-pressed={moment === m.id} onClick={() => {
                const uit = moment === m.id;
                setMoment(uit ? '' : m.id); setGekozen(null); if (gsm) setToonMomenten(false);
                // Inzoomen op de zone van dit moment; het paneel links blijft vrij.
                const ids = new Set(m.item_ids);
                const b = uit ? null : bbox((data?.items || []).filter((i) => ids.has(i.id) && !i.velden?.binnen).map((i) => i.geometrie));
                if (b && mapRef.current) mapRef.current.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: gsm ? 50 : { top: 70, bottom: 70, left: 340, right: 70 }, maxZoom: 19, duration: 600 });
              }}>
                <span className="bol" aria-hidden="true" style={{ background: m.soort === 'ophaling' || m.soort === 'weghalen' ? '#7C3AED' : '#D97706' }} />
                {planning?.volledig
                  ? <span className="tekst"><b>{m.uur_van ? uurKort(m.uur_van) : 'Hele dag'}{m.status === 'klaar' ? <> <Icoon naam="vink" maat={12} /></> : null} · {m.naam}</b><small>{[m.label || m.soortNaam, m.waar, m.wie, m.wat].filter(Boolean).join(' · ')}</small>{m.vrij && <small>Dag vrij te kiezen in deze periode</small>}</span>
                  : <span className="tekst"><b>{m.wanneerKort}{m.status === 'klaar' ? <> <Icoon naam="vink" maat={12} /></> : null}</b><small>{m.soortNaam}{m.titel ? ` · ${m.titel}` : ''}</small>{m.vrij && <small>Dag vrij te kiezen in deze periode</small>}</span>}
                <span className="aantal">{m.item_ids.length}</span>
              </button>
              )}
              {/* Gekozen moment: wat er in totaal in zit, per materiaal. */}
              {moment === m.id && materialen.length > 0 && (
                <div className="fm-deel-momentinhoud">
                  {materialen.map((e) => <div key={`${e.naam}|${e.leverancier}`}><span>{e.naam}</span><strong>{e.aantal ? `${e.aantal} st.` : e.meter > 0 ? `${Math.round(e.meter)} m` : ''}</strong></div>)}
                  <div className="totaal"><span>Totaal in {m.item_ids.length} {m.item_ids.length === 1 ? 'zone' : 'zones'}</span><strong>{materialen.reduce((n, e) => n + (Number(e.aantal) || 0), 0)} st.</strong></div>
                </div>
              )}
            </Fragment>))}
          </div>
        )}
        {toonLagen && !(momenten.length > 0 && toonMomenten) && (
          <div className="fm-zwevend fm-deel-lagenpaneel">
            <div className="fm-deel-lagenkop"><strong>{t.lagen}</strong><button className="fm-x" aria-label="Dichtklappen" onClick={() => setToonLagen(false)}><Icoon naam="sluit" maat={14} /></button></div>
            {(() => {
              // Lagen per map, mappen dicht te klappen en in één keer aan of uit te zetten.
              const lg = data.lagen || []; const uit = []; const gezien = new Set();
              const wisselLagen = (ids, aan) => setVerborgen((v) => { const n = new Set(v); for (const id of ids) { if (aan) n.delete(id); else n.add(id); } return n; });
              const rij = (l, inMap) => (
                <label key={l.id} className={`fm-vink${inMap ? ' inmap' : ''}`}>
                  <input type="checkbox" checked={!verborgen.has(l.id)} onChange={() => wisselLagen([l.id], verborgen.has(l.id))} />
                  <span style={{ width: 10, height: 10, background: l.kleur, flex: 'none' }} /><span className="fm-afkap">{l.naam}</span>
                </label>
              );
              for (const l of lg) {
                if (!l.map) { uit.push(rij(l)); continue; }
                if (gezien.has(l.map)) continue; gezien.add(l.map);
                const ml = lg.filter((x) => x.map === l.map); const ids = ml.map((x) => x.id); const n = ids.filter((id) => !verborgen.has(id)).length; const open = !dichtMap.has(l.map);
                uit.push(
                  <div key={`m:${l.map}`}>
                    <div className="fm-deel-mapkop2">
                      <input type="checkbox" aria-label={`Map ${l.map}`} checked={n === ids.length} ref={(el) => { if (el) el.indeterminate = n > 0 && n < ids.length; }} onChange={() => wisselLagen(ids, n !== ids.length)} />
                      <button onClick={() => setDichtMap((d) => { const x = new Set(d); if (x.has(l.map)) x.delete(l.map); else x.add(l.map); return x; })}><span className="fm-afkap">{l.map}</span><span className="pijl">{open ? <Icoon naam="chevronomlaag" maat={12} /> : <Icoon naam="chevronrechts" maat={12} />}</span></button>
                    </div>
                    {open && ml.map((x) => rij(x, true))}
                  </div>,
                );
              }
              return uit;
            })()}
          </div>
        )}
      </div>
      {gsm && it && (
        <div className="fm-deel-blad" role="dialog" aria-label={it.naam || 'Info'}>
          <button className="fm-x fm-deel-blad-x" aria-label={t.sluiten || 'Sluiten'} onClick={() => setGekozen(null)}><Icoon naam="sluit" maat={14} /></button>
          <DeelPopup key={it.id} item={it} stroom={sd?.stroom || null} laag={lagenMap.get(it.laag_id)} element={elementenMap.get(it.element_id)} elementenMap={elementenMap} items={items} taal={taal} t={t} token={token} momenten={momenten.filter((m) => m.item_ids.includes(it.id))} fotos={(data?.fotos || []).filter((f) => f.item_id === it.id).map((f) => ({ id: f.pad, pad: f.pad, meta: { mini: f.mini } }))}
            opties={opties} opmerkingen={(data.opmerkingen || []).filter((o) => o.item_id === it.id)} onBinnen={binnenHosts.has(it.id) ? () => { setGekozen(null); setBinnenOpen(it.id); } : null} on3d={data?.link?.opties?.drie_uit ? null : () => setGroot3d(it.id)} />
        </div>
      )}
      {popupDiv && it && createPortal(
        <DeelPopup item={it} stroom={sd?.stroom || null} laag={lagenMap.get(it.laag_id)} element={elementenMap.get(it.element_id)} elementenMap={elementenMap} items={items} taal={taal} t={t} token={token} momenten={momenten.filter((m) => m.item_ids.includes(it.id))} fotos={(data?.fotos || []).filter((f) => f.item_id === it.id).map((f) => ({ id: f.pad, pad: f.pad, meta: { mini: f.mini } }))}
          opties={opties} opmerkingen={(data.opmerkingen || []).filter((o) => o.item_id === it.id)} onBinnen={binnenHosts.has(it.id) ? () => { setGekozen(null); setBinnenOpen(it.id); } : null} on3d={data?.link?.opties?.drie_uit ? null : () => setGroot3d(it.id)} />,
        popupDiv,
      )}
      {groot3d && (() => { const gi = items.find((x) => x.id === groot3d); return gi ? <Groot3D it={gi} el={elementenMap.get(gi.element_id)} elementenMap={elementenMap} items={items} plannen={(data.stellingplannen || []).filter((p) => p.item_id === gi.id).map((p) => ({ pad: p.pad, meta: { naam: p.naam } }))} onSluit={() => setGroot3d(null)} /> : null; })()}
      {binnenOpen && (
        <div className="fm-deel-binnen" style={boven ? { top: boven } : undefined}>
          <DeelBinnen data={data} elementenMap={elementenMap} taal={taal} token={token} hostId={binnenOpen} onSluit={() => setBinnenOpen(null)} on3d={(id) => setGroot3d(id)} />
        </div>
      )}
    </div>
  );
}

// Eén regel voor bij het zweven: wat het nodig heeft en waarop het hangt.
function stroomKort(item, stroom, items, elementenMap) {
  const eigen = [...stroom.knopen.values()].filter((k) => String(k.id).split('#')[0] === item.id && k.s.rol !== 'kabel');
  const dl = doorlusGroepen(items, elementenMap).get(item.id);
  if (dl && dl.kop !== item.id) return { tekst: `Stroom: doorgelust (${dl.groep.length} units)` };
  if (!eigen.length) return null;
  const ouder = new Map(); for (const k of stroom.knopen.values()) for (const c of k.kinderen || []) ouder.set(c.id, k);
  const k0 = eigen[0]; const s = k0.s;
  if (s.rol === 'bron') return { tekst: `Stroombron ${s.kva ? `${s.kva} kVA` : ''}${k0.procent != null ? ` · ${Math.round(k0.procent)} % belast` : ''}` };
  const tel = new Map(); for (const k of eigen) { const t = `${k.s.ampere || '?'} A`; tel.set(t, (tel.get(t) || 0) + 1); }
  const kw = eigen.reduce((t, k) => t + (Number(k.s.kw) || 0), 0);
  const los = eigen.filter((k) => !ouder.has(k.id)).length;
  const op = [...new Set(eigen.map((k) => ouder.get(k.id)).filter(Boolean).map((o) => o.item.naam || elementenMap.get(o.item.element_id)?.naam || o.naam))];
  const wat = [...tel].map(([t, c]) => (c > 1 ? `${c} × ${t}` : t)).join(' + ');
  return { los: los > 0, tekst: `${s.rol === 'kast' ? 'Kast' : 'Nodig'}: ${wat}${kw ? ` · ${kw.toLocaleString('nl-BE', { maximumFractionDigits: 1 })} kW` : ''}${los ? ' · nog aan te sluiten' : op.length ? ` · op ${op.join(', ')}` : ''}` };
}

// Wat dit item aan stroom nodig heeft of levert, en waar het op aangesloten is (deellink met stroom).
function StroomNood({ item, stroom, items, elementenMap }) {
  const ouder = new Map(); for (const k of stroom.knopen.values()) for (const c of k.kinderen || []) ouder.set(c.id, k);
  const eigen = [...stroom.knopen.values()].filter((k) => String(k.id).split('#')[0] === item.id && k.s.rol !== 'kabel');
  const dl = doorlusGroepen(items, elementenMap).get(item.id);
  const kop = dl && dl.kop !== item.id ? items.find((x) => x.id === dl.kop) : null;
  if (!eigen.length && !kop) return null;
  const g = (x, d = 1) => Number(x || 0).toLocaleString('nl-BE', { maximumFractionDigits: d });
  const fase = (f) => (f === '3F' ? '3 fasen' : f === '1F' ? '230 V' : f || '');
  const naamVan = (k) => k.item.naam || elementenMap.get(k.item.element_id)?.naam || k.naam;
  return (
    <div className="blok fm-pop-stroom">
      <div className="fm-kop"><Icoon naam="bliksem" maat={14} /> Elektriciteit</div>
      {kop && <div className="rij"><span>Doorgelust</span><b>via {kop.naam || elementenMap.get(kop.element_id)?.naam || 'de eerste unit'} ({dl.groep.length} units)</b></div>}
      {eigen.map((k) => {
        const s = k.s; const o = ouder.get(k.id);
        if (s.rol === 'bron') return <div key={k.id} className="rij"><span>Stroombron</span><b>{s.kva ? `${g(s.kva, 0)} kVA` : s.vast ? 'vaste aansluiting' : '?'}{k.procent != null ? ` · ${Math.round(k.procent)} % belast` : ''}</b></div>;
        const wat = [s.ampere ? `${s.ampere} A` : null, fase(s.fase), Number(s.kw) > 0 ? `${g(s.kw)} kW` : null].filter(Boolean).join(' · ');
        return (
          <div key={k.id} className="rij">
            <span>{s.rol === 'kast' ? 'Kast' : eigen.length > 1 ? `Aansluiting ${String(k.id).split('#')[1] * 1 + 1}` : 'Nodig'}</span>
            <b>{wat || '?'}{k.doorlus > 1 ? ` · voor ${k.doorlus} units` : ''}</b>
            <em className={o ? '' : 'los'}>{o ? `op ${naamVan(o)}` : 'nog aan te sluiten'}</em>
          </div>
        );
      })}
    </div>
  );
}

function DeelPopup({ item, laag, element, elementenMap, stroom = null, items = null, taal = 'nl', t, token, opties, opmerkingen, onBinnen = null, on3d = null, momenten = [], fotos = [] }) {
  const [naam, setNaam] = useState('');
  const [tekst, setTekst] = useState('');
  const [verstuurd, setVerstuurd] = useState(false);
  const [schrijf, setSchrijf] = useState(false); // het formulier pas tonen als je iets wil schrijven
  const [lijst, setLijst] = useState(opmerkingen);
  const nav = isSign(item); // navigeren is enkel zinvol bij signalisatie

  const plaats = async () => {
    if (!tekst.trim()) return;
    const { data } = await sb().schema('maps').rpc('deel_link_opmerking', { p_token: token, p_item: item.id, p_naam: naam, p_tekst: tekst });
    if (data) {
      setLijst((l) => [...l, { auteur: naam || '—', tekst: tekst.trim(), op: new Date().toISOString() }]);
      setTekst('');
      setVerstuurd(true);
    }
  };

  return (
    <div className="fm fm-pop" style={{ width: 300, maxWidth: 'calc(100vw - 40px)' }}>
      <PopupKop item={item} laag={laag} element={element} kort={momenten.length > 0} />
      {onBinnen && <div className="blok"><button className="fm-knop zwart" style={{ width: '100%', whiteSpace: 'nowrap' }} onClick={onBinnen}><Icoon naam="binnen" maat={14} /> {t.binnen || 'Binnen bekijken'}</button></div>}
      {Array.isArray(item.velden?.renders) && item.velden.renders.length > 0 && <div className="blok fm-deel-renders"><RenderKnoppen renders={item.velden.renders} /></div>}
      {on3d && heeft3d(item, element) && <div className="blok"><Knop3D it={item} el={element} elementenMap={elementenMap} items={items} onOpen={on3d} tekst={t.drie || 'In 3D bekijken'} /></div>}
      {isStellingBouw(item) && <div className="blok"><DoorgangLijst st={item.velden.stelling} kort /></div>}
      {stroom && <StroomNood item={item} stroom={stroom} items={items || []} elementenMap={elementenMap} />}
      {element && elementenMap && !heeft3d(item, element) && ontwerpenVan(item, element, elementenMap).length > 0 && <div className="blok"><OntwerpDuimen it={item} el={element} elementenMap={elementenMap} groot max={8} zijNamen={binnenTekst(taal)} tekst={binnenTekst(taal)} /></div>}
      {elementenMap && materiaalVan(item, elementenMap).length > 0 && (
        <div className="blok">
          <div className="fm-kop">Materiaal hier</div>
          {materiaalVan(item, elementenMap).map((r) => <div key={r.element_id} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 13 }}><span>{r.el.naam}</span><strong>{r.aantal} ×</strong></div>)}
        </div>
      )}
      {momenten.length > 0 && (
        <div className="blok">
          <div className="fm-kop">Levering en ophaling</div>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {momenten.map((m, i) => (
              <div key={m.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, padding: '6px 0', borderTop: i ? '1px solid #EEF1F5' : 0, fontSize: 14 }}>
                <span style={{ color: '#4B5670' }}>{m.soortNaam}{m.status === 'klaar' ? <> <Icoon naam="vink" maat={12} /></> : null}</span>
                <strong style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>{m.wanneer}</strong>
              </div>
            ))}
          </div>
          {(() => { const n = new Set(momenten.flatMap((m) => m.item_ids)).size; return n > 1 ? <div className="fm-sub">Samen met {n - 1} {n === 2 ? 'ander item' : 'andere items'}, opgelicht op de kaart.</div> : null; })()}
          {momenten.some((m) => m.wat) && <div className="fm-sub">{[...new Set(momenten.filter((m) => m.wat).map((m) => m.wat))].join(' · ')}</div>}
        </div>
      )}
      {opties.notities && <PopupInfo item={item} />}
      {fotos.length > 0 && <div className="blok"><FotoStrook itemId={item.id} schrijven={false} titel={t.fotos || "Foto's"} vast={fotos} kolommen={3} /></div>}
      {opties.attesten !== false && item.velden?.attesten?.length > 0 && <div className="blok"><div className="fm-kop">{t.attesten}</div><AttestenLijst attesten={item.velden.attesten} /></div>}
      {opties.opmerkingen && (
        <div className="blok">
          <div className="fm-kop">{t.opm}</div>
          {!lijst.length && <div className="fm-sub">{t.geen}</div>}
          {lijst.map((o, i) => <div key={i} style={{ fontSize: 13 }}><strong>{o.auteur}</strong> {o.tekst}</div>)}
          {schrijf ? <>
            <label className="fm-veld">{t.naam}<input value={naam} onChange={(e) => setNaam(e.target.value)} maxLength={80} /></label>
            <label className="fm-veld">{t.tekst}<textarea rows={2} autoFocus value={tekst} onChange={(e) => setTekst(e.target.value)} maxLength={2000} /></label>
            <button className="fm-knop zwart" onClick={plaats}>{t.plaats}</button>
          </> : <button className="fm-knop" onClick={() => setSchrijf(true)}>{t.plaats}</button>}
          {verstuurd && <div className="fm-sub">{t.dank}</div>}
        </div>
      )}
      {nav && <div className="blok"><NavKnoppen geometrie={item.geometrie} tekst={t.navigeer} /></div>}
    </div>
  );
}

export function DeelBinnen({ data, elementenMap, taal, token = null, hostId = null, onSluit = null, on3d = null }) {
  const items = data.items || [];
  const host = items.find((i) => i.id === (hostId || data.link.opties.binnen));
  const vs = (Array.isArray(host?.velden?.binnenplan?.verdiepingen) && host.velden.binnenplan.verdiepingen.length) ? host.velden.binnenplan.verdiepingen : [{ id: 'g', naam: 'Gelijkvloers' }];
  // Rechtstreekse link naar een camerabeeld (?cam= of in de link zelf): die verdieping en die camera openen.
  const cam = (() => { try { return new URLSearchParams(window.location.search).get('cam') || data.link?.opties?.cam || null; } catch { return data.link?.opties?.cam || null; } })();
  const camIt = cam ? items.find((i) => i.id === cam && i.velden?.binnen?.host === host?.id) : null;
  const [verd, setVerd] = useState(camIt?.velden?.binnen?.verd && vs.some((v) => v.id === camIt.velden.binnen.verd) ? camIt.velden.binnen.verd : vs[0].id);
  // Punten met een opmerking in dit binnenplan (veldpunten met een plek binnen): zetten, aanpassen, weghalen.
  const [vpLijst, setVpLijst] = useState(() => data.veldpunten || []);
  const magPunt = !!(token && data.link?.opties?.opmerkingen);
  const bewaarPunt = async ({ host: h, verd: v, p, punt, tekst, naam }) => {
    const { data: id, error } = await sb().schema('maps').rpc('deel_link_binnenpunt', { p_token: token, p_host: h, p_verd: v, p_x: p[0], p_y: p[1], p_lng: punt?.[0] ?? null, p_lat: punt?.[1] ?? null, p_naam: naam, p_tekst: tekst });
    if (error || !id) return false;
    setVpLijst((l) => [...l, { id, punt, binnen: { host: h, verd: v, p }, tekst, auteur: naam || data.link?.naam || '—', status: 'open', op: new Date().toISOString(), eigen: true }]);
    return true;
  };
  const wijzigPunt = async (o, { p = null, punt = null, tekst = null, weg = false }) => {
    const { data: ok, error } = await sb().schema('maps').rpc('deel_link_binnenpunt_wijzig', { p_token: token, p_id: o.id, p_x: p?.[0] ?? null, p_y: p?.[1] ?? null, p_lng: punt?.[0] ?? null, p_lat: punt?.[1] ?? null, p_tekst: tekst, p_weg: weg });
    if (error || !ok) return false;
    setVpLijst((l) => (weg ? l.filter((x) => x.id !== o.id) : l.map((x) => (x.id === o.id ? { ...x, ...(tekst ? { tekst } : {}), ...(p ? { binnen: { ...x.binnen, p }, punt: punt || x.punt } : {}) } : x))));
    return true;
  };
  if (!host) return <div className="fm" style={{ padding: 32 }}>Dit binnenplan is niet (meer) beschikbaar.</div>;
  const ols = data.plan?.instellingen?.onderleggers || [];
  const ol = ols.find((o) => o.binnen?.host === host.id && (o.binnen.verd || vs[0].id) === verd) || null;
  const leeg = () => null;
  const fotosVast = new Map();
  for (const f of data.fotos || []) { const l = fotosVast.get(f.item_id) || []; l.push({ id: f.pad, pad: f.pad, meta: { mini: f.mini } }); fotosVast.set(f.item_id, l); }
  const merk = <span className="fm-bs-merk"><i aria-hidden="true" />{[data.plan.editie_naam, data.plan.naam].filter(Boolean)[0] || 'Toolen Maps'}</span>;
  return (
    <BinnenScherm kopExtra={<>{on3d && !data.link?.opties?.drie_uit && heeft3d(host, elementenMap.get(host.element_id)) && <button className="fm-knop klein" onClick={() => on3d(host.id)}>3D</button>}<RenderKnoppen renders={host.velden?.renders} /></>} host={host} verdiepingen={vs} verd={verd} onVerd={setVerd} onderlegger={ol} items={items} taal={taal} fotosVast={fotosVast} merk={merk}
      elementen={data.elementen || []} elementenMap={elementenMap} schrijven={false} beginCamera={camIt ? cam : null} beginCameraBeeld={(() => { try { return leesBeeld(new URLSearchParams(window.location.search).get('v')); } catch { return null; } })()}
      veldpunten={vpLijst} onPunt={magPunt ? bewaarPunt : null} onPuntWijzig={magPunt ? wijzigPunt : null}
      opmerkingBlok={token && data.link?.opties?.opmerkingen ? (id) => <DeelOpmerkingen key={id} token={token} itemId={id} begin={(data.opmerkingen || []).filter((o) => o.item_id === id)} t={T[taal] || T.nl} /> : null}
      onMaak={leeg} onWijzig={leeg} onVerwijder={leeg} onGrondplan={leeg} onPassen={leeg} onOnderlegger={leeg} onNieuweVerdieping={leeg} onSluit={onSluit} />
  );
}

