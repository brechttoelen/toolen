'use client';

// Gegevens van de projectfiche van één site (plan): laden en wijzigen.
// Alle tabellen staan in het schema maps; de rechten zitten in de databank (RLS).
import { zetActiefPlan } from '../maps/pdfStijl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { maps, foutTekst, wieBenIk, magSchrijven } from '../maps/db';
import { herkomstVan } from '../maps/stijl';

export const PLAN_TABELLEN = ['site_leveranciers', 'leveringen', 'bestelregels', 'offertes', 'facturen', 'budgetposten', 'taken', 'taak_dagen', 'taak_koppelingen', 'taak_machines',
  'programma', 'laadregels', 'cateringregels', 'catering_prijzen', 'notities', 'site_rollen', 'plan_vennootschappen', 'fasen', 'stroompunten'];
export const ORG_TABELLEN = ['leveranciers', 'personen', 'vennootschappen', 'laad_bronnen', 'laadpakketten'];
const VOLGORDE = { programma: 'uur_van', fasen: 'volgorde', stroompunten: 'volgorde', leveranciers: 'naam', personen: 'naam', vennootschappen: 'naam', laad_bronnen: 'volgorde', laadpakketten: 'naam', notities: 'created_at' };

// Alles in stukken van 1000 ophalen.
async function alles(maak) {
  const uit = [];
  for (let van = 0; ; van += 1000) {
    const r = await maak().range(van, van + 999);
    if (r.error) return r;
    uit.push(...(r.data || []));
    if (!r.data || r.data.length < 1000) break;
  }
  return { data: uit, error: null };
}

