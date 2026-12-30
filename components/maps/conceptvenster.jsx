'use client';

// Concepten bewaren en openen: een concept is een doek in de bibliotheek (tekenwijze 'doek') met
// eigenschappen.concept (de tekening), concept_status en een voorbeeldbeeld in eigenschappen.beeld.
import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { maps, sb, BUCKET, foutTekst } from './db';
import { getOrganisatie } from './merk';
import { beeldVerouderd, conceptBeeld, afmetingTekst, maatUit, leegConcept, standaardKleuren } from './conceptdoek';

const Ontwerper = dynamic(() => import('./ConceptOntwerper'), { ssr: false });
const pad = (ext) => `ontwerpen/${getOrganisatie()?.slug || 'organisatie'}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
export const isConcept = (d) => !!d?.eigenschappen?.concept;

// Kleuren van het event (events.huisstijl.kleuren), met de eventkleur als start.
const _stijl = new Map();
export function useHuisstijl(eventId) {
  const [s, setS] = useState(() => (eventId ? _stijl.get(eventId) ?? null : null));
  useEffect(() => {
    if (!eventId) { setS(null); return undefined; }
    if (_stijl.has(eventId)) { setS(_stijl.get(eventId)); return undefined; }
    let weg = false;
    maps().from('events').select('id, kleur, huisstijl').eq('id', eventId).maybeSingle().then(({ data }) => { const v = data || null; _stijl.set(eventId, v); if (!weg) setS(v); }, () => {});
    return () => { weg = true; };
  }, [eventId]);
  const bewaarKleuren = async (kleuren) => {
    if (!eventId) return;
    const nieuw = { ...(s?.huisstijl || {}), kleuren };
    const v = { ...(s || { id: eventId }), huisstijl: nieuw }; _stijl.set(eventId, v); setS(v);
    await maps().from('events').update({ huisstijl: nieuw }).eq('id', eventId);
  };
  return { kleuren: standaardKleuren(s, s?.huisstijl), bewaarKleuren };
}

// Bewaren: beeld maken en opladen, dan de bibliotheekrij maken of bijwerken. Geeft de rij.
export async function bewaarConcept({ d = null, concept, naam, status = 'concept', drager = 'hek', eventId = null }) {
  const blob = await conceptBeeld(concept);
  const beeld = pad('jpg');
  const up = await sb().storage.from(BUCKET).upload(beeld, blob, { contentType: 'image/jpeg' }); if (up.error) throw up.error;
  const eig = { ...(d?.eigenschappen || {}), kleur: concept.achtergrond, afmeting: afmetingTekst(concept.W, concept.H), concept, concept_status: status, beeld, ...(drager && drager !== 'hek' ? { drager } : {}) };
  // Een definitief drukbestand dat al opgeladen is, blijft het beeld.
  if (d?.eigenschappen?.concept_status === 'definitief' && d?.eigenschappen?.bestand && d?.eigenschappen?.beeld) eig.beeld = d.eigenschappen.beeld;
  let r;
  if (d?.id) r = await maps().from('bibliotheek').update({ naam: naam || d.naam, eigenschappen: eig }).eq('id', d.id).select().single();
  else r = await maps().from('bibliotheek').insert({ naam: naam || 'Concept', categorie: drager === 'vlag' ? 'Vlaggen' : 'Doeken en drukwerk', tekenwijze: 'doek', stijl: {}, actief: true, plan_id: null, event_id: eventId, eigenschappen: eig }).select().single();
  if (r.error) throw r.error;
  window.dispatchEvent(new CustomEvent('fm-ontwerp-nieuw', { detail: r.data }));
  try { new BroadcastChannel('fm-bibliotheek').postMessage({ t: Date.now() }); } catch {}
  return r.data;
}

// Is de tekening gewijzigd buiten de ontwerper om (bv. namen gelijkgetrokken), dan toont het voorbeeldbeeld nog de oude
// tekst op de kaart en in 3D. Die beelden maken we opnieuw zodra iemand met schrijfrecht het plan opent.
const _bezig = new Set();
export async function vernieuwBeelden(doeken) {
  const oud = (doeken || []).filter((d) => beeldVerouderd(d) && !_bezig.has(d.id)); oud.forEach((d) => _bezig.add(d.id)); let n = 0;
  for (const d of oud) {
    try {
      // Altijd de laatste versie, en enkel bewaren als niemand het doek intussen wijzigde.
      const v = await maps().from('bibliotheek').select('*').eq('id', d.id).maybeSingle(); if (v.error || !beeldVerouderd(v.data)) continue;
      const blob = await conceptBeeld(v.data.eigenschappen.concept); const beeld = pad('jpg');
      const up = await sb().storage.from(BUCKET).upload(beeld, blob, { contentType: 'image/jpeg' }); if (up.error) continue;
      const r = await maps().from('bibliotheek').update({ eigenschappen: { ...v.data.eigenschappen, beeld } }).eq('id', d.id).eq('updated_at', v.data.updated_at).select().maybeSingle();
      if (r.error || !r.data) { sb().storage.from(BUCKET).remove([beeld]).catch(() => {}); continue; }
      n += 1; window.dispatchEvent(new CustomEvent('fm-ontwerp-nieuw', { detail: r.data }));
    } catch { /* lukt het niet, dan blijft het oude beeld staan */ }
  }
  return n;
}

// Een kopie van een concept als nieuw doek (zelfde event of organisatie), status terug op concept.
export async function kopieConcept(d, { concept = null, naam = null } = {}) {
  // Een concept: kopie terug op concept, zonder drukbestand. Een gewoon doek: alles mee (zelfde beeld en bestand).
  const eig = { ...(d.eigenschappen || {}) }; if (isConcept(d)) { eig.concept_status = 'concept'; delete eig.bestand; delete eig.bestandsnaam; }
  if (concept) eig.concept = concept;
  const r = await maps().from('bibliotheek').insert({ naam: naam || `${d.naam} (kopie)`, categorie: d.categorie || 'Doeken en drukwerk', tekenwijze: 'doek', stijl: d.stijl || {}, actief: true, plan_id: d.plan_id || null, event_id: d.event_id || null, eigenschappen: eig }).select().single();
  if (r.error) throw r.error;
  window.dispatchEvent(new CustomEvent('fm-ontwerp-nieuw', { detail: r.data }));
  try { new BroadcastChannel('fm-bibliotheek').postMessage({ t: Date.now() }); } catch {}
  return r.data;
}

// Een doek weghalen uit de lijsten (niet hard gewist: actief = false, terug te zetten in de bibliotheek).
export async function verwijderDoek(d) {
  const r = await maps().from('bibliotheek').update({ actief: false }).eq('id', d.id).select('id');
  if (r.error) throw r.error; if (!r.data?.length) throw new Error('Geen rechten om dit doek te verwijderen.');
  window.dispatchEvent(new CustomEvent('fm-ontwerp-weg', { detail: { id: d.id } }));
  try { new BroadcastChannel('fm-bibliotheek').postMessage({ t: Date.now() }); } catch {}
}

// De ontwerper openen voor een nieuw of bestaand concept en bewaren.
export function ConceptVenster({ d = null, afmeting = null, naam = '', drager = 'hek', eventId = null, onKlaar, onSluit }) {
  // afmeting = de maat van het doek waar je vandaan komt (bouwer): een nieuw concept start erop, een bestaand kan ze overnemen.
  const ev = eventId || d?.event_id || null;
  const { kleuren, bewaarKleuren } = useHuisstijl(ev);
  const [bezig, setBezig] = useState(''); const [fout, setFout] = useState('');
  const rij = useRef(d); // de laatste versie van de bibliotheekrij (automatisch bewaren werkt ze bij)
  const klad = `fm-concept-klad:${d?.id || `nieuw:${drager}:${afmeting || ''}`}`;
  // Een kladversie in de browser die nieuwer is dan wat bewaard is (bv. na een crash): vragen of ze terug moet.
  const [begin] = useState(() => {
    let k = null; try { k = JSON.parse(localStorage.getItem(klad) || 'null'); } catch {}
    const bewaardOp = d?.updated_at ? Date.parse(d.updated_at) : 0;
    if (k?.concept && k.t > bewaardOp + 1000 && window.confirm(`Er is een niet-bewaarde versie van dit concept van ${new Date(k.t).toLocaleString('nl-BE', { dateStyle: 'short', timeStyle: 'short' })}. Terugzetten?`)) return k;
    try { localStorage.removeItem(klad); } catch {}
    return null;
  });
  const start = begin?.concept || d?.eigenschappen?.concept || (() => { const m = maatUit(afmeting || d?.eigenschappen?.afmeting); return leegConcept(m.W, m.H, kleuren.filter((k) => k !== '#FFFFFF')); })();
  const bewaar = async ({ concept, naam: n, status }) => {
    setFout(''); setBezig('Bewaren…');
    try { const r = await bewaarConcept({ d: rij.current, concept, naam: n, status, drager: rij.current ? (rij.current.eigenschappen?.drager || 'hek') : drager, eventId: ev }); try { localStorage.removeItem(klad); } catch {} setBezig(''); onKlaar?.(r); }
    catch (e) { setFout(foutTekst(e)); setBezig(''); }
  };
  // Automatisch bewaren van een bestaand concept: enkel de tekening, naam en status (het voorbeeldbeeld bij het sluiten).
  const autoBewaar = async ({ concept, naam: n, status }) => {
    const cur = rij.current; if (!cur?.id) return;
    const { data, error } = await maps().from('bibliotheek').update({ naam: n || cur.naam, eigenschappen: { ...(cur.eigenschappen || {}), concept, concept_status: status, afmeting: afmetingTekst(concept.W, concept.H) } }).eq('id', cur.id).select().single();
    if (error) throw error; rij.current = data;
  };
  // In de ontwerper: wat je nu ziet als kopie bewaren en verder werken in de kopie (het origineel blijft zoals het bewaard was).
  const kopie = async ({ concept, naam: n }) => {
    const cur = rij.current; if (!cur?.id) return null;
    const nieuw = await bewaarConcept({ d: null, concept, naam: `${n || cur.naam} (kopie)`, status: 'concept', drager: cur.eigenschappen?.drager || 'hek', eventId: cur.event_id || null });
    rij.current = nieuw; return nieuw.naam;
  };
  return <Ontwerper onKopie={d ? kopie : null} startGewijzigd={!!begin} onAutoBewaar={d ? autoBewaar : null} kladSleutel={klad} naam={begin?.naam ?? d?.naam ?? naam} status={begin?.status || d?.eigenschappen?.concept_status || 'concept'} doelMaat={afmeting ? maatUit(afmeting, null) : null} titel={d ? 'Concept bewerken' : 'Nieuw concept'} concept={start} kleuren={kleuren} onKleuren={ev ? bewaarKleuren : null} onBewaar={bewaar} onSluit={onSluit} bezig={bezig} fout={fout} />;
}

// Knop "Concept bewerken" bij een doek met een concept.
export function ConceptBewerkKnop({ d, schrijven = true, klein = true, tekst = 'Concept bewerken', afmeting = null, onKlaar = null, metKopie = false, knopStijl = null, label = null }) {
  const [open, setOpen] = useState(null); // het doek dat open staat (het concept zelf of een kopie)
  const [bezig, setBezig] = useState(false);
  if (!isConcept(d) || !schrijven) return null;
  const maakKopie = async (e) => { e.stopPropagation(); setBezig(true); try { setOpen(await kopieConcept(d)); } catch (x) { window.alert(foutTekst(x)); } setBezig(false); };
  return (
    <>
      <button type="button" className={`fm-knop${klein ? ' klein' : ''}`} style={knopStijl || undefined} aria-label={label || undefined} title={label || undefined} onClick={(e) => { e.stopPropagation(); setOpen(d); }}>{tekst}</button>
      {metKopie && <button type="button" className={`fm-knop${klein ? ' klein' : ''}`} style={knopStijl || undefined} disabled={bezig} title="Een kopie als nieuw doek, om aan te passen" onClick={maakKopie}>{bezig ? 'Kopiëren…' : 'Dupliceren'}</button>}
      {open && <ConceptVenster d={open} afmeting={afmeting} onSluit={() => setOpen(null)} onKlaar={(r) => { setOpen(null); onKlaar?.(r); }} />}
    </>
  );
}
