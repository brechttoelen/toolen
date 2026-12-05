'use client';

// Gegevens voor de Eventdag op de gsm: planning, items (zonder vormen) en namen. Lichter dan de hele fiche,
// met een kopie op het toestel zodat het dagblad ook zonder bereik opent.
import { useCallback, useEffect, useState } from 'react';
import { maps, alles, foutTekst } from '../maps/db';

const BEWAAR = (id) => `fm-mob-dag-${id}`;
const lees = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };

async function laad(planId) {
  const p = await maps().from('plannen').select('id, naam, editie_naam, event_id, organisatie_id, centrum, wedstrijd_van, wedstrijd_tot, locatie, instellingen').eq('id', planId).maybeSingle();
  if (p.error) throw p.error;
  if (!p.data) throw new Error('Dit plan bestaat niet (meer).');
  const org = p.data.organisatie_id;
  const t = (naam, velden = '*') => alles(() => maps().from(naam).select(velden).eq('plan_id', planId));
  const [it, lg, bib, tk, td, kp, lv, sl, lev, ps, ev, ro, tm] = await Promise.all([
    alles(() => maps().from('items').select('id, naam, element_id, laag_id, groep_id, verborgen, binnen:velden->binnen').eq('plan_id', planId)),
    maps().from('lagen').select('id, naam, kleur').eq('plan_id', planId),
    maps().rpc('plan_bibliotheek', { p_plan: planId }).select('id, naam'),
    t('taken', 'id, titel, soort, info, waar_tekst, wie_persoon_id, wie_persoon_tekst, wie_leverancier_id, wie_tekst, relatie, voorbereiding, levering_id'),
    t('taak_dagen', 'id, taak_id, anker, dag, uur_van, uur_tot, status, uitvoerder_persoon_id'),
    t('taak_koppelingen', 'id, taak_id, soort, item_id, groep_id, laag_id'),
    t('leveringen', 'id, site_leverancier_id, soort, anker, dag, dagen, vrije_dag, uur_van, status, item_ids, laag_ids, wat, naam, taak_id'),
    t('site_leveranciers', 'id, leverancier_id'),
    maps().from('leveranciers').select('id, naam, telefoon').eq('organisatie_id', org),
    maps().from('personen').select('id, naam, telefoon, user_id').eq('organisatie_id', org),
    p.data.event_id ? maps().from('events').select('id, naam, datum, einddatum, kleur, soortkleuren').eq('id', p.data.event_id).maybeSingle() : Promise.resolve({ data: null }),
    t('site_rollen', 'persoon_id, rol'),
    t('taak_machines', 'id, taak_id, levering_id, soort, nummer'),
  ]);
  const fout = [it, lg, tk, td, kp].find((r) => r.error);
  if (fout) throw fout.error;
  return {
    plan: p.data, event: ev.data || null,
    items: (it.data || []).map((i) => ({ ...i, velden: i.binnen ? { binnen: i.binnen } : null })),
    lagen: lg.data || [], elementen: bib.error ? [] : bib.data || [],
    d: { taken: tk.data || [], taak_dagen: td.data || [], taak_koppelingen: kp.data || [], leveringen: lv.data || [], site_leveranciers: sl.data || [], leveranciers: lev.data || [], personen: ps.data || [], site_rollen: ro.data || [], taak_machines: tm.data || [] },
  };
}

export function useDagData(planId) {
  const [st, setSt] = useState({ f: null, fout: '', oud: null });
  const herlaad = useCallback(async () => {
    if (!planId) return;
    try {
      const f = await laad(planId);
      setSt({ f, fout: '', oud: null });
      try { localStorage.setItem(BEWAAR(planId), JSON.stringify({ f, op: Date.now() })); } catch { /* te groot */ }
    } catch (err) {
      const c = lees(BEWAAR(planId));
      if (c?.f) setSt({ f: c.f, fout: '', oud: c.op });
      else setSt({ f: null, fout: foutTekst(err), oud: null });
    }
  }, [planId]);
  useEffect(() => {
    const c = planId ? lees(BEWAAR(planId)) : null;
    setSt({ f: c?.f || null, fout: '', oud: null });
    herlaad();
  }, [planId, herlaad]);
  // Terug in de app: opnieuw laden (een collega kan intussen iets afgevinkt hebben).
  useEffect(() => {
    let laatst = Date.now();
    const terug = () => { if (document.visibilityState === 'visible' && Date.now() - laatst > 30000) { laatst = Date.now(); herlaad(); } };
    document.addEventListener('visibilitychange', terug);
    return () => document.removeEventListener('visibilitychange', terug);
  }, [herlaad]);
  const zetDag = useCallback((id, patch) => setSt((s) => (s.f ? { ...s, f: { ...s.f, d: { ...s.f.d, taak_dagen: s.f.d.taak_dagen.map((x) => (x.id === id ? { ...x, ...patch } : x)) } } } : s)), []);
  return { ...st, herlaad, zetDag };
}

// To-do's van een plan (meldingen), nieuwste eerst.
export async function laadTodos(planId) {
  const r = await maps().from('opmerkingen').select('id, tekst, auteur_id, auteur_naam, status, punt, item_id, plan_id, taak_id, voor_persoon_id, foto_pad, foto_paden, dag, klaar_op, created_at').eq('plan_id', planId).order('created_at', { ascending: false }).limit(300);
  if (r.error) throw r.error;
  return r.data || [];
}

// Weer per uur (Open-Meteo, geen sleutel nodig) voor één dag op de plek van het plan.
export async function laadWeer(centrum, datum) {
  if (!Array.isArray(centrum) || centrum.length < 2 || !datum) return null;
  const [lng, lat] = centrum;
  const q = new URLSearchParams({ latitude: String(lat), longitude: String(lng), hourly: 'temperature_2m,precipitation_probability,precipitation,weather_code,wind_speed_10m,wind_gusts_10m,wind_direction_10m', timezone: 'Europe/Brussels', start_date: datum, end_date: datum, wind_speed_unit: 'kmh' });
  const r = await fetch(`https://api.open-meteo.com/v1/forecast?${q}`);
  if (!r.ok) return null;
  const j = await r.json();
  const h = j.hourly; if (!h?.time?.length) return null;
  return h.time.map((t, i) => ({ uur: Number(t.slice(11, 13)), temp: h.temperature_2m[i], kans: h.precipitation_probability?.[i] ?? null, mm: h.precipitation?.[i] ?? 0, code: h.weather_code[i], wind: h.wind_speed_10m[i], stoot: h.wind_gusts_10m[i], richting: h.wind_direction_10m[i] }));
}

// Korte tekst van de machines van een taak ("Gator 001, 002 · Manitou 003").
export function machinesVanTaak(taakMachines, taakId) {
  const per = new Map();
  for (const m of taakMachines || []) { if (m.taak_id !== taakId) continue; if (!per.has(m.soort)) per.set(m.soort, []); per.get(m.soort).push(m.nummer || ''); }
  return [...per].map(([so, nrs]) => { const n = nrs.filter(Boolean).sort(); return `${so}${n.length ? ` ${n.join(', ')}` : nrs.length > 1 ? ` × ${nrs.length}` : ''}`; }).join(' · ');
}