export function useFiche(planId) {
  const [st, setSt] = useState({ laden: true, fout: '', plan: null, event: null, items: [], lagen: [], elementen: [], d: {}, profiel: null, financieel: false, planLev: [], tabsUit: [] });
  const [melding, setMelding] = useState('');
  const meldTimer = useRef(null);
  const meld = useCallback((t) => { setMelding(t); clearTimeout(meldTimer.current); meldTimer.current = setTimeout(() => setMelding(''), 4000); }, []);

  const laad = useCallback(async () => {
    // Alles wat enkel het plan-id nodig heeft, vertrekt meteen; de rest zodra het plan er is.
    const vast = Promise.all([
      alles(() => maps().from('items').select('*').eq('plan_id', planId), 1000, { tegelijk: 2 }),
      maps().from('lagen').select('*').eq('plan_id', planId).order('volgorde'),
      wieBenIk(),
      maps().rpc('plan_leveranciers', { p_plan: planId }),
      maps().rpc('plan_bibliotheek', { p_plan: planId }),
      ...PLAN_TABELLEN.map((t) => alles(() => maps().from(t).select('*').eq('plan_id', planId).order(VOLGORDE[t] || 'created_at', { ascending: true }))),
    ]);
    const p = await maps().from('plannen').select('*').eq('id', planId).maybeSingle();
    if (p.error || !p.data) { setSt((s) => ({ ...s, laden: false, fout: p.error ? foutTekst(p.error) : 'Dit plan bestaat niet of je hebt er geen toegang toe.' })); return; }
    const plan = p.data;
    const [[it, lg, wie, pl, bibR, ...planR], [ev, plek, fin, orgT, ...orgR]] = await Promise.all([vast, Promise.all([
      plan.event_id ? maps().from('events').select('*').eq('id', plan.event_id).maybeSingle() : Promise.resolve({ data: null }),
      plan.plek_id ? alles(() => maps().from('items').select('*').eq('plek_id', plan.plek_id).is('plan_id', null)) : Promise.resolve({ data: [] }),
      maps().rpc('mag_financieel', { p_org: plan.organisatie_id }),
      maps().from('organisaties').select('fiche_tabs_uit').eq('id', plan.organisatie_id).maybeSingle(),
      ...ORG_TABELLEN.map((t) => alles(() => maps().from(t).select('*').eq('organisatie_id', plan.organisatie_id).order(VOLGORDE[t] || 'naam'))),
    ])]);
    const r = [...planR, ...orgR];
    const bib = bibR.error ? [] : (bibR.data || []);
    const d = {};
    const fouten = [];
    [...PLAN_TABELLEN, ...ORG_TABELLEN].forEach((t, i) => { const x = r[i]; if (x.error) fouten.push(`${t}: ${foutTekst(x.error)}`); d[t] = x.data || []; });
    setSt({
      laden: false, fout: fouten.length ? fouten.join(' · ') : '', plan, event: ev.data || null,
      items: [...(it.data || []), ...(plek.data || []).map((x) => ({ ...x, vast: true }))].filter((x) => !x.verborgen),
      lagen: lg.data || [], elementen: bib, d, profiel: wie, financieel: !!fin.data, planLev: pl.data || [], tabsUit: orgT.data?.fiche_tabs_uit || [],
    });
  }, [planId]);
  useEffect(() => { laad(); }, [laad]);
  useEffect(() => { zetActiefPlan(st.plan); }, [st.plan]);
  // Terug naar dit tabblad (bv. na het materiaalscherm of de kaart in een ander tabblad): opnieuw laden,
  // zodat wijzigingen aan items, leveranciers en standaarden meteen in de fiche staan.
  useEffect(() => {
    let laatst = Date.now();
    const terug = () => { if (document.visibilityState === 'visible' && Date.now() - laatst > 5000) { laatst = Date.now(); laad(); } };
    document.addEventListener('visibilitychange', terug); window.addEventListener('focus', terug);
    return () => { document.removeEventListener('visibilitychange', terug); window.removeEventListener('focus', terug); };
  }, [laad]);

  const zet = (t, f) => setSt((s) => ({ ...s, d: { ...s.d, [t]: f(s.d[t] || []) } }));

  const voegToe = useCallback(async (t, rij) => {
    const lijst = Array.isArray(rij) ? rij : [rij];
    if (!lijst.length) return [];
    const metPlan = PLAN_TABELLEN.includes(t) ? lijst.map((x) => ({ plan_id: planId, ...x })) : lijst;
    const r = await maps().from(t).insert(metPlan).select();
    if (r.error) { meld(foutTekst(r.error)); return null; }
    zet(t, (l) => [...l, ...(r.data || [])]);
    return Array.isArray(rij) ? r.data : r.data?.[0];
  }, [planId, meld]);

  const wijzig = useCallback(async (t, id, patch) => {
    const ids = Array.isArray(id) ? id : [id];
    zet(t, (l) => l.map((x) => (ids.includes(x.id) ? { ...x, ...patch } : x)));
    const r = await maps().from(t).update(patch).in('id', ids).select();
    if (r.error) { meld(foutTekst(r.error)); laad(); return false; }
    if (r.data) zet(t, (l) => l.map((x) => r.data.find((y) => y.id === x.id) || x));
    // Een machine hernoemd in de bestelling: de database zet de planning en de accessoires mee op de nieuwe naam
    // (trigger bestelregels_machine_hernoemd), dus die tabellen opnieuw ophalen.
    if (t === 'bestelregels' && 'wat' in patch) laad();
    return true;
  }, [meld, laad]);

  // Wat hier net gewist werd, mag een ophaling die nog onderweg was niet terugzetten.
  const gewist = useRef(new Set());
  const wis = useCallback(async (t, id) => {
    const ids = Array.isArray(id) ? id : [id];
    for (const x of ids) gewist.current.add(x);
    zet(t, (l) => l.filter((x) => !ids.includes(x.id)));
    const r = await maps().from(t).delete().in('id', ids);
    if (r.error) { meld(foutTekst(r.error)); laad(); return false; }
    return true;
  }, [meld, laad]);

  const planWijzigRef = useRef(null);
  const planRef = useRef(null);
  planRef.current = st.plan;
  const planWijzig = useCallback(async (patch) => {
    // instellingen is één json-kolom die meerdere schermen en mensen tegelijk wijzigen. Stuur niet blind het hele
    // object terug (dat wist wat iemand anders intussen bewaarde): neem enkel de sleutels die hier veranderden,
    // en zet die op de laatste stand uit de databank.
    let p = patch;
    if (patch.instellingen && typeof patch.instellingen === 'object') {
      const lokaal = planRef.current?.instellingen || {};
      const gewijzigd = Object.keys({ ...lokaal, ...patch.instellingen }).filter((k) => JSON.stringify(lokaal[k]) !== JSON.stringify(patch.instellingen[k]));
      const { data: vers } = await maps().from('plannen').select('instellingen').eq('id', planId).maybeSingle();
      const basis = { ...(vers?.instellingen || lokaal) };
      for (const k of gewijzigd) { if (patch.instellingen[k] === undefined) delete basis[k]; else basis[k] = patch.instellingen[k]; }
      p = { ...patch, instellingen: basis };
    }
    setSt((s) => ({ ...s, plan: { ...s.plan, ...p } }));
    const r = await maps().from('plannen').update(p).eq('id', planId).select().single();
    if (r.error) { meld(foutTekst(r.error)); laad(); return false; }
    setSt((s) => ({ ...s, plan: r.data }));
    return true;
  }, [planId, meld, laad]);
  planWijzigRef.current = planWijzig;

  // Kleuren per soort in de planning: op het event (geldt voor alle sites), anders op het plan.
  // vol: true = de hele rij licht ingekleurd, false = een streepje vooraan; niet meegegeven = blijft zoals het was.
  const soortKleurZet = useCallback(async (soort, kleur, vol) => {
    const k = String(soort || '').trim().toLowerCase(); if (!k) return false;
    const pas = (oud) => { const n = { ...(oud || {}) }; if (kleur) { const v = vol === undefined ? (n[k]?.vol ? (n[k]?.streep ? 'beide' : true) : false) : vol; const rest = { ...(n[k] || {}) }; delete rest.kleur; delete rest.vol; delete rest.streep; n[k] = { ...rest, ...(v === 'beide' ? { kleur, vol: true, streep: true } : v ? { kleur, vol: true } : { kleur }) }; } else { const rest = { ...(n[k] || {}) }; delete rest.kleur; delete rest.vol; delete rest.streep; if (Object.keys(rest).length) n[k] = rest; else delete n[k]; } return n; };
    const ev = st.event;
    if (ev) {
      const nieuw = pas(ev.soortkleuren);
      setSt((s) => ({ ...s, event: { ...s.event, soortkleuren: nieuw } }));
      const r = await maps().from('events').update({ soortkleuren: nieuw }).eq('id', ev.id);
      if (r.error) { meld(foutTekst(r.error)); laad(); return false; }
      return true;
    }
    const inst = st.plan?.instellingen || {};
    return planWijzigRef.current({ instellingen: { ...inst, soortkleuren: pas(inst.soortkleuren) } });
  }, [st.event, st.plan, meld, laad]);

  // Een item wijzigen (velden of leverancier), via de bestaande tabel items.
  const itemWijzig = useCallback(async (id, patch) => {
    setSt((s) => ({ ...s, items: s.items.map((x) => (x.id === id ? { ...x, ...patch } : x)) }));
    const r = await maps().from('items').update(patch).eq('id', id);
    if (r.error) { meld(foutTekst(r.error)); laad(); return false; }
    return true;
  }, [meld, laad]);

  // Een stewardpost wijzigen (tab Crew): via item_wijzig, dat velden per sleutel samenvoegt. Zo blijft velden.crewdesk
  // (de stand die Crewdesk schrijft) en wat iemand intussen op de kaart aanpaste, gewoon staan.
  const postWijzig = useCallback(async (id, patch) => {
    setSt((s) => ({ ...s, items: s.items.map((x) => (x.id === id ? { ...x, ...patch, ...(patch.velden ? { velden: { ...(x.velden || {}), ...patch.velden } } : {}) } : x)) }));
    const r = await maps().rpc('item_wijzig', { p_id: id, p_rev: null, p_patch: patch });
    if (r.error) { meld(foutTekst(r.error)); laad(); return false; }
    const status = r.data?.status;
    if (status === 'weg' || status === 'verwijderd') { meld('Deze post bestaat niet meer.'); laad(); return false; }
    const na = r.data?.item;
    if (na?.id) setSt((s) => ({ ...s, items: s.items.map((x) => (x.id === na.id ? { ...x, ...na } : x)) }));
    return true;
  }, [meld, laad]);

  // Een post maken of wissen vanuit de fiche (algemene post zonder plek op de kaart).
  const postMaak = useCallback(async (rij) => {
    const plan = planRef.current;
    if (!plan) return null;
    const r = await maps().from('items').insert({ organisatie_id: plan.organisatie_id, plan_id: plan.id, soort: 'punt', ...rij }).select().single();
    if (r.error) { meld(foutTekst(r.error)); return null; }
    setSt((s) => ({ ...s, items: [...s.items, r.data] }));
    return r.data;
  }, [meld]);
  // Een laag maken vanuit de fiche (bv. een Crew-zone).
  const laagMaak = useCallback(async (rij) => {
    const plan = planRef.current;
    if (!plan) return null;
    const r = await maps().from('lagen').insert({ plan_id: plan.id, ...rij }).select().single();
    if (r.error) { meld(foutTekst(r.error)); return null; }
    setSt((s) => ({ ...s, lagen: s.lagen.some((x) => x.id === r.data.id) ? s.lagen : [...s.lagen, r.data] }));
    return r.data;
  }, [meld]);
  const postWis = useCallback(async (id) => {
    setSt((s) => ({ ...s, items: s.items.filter((x) => x.id !== id) }));
    const r = await maps().from('items').delete().eq('id', id);
    if (r.error) { meld(foutTekst(r.error)); laad(); return false; }
    return true;
  }, [meld, laad]);

  // Leverancier (velden.herkomst) voor veel items tegelijk: [[waarde, ids], …]. Leeg = geen eigen keuze.
  const herkomstZet = useCallback(async (groepen) => {
    const per = new Map(); for (const [w, ids] of groepen) for (const id of ids) per.set(id, w || '');
    setSt((s) => ({ ...s, items: s.items.map((x) => {
      if (!per.has(x.id)) return x;
      const v = { ...(x.velden || {}) }; const w = per.get(x.id); if (w) v.herkomst = w; else delete v.herkomst;
      return { ...x, velden: v };
    }) }));
    for (const [w, ids] of groepen) {
      if (!ids.length) continue;
      const r = await maps().rpc('items_herkomst', { p_ids: ids, p_herkomst: w || '' });
      if (r.error) { meld(foutTekst(r.error)); laad(); return false; }
    }
    return true;
  }, [meld, laad]);

  const rpc = useCallback(async (naam, args) => {
    const r = await maps().rpc(naam, args);
    if (r.error) { meld(foutTekst(r.error)); return null; }
    return r.data;
  }, [meld]);

  // Soortinstellingen (kleur, weergave, icoon, volgorde) als geheel aanpassen: pas(oud) geeft de nieuwe map terug.
  const soortenWijzig = async (pas) => {
    const ev = st.event;
    if (ev) {
      const nieuw = pas({ ...(ev.soortkleuren || {}) });
      setSt((s) => ({ ...s, event: { ...s.event, soortkleuren: nieuw } }));
      const r = await maps().from('events').update({ soortkleuren: nieuw }).eq('id', ev.id);
      if (r.error) { meld(foutTekst(r.error)); laad(); return false; }
      return true;
    }
    const inst = st.plan?.instellingen || {};
    return planWijzigRef.current({ instellingen: { ...inst, soortkleuren: pas({ ...(inst.soortkleuren || {}) }) } });
  };
  // Eén eigenschap van een soort (icoon, volgorde); null of false haalt ze weg.
  const soortZet = (soort, patch) => { const k = String(soort || '').trim().toLowerCase(); if (!k) return false; return soortenWijzig((m) => { const n = { ...(m[k] || {}), ...patch }; for (const x of Object.keys(n)) if (n[x] == null || n[x] === false) delete n[x]; if (Object.keys(n).length) m[k] = n; else delete m[k]; return m; }); };
  // Een soort hernoemen: alle taken van deze site krijgen de nieuwe naam (bestaat die al, dan vallen ze samen).
  const soortHernoem = async (oud, nieuw) => {
    const naam = String(nieuw || '').trim(); const ko = String(oud || '').trim().toLowerCase(); const kn = naam.toLowerCase(); if (!naam || !ko || naam === oud) return false;
    const ids = (st.d.taken || []).filter((t) => String(t.soort || '').trim().toLowerCase() === ko).map((t) => t.id);
    if (ids.length) { const r = await maps().from('taken').update({ soort: naam }).in('id', ids); if (r.error) { meld(foutTekst(r.error)); return false; } zet('taken', (l) => l.map((t) => (ids.includes(t.id) ? { ...t, soort: naam } : t))); }
    if (ko !== kn) await soortenWijzig((m) => { if (m[ko] && !m[kn]) m[kn] = m[ko]; delete m[ko]; return m; });
    return ids.length;
  };
  // Eén deel van een tabel opnieuw ophalen (bv. de koppelingen van één taak nadat de kaart ernaast ze wijzigde).
  const ververs = async (t, kolom, waarde) => { const r = await maps().from(t).select('*').eq(kolom, waarde); if (!r.error) zet(t, (rijen) => [...rijen.filter((x) => x[kolom] !== waarde), ...(r.data || []).filter((x) => !gewist.current.has(x.id))]); };
  return { ...st, schrijven: magSchrijven(st.profiel), melding, meld, herlaad: laad, ververs, voegToe, wijzig, wis, planWijzig, itemWijzig, postWijzig, postMaak, postWis, laagMaak, herkomstZet, soortKleurZet, soortenWijzig, soortZet, soortHernoem, rpc };
}

