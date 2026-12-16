'use client';

import { Icoon } from '../maps/iconen';
// Tab "Stroom" van een gedeelde link: het overzicht uit de fiche, alleen lezen en altijd de laatste stand.
// Links de stroompunten (buiten en binnen) of één stroompunt met zijn gegevens, verbruikers en materiaal; rechts de
// kaart met het plan in focus (de ondergrond grijs, het stroompunt scherp, de rest gedimd) en alle vaste aansluitingen,
// met de letters van de stroompunten of de nummers van de verbruikers. Bij een binnenlocatie: het binnenplan.
// Rekent met dezelfde code als de fiche en de PDF (stroomOverzicht), dus de drie tonen altijd hetzelfde.
import { useEffect, useMemo, useRef, useState } from 'react';
import 'maplibre-gl/dist/maplibre-gl.css';
import './fiche.css';
import { sb, maps, BUCKET, publiekeUrl } from '../maps/db';
import { isStroomVa, naarGeojsonVa, zorgVoorVaIconen, vaKaartLagen, SOORT_NAAM } from '../maps/vasteAansluitingen';
import { metTekeningen } from '../maps/tekeningen';
import { DeelBinnen } from '../maps/DeelWeergave';
import { SkeletRijen } from '../Skelet';
import { stroomOverzicht, voorPartij, partijNaam, vastFeiten } from './stroomOverzicht';
import { wedstrijd, datumTekst } from './dagen';
import { metStempel } from '../maps/stempel';

const NAVY = '#022056';
// Het plan voor de kaart en de PDF: wat de link van het plan deelt (vd), aangevuld met alles van stroom (d). Zo staat
// een verbruiker er ook op als zijn laag niet in het gedeelde plan zit; zo'n laag telt dan als zichtbaar.
function voegSamen(d, vd) {
  const ids = new Set((vd?.items || []).map((i) => i.id)); const els = new Set((vd?.elementen || []).map((e) => e.id));
  const items = [...(vd?.items || []), ...(d.items || []).filter((i) => !ids.has(i.id))];
  const lagen = [...(vd?.lagen || [])]; const lid = new Set(lagen.map((l) => l.id));
  for (const i of items) if (i.laag_id && !lid.has(i.laag_id)) { lid.add(i.laag_id); lagen.push({ id: i.laag_id, naam: '', zichtbaar: true, printbaar: true, volgorde: 9999 }); }
  return { plan: { ...d.plan, ...(vd?.plan || {}) }, lagen, items, elementen: [...(vd?.elementen || []), ...(d.elementen || []).filter((e) => !els.has(e.id))] };
}
const getalTekst = (n) => (n == null || n === '' ? '' : Number(n).toLocaleString('nl-BE'));

