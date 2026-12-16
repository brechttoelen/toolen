'use client';

// Crew: een post bemand door een externe partij in plaats van door eigen crew (vrijwilligers uit Crewdesk).
// De partij is een leverancier van de site (maps.site_leveranciers); op de post staat velden.post.extern = { sl, rol }.
// Zo'n post gaat niet naar Crewdesk (geen kaartpunt, geen shifts). Op de kaart krijgt hij de kleur van de partij en
// een schild; de kleur en een eigen briefinglink staan op de site-leverancier (crew_kleur, briefing_token).
import { useCallback, useEffect, useState } from 'react';
import { maps, foutTekst } from './db';

export const EXTERN_KLEUREN = ['#B54708', '#7A2E8E', '#0E7C66', '#B42318', '#3E4784', '#8A6A00', '#C11574', '#475467'];
export const EXTERN_ICOON = 'politie'; // schild
export const EIGEN_KLEUR = '#0E7490';
export const STD_ROLLEN = ['Security agent', 'Steward', 'Brandwacht', 'Parkeerwachter'];

export const externVan = (it) => (it?.velden?.post?.extern && it.velden.post.extern.sl ? it.velden.post.extern : null);
export const isExtern = (it) => !!externVan(it);

export const GEEN_KLEUR = '#98A2B3';
const isKleur = (k) => /^#[0-9a-f]{6}$/i.test(k || '');
/** Kleur van een partij: haar eigen kleur, of grijs zolang ze er nog geen heeft (ze krijgt er een bij haar eerste post). */
export const partijKleur = (sl) => (isKleur(sl?.crew_kleur) ? sl.crew_kleur : GEEN_KLEUR);
/** Eerste kleur die nog geen andere partij heeft (daarna opnieuw van voren af aan). */
export function vrijeKleur(lijst) {
  const bezet = (lijst || []).map((p) => String(p.crew_kleur || '').toLowerCase()).filter(Boolean);
  return EXTERN_KLEUREN.find((k) => !bezet.includes(k.toLowerCase())) || EXTERN_KLEUREN[bezet.length % EXTERN_KLEUREN.length];
}

/** Partijen van een plan: [{ id, naam, kleur, crew_kleur, briefing_token }], alfabetisch. */
export function partijLijst(siteLev, leveranciers) {
  const naamVan = (sl) => sl.leveranciers?.naam || leveranciers?.find((l) => l.id === sl.leverancier_id)?.naam || 'Leverancier';
  return (siteLev || []).map((sl) => ({ id: sl.id, naam: naamVan(sl), crew_kleur: isKleur(sl.crew_kleur) ? sl.crew_kleur : null, kleur: partijKleur(sl), briefing_token: sl.briefing_token || null }))
    .sort((a, b) => a.naam.localeCompare(b.naam, 'nl'));
}

/** Rollen om uit te kiezen: de standaardrollen en alles wat al op een post staat. */
export function rollenVan(items) {
  const uit = new Map(STD_ROLLEN.map((r) => [r.toLowerCase(), r]));
  for (const it of items || []) { const r = String(externVan(it)?.rol || '').trim(); if (r && !uit.has(r.toLowerCase())) uit.set(r.toLowerCase(), r); }
  return [...uit.values()].sort((a, b) => a.localeCompare(b, 'nl'));
}

/**
 * Patch voor een item om het extern of terug eigen crew te maken.
 * extern = { sl, rol } of null. kleur = kleur van de partij. De vorige stijl wordt bij de partij bewaard (stijl_was),
 * zodat de post bij "Eigen crew" terug zijn kleur en icoon krijgt.
 */
