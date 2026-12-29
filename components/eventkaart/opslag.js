// Lezen en bewaren van eventkaarten. Bewaren kijkt naar het versienummer (rev): heeft een collega intussen bewaard, dan
// overschrijven we niets en melden we het.
import { maps, sb, BUCKET } from '../maps/db';

const goed = (r) => { if (r.error) throw r.error; return r.data; };
export const lijstKaarten = async (planId) => goed(await maps().from('drukkaarten').select('*').eq('plan_id', planId).order('created_at')) || [];
export const maakKaart = async (planId, naam, instellingen) => goed(await maps().from('drukkaarten').insert({ plan_id: planId, naam, instellingen }).select('*').single());
export const haalKaart = async (id) => goed(await maps().from('drukkaarten').select('*').eq('id', id).maybeSingle());
export const wisKaart = async (id) => goed(await maps().from('drukkaarten').delete().eq('id', id).select('id'));
export class Botsing extends Error { constructor() { super('Een collega heeft deze kaart intussen gewijzigd.'); this.botsing = true; } }
async function bewaar(tabel, rij, velden) { const d = goed(await maps().from(tabel).update({ updated_at: new Date().toISOString(), ...velden, rev: rij.rev + 1 }).eq('id', rij.id).eq('rev', rij.rev).select('*')); if (!d?.length) throw new Botsing(); return d[0]; }
export const bewaarKaart = (rij, velden) => bewaar('drukkaarten', rij, velden);
// Digitale kaarten: één per doelgroep, elk met eigen adres. Wandelwegen en meldingen horen bij het plan en gelden voor allemaal.
export const lijstBezoekers = async (planId) => goed(await maps().from('bezoekerskaarten').select('*').eq('plan_id', planId).order('created_at')) || [];
export const maakBezoekers = async (planId, velden) => goed(await maps().from('bezoekerskaarten').insert({ plan_id: planId, ...velden }).select('*').single());
export const bewaarBezoekers = (rij, velden) => bewaar('bezoekerskaarten', rij, velden);
export const wisBezoekers = async (id) => goed(await maps().from('bezoekerskaarten').delete().eq('id', id).select('id'));
// Tabellen met één rij per plan, die pas bestaat zodra iemand ze nodig heeft.
const perPlan = (tabel) => { const haal = async (planId) => goed(await maps().from(tabel).select('*').eq('plan_id', planId).maybeSingle()); return { haal, maak: async (planId) => { const r = await maps().from(tabel).insert({ plan_id: planId }).select('*').single(); if (r.error?.code === '23505') return haal(planId); return goed(r); } }; };
export const { haal: haalWegen, maak: maakWegen } = perPlan('wandelwegen'); export const bewaarWegen = (rij, velden) => bewaar('wandelwegen', rij, velden);
export const { haal: haalMeldingen, maak: maakMeldingen } = perPlan('kaart_meldingen'); export const bewaarMeldingen = (rij, velden) => bewaar('kaart_meldingen', rij, velden);
// De stand van één weg op de dag zelf. Werkt meteen, zonder nieuwe versie, en los van wat een collega tegelijk doet.
export const zetWegstand = async (planId, weg, stand, tot = null) => goed(await maps().rpc('zet_wegstand', { p_plan: planId, p_weg: weg, p_stand: stand, p_tot: tot }));
// Welke wandelwegen staan er nu online op een kaart?
export const haalOnlineWegen = async (kaartId) => { const r = goed(await maps().from('kaart_publicaties').select('aan, wegen:gegevens->wegen').eq('kaart_id', kaartId).maybeSingle()); return new Set(r?.aan ? (r.wegen || []).map((w) => w.id).filter(Boolean) : []); };
const PUB = 'kaart_id, aan, versie, gepubliceerd_op';
export const lijstPublicaties = async (planId) => goed(await maps().from('kaart_publicaties').select(PUB).eq('plan_id', planId)) || [];
// Het versienummer komt altijd vers uit de databank: gsm's bewaren elke versie voor altijd, dus een nummer mag nooit twee keer dienen.
export async function publiceer(kaart, gegevens) {
  const vorige = goed(await maps().from('kaart_publicaties').select(PUB).eq('kaart_id', kaart.id).maybeSingle());
  const nu = new Date().toISOString(); const velden = { gegevens, aan: true, versie: (vorige?.versie || 0) + 1, gepubliceerd_op: nu, updated_at: nu };
  return vorige ? goed(await maps().from('kaart_publicaties').update(velden).eq('kaart_id', kaart.id).select(PUB).single()) : goed(await maps().from('kaart_publicaties').insert({ kaart_id: kaart.id, plan_id: kaart.plan_id, ...velden }).select(PUB).single());
}
export const zetPublicatie = async (kaartId, velden) => goed(await maps().from('kaart_publicaties').update({ ...velden, updated_at: new Date().toISOString() }).eq('kaart_id', kaartId).select(PUB).single());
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
export const { haal: haalExpo, maak: maakExpo } = perPlan('expozones');
export const bewaarExpo = (rij, velden) => bewaar('expozones', rij, velden);
export const lijstStanden = async (planId) => goed(await maps().from('standhouders').select('*').eq('plan_id', planId).order('created_at').limit(1000)) || [];
export const maakStanden = async (planId, lijst) => { const uit = []; for (let i = 0; i < lijst.length; i += 100) uit.push(...goed(await maps().from('standhouders').insert(lijst.slice(i, i + 100).map((x) => ({ ...x, plan_id: planId }))).select('*'))); return uit; };
export const bewaarStand = (rij, velden) => bewaar('standhouders', rij, velden);
export const wisStand = async (id) => goed(await maps().from('standhouders').delete().eq('id', id).select('id'));
// Wat standhouders intussen doorstuurden, zonder je eigen werk te storen.
export const kijkVoorstellen = async (planId) => goed(await maps().from('standhouders').select('id, voorstel, voorstel_op, voorstel_status').eq('plan_id', planId)) || [];
