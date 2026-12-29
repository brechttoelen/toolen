// Lezen en bewaren van eventkaarten. Bewaren kijkt naar het versienummer (rev): heeft een collega intussen bewaard, dan
// overschrijven we niets en melden we het.
import { maps, sb, BUCKET } from '../maps/db';

const goed = (r) => { if (r.error) throw r.error; return r.data; };
export const lijstKaarten = async (planId) => goed(await maps().from('drukkaarten').select('*').eq('plan_id', planId).order('created_at')) || [];
export const maakKaart = async (planId, naam, instellingen) => goed(await maps().from('drukkaarten').insert({ plan_id: planId, naam, instellingen }).select('*').single());
export const wisKaart = async (id) => goed(await maps().from('drukkaarten').delete().eq('id', id).select('id'));
export class Botsing extends Error { constructor() { super('Een collega heeft deze kaart intussen gewijzigd.'); this.botsing = true; } }
async function bewaar(tabel, rij, velden) { const d = goed(await maps().from(tabel).update({ ...velden, rev: rij.rev + 1, updated_at: new Date().toISOString() }).eq('id', rij.id).eq('rev', rij.rev).select('*')); if (!d?.length) throw new Botsing(); return d[0]; }
export const bewaarKaart = (rij, velden) => bewaar('drukkaarten', rij, velden);
export const haalBezoekers = async (planId) => goed(await maps().from('bezoekerskaarten').select('*').eq('plan_id', planId).maybeSingle());
export const maakBezoekers = async (planId, slug, drukkaartId) => goed(await maps().from('bezoekerskaarten').insert({ plan_id: planId, slug, drukkaart_id: drukkaartId }).select('*').single());
export const bewaarBezoekers = (rij, velden) => bewaar('bezoekerskaarten', rij, velden);
export const haalPublicatie = async (kaartId) => goed(await maps().from('kaart_publicaties').select('kaart_id, aan, versie, meldingen, gepubliceerd_op').eq('kaart_id', kaartId).maybeSingle());
export async function publiceer(kaart, gegevens, vorige) {
  const nu = new Date().toISOString(); const velden = { gegevens, aan: true, versie: (vorige?.versie || 0) + 1, gepubliceerd_op: nu, updated_at: nu }; const kol = 'kaart_id, aan, versie, meldingen, gepubliceerd_op';
  return vorige ? goed(await maps().from('kaart_publicaties').update(velden).eq('kaart_id', kaart.id).select(kol).single()) : goed(await maps().from('kaart_publicaties').insert({ kaart_id: kaart.id, plan_id: kaart.plan_id, ...velden }).select(kol).single());
}
export const zetPublicatie = async (kaartId, velden) => goed(await maps().from('kaart_publicaties').update({ ...velden, updated_at: new Date().toISOString() }).eq('kaart_id', kaartId).select('kaart_id, aan, versie, meldingen, gepubliceerd_op').single());
export const haalZoek = async (kaartId) => goed(await maps().from('bezoeker_zoek').select('dag, woord, aantal, zonder').eq('kaart_id', kaartId).order('aantal', { ascending: false }).limit(1000)) || [];
export const haalEigenIconen = async (orgId) => goed(await maps().from('kaart_iconen').select('*').eq('organisatie_id', orgId).order('naam')) || [];
export async function bewaarIconen(orgId, lijst) { const uit = []; for (let i = 0; i < lijst.length; i += 25) uit.push(...(goed(await maps().from('kaart_iconen').upsert(lijst.slice(i, i + 25).map((x) => ({ soort: 'icoon', categorie: 'Eigen', ...x, organisatie_id: orgId, updated_at: new Date().toISOString() })), { onConflict: 'organisatie_id,sleutel' }).select('*')) || [])); return uit; }
export const wijzigIcoon = async (id, velden) => goed(await maps().from('kaart_iconen').update(velden).eq('id', id).select('*').single());
export const wisIcoon = async (id) => goed(await maps().from('kaart_iconen').delete().eq('id', id).select('id'));
export const haalProgramma = async (planId) => { const r = await maps().from('programma').select('*').eq('plan_id', planId); return r.error ? [] : r.data || []; };
// Foto's staan bij het plan; de publieke pagina geeft enkel foto's vrij die in de gepubliceerde kaart gebruikt worden.
export async function laadFotoOp(planId, blob) { const pad = `${planId}/bezoekers/${crypto.randomUUID()}.jpg`; const r = await sb().storage.from(BUCKET).upload(pad, blob, { contentType: 'image/jpeg', cacheControl: '31536000' }); if (r.error) throw r.error; return pad; }
export { slugVan } from './slug';
// Expozone en standhouders
export const haalExpo = async (planId) => goed(await maps().from('expozones').select('*').eq('plan_id', planId).maybeSingle());
export const maakExpo = async (planId) => { const r = await maps().from('expozones').insert({ plan_id: planId }).select('*').single(); if (r.error?.code === '23505') return haalExpo(planId); return goed(r); };
export const bewaarExpo = (rij, velden) => bewaar('expozones', rij, velden);
export const lijstStanden = async (planId) => goed(await maps().from('standhouders').select('*').eq('plan_id', planId).order('created_at').limit(1000)) || [];
export const maakStanden = async (planId, lijst) => { const uit = []; for (let i = 0; i < lijst.length; i += 100) uit.push(...goed(await maps().from('standhouders').insert(lijst.slice(i, i + 100).map((x) => ({ ...x, plan_id: planId }))).select('*'))); return uit; };
export const bewaarStand = (rij, velden) => bewaar('standhouders', rij, velden);
export const wisStand = async (id) => goed(await maps().from('standhouders').delete().eq('id', id).select('id'));
// Wat standhouders intussen doorstuurden, zonder je eigen werk te storen.
export const kijkVoorstellen = async (planId) => goed(await maps().from('standhouders').select('id, voorstel, voorstel_op, voorstel_status').eq('plan_id', planId)) || [];
