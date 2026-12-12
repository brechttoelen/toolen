'use client';

// Plannen van de stellingbouwer (Gigant…) bij een stelling: de 3D in de bouwer is een visuele voorstelling,
// deze plannen (PDF, DWG, beeld) zijn de echte. Bewaard in de bucket en in de tabel bestanden (soort 'stellingplan').
import Info from './info';
import { Icoon } from './iconen';
import { useEffect, useRef, useState } from 'react';
import { sb, maps, BUCKET, publiekeUrl, foutTekst } from './db';
import { bevestig } from './dialoog';

export async function laadPlannen(itemId, soort = 'stellingplan') {
  if (!itemId) return [];
  const { data } = await maps().from('bestanden').select('*').eq('item_id', itemId).eq('soort', soort).order('created_at');
  return data || [];
}

async function bewaarPlan(planId, itemId, bestand, soort = 'stellingplan') {
  const id = crypto.randomUUID?.() || Math.random().toString(36).slice(2);
  const ext = (bestand.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '');
  const pad = `${planId}/${soort}nen/${itemId}/${id}.${ext}`;
  const r = await sb().storage.from(BUCKET).upload(pad, bestand, { contentType: bestand.type || 'application/octet-stream', cacheControl: '31536000' });
  if (r.error) throw r.error;
  const rij = { plan_id: planId, item_id: itemId, soort, pad, meta: { naam: bestand.name, kb: Math.round(bestand.size / 1024) } };
  const { data, error } = await maps().from('bestanden').insert(rij).select().single();
  if (error) throw error;
  return data;
}

async function verwijderPlan(rij) {
  await sb().storage.from(BUCKET).remove([rij.pad]);
  const { error } = await maps().from('bestanden').delete().eq('id', rij.id);
  if (error) throw error;
}

// Melding + lijst van de plannen, met opladen voor wie mag schrijven.
// vast = lijst die al geladen is (bv. via een deellink: [{ pad, naam }]); dan geen database en niets opladen.
// soort = 'stellingplan' | 'tentplan' | 'trussplan'; wie = wie de plannen maakt (in de teksten).
export function StellingPlannen({ planId, itemId, schrijven, compact = false, vast = null, soort = 'stellingplan', wie = 'stellingbouwer', kop = false }) {
  const [lijst, setLijst] = useState(vast || []); const [bezig, setBezig] = useState(false); const [fout, setFout] = useState(null);
  const inp = useRef(null);
  useEffect(() => { if (vast) { setLijst(vast); return undefined; } let weg = false; laadPlannen(itemId, soort).then((l) => { if (!weg) setLijst(l); }).catch(() => {}); return () => { weg = true; }; }, [itemId, vast, soort]);
  const op = async (files) => {
    setBezig(true); setFout(null);
    try { for (const f of files) { const r = await bewaarPlan(planId, itemId, f, soort); setLijst((l) => [...l, r]); } } catch (e) { setFout(foutTekst(e)); }
    setBezig(false);
  };
  return (
    <div className={`fm-stplan${compact ? ' compact' : ''}${kop ? ' kop' : ''}`}>
      {!kop && <div className="fm-stplan-melding">Plannen van de {wie}<Info>Wat je hier ziet is een indicatieve weergave. Enkel de plannen van de {wie} zijn bindend.</Info></div>}
      {lijst.map((r) => (
        <div key={r.id || r.pad} className="fm-stplan-rij">
          <a className="fm-stplan-pdf" href={publiekeUrl(r.pad)} target="_blank" rel="noreferrer" title={`Plan van de ${wie} openen: ${r.meta?.naam || 'Plan'}`}><Icoon naam="document" maat={16} />{kop ? <span><b>Plan {wie}</b></span> : <span><b>Plan van de {wie}</b><small>{r.meta?.naam || 'Plan'}</small></span>}</a>
          {schrijven && !vast && <button type="button" aria-label="Plan weghalen" onClick={async () => { if (!(await bevestig(`"${r.meta?.naam || 'Plan'}" weghalen?`))) return; try { await verwijderPlan(r); setLijst((l) => l.filter((x) => x.id !== r.id)); } catch (e) { setFout(foutTekst(e)); } }}><Icoon naam="sluit" maat={14} /></button>}
        </div>
      ))}
      {!lijst.length && !kop && <div className="fm-sub">Nog geen plan van de {wie} opgeladen.</div>}
      {schrijven && !vast && planId && itemId && <>
        <input ref={inp} type="file" multiple accept=".pdf,.dwg,.dxf,image/*" hidden onChange={(e) => { const f = [...e.target.files]; e.target.value = ''; if (f.length) op(f); }} />
        <button type="button" className="fm-knop klein" disabled={bezig} onClick={() => inp.current?.click()}>{bezig ? 'Bezig met opladen…' : kop ? `+ Plan ${wie}` : `+ Plan van de ${wie} opladen`}</button>
      </>}
      {fout && <div className="fm-melding fout">{fout}</div>}
    </div>
  );
}