// Hulp: lijst → map op id.
export const opId = (l) => new Map((l || []).map((x) => [x.id, x]));
export const euro = (n) => (n == null || n === '' || !Number.isFinite(Number(n)) ? '–' : new Intl.NumberFormat('nl-BE', { style: 'currency', currency: 'EUR' }).format(Number(n)));
export const getal = (s) => { if (s === '' || s == null) return null; let t = String(s).trim().replace(/[€\s]/g, ''); if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.'); const n = Number(t); return t !== '' && Number.isFinite(n) ? n : null; };
export const getalTekst = (n) => (n == null ? '' : String(Number(n)).replace('.', ','));

export function soortInst(f, soort) {
  const k = String(soort || '').trim().toLowerCase(); if (!k) return {};
  return (f.event?.soortkleuren || f.plan?.instellingen?.soortkleuren || {})[k] || {};
}
// Soorten in de ingestelde volgorde (volgorde-nummer), daarna alfabetisch.
export const soortSorteer = (f, lijst) => [...lijst].sort((a, b) => (soortInst(f, a).volgorde ?? 999) - (soortInst(f, b).volgorde ?? 999) || a.localeCompare(b, 'nl'));
export function soortVol(f, soort) {
  const k = String(soort || '').trim().toLowerCase(); if (!k) return false;
  const x = (f.event?.soortkleuren || f.plan?.instellingen?.soortkleuren || {})[k];
  return x?.vol ? (x.streep ? 'beide' : true) : false; // false = streepje, true = volle rij, 'beide' = allebei
}

// Leverancier van een item: overschrijving > herkomst > leverancier van het element > standaard van het plan
// per categorie (zoals het materiaalscherm).
export function itemLeverancier(item, elementen, leveranciers, std = null) {
  if (item.leverancier_id) return item.leverancier_id;
  const el = elementen.get ? elementen.get(item.element_id) : null;
  const naam = herkomstVan(item, el).trim().toLowerCase();
  if (!naam) return null;
  return leveranciers.find((l) => l.naam.trim().toLowerCase() === naam)?.id || null;
}

// Kleur van een soort (taak.soort) in de planning: van het event, anders van het plan. null = geen kleur.
export function soortKleur(f, soort) {
  const k = String(soort || '').trim().toLowerCase(); if (!k) return null;
  return (f.event?.soortkleuren || f.plan?.instellingen?.soortkleuren || {})[k]?.kleur || null;
}

