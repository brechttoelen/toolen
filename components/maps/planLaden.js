'use client';

// Een plan laden zonder de editor (voor het exporttabblad): dezelfde gegevens als de editor gebruikt.
import { maps, alles, inBereik, haalBibliotheek } from './db';
import { metTekeningen } from './tekeningen';
import { leesLaagZicht, metLaagZicht } from './laagZicht';
import { laadVasteAansluitingen, vastVoorPlan } from './vasteAansluitingen';

export async function laadPlanData(planId) {
  const [p, l, f, i, b] = await Promise.all([
    maps().from('plannen').select('*').eq('id', planId).maybeSingle(),
    maps().from('lagen').select('*').eq('plan_id', planId).order('volgorde'),
    maps().from('fasen').select('*').eq('plan_id', planId).order('volgorde'),
    alles(() => maps().from('items').select('*').eq('plan_id', planId).order('volgorde'), 1000, { tegelijk: 2 }),
    haalBibliotheek(planId),
  ]);
  const fout = [p, l, f, i, b].find((r) => r.error);
  if (fout) throw fout.error;
  if (!p.data) throw new Error('Dit plan bestaat niet (meer).');
  let els = b.data || [];
  // Elementen die niet meer aangeboden worden maar nog op het plan staan.
  const ids = new Set(els.map((e) => e.id));
  const mist = [...new Set((i.data || []).map((it) => it.element_id).filter((id) => id && !ids.has(id)))];
  if (mist.length) { const r = await maps().from('bibliotheek').select('*').in('id', mist); if (!r.error && r.data) els = [...els, ...r.data]; }
  els = metTekeningen(inBereik(els, p.data.event_id || null, i.data)).filter((x) => x.tekenwijze !== 'stijl');
  let vast = []; try { vast = vastVoorPlan(await laadVasteAansluitingen(), p.data, i.data || []); } catch {}
  // Zelfde lagen zichtbaar als in de editor van deze gebruiker (zie laagZicht.js).
  return { plan: p.data, lagen: metLaagZicht(l.data || [], leesLaagZicht(planId)), fasen: f.data || [], items: i.data || [], elementenMap: new Map(els.map((e) => [e.id, e])), vast };
}

// Export in een nieuw tabblad starten: de opdracht gaat via localStorage mee (sleutel in de url).
// Het tabblad meldt zijn voortgang via een BroadcastChannel; de editor toont die (ExportVoortgang).
export const EXPORT_KANAAL = 'toolen-export';
export const exportVensters = new Map(); // sleutel → venster (om er naartoe te springen)
export function startExport(planId, opdracht, naam = '') {
  const k = Math.random().toString(36).slice(2, 10);
  try { localStorage.setItem(`fm-export-${k}`, JSON.stringify({ ...opdracht, naam, op: Date.now() })); } catch { return false; }
  const w = window.open(`/maps/${planId}/export?k=${k}`, '_blank');
  if (!w) return false;
  exportVensters.set(k, w);
  try { const c = new BroadcastChannel(EXPORT_KANAAL); c.postMessage({ k, naam: naam || 'PDF', pct: 0, tekst: 'Starten…' }); c.close(); } catch {}
  return true;
}
