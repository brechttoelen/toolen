'use client';

// Concepten bewaren en openen: een concept is een doek in de bibliotheek (tekenwijze 'doek') met
// eigenschappen.concept (de tekening), concept_status en een voorbeeldbeeld in eigenschappen.beeld.
import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { maps, sb, BUCKET, foutTekst } from './db';
import { getOrganisatie } from './merk';
import { conceptBeeld, afmetingTekst, maatUit, leegConcept, standaardKleuren } from './conceptdoek';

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

// De ontwerper openen voor een nieuw of bestaand concept en bewaren.
export function ConceptVenster({ d = null, afmeting = null, naam = '', drager = 'hek', eventId = null, onKlaar, onSluit }) {
  // afmeting = de maat van het doek waar je vandaan komt (bouwer): een nieuw concept start erop, een bestaand kan ze overnemen.
  const ev = eventId || d?.event_id || null;
  const { kleuren, bewaarKleuren } = useHuisstijl(ev);
  const [bezig, setBezig] = useState(''); const [fout, setFout] = useState('');
  const start = d?.eigenschappen?.concept || (() => { const m = maatUit(afmeting || d?.eigenschappen?.afmeting); return leegConcept(m.W, m.H, kleuren.filter((k) => k !== '#FFFFFF')); })();
  const bewaar = async ({ concept, naam: n, status }) => {
    setFout(''); setBezig('Bewaren…');
    try { const r = await bewaarConcept({ d, concept, naam: n, status, drager: d ? (d.eigenschappen?.drager || 'hek') : drager, eventId: ev }); setBezig(''); onKlaar?.(r); }
    catch (e) { setFout(foutTekst(e)); setBezig(''); }
  };
  return <Ontwerper doelMaat={afmeting ? maatUit(afmeting, null) : null} titel={d ? 'Concept bewerken' : 'Nieuw concept'} concept={start} naam={d?.naam || naam} status={d?.eigenschappen?.concept_status || 'concept'} kleuren={kleuren} onKleuren={ev ? bewaarKleuren : null} onBewaar={bewaar} onSluit={onSluit} bezig={bezig} fout={fout} />;
}

// Knop "Concept bewerken" bij een doek met een concept.
export function ConceptBewerkKnop({ d, schrijven = true, klein = true, tekst = 'Concept bewerken', afmeting = null, onKlaar = null }) {
  const [open, setOpen] = useState(false);
  if (!isConcept(d) || !schrijven) return null;
  return (
    <>
      <button type="button" className={`fm-knop${klein ? ' klein' : ''}`} onClick={(e) => { e.stopPropagation(); setOpen(true); }}>{tekst}</button>
      {open && <ConceptVenster d={d} afmeting={afmeting} onSluit={() => setOpen(false)} onKlaar={(r) => { setOpen(false); onKlaar?.(r); }} />}
    </>
  );
}