export function externPatch(item, extern, kleur) {
  const post = item.velden?.post || {};
  const nu = externVan(item);
  const stijl = item.stijl || {};
  if (!extern) {
    if (!nu) return null;
    const { extern: _weg, ...rest } = post; // eslint-disable-line no-unused-vars
    const was = nu.stijl_was || {};
    return { velden: { ...(item.velden || {}), post: rest }, stijl: { ...stijl, kleur: was.kleur || EIGEN_KLEUR, icoon: was.icoon || 'f-persoon' } };
  }
  const stijlWas = nu?.stijl_was || { kleur: stijl.kleur || EIGEN_KLEUR, icoon: stijl.icoon || 'f-persoon' };
  const nieuw = { sl: extern.sl, rol: String(extern.rol || '').trim() || null, stijl_was: stijlWas };
  // De stand uit Crewdesk hoort niet meer bij deze post (Crewdesk laat hem voortaan links liggen).
  return { velden: { ...(item.velden || {}), post: { ...post, extern: nieuw }, crewdesk: null }, stijl: { ...stijl, kleur: kleur || EXTERN_KLEUREN[0], icoon: EXTERN_ICOON } };
}

/** Willekeurig token voor een briefinglink (48 tekens). */
export function briefingToken() {
  const a = new Uint8Array(24); globalThis.crypto.getRandomValues(a);
  return [...a].map((x) => x.toString(16).padStart(2, '0')).join('');
}
export const briefingUrl = (token) => (token && typeof window !== 'undefined' ? `${window.location.origin}/d/b/${token}` : '');

/** Totalen per partij: posten en plaatsen (som van de aantallen over alle tijdvakken). */
export function partijTotalen(items) {
  const uit = new Map();
  for (const it of items || []) {
    const e = externVan(it); if (!e) continue;
    const t = uit.get(e.sl) || { posten: 0, plaatsen: 0, rollen: new Set() };
    t.posten += 1;
    for (const s of it.velden.post.slots || []) t.plaatsen += Number(s.aantal) || 0;
    if (e.rol) t.rollen.add(e.rol);
    uit.set(e.sl, t);
  }
  return uit;
}

/**
 * Partijen van een plan, voor de kaart (de fiche heeft ze al in useFiche).
 * nieuw(naam): bestaande leverancier van de organisatie op de site zetten, of een nieuwe maken. Geeft het id terug.
 */
export function usePartijen(plan) {
  const planId = plan?.id; const orgId = plan?.organisatie_id;
  const [rijen, setRijen] = useState([]);
  const [fout, setFout] = useState('');
  const laad = useCallback(async () => {
    if (!planId) return;
    const r = await maps().from('site_leveranciers').select('id, leverancier_id, crew_kleur, briefing_token, created_at, leveranciers(naam)').eq('plan_id', planId);
    if (r.error) setFout(foutTekst(r.error)); else { setFout(''); setRijen(r.data || []); }
  }, [planId]);
  useEffect(() => { laad(); }, [laad]);
  const nieuw = useCallback(async (naam) => {
    const n = String(naam || '').trim(); if (!n || !planId || !orgId) return null;
    const esc = n.replace(/[%_\\]/g, (c) => `\\${c}`);
    let lev = await maps().from('leveranciers').select('id').eq('organisatie_id', orgId).ilike('naam', esc).limit(1);
    if (lev.error) { setFout(foutTekst(lev.error)); return null; }
    let levId = lev.data?.[0]?.id;
    if (!levId) {
      const ins = await maps().from('leveranciers').insert({ organisatie_id: orgId, naam: n }).select('id').single();
      if (ins.error) { setFout(foutTekst(ins.error)); return null; }
      levId = ins.data.id;
    }
    let sl = await maps().from('site_leveranciers').select('id').eq('plan_id', planId).eq('leverancier_id', levId).maybeSingle();
    if (sl.error) { setFout(foutTekst(sl.error)); return null; }
    if (!sl.data) { sl = await maps().from('site_leveranciers').insert({ plan_id: planId, leverancier_id: levId }).select('id').single(); if (sl.error) { setFout(foutTekst(sl.error)); return null; } }
    await laad();
    return sl.data.id;
  }, [planId, orgId, laad]);
  const zetKleur = useCallback(async (slId, kleur) => {
    setRijen((l) => l.map((x) => (x.id === slId ? { ...x, crew_kleur: kleur } : x)));
    const r = await maps().from('site_leveranciers').update({ crew_kleur: kleur }).eq('id', slId);
    if (r.error) { setFout(foutTekst(r.error)); laad(); return false; }
    return true;
  }, [laad]);
  return { lijst: partijLijst(rijen, null), nieuw, zetKleur, fout, laad };
}