// De kaart: luchtfoto in grijs, bolletjes erop. punten = [{ c: [lng, lat], t: 'A' of '3', groot }], lijnen = [[van, naar]].
// Deelt de link ook het plan (vol), dan staat het plan erop zoals in de focusmodus: wat bij focus hoort scherp, de
// rest gedimd. De vaste aansluitingen (vast) staan er altijd allemaal op.
// Ook gebruikt door het onderdeel Constructies (leegTekst = wat er staat zonder punten).
export function Kaart({ plan, punten, lijnen = [], sleutel, onKies = null, vol = null, vast = [], focus = null, onVast = null, vastGekozen = null, leegTekst = 'Niets van dit stroompunt staat op de kaart.', naar = null }) {
  const gast = useRef(null); const k = useRef(null); const [fout, setFout] = useState(false);
  const beeld = useRef(null);
  const nu = useRef(null); nu.current = { punten, lijnen, vol, vast, focus, onKies, onVast, vastGekozen };
  useEffect(() => {
    let weg = false;
    (async () => {
      try {
        const [mod, og, stijl] = await Promise.all([import('maplibre-gl'), import('../maps/ondergronden'), import('../maps/stijl')]);
        if (weg || !gast.current) return;
        const maplibregl = mod.default?.Map ? mod.default : mod;
        og.registreerProtocollen();
        try { og.kiesFotoVl(plan.instellingen); } catch { /* standaard luchtfoto */ }
        const start = Array.isArray(plan.centrum) ? plan.centrum : [4.4, 50.9];
        const map = new maplibregl.Map({ container: gast.current, style: og.basisStijl('luchtfoto', start), center: start, zoom: 15, attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false });
        map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
        k.current = { map, maplibregl, stijl, markers: [], klaar: new Promise((ok) => map.once('load', () => {
          // Enkel de ondergrond in grijs, zodat het plan zijn kleuren houdt.
          for (const l of map.getStyle().layers || []) if (l.type === 'raster') { try { map.setPaintProperty(l.id, 'raster-saturation', -1); map.setPaintProperty(l.id, 'raster-contrast', -0.15); map.setPaintProperty(l.id, 'raster-brightness-min', 0.14); } catch { /* laag zonder die eigenschap */ } }
          const leeg = { type: 'FeatureCollection', features: [] };
          map.addSource('fm-vormen', { type: 'geojson', data: leeg }); map.addSource('fm-labels', { type: 'geojson', data: leeg });
          for (const l of stijl.kaartLagen(start[1])) map.addLayer(l);
          zorgVoorVaIconen(map); map.addSource('fm-va', { type: 'geojson', data: leeg }); for (const l of vaKaartLagen()) map.addLayer(l);
          map.addSource('ds-lijn', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
          map.addLayer({ id: 'ds-lijn', type: 'line', source: 'ds-lijn', paint: { 'line-color': NAVY, 'line-width': 1.4, 'line-dasharray': [2, 2] } });
          // Een vaste aansluiting aanklikken toont wat er beschikbaar is.
          map.on('click', (e) => { const h = map.getLayer('fm-va') ? map.queryRenderedFeatures(e.point, { layers: ['fm-va'] })[0]?.properties : null; const v = h?.id ? nu.current.vast.find((x) => x.id === h.id) : null; nu.current.onVast?.(v || null); });
          map.on('mousemove', (e) => { const h = map.getLayer('fm-va') && map.queryRenderedFeatures(e.point, { layers: ['fm-va'] }).length; map.getCanvas().style.cursor = h ? 'pointer' : ''; });
          try { og.klapBronvermeldingIn(map); } catch { /* blijft open */ }
          ok();
        })) };
        teken();
      } catch (e) { console.error('kaart stroom', e); if (!weg) setFout(true); }
    })();
    return () => { weg = true; try { k.current?.map.remove(); } catch { /* al weg */ } k.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const teken = async () => {
    const x = k.current; if (!x) return; await x.klaar; if (k.current !== x) return;
    const { punten, lijnen, vol, vast, focus, onKies, vastGekozen } = nu.current; // altijd de laatste stand, ook als de kaart later klaar is
    x.markers.forEach((m) => m.remove()); x.markers = [];
    if (vol) {
      const { vormen, labels } = x.stijl.naarGeojson(vol.items, vol.lagenMap, vol.elementenMap, { verbergElementen: vol.verberg, focus, camNamen: false });
      x.stijl.zorgVoorPatronen(x.map, vormen.features, labels.features);
      x.map.getSource('fm-vormen')?.setData(vormen); x.map.getSource('fm-labels')?.setData(labels);
    }
    x.map.getSource('fm-va')?.setData(naarGeojsonVa(vast, { gekozen: vastGekozen }));
    for (const p of punten) {
      const el = document.createElement(onKies && p.id ? 'button' : 'div'); el.className = `dl-stbol${p.groot ? ' groot' : ''}`; el.textContent = p.t;
      if (p.titel) el.title = p.titel;
      if (p.kleur) el.style.background = p.kleur;
      if (onKies && p.id) { el.type = 'button'; el.setAttribute('aria-label', p.titel || p.t); el.addEventListener('click', () => onKies(p.id)); }
      x.markers.push(new x.maplibregl.Marker({ element: el }).setLngLat(p.c).addTo(x.map));
    }
    x.map.getSource('ds-lijn')?.setData({ type: 'FeatureCollection', features: lijnen.map(([a, b]) => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [a, b] } })) });
    if (beeld.current === sleutel) return; beeld.current = sleutel;
    const cs = punten.map((p) => p.c);
    if (cs.length === 1) x.map.jumpTo({ center: cs[0], zoom: 18 });
    else if (cs.length) { const b = cs.reduce((a, c) => [Math.min(a[0], c[0]), Math.min(a[1], c[1]), Math.max(a[2], c[0]), Math.max(a[3], c[1])], [Infinity, Infinity, -Infinity, -Infinity]); x.map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: 60, maxZoom: 19, duration: 0 }); }
  };
  useEffect(() => { teken(); }, [sleutel, vol, focus, vastGekozen, vast, naar ? punten : null]); // eslint-disable-line react-hooks/exhaustive-deps
  // naar = [lng, lat]: inzoomen op dat punt (bv. de gekozen constructie in de lijst).
  useEffect(() => { const x = k.current; if (!x || !naar) return; x.klaar.then(() => { if (k.current === x) x.map.flyTo({ center: naar, zoom: Math.max(x.map.getZoom(), 19), duration: 600 }); }); }, [naar?.[0], naar?.[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="dl-stkaart" ref={gast}>{fout && <span className="stand">De kaart kon niet laden.</span>}{!fout && !punten.length && <span className="stand">{leegTekst}</span>}</div>;
}

export default function DeelStroom({ token, deel, wie = '', laadPlan = null, onKaart = null }) {
  const [d, setD] = useState(undefined);
  const [open, setOpen] = useState(null);
  const [zicht, setZicht] = useState('punten'); // punten | algemeen
  const [bezig, setBezig] = useState(null); // de export: { tekst, tel, deel (0 tot 1) }
  const [bewaard, setBewaard] = useState(''); // bewaren bij de link loopt los van de download: '' | bezig | klaar | mislukt
  const stand0 = useRef(null); // de stand van de gegevens toen dit blad geladen werd
  const [vd, setVd] = useState(null); // het hele plan, als de link dat ook deelt
  const [vaOpen, setVaOpen] = useState(null); // de vaste aansluiting die op de kaart aangeklikt is
  useEffect(() => { let weg = false; if (laadPlan) laadPlan().then((x) => { if (!weg) setVd(x || null); }, () => {}); return () => { weg = true; }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const samen = useMemo(() => (d ? voegSamen(d, vd) : null), [d, vd]);
  const vol = useMemo(() => (samen ? { items: samen.items.filter((i) => !i.velden?.binnen && !i.vast && i.geometrie), lagenMap: new Map(samen.lagen.map((l) => [l.id, l])), elementenMap: new Map(metTekeningen(samen.elementen).map((e) => [e.id, e])), verberg: samen.plan.instellingen?.verborgen_elementen } : null), [samen]);
  const vast = useMemo(() => (d?.vast_kaart || d?.vast || []).filter(isStroomVa), [d]); // op de kaart: alle vaste aansluitingen in de buurt
  useEffect(() => {
    stand0.current = null;
    sb().schema('maps').rpc('deel_link_stroom_pdf', { p_token: token, p_deel: deel }).then(({ data }) => { stand0.current = data?.stand || null; }, () => {});
    sb().schema('maps').rpc('deel_link_stroom', { p_token: token, p_deel: deel }).then(({ data }) => setD(data || null), () => setD(null));
  }, [token, deel]);
  const ov = useMemo(() => (d ? stroomOverzicht({ plan: d.plan, items: d.items || [], elementenMap: new Map((d.elementen || []).map((e) => [e.id, e])), vast: (d.vast || []).filter(isStroomVa), stroompunten: d.stroompunten || [], leveranciers: d.leveranciers || [], taken: d.taken || [], taakDagen: d.taak_dagen || [] }) : null), [d]);
  // Voor wie de link is: een lijst van partijen; leeg = iedereen.
  const partijen = useMemo(() => (Array.isArray(d?.partijen) && d.partijen.length ? d.partijen : d?.partij ? [d.partij] : []), [d]);
  const punten = useMemo(() => (ov ? ov.volledig().map((p) => voorPartij(p, partijen)).filter(Boolean) : []), [ov, partijen]);
  // Focus: alles van het open stroompunt (met de doorgeluste units), of van alle stroompunten samen.
  const focus = useMemo(() => {
    if (!ov) return null;
    const groep = new Map(ov.kaartV.map((v) => [v.id, v.groepIds || [v.id]]));
    const s = new Set();
    for (const x of open ? punten.filter((y) => y.id === open) : punten) for (const id of x.itemIds) { s.add(id); for (const g of groep.get(id) || []) s.add(g); }
    return s;
  }, [ov, punten, open]);
  // Binnenlocatie: het binnenplan van het gebouw, als de link het plan deelt. Op een breed scherm staat het rechts
  // naast het blad (het binnenscherm legt zichzelf over de pagina, de opmaak schuift het naar rechts); op een gsm
  // open je het met een knop.
  const binnenplan = useMemo(() => {
    const po = open ? punten.find((x) => x.id === open) : null; if (!po?.binnen || !ov) return null;
    const host = ov.gebouwVan(ov.punten.find((x) => x.id === po.id) || {});
    return host && vd?.items?.some((i) => i.id === host) && vd.items.some((i) => i.velden?.binnen?.host === host) ? host : null;
  }, [open, punten, ov, vd]);
  const [smal, setSmal] = useState(false); const [binnenVol, setBinnenVol] = useState(false);
  useEffect(() => { const m = window.matchMedia('(max-width: 760px)'); const f = () => setSmal(m.matches); f(); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, []);
  useEffect(() => { setBinnenVol(false); }, [open]);
  const ingebed = !!binnenplan && !smal;
  useEffect(() => { if (!ingebed) return undefined; document.body.dataset.stbinnen = '1'; return () => { delete document.body.dataset.stbinnen; }; }, [ingebed]);
  if (d === undefined) return <div className="dl-st"><div className="dl-stlinks"><SkeletRijen rijen={6} kolommen={[34, "1fr", 110]} /></div></div>;
  if (!d) return <div className="dl-st"><div className="dl-stlinks"><p className="dl-stleeg">Dit onderdeel is niet beschikbaar.</p></div></div>;

  const plan = d.plan; const sn = plan.instellingen?.stroomnoden || {}; const versie = sn.versie?.nr ? sn.versie : null;
  const p = open ? punten.find((x) => x.id === open) || null : null;
  const buiten = punten.filter((x) => !x.binnen); const binnen = punten.filter((x) => x.binnen);
  const algemeen = partijen.length ? [] : (sn.materiaal || []).filter((m) => m.naam);
  const permanentie = partijen.length ? [] : ov.periodesVan(sn.permanentie);

  // De PDF: dezelfde als "Stroomnoden voor de leverancier" in de fiche. Maakt de eigenaar van de link ze hier (ingelogd),
  // dan blijft ze bij de link bewaard: wie de link daarna opent, downloadt ze meteen, zolang er niets gewijzigd is.
  const pdf = async () => {
    if (bezig) return;
    const naam = metStempel(`stroomnoden ${plan.naam}${versie ? ` v${versie.nr}` : ''}.pdf`.replace(/[\\/:*?"<>|]/g, ''));
    setBezig({ tekst: 'Nakijken of er al een PDF klaarstaat', tel: '', deel: 0.02 });
    try {
      const nu = (await sb().schema('maps').rpc('deel_link_stroom_pdf', { p_token: token, p_deel: deel })).data || null;
      // Enkel een PDF van de nieuwe soort (stroom2-): de oudere zijn ongecomprimeerd bewaard en wegen vier keer zoveel.
      if (nu?.pdf?.pad && String(nu.pdf.pad).includes('/stroom2-') && nu.pdf.stand && nu.pdf.stand === nu.stand) {
        const a = document.createElement('a'); a.href = publiekeUrl(nu.pdf.pad); a.download = naam; a.target = '_blank'; a.rel = 'noreferrer'; document.body.appendChild(a); a.click(); a.remove();
        setBezig(null); return;
      }
      setBezig({ tekst: 'Plan laden', tel: '', deel: 0.05 });
      const [{ stroomnodenPdf }, volPlan] = await Promise.all([import('./stroomnodenPdf'), laadPlan ? laadPlan() : Promise.resolve(null)]);
      const w = wedstrijd(plan);
      const kop = [
        ['Event', [d.event, plan.naam].filter(Boolean).join(' · ')], ['Locatie', plan.locatie || ''],
        ['Wedstrijd', w ? (w.lengte > 1 ? `${datumTekst(w.van)} tot ${datumTekst(w.tot, true)}` : datumTekst(w.van, true)) : ''],
        ['Voor', partijen.length ? partijen.map((x) => partijNaam(d.leveranciers, x)).join(', ') : wie],
        ['Permanentie', permanentie.join('\n')],
      ].filter(([, v]) => v);
      const gegevens = {
        sub: [`${punten.length} ${punten.length === 1 ? 'stroompunt' : 'stroompunten'}`, versie ? `versie ${versie.nr}` : ''].filter(Boolean).join(' · '),
        kop, kaart: true, geschrapt: [], punten: punten.map((x) => ({ ...x, tag: '' })),
        materiaal: algemeen.map((m) => ({ ...m, aantal: getalTekst(m.aantal) })),
      };
      const bron = voegSamen(d, volPlan);
      const { doc } = await stroomnodenPdf({ plan: bron.plan, lagen: bron.lagen, items: bron.items.filter((i) => !i.vast), elementenMap: new Map(bron.elementen.map((e) => [e.id, e])), gegevens,
        voortgang: (t, n, totaal, wat) => setBezig({ tekst: wat || t, tel: totaal ? `${n} van ${totaal}` : '', deel: totaal ? 0.08 + 0.86 * ((n - 1) / totaal) : 0.5 }) });
      setBezig({ tekst: 'Downloaden', tel: '', deel: 0.97 });
      // Eén keer uitvoeren en dat ene bestand zowel downloaden als bewaren: een tweede uitvoer van hetzelfde
      // document komt bij jsPDF ongecomprimeerd buiten (de beelden halen de compressie uit de gedeelde instelling).
      const bestand = doc.output('blob');
      {
        const adres = URL.createObjectURL(bestand);
        const a = document.createElement('a'); a.href = adres; a.download = naam; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(adres), 60000);
      }
      // Bewaren bij de link: enkel voor wie ingelogd is en de link mag beheren, en enkel als de gegevens op dit blad
      // nog de laatste zijn. Dat loopt op de achtergrond: de download is er al, het doorsturen kan even duren.
      const stand = nu?.stand;
      (async () => {
        try {
          const sessie = (await sb().auth.getSession()).data?.session;
          if (!sessie || !stand0.current || stand !== stand0.current) return;
          const { data: link } = await maps().from('deel_links').select('id, organisatie_id, opties').eq('token', token).maybeSingle();
          if (!link?.id || !Array.isArray(link.opties?.onderdelen)) return;
          setBewaard('bezig');
          const pad = `${link.organisatie_id}/ontvangers/${link.id}/stroom2-${deel}-${Date.now()}.pdf`;
          const up = await sb().storage.from(BUCKET).upload(pad, bestand, { contentType: 'application/pdf', cacheControl: '31536000' });
          if (up.error) { setBewaard('mislukt'); return; }
          // De link opnieuw lezen: het doorsturen kan lang duren en intussen kan hij gewijzigd zijn.
          const { data: vers } = await maps().from('deel_links').select('opties').eq('id', link.id).maybeSingle();
          const opties = vers?.opties || link.opties;
          const upd = await maps().from('deel_links').update({ opties: { ...opties, onderdelen: (opties.onderdelen || []).map((o) => (o.id === deel ? { ...o, pdf: { pad, stand, op: new Date().toISOString() } } : o)) } }).eq('id', link.id);
          setBewaard(upd.error ? 'mislukt' : 'klaar');
        } catch (e) { console.error('pdf stroom bewaren', e); setBewaard('mislukt'); }
      })();
    } catch (e) { console.error('pdf stroom', e); }
    setBezig(null);
  };

  const kaartPunten = p
    ? [p.pos && { c: p.pos, t: p.code || '•', groot: true, titel: p.naam }, p.netPos && { c: p.netPos, t: 'Net', groot: true, titel: 'Vaste aansluiting erbij' }, ...p.verbruikers.filter((v) => v.pos).map((v) => ({ c: v.pos, t: String(v.nr), titel: v.naam.split('\n')[0] }))].filter(Boolean)
    : punten.filter((x) => x.pos).map((x) => ({ c: x.pos, t: x.code || '•', groot: true, id: x.id, titel: x.naam }));
  const kaartLijnen = p && p.pos ? [...p.verbruikers.filter((v) => v.pos).map((v) => [p.pos, v.pos]), ...(p.netPos ? [[p.pos, p.netPos]] : [])] : [];

  // Een partij die enkel vaste aansluitingen moet voorzien (bv. de stad) krijgt ze als tabel: welke kast, waar,
  // wat er gevraagd wordt, wanneer en waarvoor.
  const kasten = partijen.length > 0 && punten.length > 0 && punten.every((x) => x.vast);
  const KAST_KOL = '34px minmax(0, 1.3fr) minmax(0, 1fr) 76px minmax(0, 1.25fr) minmax(0, 1.2fr)';
  const kastRij = (x) => (
    <button key={x.id} type="button" className="vb kast" style={{ gridTemplateColumns: KAST_KOL }} onClick={() => setOpen(x.id)}>
      <b className="nr">{x.code}</b><b className="mat">{x.naam}</b><span>{x.adres || '–'}</span><span className="u">{x.gevraagd || '–'}</span>
      <span className="u">{x.draaitijd ? (x.draaitijd.split('\n').length > 1 ? `${x.draaitijd.split('\n')[0]} · ${x.draaitijd.split('\n').length} periodes` : x.draaitijd) : '–'}</span>
      <span>{x.verbruikers.map((v) => v.naam.split('\n')[0]).join(', ') || '–'}</span>
    </button>
  );
  const rij = (x) => (
    <button key={x.id} type="button" className="dl-strij" onClick={() => setOpen(x.id)}>
      <b className="code">{x.code}</b>
      <span className="midden"><b>{x.naam}</b>{x.sub && <span>{x.sub}</span>}<span>{x.oplossing}</span>{x.draaitijd && <span className="u">{x.draaitijd.split('\n').length > 1 ? `${x.draaitijd.split('\n')[0]} · ${x.draaitijd.split('\n').length} periodes` : x.draaitijd}</span>}</span>
      <span className="aantal u">{x.verbruikers.length} {x.verbruikers.length === 1 ? 'verbruiker' : 'verbruikers'}</span>
    </button>
  );
  const matWaar = p ? p.materiaal.some((m) => m.waar) : false; const matFn = p ? p.materiaal.some((m) => m.functie) : false;
  const matKol = `60px minmax(0, 1.4fr)${matWaar ? ' minmax(0, 1fr)' : ''}${matFn ? ' minmax(0, 1fr)' : ''}`;
  const metWie = p ? p.verbruikers.some((v) => v.wie) : false; const metUren = p ? p.verbruikers.some((v) => v.uren) : false;
  const kol = `26px minmax(0, 1fr) 104px${metWie ? ' 120px' : ''} 40px${metUren ? ' 170px' : ''}`;

  return (
    <div className={`dl-st${p ? ' open' : ''}${kasten && !p ? ' kasten' : ''}`}>
      <div className="dl-stlinks">
        {!p && <>
          <div className="dl-stkop">
            <div className="titel"><h1>{kasten ? 'Vaste aansluitingen' : 'Stroom'}</h1><span>{kasten ? `${punten.length} ${punten.length === 1 ? 'kast' : 'kasten'} te voorzien` : `${punten.length} ${punten.length === 1 ? 'stroompunt' : 'stroompunten'}`}{versie ? ` · versie ${versie.nr} van ${new Date(versie.op).toLocaleDateString('nl-BE', { day: 'numeric', month: 'short' })}` : ''}</span></div>
            <div className="knoppen">
              <div className="dl-stseg">{[['punten', 'Stroompunten'], (algemeen.length > 0 || permanentie.length > 0) && ['algemeen', 'Algemeen']].filter(Boolean).map(([k, n]) => <button key={k} type="button" className={zicht === k ? 'aan' : ''} aria-pressed={zicht === k} onClick={() => setZicht(k)}>{n}</button>)}</div>
              <span style={{ flex: 1 }} />
              <button type="button" className="dl-stknop" disabled={!!bezig || !punten.length} onClick={pdf}>PDF</button>
            </div>
            {!bezig && bewaard && <div className="dl-stbewaar" role="status" aria-live="polite">{bewaard === 'bezig' ? 'PDF wordt bij de link bewaard' : bewaard === 'klaar' ? 'PDF bewaard bij de link' : 'PDF niet bij de link bewaard'}</div>}
            {bezig && <div className="dl-stlaad" role="status" aria-live="polite">
              <div className="regel"><b>PDF maken</b><span className="wat">{bezig.tekst}</span><span className="u">{bezig.tel}</span></div>
              <div className="balk"><i style={{ width: `${Math.round(Math.max(0.02, Math.min(1, bezig.deel)) * 100)}%` }} /></div>
            </div>}
          </div>
          {zicht === 'punten' && <>
            {!punten.length && <p className="dl-stleeg">Er zijn nog geen stroompunten.</p>}
            {kasten ? <div className="dl-stblok kasten"><div className="tabel"><div className="vb kop" style={{ gridTemplateColumns: KAST_KOL }}><span>Nr</span><span>Kast</span><span>Adres</span><span>Gevraagd</span><span>Wanneer</span><span>Voor</span></div>{punten.map(kastRij)}</div></div> : <>
              {buiten.length > 0 && <div className="dl-stgroep">Buiten</div>}
              {buiten.map(rij)}
              {binnen.length > 0 && <div className="dl-stgroep">Binnenlocaties</div>}
              {binnen.map(rij)}
            </>}
          </>}
          {zicht === 'algemeen' && <div className="dl-stblad">
            {permanentie.length > 0 && <section className="dl-stblok"><h3>Permanentie</h3>{permanentie.map((t) => <div key={t} className="feit"><span className="u" style={{ gridColumn: '1 / -1' }}>{t}</span></div>)}</section>}
            {algemeen.length > 0 && <section className="dl-stblok"><h3>Algemeen materiaal</h3>{algemeen.map((m) => <div key={m.id || m.naam} className="feit"><span className="u">{getalTekst(m.aantal)}</span><span>{m.naam}{m.waarvoor ? ` · ${m.waarvoor}` : ''}</span></div>)}</section>}
          </div>}
        </>}
        {p && <div className="dl-stblad">
          <div className="dl-stterug"><button type="button" onClick={() => setOpen(null)}><Icoon naam="chevronlinks" maat={14} /> Alle stroompunten</button>{binnenplan && smal ? <button type="button" onClick={() => setBinnenVol(true)}>Binnenplan</button> : onKaart && p.itemIds.length > 0 && <button type="button" onClick={() => onKaart(p.itemIds)}>Toon op het plan</button>}</div>
          <div className="dl-stnaam"><b>{p.code}</b><h1>{p.naam}</h1>{p.sub && <span>{p.sub}</span>}</div>
          <section className="dl-stblok">
            <h3>Wat er moet staan</h3>
            {p.rijen.map(([l, v]) => <div key={l} className="feit"><span>{l}</span><span className="waarde">{v}</span></div>)}
            {!p.rijen.length && <div className="feit"><span>–</span></div>}
          </section>
          {p.verbruikers.length > 0 && <section className="dl-stblok">
            <h3>Verbruikers<small>{p.verbruikers.length} op dit stroompunt</small></h3>
            <div className="tabel"><div className="vb kop" style={{ gridTemplateColumns: kol }}><span>Nr</span><span>Verbruiker</span><span>Aansluiting</span>{metWie && <span>Sluit aan</span>}<span className="r">kW</span>{metUren && <span>Uren</span>}</div>
              {p.verbruikers.map((v) => { const [naam, ...rest] = v.naam.split('\n'); return (
                <div key={v.nr} className="vb" style={{ gridTemplateColumns: kol }}>
                  <b className="nr u">{v.nr}</b><span className="nm"><b>{naam}</b>{rest.length > 0 && <span>{rest.join(' ')}</span>}</span><span className="u">{v.aansluiting || '–'}</span>{metWie && <span>{v.wie || '–'}</span>}<span className="r u">{v.kw || '–'}</span>{metUren && <span className="u klein">{v.uren || 'Volgt het stroompunt'}</span>}
                </div>
              ); })}
            </div>
          </section>}
          {p.materiaal.length > 0 && <section className="dl-stblok"><h3>Materiaal</h3>
            <div className="tabel"><div className="vb kop" style={{ gridTemplateColumns: matKol }}><span className="r">Aantal</span><span>Materiaal</span>{matWaar && <span>Locatie</span>}{matFn && <span>Functie</span>}</div>
              {p.materiaal.map((m) => <div key={m.naam} className="vb" style={{ gridTemplateColumns: matKol }}><span className="r u">{m.aantal}</span><b className="mat">{m.kaal || m.naam}</b>{matWaar && <span>{m.waar || '–'}</span>}{matFn && <span>{m.functie || '–'}</span>}</div>)}
            </div>
          </section>}
        </div>}
      </div>
      <div className="dl-strechts">
        {binnenplan && (ingebed || binnenVol) ? <DeelBinnen key={binnenplan} data={vd} elementenMap={vol.elementenMap} taal="nl" hostId={binnenplan} onSluit={ingebed ? null : () => setBinnenVol(false)} />
          : (!p || !p.binnen || kaartPunten.length > 0) && <Kaart plan={plan} punten={kaartPunten} lijnen={kaartLijnen} vol={vol} vast={vast} focus={focus} onVast={setVaOpen} vastGekozen={vaOpen?.id || null} sleutel={`${open || ''}|${punten.length}|${zicht}`} onKies={p ? null : (id) => setOpen(id)} />}
        {vaOpen && !(binnenplan && (ingebed || binnenVol)) && (() => {
          // Wat er aan deze vaste aansluiting beschikbaar is, en het stroompunt van deze link dat ze gebruikt.
          const feiten = vastFeiten(vaOpen).filter(([l]) => l !== 'Opmerking uit het register');
          const ruw = ov.punten.find((x) => x.soort === 'vast' && x.vast_id === vaOpen.id); const punt = ruw ? punten.find((x) => x.id === ruw.id) : null;
          return (
            <aside className="dl-stva" aria-label={vaOpen.naam}>
              <div className="kop"><b>{vaOpen.naam}</b><button type="button" aria-label="Sluiten" onClick={() => setVaOpen(null)}><Icoon naam="sluit" maat={14} /></button></div>
              <div className="feit"><span>Soort</span><span>{SOORT_NAAM[vaOpen.soort] || 'Vaste aansluiting'}</span></div>
              {feiten.map(([l, v]) => <div key={l} className="feit"><span>{l}</span><span>{v}</span></div>)}
              {!feiten.some(([l]) => l === 'Beschikbaar') && <div className="feit"><span>Beschikbaar</span><span>Nog niet ingevuld</span></div>}
              {punt && punt.id !== open && <button type="button" className="dl-stknop" onClick={() => { setOpen(punt.id); setVaOpen(null); }}>Stroompunt {punt.code} · {punt.naam}</button>}
            </aside>
          );
        })()}
      </div>
    </div>
  );
}
